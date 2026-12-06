// Only used by the loopback PostgREST harness. No provider, token or remote fixture.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

export async function verifyOutboundConflicts({
  h,
  rpc,
  snapshot,
  count,
  adminJwt,
  agentJwt,
  serviceJwt,
  results,
}) {
  const { db, reset, mode, ingest, event, claim, begin, role, admin } = h;
  async function setup() {
    await reset();
    await mode(db);
    await ingest(db, [event()]);
    const job = await claim(db);
    assert.ok(job);
    return job;
  }
  const argsFor = (name, j) => ({
    p_job_id: j.id,
    p_claim_token: j.claim_token,
    ...(name === "accept_meta_whatsapp_outbound"
      ? { p_external_message_id: "wamid.LOCAL_HTTP_ONLY" }
      : {}),
    ...(name === "accept_fake_whatsapp_outbound"
      ? { p_receipt: randomUUID() }
      : {}),
    ...(name.startsWith("fail_") ? { p_failure: "NETWORK_UNCERTAIN" } : {}),
  });
  const endpoints = [
    "begin_whatsapp_outbound_dispatch",
    "accept_meta_whatsapp_outbound",
    "fail_meta_whatsapp_outbound_job",
    "accept_fake_whatsapp_outbound",
    "fail_whatsapp_outbound_job",
  ];
  async function unchanged(
    name,
    args,
    label,
    token = serviceJwt,
    status = 409,
    code = "PT409",
    entries = 1,
  ) {
    const before = await snapshot();
    const response = await rpc(name, args, token);
    assert.equal(response.status, status, label);
    assert.equal(response.body.code, code, label);
    assert.equal(response.calls, entries, label);
    assert.deepEqual(await snapshot(), before, label);
    const after = await count();
    await delay(100);
    assert.equal(await count(), after, label);
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from pg_stat_activity where usename='handoff_http_authenticator' and state<>'idle'",
        )
      ).rows[0].n,
      0,
      label,
    );
  }
  // Denial must precede the function body, even for an ADMIN JWT.
  let job = await setup();
  for (const name of endpoints) {
    for (const token of [null, adminJwt, agentJwt])
      await unchanged(
        name,
        argsFor(name, job),
        "grant:" + name,
        token,
        token ? 403 : 401,
        "42501",
        0,
      );
    results.push({ case: "technical-grants-" + name, sqlEntries: 0 });
  }
  // Invalid token is permanent for the same request, not a retryable transaction.
  for (const name of endpoints) {
    job = await setup();
    await unchanged(
      name,
      { ...argsFor(name, job), p_claim_token: randomUUID() },
      "invalid-token:" + name,
    );
    results.push({ case: "invalid-token-" + name, status: 409, sqlEntries: 1 });
  }
  // Post-dispatch persistence before begin must never create a message or audit row.
  for (const name of endpoints.slice(1)) {
    job = await setup();
    await unchanged(name, argsFor(name, job), "before-begin:" + name);
    assert.equal((await h.counts()).outbound, 0);
    results.push({ case: "before-begin-" + name, status: 409, sqlEntries: 1 });
  }
  job = await setup();
  await db.query(
    "update whatsapp_outbound_jobs set lease_expires_at=clock_timestamp()-interval '1 second' where id=$1",
    [job.id],
  );
  await unchanged(endpoints[0], argsFor(endpoints[0], job), "expired-lease");
  results.push({ case: "expired-lease-begin", status: 409, sqlEntries: 1 });

  for (const cause of ["handoff", "supersede"]) {
    job = await setup();
    if (cause === "handoff") {
      const cid = (
        await db.query(
          "select conversation_id from whatsapp_outbound_jobs where id=$1",
          [job.id],
        )
      ).rows[0].conversation_id;
      await role(
        db,
        "authenticated",
        "select public.set_whatsapp_conversation_automation($1,'HUMAN',0)",
        [cid],
        admin,
      );
    } else await ingest(db, [event("Cliente Local")]);
    const cancelled = (
      await db.query(
        "select status,claim_token,dispatch_started_at from whatsapp_outbound_jobs where id=$1",
        [job.id],
      )
    ).rows[0];
    assert.deepEqual(cancelled, {
      status: "CANCELLED",
      claim_token: null,
      dispatch_started_at: null,
    });
    await unchanged(
      endpoints[0],
      argsFor(endpoints[0], job),
      "revoked:" + cause,
    );
    results.push({
      case: "revoked-token-" + cause,
      status: 409,
      sqlEntries: 1,
    });
  }
  job = await setup();
  assert.ok(await begin(db, job));
  await unchanged(endpoints[0], argsFor(endpoints[0], job), "repeated-begin");
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from whatsapp_outbound_events where action='DISPATCH_STARTED'",
      )
    ).rows[0].n,
    1,
  );
  results.push({
    case: "repeated-begin-preserves-one-dispatch",
    status: 409,
    sqlEntries: 1,
  });

  // Once dispatch has started, expired confirmation preserves evidence for recovery.
  await db.query(
    "update whatsapp_outbound_jobs set lease_expires_at=clock_timestamp()-interval '1 second' where id=$1",
    [job.id],
  );
  for (const name of endpoints.slice(1)) {
    await unchanged(name, argsFor(name, job), "expired-result:" + name);
    results.push({
      case: "expired-result-" + name,
      status: 409,
      sqlEntries: 1,
    });
  }
  await h.recover(db, job);
  assert.equal(
    (
      await db.query("select status from whatsapp_outbound_jobs where id=$1", [
        job.id,
      ])
    ).rows[0].status,
    "RECONCILIATION_REQUIRED",
  );
  for (const name of [
    "accept_meta_whatsapp_outbound",
    "fail_meta_whatsapp_outbound_job",
  ]) {
    await unchanged(name, argsFor(name, job), "reconciliation:" + name);
    results.push({
      case: "reconciliation-held-" + name,
      status: 409,
      sqlEntries: 1,
    });
  }
  assert.equal((await h.counts()).outbound, 0);
}
