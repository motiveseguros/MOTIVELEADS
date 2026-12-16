import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { isConfigured } from "./supabase/config";
import type { Actor } from "@/domain/types";
export const requireActor = cache(async (): Promise<Actor> => {
  if (!isConfigured()) redirect("/login");
  const db = await createClient();
  const unavailable = () => redirect("/login?unavailable=1");
  const {
    data: { user },
    error,
  } = await db.auth.getUser().catch(unavailable);
  if (
    error &&
    (error.name === "AuthRetryableFetchError" ||
      (error.status ?? 0) >= 500 ||
      error.status === 429)
  )
    unavailable();
  if (error || !user) redirect("/login");
  const [profileResult, employeeResult] = await Promise.all([
    db.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    db.from("employees").select("*").eq("profile_id", user.id).maybeSingle(),
  ]).catch(unavailable);
  if (profileResult.error || employeeResult.error) unavailable();
  const profile = profileResult.data,
    employee = employeeResult.data;
  if (!profile || !employee?.active) redirect("/login?disabled=1");
  return { profile, employee };
});
export async function requireAdmin() {
  const actor = await requireActor();
  if (actor.profile.role !== "ADMIN")
    throw new Error("Acesso administrativo necessário.");
  return actor;
}
