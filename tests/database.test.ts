import { reportRows } from "../src/domain/reports";
import type { Lead } from "../src/domain/types";
import { beforeAll, beforeEach, afterAll, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
let db: PGlite;
const adminId = randomUUID(),
  agentId = randomUUID(),
  otherId = randomUUID();
let adminEmployee: string,
  agentEmployee: string,
  otherEmployee: string,
  product: string,
  otherProduct: string;
async function asUser<T>(id: string, sql: string, args: unknown[] = []) {
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  try {
    return await db.query<T>(sql, args);
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub','',false)");
  }
}
const admin = <T>(sql: string, args: unknown[] = []) =>
  asUser<T>(adminId, sql, args);
const agent = <T>(sql: string, args: unknown[] = []) =>
  asUser<T>(agentId, sql, args);
async function createLead() {
  return (
    await admin<{ id: string }>(
      "select public.create_lead('Lead teste','11999999999','','São Paulo','SP',$1,'Teste') as id",
      [product],
    )
  ).rows[0].id;
}
async function assign(
  id: string,
  employee = agentEmployee,
  expected: string | null = null,
) {
  await admin("select public.assign_lead($1,$2,$3)", [id, employee, expected]);
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    "create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;",
  );
  for (const file of (await readdir("supabase/migrations")).sort())
    await db.exec(await readFile("supabase/migrations/" + file, "utf8"));
  const products = await db.query<{ id: string }>(
    "select id from public.products order by name",
  );
  product = products.rows[0].id;
  otherProduct = products.rows[1].id;
  for (const [id, name, role] of [
    [adminId, "Admin", "ADMIN"],
    [agentId, "Agente Um", "AGENT"],
    [otherId, "Agente Dois", "AGENT"],
  ]) {
    await db.query("insert into auth.users values($1)", [id]);
    const r = await db.query<{ id: string }>(
      "select public.provision_employee($1,$2,$3,'',$4,$5) as id",
      [id, name, id + "@example.com", [product], role],
    );
    if (id === adminId) adminEmployee = r.rows[0].id;
    else if (id === agentId) agentEmployee = r.rows[0].id;
    else otherEmployee = r.rows[0].id;
  }
});
beforeEach(async () => {
  await db.exec(
    "update public.employees set active=true,availability='AVAILABLE';update public.products set active=true",
  );
  await db.query(
    "insert into public.employee_products(employee_id,product_id) values($1,$3),($2,$3) on conflict do nothing",
    [agentEmployee, otherEmployee, product],
  );
});
afterAll(async () => {
  await db.close();
});
describe("cadastro manual CORE-02", () => {
  const sql = "select public.create_lead_once($1,'Lead', $2,'','','',$3,'') id";
  it.each([
    "--------",
    "        ",
    "(())(())",
    "1234-567",
    "+1234567890123456",
  ])("recusa %s inclusive pela RPC anterior", async (phone) => {
    await expect(
      admin("select public.create_lead('Lead',$1,'','','',$2,'')", [
        phone,
        product,
      ]),
    ).rejects.toThrow("telefone");
    await expect(admin(sql, [randomUUID(), phone, product])).rejects.toThrow(
      "telefone",
    );
  });
  it("diferencia repetição, conflito e nova oportunidade", async () => {
    const key = randomUUID(),
      phone = "+55 (11) 90000-0000";
    const create = (id: string) =>
      admin<{ id: string }>(sql, [id, phone, product]).then(
        (r) => r.rows[0].id,
      );
    const first = await create(key);
    expect(await create(key)).toBe(first);
    await expect(admin(sql, [key, "22222222", product])).rejects.toMatchObject({
      code: "PT409",
    });
    expect(await create(randomUUID())).not.toBe(first);
    expect(
      (
        await admin("select id from public.lead_events where lead_id=$1", [
          first,
        ])
      ).rows,
    ).toHaveLength(1);
  });
  it("restringe operação ao administrador e registro interno ao banco", async () => {
    await expect(
      agent(sql, [randomUUID(), "22222222", product]),
    ).rejects.toThrow("administrativo");
    await expect(
      admin("select * from app_private.lead_requests"),
    ).rejects.toThrow();
    for (const role of ["anon", "service_role"]) {
      expect(
        (
          await db.query(
            "select has_function_privilege($1,'public.create_lead_once(uuid,text,text,text,text,text,uuid,text)','EXECUTE') ok",
            [role],
          )
        ).rows[0],
      ).toEqual({ ok: false });
    }
  });
  it("falha no registro da chave desfaz lead e histórico", async () => {
    const counts = async () =>
      (
        await db.query(
          "select (select count(*) from public.leads) leads,(select count(*) from public.lead_events) events,(select count(*) from app_private.lead_requests) keys",
        )
      ).rows;
    const before = await counts();
    await db.exec(
      "alter table app_private.lead_requests add constraint force_rollback check(false) not valid",
    );
    try {
      await expect(
        admin(sql, [randomUUID(), "22222222", product]),
      ).rejects.toThrow("force_rollback");
    } finally {
      await db.exec(
        "alter table app_private.lead_requests drop constraint force_rollback",
      );
    }
    expect(await counts()).toEqual(before);
  });
});
describe("CORE-03 · edição administrativa", () => {
  const sql =
    "select public.edit_lead($1,$2,'Ficha corrigida',$3,'teste@example.com','Vitória','es',$4,'Nota de teste') changed";
  const edit = (id: string, rev: number, p = product, phone = "11900000000") =>
    admin(sql, [id, rev, phone, p]);
  const read = (id: string) =>
    admin<Lead>("select * from public.leads where id=$1", [id]).then(
      (r) => r.rows[0],
    );
  const events = (id: string) =>
    admin(
      "select actor_id,data from public.lead_events where lead_id=$1 and action='EDITED'",
      [id],
    ).then((r) => r.rows);
  it("documenta campos sem replicar observações e preserva a atribuição", async () => {
    const id = await createLead();
    await assign(id);
    const before = await read(id);
    await expect(edit(id, 0)).rejects.toMatchObject({ code: "PT409" });
    expect((await edit(id, 1)).rows[0]).toEqual({ changed: true });
    expect(await read(id)).toMatchObject({
      revision: 2,
      name: "Ficha corrigida",
      state: "ES",
      status: "ASSIGNED",
      assigned_employee_id: agentEmployee,
      assigned_at: before.assigned_at,
      creation_source: before.creation_source,
    });
    expect((await edit(id, 2)).rows[0]).toEqual({ changed: false });
    expect(await events(id)).toEqual([
      {
        actor_id: adminId,
        data: {
          actor_name: "Admin",
          revision: 2,
          changed_fields: ["city", "email", "name", "notes", "phone", "state"],
        },
      },
    ]);
    expect((await read(id)).revision).toBe(2);
  });
  it("não permite edição por ADMIN inativo ou com revisão nula", async () => {
    const id = await createLead();
    await expect(
      admin(sql, [id, null, "11900000000", product]),
    ).rejects.toMatchObject({ code: "PT409" });
    await db.query(
      "update public.employees set active=false where profile_id=$1",
      [adminId],
    );
    try {
      await expect(edit(id, 0)).rejects.toMatchObject({ code: "42501" });
    } finally {
      await db.query(
        "update public.employees set active=true where profile_id=$1",
        [adminId],
      );
    }
    expect(await events(id)).toHaveLength(0);
  });
  it("nega agente responsável, atualização direta, anon e serviço", async () => {
    const id = await createLead();
    await assign(id);
    await expect(
      agent(sql, [id, 1, "11900000000", product]),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      admin("update public.leads set name='Direto' where id=$1", [id]),
    ).rejects.toMatchObject({ code: "42501" });
    for (const role of ["anon", "service_role"]) {
      expect(
        (
          await db.query(
            "select has_function_privilege($1,'public.edit_lead(uuid,integer,text,text,text,text,text,uuid,text)','EXECUTE') ok",
            [role],
          )
        ).rows[0],
      ).toEqual({ ok: false });
    }
    expect(await events(id)).toHaveLength(0);
  });
  it("produto diferente exige compatibilidade e atividade", async () => {
    const id = await createLead();
    await assign(id);
    await db.query(
      "delete from public.employee_products where employee_id=$1 and product_id=$2",
      [agentEmployee, otherProduct],
    );
    await expect(edit(id, 1, otherProduct)).rejects.toThrow("responsável");
    await db.query("insert into public.employee_products values($1,$2)", [
      agentEmployee,
      otherProduct,
    ]);
    await db.query("update public.products set active=false where id=$1", [
      otherProduct,
    ]);
    await expect(edit(id, 1, otherProduct)).rejects.toThrow("indisponível");
    await db.query("update public.products set active=true where id=$1", [
      otherProduct,
    ]);
    await edit(id, 1, otherProduct);
    expect(await read(id)).toMatchObject({
      product_id: otherProduct,
      assigned_employee_id: agentEmployee,
    });
    expect(await events(id)).toMatchObject([
      {
        data: {
          previous_product_name: expect.any(String),
          product_name: expect.any(String),
        },
      },
    ]);
    await agent("select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')", [
      id,
    ]);
    await agent(
      "select public.transition_lead($1,'CLOSED_WON','IN_PROGRESS')",
      [id],
    );
    await db.query(
      "delete from public.employee_products where employee_id=$1 and product_id=$2",
      [agentEmployee, otherProduct],
    );
  });
  it("preserva a ficha quando o telefone é inválido ou a auditoria falha", async () => {
    const id = await createLead(),
      before = await read(id);
    await expect(edit(id, 0, product, "--------")).rejects.toThrow("telefone");
    await db.exec(
      "alter table public.lead_events add constraint reject_edit check(action <> 'EDITED') not valid",
    );
    try {
      await expect(edit(id, 0)).rejects.toThrow("reject_edit");
    } finally {
      await db.exec(
        "alter table public.lead_events drop constraint reject_edit",
      );
    }
    expect(await read(id)).toEqual(before);
    expect(await events(id)).toHaveLength(0);
  });
  it.each(["CLOSED_WON", "CLOSED_LOST"])(
    "preserva %s mesmo com revisão correta",
    async (status) => {
      const id = await createLead();
      await assign(id);
      await agent(
        "select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')",
        [id],
      );
      await agent("select public.transition_lead($1,$2,'IN_PROGRESS')", [
        id,
        status,
      ]);
      await expect(edit(id, 3)).rejects.toThrow("encerrado");
      expect(await events(id)).toHaveLength(0);
    },
  );
});
describe("CORE-04 · agenda comercial", () => {
  const rpc = "select public.record_lead_activity($1,$2,$3,$4,$5,$6,$7)";
  const future = "2099-01-15T10:30";
  const schedule = (id: string, key = randomUUID()) => [
    id,
    key,
    "SCHEDULE",
    "Rever proposta",
    future,
    null,
    null,
  ];
  const agenda = "select * from public.followup_agenda where lead_id=$1";
  const get = async (id: string) =>
    (
      await admin<{
        id: string;
        revision: number;
        bucket: string;
        purpose: string;
        due_at: Date;
      }>(agenda, [id])
    ).rows[0];
  const audit = async (id: string) =>
    (
      await admin(
        "select action, actor_id from public.lead_events where lead_id=$1 order by created_at,id",
        [id],
      )
    ).rows;
  it("ADMIN agenda em Brasília, repete sem duplicar e corrige o prazo", async () => {
    const id = await createLead(),
      args = schedule(id);
    await admin(rpc, args);
    await admin(rpc, args);
    const first = await get(id);
    expect(first).toMatchObject({
      revision: 0,
      bucket: "UPCOMING",
      due_at: new Date("2099-01-15T13:30:00Z"),
    });
    await expect(admin(rpc, schedule(id))).rejects.toMatchObject({
      code: "PT409",
    });
    await expect(
      admin(rpc, [id, args[1], "INTERACTION", "Divergente", null, null, null]),
    ).rejects.toMatchObject({ code: "PT409" });
    const move = [
      id,
      randomUUID(),
      "RESCHEDULE",
      "Retomar negociação",
      "2099-01-16T11:00",
      first.id,
      0,
    ];
    await admin(rpc, move);
    await admin(rpc, move);
    expect(await get(id)).toMatchObject({
      revision: 1,
      purpose: "Retomar negociação",
    });
    await expect(
      admin(rpc, [
        id,
        randomUUID(),
        "COMPLETE",
        "Desatualizado",
        null,
        first.id,
        0,
      ]),
    ).rejects.toMatchObject({ code: "PT409" });
    const cancel = [
      id,
      randomUUID(),
      "CANCEL",
      "Sem interesse",
      null,
      first.id,
      1,
    ];
    await admin(rpc, cancel);
    await admin(rpc, cancel);
    expect(await get(id)).toBeUndefined();
    expect(await audit(id)).toHaveLength(4);
    expect(
      (
        await admin(
          "select status, resolved_by from public.lead_followups where id=$1",
          [first.id],
        )
      ).rows,
    ).toEqual([{ status: "CANCELLED", resolved_by: adminId }]);
    await admin(rpc, schedule(id));
    expect((await get(id)).id).not.toEqual(first.id);
    await admin(rpc, args);
    expect(await audit(id)).toHaveLength(5);
  });
  it("transfere visibilidade e atuação, preserva autoria e histórico", async () => {
    const id = await createLead();
    await assign(id);
    const args = schedule(id);
    await agent(rpc, args);
    const item = await get(id);
    const finish = [
      id,
      randomUUID(),
      "COMPLETE",
      "Apresentação feita",
      null,
      item.id,
      0,
    ];
    expect((await asUser(otherId, agenda, [id])).rows).toHaveLength(0);
    await expect(asUser(otherId, rpc, finish)).rejects.toMatchObject({
      code: "42501",
    });
    await assign(id, otherEmployee, agentEmployee);
    expect((await agent(agenda, [id])).rows).toHaveLength(0);
    expect(
      (
        await agent("select * from public.lead_followups where id=$1", [
          item.id,
        ])
      ).rows,
    ).toHaveLength(0);
    await expect(agent(rpc, args)).rejects.toMatchObject({ code: "42501" });
    await expect(agent(rpc, finish)).rejects.toMatchObject({ code: "42501" });
    expect((await asUser(otherId, agenda, [id])).rows).toHaveLength(1);
    await asUser(otherId, rpc, finish);
    await asUser(otherId, rpc, finish);
    expect(await get(id)).toBeUndefined();
    expect(
      (
        await admin(
          "select created_by,resolved_by,status from public.lead_followups where id=$1",
          [item.id],
        )
      ).rows,
    ).toEqual([
      { created_by: agentId, resolved_by: otherId, status: "COMPLETED" },
    ]);
    expect(await audit(id)).toContainEqual({
      action: "COMPLETE",
      actor_id: otherId,
    });
  });
  it("registra interação sem consumir compromisso e protege lead encerrado", async () => {
    const id = await createLead();
    await assign(id);
    await agent("select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')", [
      id,
    ]);
    await agent(rpc, schedule(id));
    const item = await get(id);
    const note = [
      id,
      randomUUID(),
      "INTERACTION",
      "Contato inicial",
      null,
      null,
      null,
    ];
    await agent(rpc, note);
    await agent(rpc, note);
    expect(await get(id)).toEqual(item);
    const close =
      "select public.transition_lead($1,'CLOSED_LOST','IN_PROGRESS')";
    await expect(agent(close, [id])).rejects.toThrow("retorno pendente");
    await agent(rpc, [
      id,
      randomUUID(),
      "COMPLETE",
      "Sem resposta",
      null,
      item.id,
      0,
    ]);
    await agent(close, [id]);
    await expect(admin(rpc, schedule(id))).rejects.toThrow("encerrado");
    expect(await audit(id)).toHaveLength(7);
  });
  it.each([
    "2026-02-30T12:00",
    "2000-01-01T08:00",
    "2099-01-01T24:00",
    "2099-02-01T13:00Z",
    null,
  ])("recusa data %s", async (due) => {
    const id = await createLead();
    await expect(
      admin(rpc, [id, randomUUID(), "SCHEDULE", "Contato", due, null, null]),
    ).rejects.toThrow();
    expect(await get(id)).toBeUndefined();
  });
  it("separa atrasados, hoje e próximos pelo dia de Brasília", async () => {
    const id = await createLead();
    await admin(rpc, schedule(id));
    await db.query(
      "update public.lead_followups set due_at=now()-interval '1 minute' where lead_id=$1",
      [id],
    );
    expect((await get(id)).bucket).toBe("OVERDUE");
    await db.query(
      "update public.lead_followups set due_at=((now() at time zone 'America/Sao_Paulo')::date+1-interval '1 microsecond') at time zone 'America/Sao_Paulo' where lead_id=$1",
      [id],
    );
    expect((await get(id)).bucket).toBe("TODAY");
    await db.query(
      "update public.lead_followups set due_at=((now() at time zone 'America/Sao_Paulo')::date+1)::timestamp at time zone 'America/Sao_Paulo' where lead_id=$1",
      [id],
    );
    expect((await get(id)).bucket).toBe("UPCOMING");
  });
  it("sem escrita direta, papel técnico ou acesso de inativo", async () => {
    const id = await createLead();
    await assign(id);
    await admin(rpc, schedule(id));
    await expect(
      admin("delete from public.lead_followups where lead_id=$1", [id]),
    ).rejects.toMatchObject({ code: "42501" });
    for (const role of ["anon", "service_role"]) {
      expect(
        (
          await db.query(
            "select has_function_privilege($1,'public.record_lead_activity(uuid,uuid,text,text,text,uuid,integer)','EXECUTE') rpc,has_table_privilege($1,'public.followup_agenda','SELECT') agenda",
            [role],
          )
        ).rows,
      ).toEqual([{ rpc: false, agenda: false }]);
    }
    await db.query("update public.employees set active=false where id=$1", [
      agentEmployee,
    ]);
    expect((await agent(agenda, [id])).rows).toHaveLength(0);
    await expect(agent(rpc, schedule(id))).rejects.toMatchObject({
      code: "42501",
    });
  });
  it("falha na auditoria reverte baixa e revisão", async () => {
    const id = await createLead();
    await admin(rpc, schedule(id));
    const item = await get(id);
    await db.exec(
      "alter table public.lead_events add constraint no_completion check(action<>'COMPLETE') not valid",
    );
    try {
      await expect(
        admin(rpc, [
          id,
          randomUUID(),
          "COMPLETE",
          "Atendido",
          null,
          item.id,
          0,
        ]),
      ).rejects.toThrow("no_completion");
    } finally {
      await db.exec(
        "alter table public.lead_events drop constraint no_completion",
      );
    }
    expect(await get(id)).toEqual(item);
  });
});
describe("CORE-05 · clientes e carteiras", () => {
  const save =
    "select public.save_client($1,$2,$3,$4,$5,$6,'Vitória','es',$7) id";
  const link = "select public.set_lead_client($1,$2,$3,$4,$5)";
  const read = "select * from public.clients where id=$1";
  const audit = "select * from public.client_events where client_id=$1";
  const opportunities = "select id from public.leads where client_id=$1";
  let n = 0;
  const input = () => [
    randomUUID(),
    null,
    null,
    "Cliente teste",
    "1191234" + String(++n).padStart(4, "0"),
    "cliente" + n + "@example.com",
    false,
  ];
  const create = async (args: unknown[] = input()) =>
    (await admin<{ id: string }>(save, args)).rows[0].id;
  it("repetição não duplica e divergência não sobrescreve", async () => {
    const args = input(),
      id = await create(args);
    expect(await create(args)).toBe(id);
    await expect(
      create([...args.slice(0, 3), "Outra pessoa", ...args.slice(4)]),
    ).rejects.toMatchObject({ code: "PT409" });
    expect((await admin(audit, [id])).rows).toHaveLength(1);
    expect((await agent(read, [id])).rows).toHaveLength(0);
  });
  it("exige revisão para telefone normalizado e e-mail sem distinção de caixa", async () => {
    const args = input(),
      id = await create(args);
    const duplicate = input();
    duplicate[4] = "(11) " + String(args[4]).slice(2);
    await expect(create(duplicate)).rejects.toThrow("compartilhado");
    duplicate[6] = true;
    const distinct = await create(duplicate);
    expect(distinct).not.toBe(id);
    expect((await admin(audit, [distinct])).rows[0]).toMatchObject({
      shared_contact_confirmed: true,
    });
    const email = input();
    email[5] = String(args[5]).toUpperCase();
    await expect(create(email)).rejects.toThrow("compartilhado");
  });
  it("dois agentes enxergam o mesmo cliente e somente sua própria oportunidade", async () => {
    const client = await create(),
      one = await createLead(),
      two = await createLead();
    await assign(one);
    await assign(two, otherEmployee);
    await admin(link, [one, 1, client, 0, true]);
    await admin(link, [two, 1, client, 0, true]);
    expect((await admin(opportunities, [client])).rows).toHaveLength(2);
    for (const [who, lead] of [
      [agentId, one],
      [otherId, two],
    ]) {
      expect((await asUser(who, read, [client])).rows).toHaveLength(1);
      expect((await asUser(who, opportunities, [client])).rows).toEqual([
        { id: lead },
      ]);
      expect((await asUser(who, audit, [client])).rows).toHaveLength(0);
    }
    await expect(agent(link, [one, 2, client, 0, false])).rejects.toMatchObject(
      { code: "42501" },
    );
    await assign(one, otherEmployee, agentEmployee);
    expect((await agent(read, [client])).rows).toHaveLength(0);
    expect((await asUser(otherId, opportunities, [client])).rows).toHaveLength(
      2,
    );
    await db.query("update public.employees set active=false where id=$1", [
      otherEmployee,
    ]);
    expect((await asUser(otherId, read, [client])).rows).toHaveLength(0);
  });
  it("edição da ficha separada, revisões antigas, desvínculo e correção explícita", async () => {
    const c = await create(),
      next = await create(),
      id = await createLead();
    const lead = async () =>
      (await admin<Lead>("select * from public.leads where id=$1", [id]))
        .rows[0];
    const before = await lead();
    await admin(link, [id, 0, c, 0, true]);
    const edit = input();
    const args = [edit[0], c, 0, "Correção", ...edit.slice(4)];
    await create(args);
    await expect(
      create([randomUUID(), ...args.slice(1)]),
    ).rejects.toMatchObject({ code: "PT409" });
    expect((await admin(read, [c])).rows[0]).toMatchObject({
      name: "Correção",
      revision: 1,
    });
    expect(await lead()).toEqual({ ...before, client_id: c, revision: 1 });
    await expect(admin(link, [id, 1, next, 0, true])).rejects.toMatchObject({
      code: "PT409",
    });
    await expect(admin(link, [id, 1, c, 0, false])).rejects.toMatchObject({
      code: "PT409",
    });
    await admin(link, [id, 1, c, 1, false]);
    await admin(link, [id, 2, next, 0, true]);
    expect(await lead()).toEqual({ ...before, client_id: next, revision: 3 });
    expect((await admin(audit, [c])).rows).toHaveLength(4);
  });
  it("bloqueia DML e RPC não autorizadas, inclusive ADMIN inativo", async () => {
    await expect(agent(save, input())).rejects.toMatchObject({ code: "42501" });
    for (const table of ["clients", "client_events"])
      await expect(admin("delete from public." + table)).rejects.toMatchObject({
        code: "42501",
      });
    for (const role of ["anon", "service_role"])
      expect(
        (
          await db.query(
            "select has_function_privilege($1,'public.save_client(uuid,uuid,integer,text,text,text,text,text,boolean)','EXECUTE') a,has_function_privilege($1,'public.set_lead_client(uuid,integer,uuid,integer,boolean)','EXECUTE') b,has_table_privilege($1,'public.clients','SELECT') c",
            [role],
          )
        ).rows,
      ).toEqual([{ a: false, b: false, c: false }]);
    await db.query("update public.employees set active=false where id=$1", [
      adminEmployee,
    ]);
    try {
      await expect(create()).rejects.toMatchObject({ code: "42501" });
    } finally {
      await db.query("update public.employees set active=true where id=$1", [
        adminEmployee,
      ]);
    }
  });
  it("falha na auditoria reverte o vínculo, revisão e eventos", async () => {
    const client = await create(),
      lead = await createLead();
    await db.exec(
      "alter table public.lead_events add constraint reject_link check(action<>'CLIENT_LINKED') not valid",
    );
    try {
      await expect(admin(link, [lead, 0, client, 0, true])).rejects.toThrow(
        "reject_link",
      );
    } finally {
      await db.exec(
        "alter table public.lead_events drop constraint reject_link",
      );
    }
    expect(
      (
        await admin("select revision,client_id from public.leads where id=$1", [
          lead,
        ])
      ).rows,
    ).toEqual([{ revision: 0, client_id: null }]);
    expect((await admin(audit, [client])).rows).toHaveLength(1);
  });
  it("recusa telefone, revisão e referência inválidos", async () => {
    const args = input();
    args[4] = "--------";
    await expect(create(args)).rejects.toMatchObject({ code: "23514" });
    const id = await createLead();
    await expect(
      admin(link, [id, 0, randomUUID(), 0, true]),
    ).rejects.toMatchObject({ code: "PT409" });
    await expect(
      admin(link, [id, null, await create(), 0, true]),
    ).rejects.toMatchObject({ code: "PT409" });
  });
});
describe("CORE-06 · relatórios sob RLS", () => {
  const sql = "select public.commercial_report($1,$2,$3,$4) as items";
  const day = "2026-12-01";
  async function report(
    who: string,
    prod: string,
    employee: string | null = null,
    from = day,
    to = day,
  ) {
    const { rows } = await asUser<{ items: unknown }>(who, sql, [
      from,
      to,
      employee,
      prod,
    ]);
    return reportRows.parse(rows[0].items);
  }
  async function setup() {
    const prod = randomUUID();
    await db.query("insert into public.products(id,name) values($1,$2)", [
      prod,
      "Relatório " + prod,
    ]);
    await db.query(
      "insert into public.employee_products values($1,$3),($2,$3)",
      [agentEmployee, otherEmployee, prod],
    );
    const create = async () =>
      (
        await admin<{ id: string }>(
          "select public.create_lead('Lead fictício','11900000000','','','',$1,'') id",
          [prod],
        )
      ).rows[0].id;
    return { prod, create };
  }
  it("credita o responsável final, distingue autoria do ADMIN e não duplica transferências", async () => {
    const { prod, create } = await setup();
    const id = await create();
    await assign(id);
    await agent(
      "select public.record_lead_activity($1,$2,'INTERACTION','Teste',null,null,null)",
      [id, randomUUID()],
    );
    await assign(id, otherEmployee, agentEmployee);
    await admin("select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')", [
      id,
    ]);
    await admin(
      "select public.transition_lead($1,'CLOSED_WON','IN_PROGRESS')",
      [id],
    );
    await db.query(
      "update public.lead_events set created_at='2026-12-01 03:00:00Z' where lead_id=$1",
      [id],
    );
    const rows = await report(adminId, prod);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.employee_id === otherEmployee)).toMatchObject({
      won: 1,
      lost: 0,
      interactions: 0,
    });
    expect(rows.find((r) => r.employee_id === agentEmployee)).toMatchObject({
      won: 0,
      lost: 0,
      interactions: 1,
    });
    expect(await report(adminId, prod, adminEmployee)).toEqual([]);
    expect(await report(agentId, prod)).toEqual([]);
    expect(await report(otherId, prod)).toMatchObject([
      { employee_id: otherEmployee, won: 1 },
    ]);
    await expect(report(agentId, prod, otherEmployee)).rejects.toMatchObject({
      code: "42501",
    });
    await db.query("update public.employees set active=false where id=$1", [
      otherEmployee,
    ]);
    await expect(report(otherId, prod)).rejects.toMatchObject({
      code: "42501",
    });
    expect(await report(adminId, prod, otherEmployee)).toMatchObject([
      { won: 1 },
    ]);
  });
  it("intervalo inclusivo em Brasília e encerrados sem mistura com a carteira", async () => {
    const { prod, create } = await setup();
    for (const [timestamp, status] of [
      ["2026-12-01T02:59:59.999Z", "CLOSED_WON"],
      ["2026-12-01T03:00:00Z", "CLOSED_LOST"],
      ["2026-12-02T02:59:59.999Z", "CLOSED_WON"],
      ["2026-12-02T03:00:00Z", "CLOSED_LOST"],
    ]) {
      const id = await create();
      await assign(id);
      await agent(
        "select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')",
        [id],
      );
      await agent("select public.transition_lead($1,$2,'IN_PROGRESS')", [
        id,
        status,
      ]);
      await db.query(
        "update public.lead_events set created_at=$2 where lead_id=$1 and action='FINISHED'",
        [id, timestamp],
      );
    }
    expect(await report(adminId, prod)).toMatchObject([
      { won: 1, lost: 1, unassigned: 0, assigned: 0, in_progress: 0 },
    ]);
    expect(await report(agentId, prod, null, day, "2026-12-02")).toMatchObject([
      { won: 1, lost: 2 },
    ]);
    expect(
      await report(adminId, prod, null, "2026-12-03", "2026-12-04"),
    ).toEqual([]);
  });
  it("conta estoque atual e retornos vencidos mesmo fora do intervalo", async () => {
    const { prod, create } = await setup();
    await create();
    const id = await create();
    await assign(id);
    await assign(await create());
    await agent("select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')", [
      id,
    ]);
    await agent(
      "select public.record_lead_activity($1,$2,'SCHEDULE','Contato','2099-01-01T08:00',null,null)",
      [id, randomUUID()],
    );
    await db.query(
      "update public.lead_followups set due_at=now()-interval '1 hour' where lead_id=$1",
      [id],
    );
    const rows = await report(adminId, prod, null, "2001-01-01", "2001-01-31");
    expect(rows).toMatchObject([
      {
        employee_id: agentEmployee,
        assigned: 1,
        in_progress: 1,
        overdue: 1,
        completed: 0,
      },
      { employee_id: null, unassigned: 1 },
    ]);
    expect(await report(agentId, prod)).toHaveLength(1);
    expect(await report(otherId, prod)).toHaveLength(0);
    expect(await report(adminId, prod, agentEmployee)).toHaveLength(1);
  });
  it("exige datas válidas e execução somente por sessão ativa", async () => {
    await expect(
      admin(sql, ["2026-12-02", day, null, null]),
    ).rejects.toMatchObject({ code: "22023" });
    await expect(agent(sql, [null, day, null, null])).rejects.toMatchObject({
      code: "22023",
    });
    for (const role of ["anon", "service_role"])
      expect(
        (
          await db.query(
            "select has_function_privilege($1,'public.commercial_report(date,date,uuid,uuid)','EXECUTE') ok",
            [role],
          )
        ).rows,
      ).toEqual([{ ok: false }]);
    expect(
      (
        await db.query(
          "select prosecdef,provolatile from pg_proc where oid='public.commercial_report(date,date,uuid,uuid)'::regprocedure",
        )
      ).rows[0],
    ).toMatchObject({ prosecdef: false, provolatile: "s" });
  });
});
describe("CORE-07 · notificações internas", () => {
  const list =
    "select * from public.commercial_notifications where lead_id=$1 order by kind";
  const read = "select public.mark_notification_read($1,$2)";
  const activity =
    "select public.record_lead_activity($1,$2,$3,'Contato',$4,$5,$6)";
  const notices = async (id: string, user = agentId) =>
    (
      await asUser<{
        kind: string;
        notice_key: string;
        read_at: Date | null;
        overdue: boolean;
      }>(user, list, [id])
    ).rows;
  const schedule = async (id: string) => {
    await admin(activity, [
      id,
      randomUUID(),
      "SCHEDULE",
      "2099-02-03T12:00",
      null,
      null,
    ]);
    return (
      await admin<{ id: string }>(
        "select id from public.lead_followups where lead_id=$1",
        [id],
      )
    ).rows[0].id;
  };
  const overdue = async (id: string) =>
    db.query(
      "update public.lead_followups set due_at=now()-interval '1 minute' where id=$1",
      [id],
    );
  it("somente o destinatário recebe a atribuição e a leitura é idempotente", async () => {
    const id = await createLead();
    await assign(id);
    const first = await notices(id);
    expect(first).toMatchObject([{ kind: "ASSIGNMENT", read_at: null }]);
    expect(await notices(id, adminId)).toHaveLength(0);
    expect(await notices(id, otherId)).toHaveLength(0);
    const key = first[0].notice_key;
    await expect(asUser(otherId, read, [id, key])).rejects.toMatchObject({
      code: "PT409",
    });
    await expect(admin(read, [id, key])).rejects.toMatchObject({
      code: "PT409",
    });
    await agent(read, [id, key]);
    const marked = await notices(id);
    expect(marked[0].read_at).toBeInstanceOf(Date);
    await agent(read, [id, key]);
    expect(await notices(id)).toEqual(marked);
    expect(
      (
        await admin("select status,revision from public.leads where id=$1", [
          id,
        ])
      ).rows,
    ).toEqual([{ status: "ASSIGNED", revision: 1 }]);
    expect(
      (await admin("select * from public.lead_events where lead_id=$1", [id]))
        .rows,
    ).toHaveLength(2);
    await agent("select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')", [
      id,
    ]);
    expect(await notices(id)).toHaveLength(0);
    await expect(agent(read, [id, key])).rejects.toMatchObject({
      code: "PT409",
    });
  });
  it("edição não duplica o aviso e nova atribuição ao mesmo funcionário tem nova identidade", async () => {
    const id = await createLead();
    await assign(id);
    const key = (await notices(id))[0].notice_key;
    await agent(read, [id, key]);
    await admin(
      "select public.edit_lead($1,1,'Nome novo','11912345678','','','',$2,'')",
      [id, product],
    );
    expect(await notices(id)).toMatchObject([
      { lead_name: "Nome novo", notice_key: key, read_at: expect.any(Date) },
    ]);
    await assign(id, otherEmployee, agentEmployee);
    expect(await notices(id)).toHaveLength(0);
    expect(
      (
        await agent(
          "select * from app_private.notification_reads where lead_id=$1",
          [id],
        )
      ).rows,
    ).toHaveLength(0);
    expect(await notices(id, otherId)).toMatchObject([{ read_at: null }]);
    await assign(id, agentEmployee, otherEmployee);
    const again = await notices(id);
    expect(again).toHaveLength(1);
    expect(again[0].read_at).toBeNull();
    expect(again[0].notice_key).not.toBe(key);
    await expect(agent(read, [id, key])).rejects.toMatchObject({
      code: "PT409",
    });
  });
  it("pendência sem responsável fica com ADMIN, depois acompanha a transferência", async () => {
    const id = await createLead(),
      f = await schedule(id);
    expect(await notices(id, adminId)).toHaveLength(0);
    await overdue(f);
    const initial = await notices(id, adminId);
    expect(initial).toMatchObject([{ kind: "FOLLOWUP", overdue: true }]);
    await admin(read, [id, initial[0].notice_key]);
    await assign(id);
    expect(await notices(id, adminId)).toHaveLength(0);
    const current = await notices(id);
    expect(current).toMatchObject([
      { kind: "ASSIGNMENT" },
      { kind: "FOLLOWUP", read_at: null },
    ]);
    await agent(read, [id, current[1].notice_key]);
    await assign(id, otherEmployee, agentEmployee);
    expect(await notices(id)).toHaveLength(0);
    expect(await notices(id, otherId)).toMatchObject([
      { kind: "ASSIGNMENT" },
      { kind: "FOLLOWUP", read_at: null },
    ]);
    await expect(
      agent(read, [id, current[1].notice_key]),
    ).rejects.toMatchObject({ code: "PT409" });
  });
  it.each(["COMPLETE", "CANCEL"])(
    "lembrete único do dia até o atraso, reagendamento e %s",
    async (action) => {
      const id = await createLead();
      await assign(id);
      await agent(
        "select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')",
        [id],
      );
      const f = await schedule(id);
      await db.query(
        "update public.lead_followups set due_at=((now() at time zone 'America/Sao_Paulo')::date+1)::timestamp at time zone 'America/Sao_Paulo' where id=$1",
        [f],
      );
      expect(await notices(id)).toHaveLength(0);
      await db.query(
        "update public.lead_followups set due_at=due_at-interval '1 microsecond' where id=$1",
        [f],
      );
      const first = await notices(id);
      expect(first).toMatchObject([{ kind: "FOLLOWUP", overdue: false }]);
      await agent(read, [id, first[0].notice_key]);
      await overdue(f);
      expect(await notices(id)).toMatchObject([
        {
          overdue: true,
          read_at: expect.any(Date),
          notice_key: first[0].notice_key,
        },
      ]);
      await agent(activity, [
        id,
        randomUUID(),
        "RESCHEDULE",
        "2099-02-05T10:00",
        f,
        0,
      ]);
      expect(await notices(id)).toHaveLength(0);
      await overdue(f);
      const next = await notices(id);
      expect(next[0].read_at).toBeNull();
      expect(next[0].notice_key).not.toBe(first[0].notice_key);
      await expect(
        agent(read, [id, first[0].notice_key]),
      ).rejects.toMatchObject({ code: "PT409" });
      await agent(activity, [id, randomUUID(), action, null, f, 1]);
      expect(await notices(id)).toHaveLength(0);
      await expect(agent(read, [id, next[0].notice_key])).rejects.toMatchObject(
        { code: "PT409" },
      );
    },
  );
  it("sem escrita direta, chave inventada, inativos, anon ou serviço", async () => {
    const id = await createLead();
    await assign(id);
    await expect(agent(read, [id, "A:9999"])).rejects.toMatchObject({
      code: "PT409",
    });
    await expect(
      agent(
        "insert into app_private.notification_reads(profile_id,lead_id,notice_key) values($1,$2,'A:1')",
        [agentId, id],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    for (const role of ["anon", "service_role"])
      expect(
        (
          await db.query(
            "select has_function_privilege($1,'public.mark_notification_read(uuid,text)','EXECUTE') rpc, has_table_privilege($1,'public.commercial_notifications','SELECT') permitted",
            [role],
          )
        ).rows,
      ).toEqual([{ rpc: false, permitted: false }]);
    await db.query("update public.employees set active=false where id=$1", [
      agentEmployee,
    ]);
    expect(await notices(id)).toHaveLength(0);
    await expect(agent(read, [id, "A:1"])).rejects.toMatchObject({
      code: "42501",
    });
  });
});
describe("permissões e RLS reais", () => {
  it("admin cria lead e auditoria com autor na mesma operação", async () => {
    const id = await createLead();
    const r = await admin<{
      actor_id: string;
      action: string;
      data: { actor_name: string };
    }>("select * from public.lead_events where lead_id=$1", [id]);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({
      actor_id: adminId,
      action: "CREATED",
      data: { actor_name: "Admin" },
    });
  });
  it("agente não cria leads", async () => {
    await expect(
      agent(
        "select public.create_lead('Indevido','11999999999','','','',$1,'')",
        [product],
      ),
    ).rejects.toThrow("administrativo");
  });
  it("agente vê só seu lead e histórico; outro agente não acessa por UUID", async () => {
    const own = await createLead(),
      other = await createLead();
    await assign(own);
    await assign(other, otherEmployee);
    expect(
      (await agent("select id from public.leads where id=$1", [own])).rows,
    ).toHaveLength(1);
    expect(
      (await agent("select id from public.leads where id=$1", [other])).rows,
    ).toHaveLength(0);
    expect(
      (
        await agent("select id from public.lead_events where lead_id=$1", [
          other,
        ])
      ).rows,
    ).toHaveLength(0);
  });
  it("agente não lista outros funcionários", async () => {
    const r = await agent<{ id: string }>("select id from public.employees");
    expect(r.rows).toEqual([{ id: agentEmployee }]);
  });
  it("escrita direta de status, perfil e histórico é negada", async () => {
    const id = await createLead();
    await expect(
      agent("update public.leads set status='CLOSED_WON' where id=$1", [id]),
    ).rejects.toThrow("permission denied");
    await expect(
      agent("update public.profiles set role='ADMIN' where id=$1", [agentId]),
    ).rejects.toThrow("permission denied");
    await expect(
      agent(
        "insert into public.lead_events(lead_id,actor_id,action) values($1,$2,'FAKE')",
        [id, agentId],
      ),
    ).rejects.toThrow("permission denied");
  });
  it("agente não provisiona acessos ou modifica catálogo", async () => {
    await expect(
      agent(
        "select public.provision_employee($1,'Ataque','a@example.com','',$2,'ADMIN')",
        [randomUUID(), [product]],
      ),
    ).rejects.toThrow("permission denied");
    await expect(
      agent("select public.save_product(null,'Ataque',true)"),
    ).rejects.toThrow("administrativo");
  });
  it("admin também não pode apagar histórico diretamente", async () => {
    await expect(admin("delete from public.lead_events")).rejects.toThrow(
      "permission denied",
    );
  });
  it("anônimo não tem leitura nem execução", async () => {
    await db.exec("set role anon");
    try {
      await expect(db.query("select * from public.leads")).rejects.toThrow(
        "permission denied",
      );
      await expect(
        db.query("select public.save_product(null,'Teste',true)"),
      ).rejects.toThrow("permission denied");
    } finally {
      await db.exec("reset role");
    }
  });
  it("inativo perde leitura e execução mesmo com sessão válida", async () => {
    await db.query("update public.employees set active=false where id=$1", [
      agentEmployee,
    ]);
    expect((await agent("select * from public.leads")).rows).toHaveLength(0);
    await expect(
      agent("select public.set_availability($1,'AVAILABLE')", [agentEmployee]),
    ).rejects.toThrow("Acesso negado");
  });
});
describe("atribuição e transferência", () => {
  const availabilityValues = ["AVAILABLE", "BUSY", "AWAY", "OFFLINE"];
  for (const transfer of [false, true]) {
    const operation = transfer ? "transferência" : "atribuição";
    it.each(availabilityValues)(
      operation + " para %s mantém responsável, status e histórico",
      async (availability) => {
        const id = await createLead();
        if (transfer) {
          await assign(id);
          await agent(
            "select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')",
            [id],
          );
        }
        const destination = transfer ? otherEmployee : agentEmployee;
        await admin("select public.set_availability($1,$2)", [
          destination,
          availability,
        ]);
        await assign(id, destination, transfer ? agentEmployee : null);
        const lead = (
          await admin<{
            status: string;
            assigned_employee_id: string;
            assigned_at: string;
          }>("select * from public.leads where id=$1", [id])
        ).rows[0];
        expect(lead).toMatchObject({
          status: "ASSIGNED",
          assigned_employee_id: destination,
        });
        expect(lead.assigned_at).toBeTruthy();
        const events = (
          await admin<{
            actor_id: string;
            action: string;
            data: {
              employee_id: string;
              previous_employee_id: string | null;
              previous_status: string;
            };
          }>("select * from public.lead_events where lead_id=$1", [id])
        ).rows;
        expect(events).toHaveLength(transfer ? 4 : 2);
        expect(
          events.filter(
            (event) => event.action === (transfer ? "TRANSFERRED" : "ASSIGNED"),
          ),
        ).toEqual([
          expect.objectContaining({
            actor_id: adminId,
            data: expect.objectContaining({
              employee_id: destination,
              previous_employee_id: transfer ? agentEmployee : null,
              previous_status: transfer ? "IN_PROGRESS" : "NEW",
            }),
          }),
        ]);
        const employee = (
          await db.query<{ availability: string }>(
            "select availability from public.employees where id=$1",
            [destination],
          )
        ).rows[0];
        expect(employee.availability).toBe(availability);
      },
    );
    it.each(["inactive", "specialty", "product", "agent"] as const)(
      operation + " continua bloqueando %s sem alterar lead ou histórico",
      async (reason) => {
        const id = await createLead();
        if (transfer) await assign(id);
        const destination = transfer ? otherEmployee : agentEmployee;
        const expected = transfer ? agentEmployee : null;
        const before = await admin("select * from public.leads where id=$1", [
          id,
        ]);
        const eventsBefore = await admin(
          "select * from public.lead_events where lead_id=$1 order by id",
          [id],
        );
        // Every forbidden path uses an advisory (OFFLINE) availability.
        await admin("select public.set_availability($1,'OFFLINE')", [
          destination,
        ]);
        if (reason === "inactive")
          await db.query(
            "update public.employees set active=false where id=$1",
            [destination],
          );
        if (reason === "specialty")
          await db.query(
            "delete from public.employee_products where employee_id=$1",
            [destination],
          );
        if (reason === "product")
          await db.query(
            "update public.products set active=false where id=$1",
            [product],
          );
        const operation =
          reason === "agent"
            ? agent("select public.assign_lead($1,$2,$3)", [
                id,
                destination,
                expected,
              ])
            : assign(id, destination, expected);
        const message = {
          inactive: "inativo",
          specialty: "não atende",
          product: "Produto indisponível",
          agent: "administrativo",
        }[reason];
        await expect(operation).rejects.toThrow(message);
        expect(
          (await admin("select * from public.leads where id=$1", [id])).rows,
        ).toEqual(before.rows);
        expect(
          (
            await admin(
              "select * from public.lead_events where lead_id=$1 order by id",
              [id],
            )
          ).rows,
        ).toEqual(eventsBefore.rows);
      },
    );
    it(
      operation + " é revertida se a gravação do histórico falhar",
      async () => {
        const id = await createLead();
        if (transfer) await assign(id);
        const destination = transfer ? otherEmployee : agentEmployee;
        await admin("select public.set_availability($1,'BUSY')", [destination]);
        const before = await admin("select * from public.leads where id=$1", [
          id,
        ]);
        const eventsBefore = await admin(
          "select * from public.lead_events where lead_id=$1 order by id",
          [id],
        );
        // Test-only fault injection: the real audit trigger must abort the entire operation.
        await db.exec(
          "alter table public.lead_events add constraint reject_assignment_test check (action not in ('ASSIGNED','TRANSFERRED')) not valid",
        );
        try {
          await expect(
            assign(id, destination, transfer ? agentEmployee : null),
          ).rejects.toThrow("reject_assignment_test");
        } finally {
          await db.exec(
            "alter table public.lead_events drop constraint reject_assignment_test",
          );
        }
        expect(
          (await admin("select * from public.leads where id=$1", [id])).rows,
        ).toEqual(before.rows);
        expect(
          (
            await admin(
              "select * from public.lead_events where lead_id=$1 order by id",
              [id],
            )
          ).rows,
        ).toEqual(eventsBefore.rows);
      },
    );
  }
  it("anônimo continua sem executar assign_lead após substituição da RPC", async () => {
    const id = await createLead();
    await db.exec("set role anon");
    try {
      await expect(
        db.query("select public.assign_lead($1,$2,null)", [id, agentEmployee]),
      ).rejects.toThrow("permission denied");
    } finally {
      await db.exec("reset role");
    }
  });
  it("detecta operação com responsável desatualizado", async () => {
    const id = await createLead();
    await assign(id);
    await expect(assign(id, otherEmployee)).rejects.toThrow("outra operação");
  });
  it("transferência reinicia status e remove acesso do antigo responsável", async () => {
    const id = await createLead();
    await assign(id);
    await agent("select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')", [
      id,
    ]);
    await assign(id, otherEmployee, agentEmployee);
    expect(
      (await agent("select * from public.leads where id=$1", [id])).rows,
    ).toHaveLength(0);
    expect(
      (await agent("select * from public.lead_events where lead_id=$1", [id]))
        .rows,
    ).toHaveLength(0);
    expect(
      (
        await admin<{ status: string }>(
          "select status from public.leads where id=$1",
          [id],
        )
      ).rows[0].status,
    ).toBe("ASSIGNED");
  });
});
describe("transições de atendimento", () => {
  it.each(["CLOSED_WON", "CLOSED_LOST"])(
    "responsável inicia e finaliza como %s",
    async (status) => {
      const id = await createLead();
      await assign(id);
      await agent(
        "select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')",
        [id],
      );
      await agent("select public.transition_lead($1,$2,'IN_PROGRESS')", [
        id,
        status,
      ]);
      const r = await agent<{ status: string }>(
        "select status from public.leads where id=$1",
        [id],
      );
      expect(r.rows[0].status).toBe(status);
      expect(
        (await agent("select * from public.lead_events where lead_id=$1", [id]))
          .rows,
      ).toHaveLength(4);
    },
  );
  it("recusa pular início, voltar status, reabrir e reatribuir fechado", async () => {
    const id = await createLead();
    await assign(id);
    await expect(
      agent("select public.transition_lead($1,'CLOSED_WON','ASSIGNED')", [id]),
    ).rejects.toThrow("inválida");
    await agent("select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')", [
      id,
    ]);
    await expect(
      agent("select public.transition_lead($1,'ASSIGNED','IN_PROGRESS')", [id]),
    ).rejects.toThrow("inválida");
    await agent(
      "select public.transition_lead($1,'CLOSED_WON','IN_PROGRESS')",
      [id],
    );
    await expect(
      agent("select public.transition_lead($1,'IN_PROGRESS','CLOSED_WON')", [
        id,
      ]),
    ).rejects.toThrow("inválida");
    await expect(assign(id, otherEmployee, agentEmployee)).rejects.toThrow(
      "encerrado",
    );
  });
  it("recusa transição de lead de outro agente", async () => {
    const id = await createLead();
    await assign(id, otherEmployee);
    await expect(
      agent("select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')", [id]),
    ).rejects.toThrow("acesso negado");
  });
  it("detecta status desatualizado", async () => {
    const id = await createLead();
    await assign(id);
    await agent("select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')", [
      id,
    ]);
    await expect(
      agent("select public.transition_lead($1,'CLOSED_WON','ASSIGNED')", [id]),
    ).rejects.toThrow("outra operação");
  });
});
describe("disponibilidade e funcionários", () => {
  it.each(["AVAILABLE", "BUSY", "AWAY", "OFFLINE"])(
    "agente define disponibilidade %s",
    async (value) => {
      await agent("select public.set_availability($1,$2)", [
        agentEmployee,
        value,
      ]);
      const r = await agent<{ availability: string }>(
        "select availability from public.employees where id=$1",
        [agentEmployee],
      );
      expect(r.rows[0].availability).toBe(value);
    },
  );
  it("agente não muda disponibilidade alheia ou cadastro", async () => {
    await expect(
      agent("select public.set_availability($1,'BUSY')", [otherEmployee]),
    ).rejects.toThrow("Acesso negado");
    await expect(
      agent("select public.update_employee($1,'Fraude','',true,$2,0,false)", [
        otherEmployee,
        [product],
      ]),
    ).rejects.toThrow("administrativo");
  });
  it("admin muda disponibilidade de outro funcionário", async () => {
    await admin("select public.set_availability($1,'AWAY')", [otherEmployee]);
    expect(
      (
        await db.query<{ availability: string }>(
          "select availability from public.employees where id=$1",
          [otherEmployee],
        )
      ).rows[0].availability,
    ).toBe("AWAY");
  });
  it("bloqueia remoção de especialidade e desativação com leads abertos", async () => {
    const id = await createLead();
    await assign(id);
    await expect(
      admin(
        "select public.update_employee($1,'Agente Um','',false,$2,0,false)",
        [agentEmployee, [product]],
      ),
    ).rejects.toThrow("Transfira");
    await expect(
      admin(
        "select public.update_employee($1,'Agente Um','',true,$2,0,false)",
        [agentEmployee, [otherProduct]],
      ),
    ).rejects.toThrow("Transfira");
  });
  it("não permite desativar o próprio administrador", async () => {
    await expect(
      admin("select public.update_employee($1,'Admin','',false,$2,0,false)", [
        adminEmployee,
        [product],
      ]),
    ).rejects.toThrow("próprio acesso");
  });
  it("produto novo funciona sem alterar código; inativo não recebe leads", async () => {
    const id = (
      await admin<{ id: string }>(
        "select public.save_product(null,'Produto futuro',true) as id",
      )
    ).rows[0].id;
    await admin(
      "select public.create_lead('Novo produto','11999999999','','','',$1,'')",
      [id],
    );
    await admin("select public.save_product($1,'Produto futuro',false)", [id]);
    await expect(
      admin(
        "select public.create_lead('Novo produto','11999999999','','','',$1,'')",
        [id],
      ),
    ).rejects.toThrow("indisponível");
  });
});
