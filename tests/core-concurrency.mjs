import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { Client } from "pg";

const url = new URL(process.env.CORE_TEST_DATABASE_URL || "about:blank");
if (
  url.protocol !== "postgresql:" ||
  url.hostname !== "127.0.0.1" ||
  !url.port ||
  url.search ||
  url.hash ||
  !/^\/motive_core_test_[a-z0-9_]+$/.test(url.pathname)
)
  throw Error(
    "Use um banco CORE descartável vazio em 127.0.0.1 com porta explícita.",
  );
const options = {
  host: "127.0.0.1",
  port: Number(url.port),
  database: url.pathname.slice(1),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  ssl: false,
  statement_timeout: 8000,
};
const a = new Client(options),
  b = new Client(options);
async function actor(db, id) {
  await db.query("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
}
const one = async (db, sql, args = []) => (await db.query(sql, args)).rows[0];
try {
  await a.connect();
  await b.connect();
  assert.equal(
    (
      await one(
        a,
        "select count(*) n from pg_class where relnamespace='public'::regnamespace",
      )
    ).n,
    "0",
  );
  await a.query(
    "create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;",
  );
  for (const f of (await readdir("supabase/migrations")).sort())
    await a.query(await readFile("supabase/migrations/" + f, "utf8"));
  const product = (
    await one(a, "select id from public.products where active limit 1")
  ).id;
  const users = [randomUUID(), randomUUID(), randomUUID()],
    employees = [];
  for (const [i, user] of users.entries()) {
    await a.query("insert into auth.users values($1)", [user]);
    employees.push(
      (
        await one(
          a,
          "select public.provision_employee($1,'Equipe teste',$2,'',$3,$4) id",
          [user, user + "@example.com", [product], i === 0 ? "ADMIN" : "AGENT"],
        )
      ).id,
    );
  }
  await actor(a, users[0]);
  await actor(b, users[0]);
  const create = (db, key) =>
    one(
      db,
      "select public.create_lead_once($1,'Teste CORE','+55 (11) 90000-0000','','','',$2,'') id",
      [key, product],
    );
  const key = randomUUID();
  await a.query("begin");
  const first = await create(a, key);
  const pending = create(b, key);
  async function finishAfterBlocking(pending, rollback = false) {
    try {
      const deadline = Date.now() + 3000;
      while (
        !(
          await one(
            a,
            "select pg_backend_pid()=any(pg_blocking_pids($1)) waiting",
            [b.processID],
          )
        ).waiting
      ) {
        assert.ok(Date.now() < deadline, "Sem sobreposição comprovada");
        await wait(10);
      }
      await a.query(rollback ? "rollback" : "commit");
    } catch (error) {
      await a.query("rollback");
      await pending.catch(() => {});
      throw error;
    }
  }
  const commitAfterBlocking = (pending) => finishAfterBlocking(pending);
  await commitAfterBlocking(pending);
  assert.deepEqual(await pending, first);
  assert.deepEqual(await create(b, key), first);
  assert.deepEqual(
    await one(
      a,
      "select (select count(*)::int from public.leads) leads, count(*)::int events from public.lead_events where action='CREATED'",
    ),
    { leads: 1, events: 1 },
  );
  const second = await create(b, randomUUID());
  assert.notEqual(first.id, second.id);
  const edit = (db, name) =>
    one(
      db,
      "select public.edit_lead($1,0,$2,'11900000000','','','',$3,'') changed",
      [first.id, name, product],
    );
  await a.query("begin");
  assert.deepEqual(await edit(a, "Ficha corrigida"), { changed: true });
  const stale = edit(b, "Ficha antiga");
  const rejected = assert.rejects(stale, { code: "PT409" });
  await commitAfterBlocking(stale);
  await rejected;
  assert.deepEqual(
    await one(
      a,
      "select name,revision,(select count(*)::int from public.lead_events where lead_id=$1 and action='EDITED') edits from public.leads where id=$1",
      [first.id],
    ),
    { name: "Ficha corrigida", revision: 1, edits: 1 },
  );
  for (const [lead, end] of [
    [first, "CLOSED_WON"],
    [second, "CLOSED_LOST"],
  ]) {
    await a.query("select public.assign_lead($1,$2,null)", [
      lead.id,
      employees[1],
    ]);
    await actor(b, users[1]);
    await b.query(
      "select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')",
      [lead.id],
    );
    const schedule =
      "select public.record_lead_activity($1,$2,'SCHEDULE','Retorno de teste',to_char((now() at time zone 'America/Sao_Paulo')+interval '1 day','YYYY-MM-DD\"T\"HH24:MI'),null,null)";
    const close = "select public.transition_lead($1,$2,'IN_PROGRESS')";
    if (lead === first) {
      await a.query("begin");
      await a.query(schedule, [lead.id, randomUUID()]);
      const closing = b.query(close, [lead.id, end]);
      const blocked = assert.rejects(closing, /retorno pendente/);
      await commitAfterBlocking(closing);
      await blocked;
    }
    await a.query("select public.assign_lead($1,$2,$3)", [
      lead.id,
      employees[2],
      employees[1],
    ]);
    assert.equal(
      await one(b, "select id from public.leads where id=$1", [lead.id]),
      undefined,
    );
    const visible = () =>
      one(b, "select id from public.followup_agenda where lead_id=$1", [
        lead.id,
      ]);
    assert.equal(await visible(), undefined);
    await actor(b, users[2]);
    if (lead === first) {
      const item = await visible();
      assert.ok(item);
      await b.query(
        "select public.record_lead_activity($1,$2,'COMPLETE','Concluído',null,$3,0)",
        [lead.id, randomUUID(), item.id],
      );
    }
    await b.query(
      "select public.transition_lead($1,'IN_PROGRESS','ASSIGNED')",
      [lead.id],
    );
    if (lead === second) {
      await a.query("begin");
      await a.query(close, [lead.id, end]);
      const scheduling = b.query(schedule, [lead.id, randomUUID()]);
      const blocked = assert.rejects(scheduling, /encerrado/);
      await commitAfterBlocking(scheduling);
      await blocked;
    } else await b.query(close, [lead.id, end]);
    assert.equal(await visible(), undefined);
    assert.equal(
      (await one(a, "select status from public.leads where id=$1", [lead.id]))
        .status,
      end,
    );
    assert.equal(
      (
        await one(
          a,
          "select count(*)::int n from public.lead_events where lead_id=$1",
          [lead.id],
        )
      ).n,
      lead.id === first.id ? 9 : 6,
    );
  }
  await actor(b, users[0]);
  const register = (db, phone) =>
    one(
      db,
      "select public.save_client($1,null,null,'Cadastro TCP',$2,'','','',false) id",
      [randomUUID(), phone],
    );
  await a.query("begin");
  const client = await register(a, "(11) 90000-0001");
  const collision = register(b, "11900000001");
  const needsReview = assert.rejects(collision, /compartilhado/);
  await commitAfterBlocking(collision);
  await needsReview;
  const alternative = await register(b, "11900000002");
  const before = await one(
    a,
    "select revision,updated_at,status from public.leads where id=$1",
    [first.id],
  );
  const link = (db, c) =>
    db.query("select public.set_lead_client($1,$2,$3,0,true)", [
      first.id,
      before.revision,
      c.id,
    ]);
  await a.query("begin");
  await link(a, client);
  const competing = link(b, alternative);
  const staleLink = assert.rejects(competing, { code: "PT409" });
  await commitAfterBlocking(competing);
  await staleLink;
  assert.deepEqual(
    await one(
      a,
      "select revision,updated_at,status,client_id from public.leads where id=$1",
      [first.id],
    ),
    { ...before, revision: before.revision + 1, client_id: client.id },
  );
  assert.equal(
    (
      await one(
        a,
        "select count(*)::int n from public.lead_events where action='CLIENT_LINKED'",
      )
    ).n,
    1,
  );
  const report =
    "select public.commercial_report(current_date-1,current_date+1,null,$1) as rows";
  const summary = (await one(a, report, [product])).rows;
  assert.equal(summary.length, 1);
  assert.deepEqual(summary[0], {
    employee_id: employees[2],
    employee_name: "Equipe teste",
    product_id: product,
    product_name: (
      await one(a, "select name from public.products where id=$1", [product])
    ).name,
    unassigned: 0,
    assigned: 0,
    in_progress: 0,
    overdue: 0,
    won: 1,
    lost: 1,
    interactions: 0,
    completed: 1,
  });
  await actor(b, users[1]);
  assert.deepEqual((await one(b, report, [product])).rows, []);
  await actor(b, users[2]);
  assert.deepEqual((await one(b, report, [product])).rows, summary);
  const alerts =
    "select notice_key,read_at from public.commercial_notifications where lead_id=$1";
  const acknowledge = "select public.mark_notification_read($1,$2)";
  const third = await create(a, randomUUID());
  await a.query("select public.assign_lead($1,$2,null)", [
    third.id,
    employees[2],
  ]);
  const notice = await one(b, alerts, [third.id]);
  assert.equal(notice.read_at, null);
  await actor(a, users[2]);
  await a.query("begin");
  await a.query(acknowledge, [third.id, notice.notice_key]);
  const concurrentRead = b.query(acknowledge, [third.id, notice.notice_key]);
  await commitAfterBlocking(concurrentRead);
  await concurrentRead;
  assert.ok((await one(b, alerts, [third.id])).read_at);
  await actor(a, users[0]);
  await a.query("begin");
  await a.query("select public.assign_lead($1,$2,$3)", [
    third.id,
    employees[1],
    employees[2],
  ]);
  const formerRead = b.query(acknowledge, [third.id, notice.notice_key]);
  const denied = assert.rejects(formerRead, { code: "PT409" });
  await commitAfterBlocking(formerRead);
  await denied;
  assert.equal(await one(b, alerts, [third.id]), undefined);
  await actor(b, users[1]);
  const transferred = await one(b, alerts, [third.id]);
  assert.notEqual(transferred.notice_key, notice.notice_key);
  assert.equal(transferred.read_at, null);
  // Two independent ADMIN sessions. Keep the operations concurrent inside PostgreSQL.
  await a.query("reset role");
  const admin2 = randomUUID();
  await a.query("insert into auth.users values($1)", [admin2]);
  const secondAdmin = (
    await one(
      a,
      "select provision_employee($1,'Admin concorrente',$2,'',$3,'ADMIN') id",
      [admin2, admin2 + "@example.com", [product]],
    )
  ).id;
  const admins = [
    { user: users[0], id: employees[0], name: "Equipe teste", revision: 0 },
    { user: admin2, id: secondAdmin, name: "Admin concorrente", revision: 0 },
  ];
  const updateAccess = (db, target, active) =>
    db.query("select update_employee($1,$2,'',$3,$4,$5,$6)", [
      target.id,
      target.name,
      active,
      [product],
      target.revision,
      active,
    ]);
  // Both callers have already passed the initial role check when B blocks.
  // Exercise each winner and release the waiting call by rolling back A.
  for (const [index, rollback] of [
    [0, false],
    [1, false],
    [0, true],
  ]) {
    const firstAdmin = admins[index],
      otherAdmin = admins[1 - index];
    await actor(a, firstAdmin.user);
    await actor(b, otherAdmin.user);
    await a.query("begin");
    await updateAccess(a, otherAdmin, false);
    const competingRevocation = updateAccess(b, firstAdmin, false);
    const outcome = rollback
      ? competingRevocation
      : assert.rejects(competingRevocation, { code: "42501" });
    await finishAfterBlocking(competingRevocation, rollback);
    await outcome;
    const [survivor, disabled, winner, loser] = rollback
      ? [otherAdmin, firstAdmin, b, a]
      : [firstAdmin, otherAdmin, a, b];
    disabled.revision++;
    assert.deepEqual(
      await one(
        winner,
        "select count(*)::int n from employees e join profiles p on e.profile_id=p.id where e.active and p.role='ADMIN'",
      ),
      { n: 1 },
    );
    assert.deepEqual(
      await one(winner, "select active,revision from employees where id=$1", [
        survivor.id,
      ]),
      { active: true, revision: survivor.revision },
    );
    assert.deepEqual(
      await one(winner, "select active,revision from employees where id=$1", [
        disabled.id,
      ]),
      { active: false, revision: disabled.revision },
    );
    assert.equal(
      (await one(loser, "select app_private.current_role() as role")).role,
      null,
    );
    await updateAccess(winner, disabled, true);
    disabled.revision++;
  }
  console.log(
    "P1 PASS · ADMIN cruzados nas duas ordens, 42501 após espera, rollback, um ADMIN ativo e reativação explícita.",
  );
  await actor(a, users[0]);
  await actor(b, admin2);
  const editEmployee = (db, revision, active, confirm = false) =>
    db.query("select update_employee($1,'Equipe teste','',$2,$3,$4,$5)", [
      employees[2],
      active,
      [product],
      revision,
      confirm,
    ]);
  for (const [revision, active] of [
    [0, false],
    [2, true],
  ]) {
    await a.query("begin");
    await editEmployee(a, revision, active);
    const outdated = editEmployee(b, revision, !active);
    const conflict = assert.rejects(outdated, { code: "PT409" });
    await commitAfterBlocking(outdated);
    await conflict;
    assert.deepEqual(
      await one(b, "select active,revision from employees where id=$1", [
        employees[2],
      ]),
      { active, revision: revision + 1 },
    );
    if (!active) {
      await actor(b, users[2]);
      for (const table of [
        "leads",
        "lead_events",
        "clients",
        "lead_followups",
        "commercial_notifications",
      ])
        assert.equal((await one(b, "select count(*) n from " + table)).n, "0");
      await actor(b, admin2);
      await assert.rejects(editEmployee(b, 1, true), /reativação/);
      await editEmployee(b, 1, true, true);
    }
  }
  // Separate product so that no existing assignment affects this race.
  const item = (
    await one(a, "select save_product(null,'Produto concorrente',true) id")
  ).id;
  await a.query(
    "select update_employee($1,'Equipe teste','',true,$2,3,false)",
    [employees[2], [product, item]],
  );
  const candidate = (
    await one(
      a,
      "select create_lead('Teste catálogo','11900000000','','','',$1,'') id",
      [item],
    )
  ).id;
  const assignCandidate = (db) =>
    db.query("select assign_lead($1,$2,null)", [candidate, employees[2]]);
  const retire = (db) =>
    db.query("select save_product($1,'Produto concorrente',false)", [item]);
  await a.query("begin");
  await assignCandidate(a);
  const retirement = retire(b);
  const protectedProduct = assert.rejects(retirement, /distribuídos/);
  await commitAfterBlocking(retirement);
  await protectedProduct;
  await a.query("select transition_lead($1,'IN_PROGRESS','ASSIGNED')", [
    candidate,
  ]);
  await assert.rejects(retire(b), /distribuídos/);
  await a.query("select transition_lead($1,'CLOSED_LOST','IN_PROGRESS')", [
    candidate,
  ]);
  const unassigned = (
    await one(
      a,
      "select create_lead('Teste novo','11900000000','','','',$1,'') id",
      [item],
    )
  ).id;
  await a.query("begin");
  await retire(a);
  const distributing = b.query("select assign_lead($1,$2,null)", [
    unassigned,
    employees[2],
  ]);
  const inactive = assert.rejects(distributing, /indisponível/);
  await commitAfterBlocking(distributing);
  await inactive;
  assert.equal(
    (await one(a, "select status from leads where id=$1", [unassigned])).status,
    "NEW",
  );
  console.log(
    "CORE-09 PASS · revisão ADMIN e desativação de produto nas duas ordens, RLS e reativação explícita.",
  );
  await a.query("reset role");
  assert.equal(
    (
      await one(
        a,
        "select count(*)::int n from app_private.notification_reads where lead_id=$1",
        [third.id],
      )
    ).n,
    1,
  );
  assert.deepEqual(
    await one(
      a,
      "select (select count(*)::int from public.messages) messages, (select count(*)::int from public.whatsapp_outbound_jobs) jobs",
    ),
    { messages: 0, jobs: 0 },
  );
  console.log(
    "PASS · criação e edição concorrentes, agenda x fechamento, transferência/RLS, telefone e vínculo concorrentes, relatório conciliado, leitura concorrente sem duplicação, transferência bloqueia leitura antiga, zero mensagens e jobs.",
  );
} finally {
  await Promise.allSettled([a.end(), b.end()]);
}
