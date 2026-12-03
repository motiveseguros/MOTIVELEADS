// Isolated LOCAL PostgreSQL only. Never loads .env.local or calls a provider.
import assert from "node:assert/strict";
import { createHarness } from "./support/outbound-postgres.mjs";
let h;
const results = [];
try {
  h = await createHarness();
  const {
    db,
    a,
    b,
    reset,
    mode,
    ingest,
    event,
    claim,
    begin,
    role,
    admin,
    waitLock,
    counts,
  } = h;
  const pidB = (await b.query("select pg_backend_pid() pid")).rows[0].pid;
  const states = async () =>
    (
      await db.query(
        "select * from whatsapp_outbound_jobs order by draft_sequence",
      )
    ).rows;
  async function setup() {
    await reset();
    await mode(db);
    await ingest(db, [event()]);
    return (await states())[0].conversation_id;
  }
  async function change(conn, cid, value = "HUMAN", rev = 0) {
    return (
      await role(
        conn,
        "authenticated",
        "select * from public.set_whatsapp_conversation_automation($1,$2,$3)",
        [cid, value, rev],
        admin,
      )
    ).rows[0];
  }
  async function race(first, second) {
    await a.query("begin");
    await first();
    await b.query("begin");
    const pending = second().then(
      (value) => ({ value }),
      (error) => ({ code: error.code }),
    );
    await waitLock(pidB);
    await a.query("commit");
    const result = await pending;
    await b.query(result.code ? "rollback" : "commit");
    return result;
  }
  async function record(name) {
    assert.equal((await counts()).outbound, 0);
    results.push({ case: name, ...(await counts()) });
  }
  for (const first of ["pause", "begin"]) {
    const cid = await setup(),
      j = await claim(db);
    const result = await race(
      () => (first === "pause" ? change(a, cid) : begin(a, j)),
      () => (first === "pause" ? begin(b, j) : change(b, cid)),
    );
    const current = (await states())[0];
    if (first === "pause") {
      assert.equal(result.code, "40001");
      assert.equal(current.status, "CANCELLED");
      assert.equal(current.claim_token, null);
      assert.equal(current.dispatch_started_at, null);
    } else {
      assert.equal(result.code, undefined);
      assert.equal(current.status, "PROCESSING");
      assert.ok(current.dispatch_started_at);
      await assert.rejects(
        change(db, cid, "AUTOMATION", 1),
        (e) => e.code === "22023",
      );
    }
    await record(first + "-wins-pause-begin");
  }
  for (const first of ["pause", "inbound"]) {
    const cid = await setup();
    const result = await race(
      () =>
        first === "pause" ? change(a, cid) : ingest(a, [event("Ana Teste")]),
      () =>
        first === "pause" ? ingest(b, [event("Ana Teste")]) : change(b, cid),
    );
    assert.equal(result.code, undefined);
    const s = (await db.query("select * from whatsapp_intake_sessions"))
      .rows[0];
    assert.equal(s.current_step, first === "pause" ? "NAME" : "PRODUCT");
    assert.ok((await states()).every((j) => j.status === "CANCELLED"));
    assert.equal((await counts()).inbound, 2);
    await record(first + "-wins-pause-inbound");
  }
  for (const first of ["pause", "completion"]) {
    const cid = await setup();
    for (const text of [
      "Ana Teste",
      "Consórcio",
      "Vitória/ES",
      "teste@example.com",
    ])
      await ingest(db, [event(text)]);
    const result = await race(
      () => (first === "pause" ? change(a, cid) : ingest(a, [event("não")])),
      () => (first === "pause" ? ingest(b, [event("não")]) : change(b, cid)),
    );
    assert.equal(result.code, undefined);
    assert.equal(
      (await db.query("select count(*)::int n from leads")).rows[0].n,
      first === "pause" ? 0 : 1,
    );
    assert.ok((await states()).every((j) => j.status === "CANCELLED"));
    await record(first + "-wins-pause-completion");
  }
  {
    const cid = await setup();
    const result = await race(
      () => change(a, cid),
      () => change(b, cid),
    );
    assert.equal(result.code, undefined);
    assert.equal(result.value.revision, 1);
    assert.equal(
      (await db.query("select count(*)::int n from whatsapp_automation_events"))
        .rows[0].n,
      1,
    );
    await change(db, cid, "AUTOMATION", 1);
    await assert.rejects(
      change(db, cid, "HUMAN", 0),
      (e) => e.code === "40001",
    );
    await record("simultaneous-admin-idempotence-and-stale-tab");
  }
  {
    const cid = await setup();
    await change(db, cid);
    const result = await race(
      () => change(a, cid, "AUTOMATION", 1),
      () => ingest(b, [event("Nome não consumido")]),
    );
    assert.equal(result.code, undefined);
    assert.equal(
      (await db.query("select name from whatsapp_intake_sessions")).rows[0]
        .name,
      null,
    );
    const js = await states();
    assert.equal(js[0].status, "CANCELLED");
    assert.equal(js[1].status, "QUEUED");
    await record("resume-before-inbound-reasks-current-step");
  }
  {
    const cid = await setup();
    await change(db, cid);
    const result = await race(
      () => ingest(a, [event("Nome durante pausa")]),
      () => change(b, cid, "AUTOMATION", 1),
    );
    assert.equal(result.code, undefined);
    assert.equal(
      (
        await db.query(
          "select resume_pending from whatsapp_conversation_automation",
        )
      ).rows[0].resume_pending,
      true,
    );
    assert.equal((await counts()).drafts, 1);
    assert.equal(await claim(db), null);
    await record("inbound-before-resume-never-replayed");
  }
  {
    const cid = await setup();
    await a.query("begin");
    await change(a, cid);
    assert.equal(await claim(b), null); // SKIP LOCKED conversation, no wait or dispatch.
    await a.query("commit");
    assert.equal(await claim(db), null);
    await record("pause-lock-skipped-by-claim");
  }
  {
    const cid = await setup();
    let claimed;
    const result = await race(
      async () => {
        claimed = await claim(a);
      },
      () => change(b, cid),
    );
    assert.equal(result.code, undefined);
    await assert.rejects(begin(db, claimed), (e) => e.code === "40001");
    await record("claim-before-pause-revokes-token");
  }
  {
    const cid = await setup();
    await ingest(db, [event("Oi", "15550000002")]);
    await a.query("begin");
    await change(a, cid);
    const j = await claim(b);
    assert.ok(j);
    assert.notEqual(
      (await states()).find((v) => v.id === j.id).conversation_id,
      cid,
    );
    assert.ok(await begin(b, j)); // independent conversation progresses while A holds its lock.
    await a.query("commit");
    await record("other-conversation-progresses-during-pause");
  }
  {
    const cid = await setup();
    await change(db, cid);
    await a.query("begin");
    await change(a, cid, "AUTOMATION", 1);
    await a.query("rollback");
    assert.equal(
      (await db.query("select mode from whatsapp_conversation_automation"))
        .rows[0].mode,
      "HUMAN",
    );
    await ingest(b, [event("não")]);
    assert.equal((await counts()).drafts, 1);
    await record("resume-rollback-remains-paused");
  }
  console.log(
    JSON.stringify(
      {
        postgres: (await db.query("show server_version")).rows[0]
          .server_version,
        mode: "local-human-handoff-concurrency",
        results,
      },
      null,
      2,
    ),
  );
} catch (e) {
  console.error(
    JSON.stringify({
      error: "Verificação LOCAL de handoff falhou",
      code: e.code ?? null,
      caseCount: results.length,
      detail: e instanceof assert.AssertionError ? e.message : undefined,
    }),
  );
  process.exitCode = 1;
} finally {
  if (h) await h.close();
}
