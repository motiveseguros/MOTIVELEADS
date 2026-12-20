import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, expect, it } from "vitest";
import { leadSchema } from "../src/domain/validation";

const db = new PGlite();
const admin = randomUUID(),
  agent = randomUUID();
let employee: string, product: string, legacy: string;
const read = (file: string) => readFile("supabase/migrations/" + file, "utf8");
beforeAll(async () => {
  await db.exec(
    "create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;",
  );
  const files = (await readdir("supabase/migrations")).sort();
  for (const f of files.filter((f) => f.slice(0, 12) < "202612170025"))
    await db.exec(await read(f));
  product = (await db.query<{ id: string }>("select id from products limit 1"))
    .rows[0].id;
  for (const user of [admin, agent]) {
    await db.query("insert into auth.users values($1)", [user]);
    employee = (
      await db.query<{ id: string }>(
        "select provision_employee($1,'Equipe teste',$2,'',$3,$4) id",
        [
          user,
          user + "@example.com",
          [product],
          user === admin ? "ADMIN" : "AGENT",
        ],
      )
    ).rows[0].id;
  }
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    admin,
  ]);
  legacy = (
    await db.query<{ id: string }>(
      "select create_lead('Anterior','11900000000','a@b','','',$1,'') id",
      [product],
    )
  ).rows[0].id;
  await db.exec(await read("202612170025_core_employee_safety.sql"));
  await db.exec("set role authenticated");
}, 30000);
afterAll(async () => {
  await db.close();
});
it("upgrade 024 → 025 mantém registros anteriores e remove a RPC sem revisão", async () => {
  expect(
    (await db.query("select email,revision from leads where id=$1", [legacy]))
      .rows,
  ).toEqual([{ email: "a@b", revision: 0 }]);
  expect(
    (
      await db.query(
        "select count(*)::int n from lead_events where lead_id=$1",
        [legacy],
      )
    ).rows,
  ).toEqual([{ n: 1 }]);
  const rpc =
    "public.update_employee(uuid,text,text,boolean,uuid[],integer,boolean)";
  expect(
    (
      await db.query(
        "select to_regprocedure('public.update_employee(uuid,text,text,boolean,uuid[])') old_fn,has_function_privilege('authenticated',$1,'execute') api,has_function_privilege('anon',$1,'execute') anon,has_function_privilege('service_role',$1,'execute') service",
        [rpc],
      )
    ).rows,
  ).toEqual([{ old_fn: null, api: true, anon: false, service: false }]);
});
it("desativação preserva 356 vínculos, rejeita revisão obsoleta e não reativa implicitamente", async () => {
  await db.exec(
    "reset role;insert into products(name) select 'Catálogo '||n from generate_series(1,355) n;set role authenticated",
  );
  const ids = [
    product,
    ...(
      await db.query<{ id: string }>(
        "select id from products where name like 'Catálogo %'",
      )
    ).rows.map((row) => row.id),
  ];
  expect(ids).toHaveLength(356);
  const update = (
    revision: number | null,
    active: boolean,
    confirm: boolean,
    items = ids,
  ) =>
    db.query("select update_employee($1,'Equipe teste','',$2,$3,$4,$5)", [
      employee,
      active,
      items,
      revision,
      confirm,
    ]);
  await update(0, true, false);
  await update(1, false, false);
  for (const rev of [null, 0, 1])
    await expect(update(rev, true, true, [product])).rejects.toMatchObject({
      code: "PT409",
    });
  await expect(update(2, true, false)).rejects.toThrow("reativação");
  await expect(update(2, false, false, [product, product])).rejects.toThrow(
    "produtos",
  );
  expect(
    (
      await db.query(
        "select active,revision,(select count(*)::int from employee_products where employee_id=$1) n from employees where id=$1",
        [employee],
      )
    ).rows,
  ).toEqual([{ active: false, revision: 2, n: 356 }]);
  await update(2, true, true);
  expect(
    (
      await db.query("select active,revision from employees where id=$1", [
        employee,
      ])
    ).rows,
  ).toEqual([{ active: true, revision: 3 }]);
});
it.each([
  "a@b",
  "x@host.c",
  "a..b@example.com",
  "a@-example.com",
  "teste@exemplo.12",
  "nome+teste@sub.example.com",
  "o'neil@example.com",
  "",
  "  teste@example.com  ",
])(
  "mesma validação no formulário, cadastro e edição para %s",
  async (email) => {
    const valid = leadSchema.shape.email.safeParse(email).success;
    const key = randomUUID();
    const create = () =>
      db.query<{ id: string }>(
        "select create_lead_once($1,'Teste','11900000000',$2,'','',$3,'') id",
        [key, email, product],
      );
    const base = (
      await db.query<{ id: string }>(
        "select create_lead('Registro','11900000000','','','',$1,'') id",
        [product],
      )
    ).rows[0].id;
    const edit = () =>
      db.query(
        "select edit_lead($1,0,'Alterado','11900000000',$2,'','',$3,'')",
        [base, email, product],
      );
    if (valid) {
      const first = await create();
      expect((await create()).rows).toEqual(first.rows);
      await edit();
    } else {
      await expect(create()).rejects.toThrow("e-mail");
      await expect(edit()).rejects.toThrow("e-mail");
      expect(
        (await db.query("select revision,email from leads where id=$1", [base]))
          .rows,
      ).toEqual([{ revision: 0, email: null }]);
    }
  },
);
