import { it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { inboundEvent } from "./fixtures/whatsapp";

it("016→017 changes only explicit conflict codes; preserves all data, function ACLs and retry idempotence", async () => {
  const db = new PGlite(),
    admin = randomUUID();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role;grant usage on schema public to anon,authenticated,service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;",
    );
    for (const f of (await readdir("supabase/migrations"))
      .sort()
      .filter((f) => f < "202612060017"))
      await db.exec(await readFile("supabase/migrations/" + f, "utf8"));
    const account = (
      await db.query<{ id: string }>(
        "insert into whatsapp_accounts(name,waba_id,phone_number_id,display_phone_number,active) values('LOCAL UPGRADE 017','10001','20001','15550000000',true) returning id",
      )
    ).rows[0].id;
    const product = (
      await db.query<{ id: string }>("select id from products limit 1")
    ).rows[0].id;
    await db.query("insert into auth.users values($1)", [admin]);
    await db.query(
      "select public.provision_employee($1,'Fixture local','upgrade017@example.com','',$2,'ADMIN')",
      [admin, [product]],
    );
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      admin,
    ]);
    await db.query("select public.set_whatsapp_outbound_transport($1,'LIVE')", [
      account,
    ]);
    await db.query("select public.ingest_whatsapp_events($1::jsonb)", [
      JSON.stringify([
        inboundEvent({
          provider_timestamp: String(Math.floor(Date.now() / 1000) - 10),
        }),
      ]),
    ]);
    const cid = (await db.query<{ id: string }>("select id from conversations"))
      .rows[0].id;
    const change = (mode: string, revision: number) =>
      db.query(
        "select * from public.set_whatsapp_conversation_automation($1,$2,$3)",
        [cid, mode, revision],
      );
    await change("HUMAN", 0);
    await change("AUTOMATION", 1);
    await db.query(
      "select public.set_whatsapp_outbound_transport($1,'DISABLED')",
      [account],
    );
    await expect(change("HUMAN", 0)).rejects.toMatchObject({ code: "40001" });
    const tables = (
      await db.query<{ tablename: string }>(
        "select tablename from pg_tables where schemaname='public' order by tablename",
      )
    ).rows;
    const snapshot = () =>
      Promise.all(
        tables.map(
          async ({ tablename }) =>
            (
              await db.query(
                'select * from public."' + tablename + '" order by 1',
              )
            ).rows,
        ),
      );
    const catalog = () =>
      db.query<{ proname: string; prosrc: string }>(
        "select p.oid,n.nspname,p.proname,p.prosrc,p.proacl,p.prosecdef,p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','app_private') order by p.oid",
      );
    const before = await snapshot(),
      functions = (await catalog()).rows;
    await db.exec(
      await readFile(
        "supabase/migrations/202612060017_whatsapp_handoff_revision_conflict.sql",
        "utf8",
      ),
    );
    expect(await snapshot()).toEqual(before);
    expect(
      functions.filter((f) => f.prosrc.includes("errcode='40001'")),
    ).toHaveLength(8);
    expect(
      functions.reduce(
        (count, f) => count + (f.prosrc.match(/errcode='40001'/g) ?? []).length,
        0,
      ),
    ).toBe(13);
    expect((await catalog()).rows).toEqual(
      functions.map((f) =>
        f.prosrc.includes("errcode='40001'")
          ? {
              ...f,
              prosrc: f.prosrc.replaceAll("errcode='40001'", "errcode='PT409'"),
            }
          : f,
      ),
    );
    await db.exec("set role authenticated");
    await expect(change("HUMAN", 0)).rejects.toMatchObject({ code: "PT409" });
    const state = await change("AUTOMATION", 1);
    expect(state.rows[0]).toMatchObject({
      mode: "AUTOMATION",
      revision: 2,
      resume_pending: true,
    });
    await db.exec("reset role");
    expect(await snapshot()).toEqual(before);
    const privileges = (
      await db.query(
        "select has_function_privilege('anon',oid,'EXECUTE') anon,has_function_privilege('authenticated',oid,'EXECUTE') authenticated,has_function_privilege('service_role',oid,'EXECUTE') service_role from pg_proc where proname='set_whatsapp_conversation_automation'",
      )
    ).rows[0];
    expect(privileges).toEqual({
      anon: false,
      authenticated: true,
      service_role: false,
    });
  } finally {
    await db.close();
  }
});
