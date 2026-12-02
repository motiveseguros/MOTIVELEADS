import { it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { inboundEvent } from "./fixtures/whatsapp";

it("014→015 preserva dados e grants; callback legado é duplicata com códigos opcionais", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role;grant usage on schema public to anon,authenticated,service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;",
    );
    for (const f of (await readdir("supabase/migrations"))
      .sort()
      .filter((f) => f < "202612010015"))
      await db.exec(await readFile("supabase/migrations/" + f, "utf8"));
    await db.exec(
      "insert into whatsapp_accounts(name,waba_id,phone_number_id,display_phone_number,active) values('UPGRADE FIXTURE','10001','20001','15550000000',true)",
    );
    const inbound = inboundEvent();
    const status = {
      kind: "status",
      waba_id: "10001",
      phone_number_id: "20001",
      external_message_id: "wamid.UPGRADE_FIXTURE",
      provider_timestamp: "1800000000",
      wa_id: inbound.wa_id,
      status: "FAILED",
    };
    await db.exec("set role service_role");
    await db.query("select public.ingest_whatsapp_events($1::jsonb)", [
      JSON.stringify([inbound]),
    ]);
    await db.query("select public.ingest_whatsapp_events($1::jsonb)", [
      JSON.stringify([status]),
    ]);
    await db.exec("reset role");
    const tables = [
      "contacts",
      "conversations",
      "messages",
      "webhook_events",
      "whatsapp_pending_statuses",
      "whatsapp_outbound_drafts",
      "whatsapp_outbound_jobs",
      "whatsapp_outbound_transport_config",
      "whatsapp_outbound_events",
    ];
    const snapshot = async () =>
      Promise.all(
        tables.map(
          async (table) =>
            (await db.query("select * from public." + table + " order by 1"))
              .rows,
        ),
      );
    const before = await snapshot();
    const aclSql =
      "select proacl,prosecdef,proconfig from pg_proc where oid='public.ingest_whatsapp_events(jsonb)'::regprocedure";
    const acl = (await db.query(aclSql)).rows;
    await db.exec(
      await readFile(
        "supabase/migrations/202612010015_whatsapp_callback_diagnostics.sql",
        "utf8",
      ),
    );
    expect(await snapshot()).toEqual(before);
    expect((await db.query(aclSql)).rows).toEqual(acl);
    for (const role of ["anon", "authenticated"]) {
      await db.exec("set role " + role);
      await expect(
        db.query("select public.ingest_whatsapp_events($1::jsonb)", [
          JSON.stringify([status]),
        ]),
      ).rejects.toMatchObject({ code: "42501" });
      await db.exec("reset role");
    }
    await db.exec("set role service_role");
    const replay = await db.query<{ result: { duplicates: number } }>(
      "select public.ingest_whatsapp_events($1::jsonb) result",
      [JSON.stringify([{ ...status, provider_error_codes: [130497] }])],
    );
    expect(replay.rows[0].result.duplicates).toBe(1);
    await db.query("select public.ingest_whatsapp_events($1::jsonb)", [
      JSON.stringify([
        {
          ...status,
          provider_timestamp: "1800000001",
          provider_error_codes: [130497],
        },
      ]),
    ]);
    await db.exec("reset role");
    const events = (
      await db.query<{ payload: Record<string, unknown> }>(
        "select payload from webhook_events where payload->>'kind'='status' order by payload->>'provider_timestamp'",
      )
    ).rows;
    expect(events).toHaveLength(2);
    expect(events[0].payload).not.toHaveProperty("provider_error_codes");
    expect(events[1].payload.provider_error_codes).toEqual([130497]);
  } finally {
    await db.close();
  }
});
