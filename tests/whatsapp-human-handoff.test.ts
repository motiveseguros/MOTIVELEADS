import { beforeAll, beforeEach, afterAll, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { inboundEvent } from "./fixtures/whatsapp";
import type { ConversationAutomation } from "../src/domain/whatsapp-automation";
import type { OutboundJob } from "../src/domain/whatsapp-outbound";
import type { IntakeSession } from "../src/domain/whatsapp-intake";
let db: PGlite,
  account: string,
  product: string,
  serial = 0;
const admin = randomUUID(),
  agent = randomUUID();
async function role<T>(
  name: string,
  sql: string,
  args: unknown[] = [],
  user = "",
) {
  await db.exec("set role " + name);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
  try {
    return await db.query<T>(sql, args);
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub','',false)");
  }
}
function event(text = "Oi", extra = {}) {
  return inboundEvent({
    text_body: text,
    external_message_id: "handoff.local." + ++serial,
    provider_timestamp: String(Math.floor(Date.now() / 1000) - 10),
    ...extra,
  });
}
async function ingest(e = event()) {
  return role(
    "service_role",
    "select public.ingest_whatsapp_events($1::jsonb)",
    [JSON.stringify([e])],
  );
}
async function jobs() {
  return (
    await db.query<OutboundJob>(
      "select * from whatsapp_outbound_jobs order by draft_sequence",
    )
  ).rows;
}
async function conversation() {
  return (
    await db.query<{ id: string }>(
      "select id from conversations order by created_at limit 1",
    )
  ).rows[0].id;
}
async function change(
  mode = "HUMAN",
  revision = 0,
  actor = admin,
  id?: string,
) {
  return (
    await role<ConversationAutomation>(
      "authenticated",
      "select * from public.set_whatsapp_conversation_automation($1,$2,$3)",
      [id ?? (await conversation()), mode, revision],
      actor,
    )
  ).rows[0];
}
async function claim() {
  return (
    await role<{ result: OutboundJob | null }>(
      "service_role",
      "select public.claim_whatsapp_outbound_job($1) result",
      [account],
    )
  ).rows[0].result;
}
async function begin(j: OutboundJob) {
  return role(
    "service_role",
    "select public.begin_whatsapp_outbound_dispatch($1,$2)",
    [j.id, j.claim_token],
  );
}
async function count(table: string) {
  return (await db.query<{ n: number }>("select count(*)::int n from " + table))
    .rows[0].n;
}
async function session() {
  return (
    await db.query<IntakeSession>("select * from whatsapp_intake_sessions")
  ).rows[0];
}
async function snapshot() {
  const data: Record<string, unknown[]> = {};
  for (const table of [
    "contacts",
    "conversations",
    "messages",
    "webhook_events",
    "leads",
    "lead_events",
    "whatsapp_intake_sessions",
    "whatsapp_intake_turns",
    "whatsapp_outbound_drafts",
    "whatsapp_outbound_jobs",
    "whatsapp_outbound_events",
    "whatsapp_conversation_automation",
    "whatsapp_automation_events",
  ])
    data[table] = (
      await db.query("select * from " + table + " order by 1")
    ).rows;
  return data;
}
async function convert() {
  return role(
    "authenticated",
    "select public.convert_conversation_to_lead($1,'Teste','15550000001','','','',$2,'')",
    [await conversation(), product],
    admin,
  );
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    "create role anon;create role authenticated;create role service_role;grant usage on schema public to anon,authenticated,service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;",
  );
  for (const f of (await readdir("supabase/migrations")).sort())
    await db.exec(await readFile("supabase/migrations/" + f, "utf8"));
  account = (
    await db.query<{ id: string }>(
      "insert into whatsapp_accounts(name,waba_id,phone_number_id,display_phone_number,active) values('Fixture local','10001','20001','15550000000',true) returning id",
    )
  ).rows[0].id;
  product = (await db.query<{ id: string }>("select id from products limit 1"))
    .rows[0].id;
  for (const [id, r] of [
    [admin, "ADMIN"],
    [agent, "AGENT"],
  ]) {
    await db.query("insert into auth.users values($1)", [id]);
    await db.query(
      "select public.provision_employee($1,'Fixture local',$2,'',$3,$4)",
      [id, id + "@example.com", [product], r],
    );
  }
});
beforeEach(async () => {
  await db.exec(
    "truncate contacts,conversations,messages,webhook_events,leads,lead_events,whatsapp_outbound_transport_config,whatsapp_outbound_events cascade",
  );
  await role(
    "authenticated",
    "select public.set_whatsapp_outbound_transport($1,'LIVE')",
    [account],
    admin,
  );
});
afterAll(async () => {
  await db.close();
});

it("pause records ADMIN and cancels QUEUED atomically without changing history/contact/intake", async () => {
  await ingest();
  const before = await snapshot();
  expect(await change()).toMatchObject({
    mode: "HUMAN",
    revision: 1,
    changed_by: admin,
    resume_pending: false,
  });
  expect((await jobs())[0]).toMatchObject({
    status: "CANCELLED",
    cancellation_reason: "HUMAN_HANDOFF",
    attempts: 0,
  });
  const after = await snapshot();
  for (const t of [
    "contacts",
    "messages",
    "whatsapp_intake_sessions",
    "whatsapp_outbound_drafts",
    "leads",
  ])
    expect(after[t]).toEqual(before[t]);
  expect(after.whatsapp_automation_events).toHaveLength(1);
  expect(after.whatsapp_automation_events[0]).toMatchObject({
    actor_id: admin,
    action: "PAUSED",
  });
  expect(await claim()).toBeNull();
});
it("claimed token is revoked before begin, attempts preserved", async () => {
  await ingest();
  await claim();
  const old = (await jobs())[0];
  await change();
  expect((await jobs())[0]).toMatchObject({
    status: "CANCELLED",
    claim_token: null,
    attempts: 1,
    dispatch_started_at: null,
  });
  await expect(begin(old)).rejects.toMatchObject({ code: "PT409" });
  expect(await count("messages where direction='OUTBOUND'")).toBe(0);
});
it("HUMAN stores inbound and duplicate but creates no turn/draft/job or lead", async () => {
  await ingest();
  await change();
  const before = await session();
  const e = event("Nome durante pausa");
  await ingest(e);
  await ingest({ ...e, display_name: "Outro nome" });
  for (const text of ["Consórcio", "Vitória/ES", "teste@example.com", "não"])
    await ingest(event(text));
  expect(await session()).toEqual(before);
  for (const t of [
    "whatsapp_intake_turns",
    "whatsapp_outbound_drafts",
    "whatsapp_outbound_jobs",
  ])
    expect(await count(t)).toBe(1);
  expect(await count("messages")).toBe(6);
  expect(await count("leads")).toBe(0);
});
it("resume never replays paused input or old draft; next NEW inbound reasks, following one advances", async () => {
  const greeting = event();
  await ingest(greeting);
  await ingest(event("Ana Teste"));
  await change();
  const paused = event("Consórcio");
  await ingest(paused);
  const state = await change("AUTOMATION", 1);
  expect(state).toMatchObject({ revision: 2, resume_pending: true });
  expect(await claim()).toBeNull();
  await ingest(greeting);
  await ingest(paused);
  expect((await session()).current_step).toBe("PRODUCT");
  expect(await count("whatsapp_outbound_drafts")).toBe(2);
  await ingest(event("Consórcio"));
  expect((await session()).current_step).toBe("PRODUCT");
  const current = (await jobs()).at(-1)!;
  expect(current.draft_sequence).toBeGreaterThan(state.draft_boundary);
  expect(current.status).toBe("QUEUED");
  await ingest(event("Consórcio"));
  expect((await session()).current_step).toBe("LOCATION");
  expect(await count("messages where direction='OUTBOUND'")).toBe(0);
});
it.each([
  ["NAME", []],
  ["PRODUCT", ["Ana Teste"]],
  ["LOCATION", ["Ana Teste", "Consórcio"]],
  ["EMAIL", ["Ana Teste", "Consórcio", "Vitória/ES"]],
  [
    "SUPPLEMENTAL",
    ["Ana Teste", "Consórcio", "Vitória/ES", "teste@example.com"],
  ],
] as const)(
  "pause/resume preserves collected data at %s",
  async (step, answers) => {
    await ingest();
    for (const text of answers) await ingest(event(text));
    const before = await session();
    await change();
    await ingest(event("não"));
    await change("AUTOMATION", 1);
    await ingest(event("qualquer mensagem"));
    expect(await session()).toEqual(before);
    expect((await session()).current_step).toBe(step);
    expect(await count("leads")).toBe(0);
  },
);
it("pause before intake exists persists messages without creating session, resumes with NAME", async () => {
  const ct = (
    await db.query<{ id: string }>(
      "insert into contacts(whatsapp_account_id,wa_id,phone) values($1,'15550000001','+15550000001') returning id",
      [account],
    )
  ).rows[0].id;
  await db.query(
    "insert into conversations(whatsapp_account_id,contact_id) values($1,$2)",
    [account, ct],
  );
  await change();
  await ingest(event("Nome Humano"));
  expect(await count("whatsapp_intake_sessions")).toBe(0);
  await change("AUTOMATION", 1);
  await ingest(event("Nome Não Consumido"));
  expect(await session()).toMatchObject({ current_step: "NAME", name: null });
});
it("idempotent double click creates one event per transition; stale cycle is refused", async () => {
  await ingest();
  const paused = await change();
  expect(await change()).toEqual(paused);
  const resumed = await change("AUTOMATION", 1);
  expect(await change("AUTOMATION", 1)).toEqual(resumed);
  await expect(change("HUMAN", 0)).rejects.toMatchObject({ code: "PT409" });
  await change("HUMAN", 2);
  await expect(change("AUTOMATION", 1)).rejects.toMatchObject({
    code: "PT409",
  });
  expect(await count("whatsapp_automation_events")).toBe(3);
});
it("in-flight dispatch survives pause, blocks resume, and records a synthetic receipt without network", async () => {
  await ingest();
  await claim();
  const old = (await jobs())[0];
  await begin(old);
  await change();
  expect((await jobs())[0]).toMatchObject({
    status: "PROCESSING",
    claim_token: old.claim_token,
  });
  await expect(change("AUTOMATION", 1)).rejects.toMatchObject({
    code: "22023",
  });
  await role(
    "service_role",
    "select public.accept_meta_whatsapp_outbound($1,$2,$3)",
    [old.id, old.claim_token, "wamid.local_handoff_receipt"],
  );
  expect((await jobs())[0]).toMatchObject({ status: "ACCEPTED" });
  expect(await count("messages where direction='OUTBOUND'")).toBe(1);
  await change("AUTOMATION", 1);
  expect(await claim()).toBeNull();
});
it("uncertainty blocks resume; no automatic retry", async () => {
  await ingest();
  await claim();
  const old = (await jobs())[0];
  await begin(old);
  await role(
    "service_role",
    "select public.fail_meta_whatsapp_outbound_job($1,$2,'NETWORK_UNCERTAIN',null,null,null)",
    [old.id, old.claim_token],
  );
  await change();
  await expect(change("AUTOMATION", 1)).rejects.toMatchObject({
    code: "22023",
  });
  expect(await claim()).toBeNull();
});
it("manual conversion remains ADMIN-only while paused; resume refused after link", async () => {
  await ingest();
  await change();
  await convert();
  expect(await count("leads")).toBe(1);
  await expect(change("AUTOMATION", 1)).rejects.toMatchObject({
    code: "22023",
  });
  await ingest(event("Oi novamente"));
  expect(await count("leads")).toBe(1);
});
it("completion ack can be paused, but completed intake cannot resume", async () => {
  for (const text of [
    "Oi",
    "Ana Teste",
    "Consórcio",
    "Vitória/ES",
    "teste@example.com",
    "não",
  ])
    await ingest(event(text));
  await change();
  expect((await jobs()).at(-1)).toMatchObject({
    status: "CANCELLED",
    cancellation_reason: "HUMAN_HANDOFF",
  });
  await expect(change("AUTOMATION", 1)).rejects.toMatchObject({
    code: "22023",
  });
  expect(await count("leads")).toBe(1);
});
it.each(["closed", "cancelled"])("%s refuses resume", async (kind) => {
  await ingest();
  await change();
  await db.exec(
    kind === "closed"
      ? "update conversations set status='CLOSED'"
      : "update whatsapp_intake_sessions set status='CANCELLED'",
  );
  await expect(change("AUTOMATION", 1)).rejects.toMatchObject({
    code: "22023",
  });
});
it.each(["pause", "resume"])(
  "audit failure rolls back all %s effects",
  async (kind) => {
    await ingest();
    await claim();
    if (kind === "resume") await change();
    const before = await snapshot();
    await db.exec(
      "alter table whatsapp_automation_events add constraint force_audit_failure check(false) not valid",
    );
    try {
      await expect(
        change(
          kind === "pause" ? "HUMAN" : "AUTOMATION",
          kind === "pause" ? 0 : 1,
        ),
      ).rejects.toThrow("force_audit_failure");
    } finally {
      await db.exec(
        "alter table whatsapp_automation_events drop constraint force_audit_failure",
      );
    }
    expect(await snapshot()).toEqual(before);
  },
);
it("failure while reasking rolls back inbound, turn, resume flag and job", async () => {
  await ingest();
  await change();
  await change("AUTOMATION", 1);
  const before = await snapshot();
  await db.exec(
    "alter table whatsapp_outbound_events add constraint force_enqueue_failure check(action<>'ENQUEUED') not valid",
  );
  try {
    await expect(ingest(event("Oi"))).rejects.toThrow("force_enqueue_failure");
  } finally {
    await db.exec(
      "alter table whatsapp_outbound_events drop constraint force_enqueue_failure",
    );
  }
  expect(await snapshot()).toEqual(before);
});
it("pause is scoped to one conversation", async () => {
  await ingest();
  await ingest(event("Oi", { wa_id: "15550000002" }));
  await change();
  const c = await claim();
  expect(c).not.toBeNull();
  expect((await jobs()).filter((j) => j.status === "PROCESSING")).toHaveLength(
    1,
  );
});
it.each(["anon", "service_role"])(
  "%s cannot execute administrative RPC",
  async (r) => {
    await ingest();
    await expect(
      role(
        r,
        "select public.set_whatsapp_conversation_automation($1,'HUMAN',0)",
        [await conversation()],
        admin,
      ),
    ).rejects.toMatchObject({ code: "42501" });
  },
);
it("AGENT cannot operate by direct RPC or forged actor, and sees no technical state", async () => {
  await ingest();
  await change();
  await expect(change("AUTOMATION", 1, agent)).rejects.toMatchObject({
    code: "42501",
  });
  await expect(
    role(
      "authenticated",
      "select public.set_whatsapp_conversation_automation($1,'AUTOMATION',1,$2)",
      [await conversation(), admin],
      agent,
    ),
  ).rejects.toMatchObject({ code: "42883" });
  for (const t of [
    "whatsapp_conversation_automation",
    "whatsapp_automation_events",
  ]) {
    expect(
      (await role("authenticated", "select * from public." + t, [], agent))
        .rows,
    ).toEqual([]);
    expect(
      (await role("authenticated", "select * from public." + t, [], admin))
        .rows,
    ).toHaveLength(1);
  }
});
it("inactive ADMIN cannot operate or read control", async () => {
  await ingest();
  await change();
  await db.query("update employees set active=false where profile_id=$1", [
    admin,
  ]);
  try {
    await expect(change("AUTOMATION", 1)).rejects.toMatchObject({
      code: "42501",
    });
    expect(
      (
        await role(
          "authenticated",
          "select * from public.whatsapp_conversation_automation",
          [],
          admin,
        )
      ).rows,
    ).toEqual([]);
  } finally {
    await db.query("update employees set active=true where profile_id=$1", [
      admin,
    ]);
  }
});
it.each(["anon", "authenticated", "service_role"])(
  "%s has no direct technical DML even with ADMIN claims",
  async (r) => {
    await ingest();
    await change();
    for (const t of [
      "whatsapp_conversation_automation",
      "whatsapp_automation_events",
    ])
      for (const sql of [
        "delete from public." + t,
        "update public." + t + " set conversation_id=conversation_id",
        "insert into public." + t + " default values",
      ])
        await expect(role(r, sql, [], admin)).rejects.toMatchObject({
          code: "42501",
        });
  },
);
it("new RPC has safe definer/search_path and minimum grants", async () => {
  const row = (
    await db.query(
      "select prosecdef,proconfig,has_function_privilege('anon',oid,'EXECUTE') a,has_function_privilege('authenticated',oid,'EXECUTE') b,has_function_privilege('service_role',oid,'EXECUTE') c from pg_proc where proname='set_whatsapp_conversation_automation'",
    )
  ).rows[0];
  expect(row).toMatchObject({
    prosecdef: true,
    proconfig: ['search_path=""'],
    a: false,
    b: true,
    c: false,
  });
});

it("assignment and transfer retain conversation access while intake/automation stays ADMIN-only", async () => {
  await ingest();
  await change();
  await convert();
  const lead = (await db.query<{ id: string }>("select id from leads")).rows[0]
    .id;
  const employee = (
    await db.query<{ id: string }>(
      "select id from employees where profile_id=$1",
      [agent],
    )
  ).rows[0].id;
  const adminEmployee = (
    await db.query<{ id: string }>(
      "select id from employees where profile_id=$1",
      [admin],
    )
  ).rows[0].id;
  expect(
    (await role("authenticated", "select * from conversations", [], agent))
      .rows,
  ).toHaveLength(0);
  await role(
    "authenticated",
    "select public.assign_lead($1,$2,null)",
    [lead, employee],
    admin,
  );
  expect(
    (await role("authenticated", "select * from conversations", [], agent))
      .rows,
  ).toHaveLength(1);
  expect(
    (await role("authenticated", "select * from messages", [], agent)).rows,
  ).toHaveLength(1);
  for (const t of [
    "whatsapp_conversation_automation",
    "whatsapp_automation_events",
    "whatsapp_intake_sessions",
    "whatsapp_outbound_drafts",
  ])
    expect(
      (await role("authenticated", "select * from " + t, [], agent)).rows,
    ).toEqual([]);
  await role(
    "authenticated",
    "select public.assign_lead($1,$2,$3)",
    [lead, adminEmployee, employee],
    admin,
  );
  expect(
    (await role("authenticated", "select * from conversations", [], agent))
      .rows,
  ).toHaveLength(0);
  expect(
    (await role("authenticated", "select * from conversations", [], admin))
      .rows,
  ).toHaveLength(1);
});
