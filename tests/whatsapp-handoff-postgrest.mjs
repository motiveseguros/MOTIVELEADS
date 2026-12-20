// LOCAL PostgreSQL + real PostgREST HTTP, JWTs signed solely for isolated fixtures.
// Does not authenticate to Supabase Auth, load .env.local or access a remote project.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID, createHmac } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "node:net";
import { verifyOutboundConflicts } from "./support/outbound-http-conflicts.mjs";
import {
  createHarness,
  localOutboundUrl,
} from "./support/outbound-postgres.mjs";

let h, child;
const results = [];
async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  await new Promise((resolve) => server.close(resolve));
  return address.port;
}
try {
  const raw = localOutboundUrl(process.env.OUTBOUND_TEST_DATABASE_URL);
  assert.ok(
    process.env.POSTGREST_TEST_BINARY,
    "Configure POSTGREST_TEST_BINARY com binário oficial local",
  );
  h = await createHarness();
  const { db, admin, ingest, event } = h;
  // auth.uid equivalent for local PostgREST JWT claims, not production Auth.
  await db.query(
    "create or replace function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$",
  );
  const agent = randomUUID(),
    product = (await db.query("select id from products limit 1")).rows[0].id;
  await db.query("insert into auth.users values($1)", [agent]);
  await db.query(
    "select public.provision_employee($1,'Agent local','http-agent@example.com','',$2,'AGENT')",
    [agent, [product]],
  );
  await ingest(db, [event()]);
  const cid = (await db.query("select id from conversations")).rows[0].id;
  const password = randomBytes(24).toString("hex"),
    secret = randomBytes(32).toString("hex");
  await db.query(
    "create role handoff_http_authenticator login noinherit password '" +
      password +
      "'",
  );
  await db.query(
    "grant anon,authenticated,service_role to handoff_http_authenticator",
  );
  const uri = new URL(raw);
  uri.username = "handoff_http_authenticator";
  uri.password = password;
  const port = await freePort(),
    origin = "http://127.0.0.1:" + port;
  // Nontransactional sequence proves exactly one SQL entry per HTTP request,
  // including rejected requests whose transaction is rolled back.
  await db.query("create sequence public.handoff_http_entries");
  const definitions = (
    await db.query(
      "select pg_get_functiondef(p.oid) def from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like '%whatsapp%' and p.prosrc like '%errcode=''PT409''%'",
    )
  ).rows;
  assert.equal(definitions.length, 6);
  for (const { def } of definitions) {
    assert.ok(def.includes("begin\n"));
    await db.query(
      def.replace(
        "begin\n",
        "begin\n perform nextval('public.handoff_http_entries');\n",
      ),
    );
  }
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.startsWith("PGRST_")),
  );
  child = spawn(process.env.POSTGREST_TEST_BINARY, [], {
    windowsHide: true,
    stdio: "ignore",
    env: {
      ...env,
      PGRST_DB_URI: uri.toString(),
      PGRST_DB_SCHEMAS: "public",
      PGRST_DB_ANON_ROLE: "anon",
      PGRST_JWT_SECRET: secret,
      PGRST_SERVER_HOST: "127.0.0.1",
      PGRST_SERVER_PORT: String(port),
      PGRST_DB_POOL: "2",
      PGRST_LOG_LEVEL: "crit",
    },
  });
  let spawnError = false;
  child.on("error", () => {
    spawnError = true;
  });
  let ready = false;
  for (let i = 0; i < 100; i++) {
    assert.equal(spawnError, false);
    assert.equal(child.exitCode, null);
    try {
      const r = await fetch(origin, { signal: AbortSignal.timeout(500) });
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {
      /* startup only, never retry a business RPC */
    }
    await delay(100);
  }
  assert.ok(ready, "PostgREST local não iniciou");
  function jwt(role, sub) {
    const head = Buffer.from(
      JSON.stringify({ alg: "HS256", typ: "JWT" }),
    ).toString("base64url");
    const payload = Buffer.from(
      JSON.stringify({
        role,
        ...(sub ? { sub } : {}),
        exp: Math.floor(Date.now() / 1000) + 300,
      }),
    ).toString("base64url");
    return (
      head +
      "." +
      payload +
      "." +
      createHmac("sha256", secret)
        .update(head + "." + payload)
        .digest("base64url")
    );
  }
  const adminJwt = jwt("authenticated", admin),
    agentJwt = jwt("authenticated", agent);
  const count = async () => {
    const r = (
      await db.query("select last_value,is_called from handoff_http_entries")
    ).rows[0];
    return r.is_called ? Number(r.last_value) : 0;
  };
  const snapshot = async () => {
    const tables = (
      await db.query(
        "select tablename from pg_tables where schemaname='public' order by tablename",
      )
    ).rows;
    const rows = [];
    for (const t of tables)
      rows.push(
        (
          await db.query(
            'select * from public."' + t.tablename + '" order by 1',
          )
        ).rows,
      );
    return rows;
  };
  async function rpc(name, args, token = adminJwt) {
    const before = await count(),
      started = Date.now();
    const response = await fetch(origin + "/rpc/" + name, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(3000),
    });
    const body = await response.json();
    assert.ok(Date.now() - started < 3000);
    const calls = (await count()) - before;
    return { status: response.status, body, calls };
  }
  const request = (mode, rev, token = adminJwt) =>
    rpc(
      "set_whatsapp_conversation_automation",
      { p_conversation_id: cid, p_mode: mode, p_expected_revision: rev },
      token,
    );
  const paused = await request("HUMAN", 0);
  assert.equal(paused.status, 200);
  assert.equal(paused.calls, 1);
  assert.equal(paused.body.revision, 1);
  results.push({ case: "pause-http", status: 200, sqlEntries: 1 });
  let before = await snapshot();
  const repeat = await request("HUMAN", 0);
  assert.equal(repeat.status, 200);
  assert.equal(repeat.calls, 1);
  assert.deepEqual(await snapshot(), before);
  results.push({ case: "idempotent-http", status: 200, sqlEntries: 1 });
  const resumed = await request("AUTOMATION", 1);
  assert.equal(resumed.status, 200);
  assert.equal(resumed.calls, 1);
  assert.equal(resumed.body.revision, 2);
  before = await snapshot();
  const conflict = await request("HUMAN", 0);
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.code, "PT409");
  assert.equal(conflict.calls, 1);
  assert.deepEqual(await snapshot(), before);
  const calls = await count();
  await delay(300);
  assert.equal(await count(), calls);
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from pg_stat_activity where usename='handoff_http_authenticator' and state<>'idle'",
      )
    ).rows[0].n,
    0,
  );
  results.push({
    case: "stale-http-409-no-retry-no-active-backend-no-mutation",
    status: 409,
    code: "PT409",
    sqlEntries: 1,
  });
  const agentResult = await request("HUMAN", 0, agentJwt);
  assert.equal(agentResult.status, 403);
  assert.equal(agentResult.body.code, "42501");
  assert.equal(agentResult.calls, 1);
  assert.deepEqual(await snapshot(), before);
  results.push({
    case: "agent-denied-before-revision",
    status: 403,
    code: "42501",
  });
  for (const token of [null, jwt("service_role")]) {
    const res = await request("HUMAN", 0, token);
    assert.ok([401, 403].includes(res.status));
    assert.equal(res.body.code, "42501");
    assert.equal(res.calls, 0);
  }
  results.push({ case: "anon-service-role-no-execute", sqlEntries: 0 });
  for (const table of [
    "whatsapp_conversation_automation",
    "whatsapp_automation_events",
  ]) {
    const res = await fetch(origin + "/" + table + "?select=conversation_id", {
      headers: { Authorization: "Bearer " + agentJwt },
      signal: AbortSignal.timeout(3000),
    });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), []);
  }
  results.push({ case: "agent-technical-rls", visibleRows: 0 });
  const invalid = await request("INVALID", 2);
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.code, "22023");
  assert.equal(invalid.calls, 1);
  assert.deepEqual(await snapshot(), before);
  results.push({ case: "invalid-input-preserved", status: 400, code: "22023" });
  assert.equal((await h.counts()).outbound, 0);
  assert.equal((await h.counts()).jobs, 0);
  await verifyOutboundConflicts({
    h,
    rpc,
    snapshot,
    count,
    adminJwt,
    agentJwt,
    serviceJwt: jwt("service_role"),
    results,
  });
  const version = await (
    await fetch(origin, { signal: AbortSignal.timeout(3000) })
  ).json();
  console.log(
    JSON.stringify(
      {
        mode: "local-postgrest-http-synthetic-jwt",
        postgrest: version.info.version,
        results,
        remoteCalls: 0,
        providerCalls: 0,
      },
      null,
      2,
    ),
  );
} catch (e) {
  console.error(
    JSON.stringify({
      error: "Teste LOCAL PostgreSQL/PostgREST falhou",
      code: typeof e.code === "string" ? e.code : null,
      completed: results.length,
    }),
  );
  process.exitCode = 1;
} finally {
  if (child && child.exitCode === null) {
    child.kill();
    await Promise.race([
      new Promise((r) => child.once("exit", r)),
      delay(3000),
    ]);
  }
  if (h) await h.close();
}
