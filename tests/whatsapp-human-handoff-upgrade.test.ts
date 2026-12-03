import { it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { inboundEvent } from "./fixtures/whatsapp";

it("015→016 preserves legacy data, transport mode, grants and idempotence without backfill", async () => {
  const db = new PGlite(),
    admin = randomUUID();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role;grant usage on schema public to anon,authenticated,service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;",
    );
    for (const f of (await readdir("supabase/migrations"))
      .sort()
      .filter((f) => f < "202612020016"))
      await db.exec(await readFile("supabase/migrations/" + f, "utf8"));
    const account = (
      await db.query<{ id: string }>(
        "insert into whatsapp_accounts(name,waba_id,phone_number_id,display_phone_number,active) values('UPGRADE FIXTURE','10001','20001','15550000000',true) returning id",
      )
    ).rows[0].id;
    const product = (
      await db.query<{ id: string }>("select id from products limit 1")
    ).rows[0].id;
    await db.query("insert into auth.users values($1)", [admin]);
    await db.query(
      "select public.provision_employee($1,'Fixture local','upgrade@example.com','',$2,'ADMIN')",
      [admin, [product]],
    );
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      admin,
    ]);
    await db.query("select public.set_whatsapp_outbound_transport($1,'LIVE')", [
      account,
    ]);
    const payload = inboundEvent({
      provider_timestamp: String(Math.floor(Date.now() / 1000) - 10),
    });
    await db.query("select public.ingest_whatsapp_events($1::jsonb)", [
      JSON.stringify([payload]),
    ]);
    await db.exec("update whatsapp_outbound_jobs set validity_version=0");
    await db.query(
      "select public.set_whatsapp_outbound_transport($1,'DISABLED')",
      [account],
    );
    const tables = [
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
      "whatsapp_outbound_transport_config",
    ];
    const snapshot = async () =>
      Promise.all(
        tables.map(
          async (t) =>
            (await db.query("select * from public." + t + " order by 1")).rows,
        ),
      );
    const aclSql =
      "select n.nspname,p.proname,p.proacl,p.prosecdef,p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','app_private') and p.proname not in ('set_whatsapp_conversation_automation','lock_whatsapp_conversation','lock_whatsapp_job') order by n.nspname,p.proname,p.oid";
    const before = await snapshot(),
      acl = (await db.query(aclSql)).rows;
    await db.exec(
      await readFile(
        "supabase/migrations/202612020016_whatsapp_human_handoff.sql",
        "utf8",
      ),
    );
    expect(await snapshot()).toEqual(before);
    expect((await db.query(aclSql)).rows).toEqual(acl);
    const helpers = (
      await db.query(
        "select prosecdef,proconfig,has_function_privilege('anon',oid,'EXECUTE') a,has_function_privilege('authenticated',oid,'EXECUTE') b,has_function_privilege('service_role',oid,'EXECUTE') c from pg_proc where proname in ('lock_whatsapp_conversation','lock_whatsapp_job')",
      )
    ).rows;
    expect(helpers).toHaveLength(2);
    for (const helper of helpers)
      expect(helper).toEqual({
        prosecdef: true,
        proconfig: ['search_path=""'],
        a: false,
        b: false,
        c: false,
      });
    expect(
      (await db.query("select * from whatsapp_conversation_automation")).rows,
    ).toEqual([]);
    expect(
      (await db.query("select * from whatsapp_automation_events")).rows,
    ).toEqual([]);
    await db.exec("set role service_role");
    const duplicate = await db.query<{ result: { duplicates: number } }>(
      "select public.ingest_whatsapp_events($1::jsonb) result",
      [JSON.stringify([{ ...payload, display_name: null }])],
    );
    expect(duplicate.rows[0].result.duplicates).toBe(1);
    expect(
      (
        await db.query("select public.claim_whatsapp_outbound_job($1) job", [
          account,
        ])
      ).rows,
    ).toEqual([{ job: null }]);
    await db.exec("reset role");
    expect(await snapshot()).toEqual(before);
  } finally {
    await db.close();
  }
});
