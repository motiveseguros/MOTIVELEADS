// LOCAL PostgreSQL TCP only. Test-only triggers stop INSIDE each RPC, after
// child/parent locks and before audit/FK checks. No provider, retries or longer timeouts.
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
    account,
    admin,
    role,
    ingest,
    event,
    mode,
    claim,
    begin,
    recover,
    accept,
    reset,
  } = h;
  const pid = async (c) =>
    (await c.query("select pg_backend_pid() pid")).rows[0].pid;
  const pa = await pid(a),
    pb = await pid(b),
    pc = await pid(db);
  const gate = 160016;
  await db.query(`
    create function public.test_event_barrier() returns trigger language plpgsql as $$
    begin
      if current_setting('test.barrier',true)=new.action then perform pg_advisory_xact_lock(160016); end if;
      return new;
    end $$;
    create trigger test_event_barrier before insert on public.whatsapp_outbound_events
      for each row execute function public.test_event_barrier();
    create trigger test_automation_barrier before insert on public.whatsapp_automation_events
      for each row execute function public.test_event_barrier();
    create function public.test_inbound_barrier() returns trigger language plpgsql as $$
    begin
      if current_setting('test.barrier',true)='INBOUND_EVENT' then perform pg_advisory_xact_lock(160016); end if;
      return new;
    end $$;
    create trigger test_inbound_barrier before insert on public.webhook_events
      for each row execute function public.test_inbound_barrier();
    create function public.test_close_barrier() returns trigger language plpgsql as $$
    begin
      if current_setting('test.barrier',true)='CONVERSATION_UPDATE' then perform pg_advisory_xact_lock(160016); end if;
      return new;
    end $$;
    create trigger test_close_barrier before update of status,lead_id on public.conversations
      for each row execute function public.test_close_barrier();
  `);
  async function blockedBy(target, blocker) {
    const limit = Date.now() + 3000;
    while (Date.now() < limit) {
      const r = (
        await db.query("select pg_blocking_pids($1) blockers", [target])
      ).rows[0];
      if (r.blockers.includes(blocker)) return;
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
    throw new Error("Expected intermediate blocking edge not observed");
  }
  const observe = (p) =>
    p.then(
      (value) => ({ value }),
      (error) => ({ error }),
    );
  function success(result) {
    if (result.error) throw result.error;
    return result.value;
  }
  const jobs = async () =>
    (
      await db.query(
        "select * from whatsapp_outbound_jobs order by draft_sequence",
      )
    ).rows;
  const audit = async (action) =>
    (
      await db.query(
        "select count(*)::int n from whatsapp_outbound_events where action=$1",
        [action],
      )
    ).rows[0].n;
  async function change(conn, cid, value = "HUMAN", revision = 0) {
    return (
      await role(
        conn,
        "authenticated",
        "select * from public.set_whatsapp_conversation_automation($1,$2,$3)",
        [cid, value, revision],
        admin,
      )
    ).rows[0];
  }
  async function setup(stage = "QUEUED") {
    await reset();
    await mode(db);
    await ingest(db, [event()]);
    if (stage !== "QUEUED") await claim(db);
    const job = (await jobs())[0];
    if (stage === "DISPATCHED" || stage === "FAILED") await begin(db, job);
    if (stage === "FAILED") await fail(db, job);
    if (stage === "EXPIRED")
      await db.query(
        "update whatsapp_outbound_jobs set lease_expires_at=clock_timestamp()-interval '1 second' where id=$1",
        [job.id],
      );
    return (await jobs())[0];
  }
  const cancel = (conn, j) =>
    role(
      conn,
      "authenticated",
      "select public.cancel_whatsapp_outbound_job($1)",
      [j.id],
      admin,
    );
  const fail = (conn, j) =>
    role(
      conn,
      "service_role",
      "select public.fail_meta_whatsapp_outbound_job($1,$2,'PERMANENT_REJECTION',400,131030,null)",
      [j.id, j.claim_token],
    );
  const failFake = (conn, j) =>
    role(
      conn,
      "service_role",
      "select public.fail_whatsapp_outbound_job($1,$2,'PERMANENT_REJECTION')",
      [j.id, j.claim_token],
    );
  const acceptMeta = (conn, j) =>
    role(
      conn,
      "service_role",
      "select public.accept_meta_whatsapp_outbound($1,$2,$3)",
      [j.id, j.claim_token, "wamid.LOCAL_LOCK_" + j.id],
    );
  async function convert(conn, cid) {
    const product = (await db.query("select id from products limit 1")).rows[0]
      .id;
    return role(
      conn,
      "authenticated",
      "select public.convert_conversation_to_lead($1,'Teste','15550000001','','','',$2,'')",
      [cid, product],
      admin,
    );
  }
  async function overlap(
    name,
    barrier,
    first,
    second,
    verify,
    { rollback = false, secondError = null } = {},
  ) {
    await db.query("select pg_advisory_lock($1)", [gate]);
    await a.query("select set_config('test.barrier',$1,false)", [barrier]);
    await a.query("begin");
    const one = observe(first());
    let two;
    try {
      await blockedBy(pa, pc); // A is INSIDE RPC, before the audit/FK operation completes.
      await b.query("begin");
      two = observe(second());
      await blockedBy(pb, pa); // B started while A is still parked inside the RPC.
      await db.query("select pg_advisory_unlock($1)", [gate]);
      success(await one);
      await a.query(rollback ? "rollback" : "commit");
      const result = await two;
      if (secondError) {
        assert.equal(result.error?.code, secondError);
        await b.query("rollback");
      } else {
        success(result);
        await b.query("commit");
      }
      await verify();
      results.push({
        case: name,
        intermediateBarrier: barrier,
        blockingEdgesObserved: true,
        passed: true,
      });
    } finally {
      await db.query("select pg_advisory_unlock($1)", [gate]);
      await a.query("rollback");
      await b.query("rollback");
      await a.query("select set_config('test.barrier','',false)");
      await one;
      if (two) await two;
    }
  }
  {
    const j = await setup();
    await overlap(
      "pause audit FK versus inbound",
      "CANCELLED",
      () => change(a, j.conversation_id),
      () => ingest(b, [event("Ana Teste")]),
      async () => {
        assert.equal((await jobs())[0].cancellation_reason, "HUMAN_HANDOFF");
        assert.equal(await audit("CANCELLED"), 1);
        assert.equal(
          (await db.query("select current_step from whatsapp_intake_sessions"))
            .rows[0].current_step,
          "NAME",
        );
        assert.equal((await h.counts()).inbound, 2);
      },
    );
  }
  {
    const j = await setup();
    await overlap(
      "inbound after account lock versus pause",
      "INBOUND_EVENT",
      () => ingest(a, [event("Ana Teste")]),
      () => change(b, j.conversation_id),
      async () => {
        assert.equal((await jobs()).length, 2);
        assert.ok((await jobs()).every((j) => j.status === "CANCELLED"));
        assert.equal(await audit("PROMPT_SUPERSEDED"), 1);
        assert.equal(await audit("CANCELLED"), 1);
      },
    );
  }
  for (const first of ["pause", "recover"]) {
    const j = await setup("EXPIRED");
    await overlap(
      first + " versus " + (first === "pause" ? "recover" : "pause"),
      first === "pause" ? "CANCELLED" : "RECOVERED_BEFORE_DISPATCH",
      () => (first === "pause" ? change(a, j.conversation_id) : recover(a, j)),
      () => (first === "pause" ? recover(b, j) : change(b, j.conversation_id)),
      async () => {
        const current = (await jobs())[0];
        assert.equal(current.status, "CANCELLED");
        assert.equal(current.claim_token, null);
        assert.equal(current.attempts, 1);
        assert.equal(current.dispatch_started_at, null);
        assert.equal(await audit("CANCELLED"), 1);
        assert.equal(
          await audit("RECOVERED_BEFORE_DISPATCH"),
          first === "recover" ? 1 : 0,
        );
      },
    );
  }
  for (const first of ["pause", "cancel"]) {
    const j = await setup();
    await overlap(
      first + " versus administrative cancellation",
      "CANCELLED",
      () => (first === "pause" ? change(a, j.conversation_id) : cancel(a, j)),
      () => (first === "pause" ? cancel(b, j) : change(b, j.conversation_id)),
      async () => {
        const current = (await jobs())[0];
        assert.equal(current.status, "CANCELLED");
        assert.equal(await audit("CANCELLED"), 1);
        assert.equal(
          current.cancellation_reason,
          first === "pause" ? "HUMAN_HANDOFF" : "ADMIN_CANCELLED",
        );
        assert.equal(
          (
            await db.query(
              "select count(*)::int n from whatsapp_automation_events",
            )
          ).rows[0].n,
          1,
        );
      },
    );
  }
  for (const [kind, op, action, status] of [
    ["acceptMeta", acceptMeta, "ACCEPTED_META", "ACCEPTED"],
    ["failMeta", fail, "META_REJECTED", "FAILED"],
    ["acceptFake", accept, "ACCEPTED_FAKE", "ACCEPTED"],
    ["failFake", failFake, "FAILED", "FAILED"],
  ]) {
    for (const first of ["pause", "result"]) {
      const j = await setup("DISPATCHED");
      await overlap(
        first + " versus " + kind,
        first === "pause" ? "PAUSED" : action,
        () => (first === "pause" ? change(a, j.conversation_id) : op(a, j)),
        () => (first === "pause" ? op(b, j) : change(b, j.conversation_id)),
        async () => {
          const current = (await jobs())[0];
          assert.equal(current.status, status);
          assert.ok(current.dispatch_started_at);
          assert.equal(current.attempts, 1);
          assert.equal(await audit(action), 1);
          assert.equal(await audit("CANCELLED"), 0);
          assert.equal(
            (await h.counts()).outbound,
            kind === "acceptMeta" ? 1 : 0,
          );
        },
      );
    }
  }
  {
    const j = await setup();
    await change(db, j.conversation_id);
    const ignored = event("Ignorar durante pausa");
    await ingest(db, [ignored]);
    await overlap(
      "resume audit versus inbound",
      "RESUMED",
      () => change(a, j.conversation_id, "AUTOMATION", 1),
      () => ingest(b, [event("Nome não consumido")]),
      async () => {
        const s = (await db.query("select * from whatsapp_intake_sessions"))
          .rows[0];
        assert.equal(s.name, null);
        assert.equal(s.current_step, "NAME");
        assert.deepEqual(
          (await jobs()).map((j) => j.status),
          ["CANCELLED", "QUEUED"],
        );
        await ingest(db, [ignored]);
        assert.equal((await jobs()).length, 2);
      },
    );
  }
  {
    const j = await setup();
    await change(db, j.conversation_id);
    await overlap(
      "inbound versus resume",
      "INBOUND_EVENT",
      () => ingest(a, [event("Não consumir")]),
      () => change(b, j.conversation_id, "AUTOMATION", 1),
      async () => {
        assert.equal((await h.counts()).drafts, 1);
        assert.equal(
          (
            await db.query(
              "select resume_pending from whatsapp_conversation_automation",
            )
          ).rows[0].resume_pending,
          true,
        );
        assert.equal(await claim(db), null);
      },
    );
  }
  // Other confirmed inversions: legacy job-only mutators -> event FK -> account.
  for (const [name, stage, action, op] of [
    ["recover", "EXPIRED", "RECOVERED_BEFORE_DISPATCH", recover],
    ["cancel", "QUEUED", "CANCELLED", cancel],
    ["failure", "DISPATCHED", "META_REJECTED", fail],
    ["fake-failure", "DISPATCHED", "FAILED", failFake],
    ["fake-accept", "DISPATCHED", "ACCEPTED_FAKE", accept],
    ["meta-accept", "DISPATCHED", "ACCEPTED_META", acceptMeta],
  ]) {
    const j = await setup(stage);
    await overlap(
      name + " audit FK versus inbound",
      action,
      () => op(a, j),
      () => ingest(b, [event("Ana Teste")]),
      async () => {
        assert.equal(await audit(action), 1);
        assert.equal((await h.counts()).inbound, 2);
        assert.equal((await jobs()).at(-1).status, "QUEUED");
        if (stage === "DISPATCHED")
          assert.ok((await jobs())[0].dispatch_started_at);
      },
    );
  }
  for (const operation of ["convert", "close"]) {
    const j = await setup();
    await overlap(
      operation + " before invalidation versus inbound",
      "CONVERSATION_UPDATE",
      () =>
        operation === "convert"
          ? convert(a, j.conversation_id)
          : a.query("update conversations set status='CLOSED' where id=$1", [
              j.conversation_id,
            ]),
      () => ingest(b, [event("Ana Teste")]),
      async () => {
        assert.equal((await jobs())[0].status, "CANCELLED");
        assert.equal(
          await audit(
            operation === "convert"
              ? "CONVERSATION_CONVERTED_INVALIDATION"
              : "CONVERSATION_CLOSED_INVALIDATION",
          ),
          1,
        );
        assert.equal((await h.counts()).inbound, 2);
        if (operation === "convert")
          assert.equal(
            (await db.query("select count(*)::int n from leads")).rows[0].n,
            1,
          );
        else
          assert.equal(
            (await db.query("select count(*)::int n from conversations"))
              .rows[0].n,
            2,
          );
      },
    );
  }
  {
    const j = await setup();
    await overlap(
      "pause rollback preserves audit and permits inbound",
      "CANCELLED",
      () => change(a, j.conversation_id),
      () => ingest(b, [event("Ana Teste")]),
      async () => {
        assert.equal(await audit("CANCELLED"), 0);
        assert.equal(
          (
            await db.query(
              "select count(*)::int n from whatsapp_automation_events",
            )
          ).rows[0].n,
          0,
        );
        assert.equal(
          (
            await db.query(
              "select count(*)::int n from whatsapp_conversation_automation",
            )
          ).rows[0].n,
          0,
        );
        assert.equal(
          (await jobs())[0].cancellation_reason,
          "PROMPT_SUPERSEDED",
        );
        assert.equal((await jobs())[1].status, "QUEUED");
      },
      { rollback: true },
    );
  }
  // Hold A inside its RPC; B must claim/begin another conversation before A completes.
  {
    const j = await setup();
    await ingest(db, [event("Oi", "15550000002")]);
    await db.query("select pg_advisory_lock($1)", [gate]);
    await a.query("select set_config('test.barrier','CANCELLED',false)");
    await a.query("begin");
    const one = observe(change(a, j.conversation_id));
    try {
      await blockedBy(pa, pc);
      const next = await claim(b);
      assert.ok(next);
      assert.notEqual(next.id, j.id);
      assert.ok(await begin(b, next));
      await db.query("select pg_advisory_unlock($1)", [gate]);
      success(await one);
      await a.query("commit");
      assert.equal(
        (await jobs()).filter((j) => j.status === "PROCESSING").length,
        1,
      );
      assert.equal(await audit("DISPATCH_STARTED"), 1);
      results.push({
        case: "different conversations progress before paused RPC finishes",
        passed: true,
      });
    } finally {
      await db.query("select pg_advisory_unlock($1)", [gate]);
      await a.query("rollback");
      await one;
      await a.query("select set_config('test.barrier','',false)");
    }
  }
  // Read hint -> blocked parent gate -> owner changes routing -> lock/recheck.
  // These fixture writes emulate concurrent administrative maintenance, never API permissions.
  for (const identity of ["conversation", "job"]) {
    const j = await setup();
    const other = (
      await db.query(
        "insert into whatsapp_accounts(name,waba_id,phone_number_id,display_phone_number,active) values('LOCAL identity fixture',$1,$2,'15550000003',true) returning id",
        [
          identity === "conversation" ? "10003" : "10004",
          identity === "conversation" ? "20003" : "20004",
        ],
      )
    ).rows[0].id;
    const otherContact = (
      await db.query(
        "insert into contacts(whatsapp_account_id,wa_id,phone) values($1,'15550000003','+15550000003') returning id",
        [other],
      )
    ).rows[0].id;
    await db.query("begin");
    await db.query("select id from whatsapp_accounts where id=$1 for update", [
      account,
    ]);
    const pending = observe(
      identity === "conversation" ? change(a, j.conversation_id) : cancel(a, j),
    );
    await blockedBy(pa, pc);
    if (identity === "conversation")
      await db.query(
        "update conversations set whatsapp_account_id=$1,contact_id=$3 where id=$2",
        [other, j.conversation_id, otherContact],
      );
    else
      await db.query(
        "update whatsapp_outbound_jobs set whatsapp_account_id=$1 where id=$2",
        [other, j.id],
      );
    await db.query("commit");
    assert.equal((await pending).error?.code, "40001");
    assert.equal(await audit("CANCELLED"), 0);
    assert.equal(
      (await db.query("select count(*)::int n from whatsapp_automation_events"))
        .rows[0].n,
      0,
    );
    results.push({
      case: identity + " identity revalidated after parent wait",
      passed: true,
    });
  }
  console.log(
    JSON.stringify(
      {
        postgres: (await db.query("show server_version")).rows[0]
          .server_version,
        mode: "LOCAL_INTERMEDIATE_LOCK_BARRIERS",
        externalCalls: 0,
        retries: 0,
        results,
      },
      null,
      2,
    ),
  );
} catch (e) {
  console.error(
    JSON.stringify({
      error: "LOCAL lock-order verification failed",
      code: e.code ?? null,
      caseCount: results.length,
      detail:
        e instanceof assert.AssertionError ? e.message : String(e.message),
    }),
  );
  process.exitCode = 1;
} finally {
  if (h) await h.close();
}
