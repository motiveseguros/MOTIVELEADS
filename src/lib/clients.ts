import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createClient } from "./supabase/server";
export async function getClient(id: string) {
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await createClient();
  const { data, error } = await db
    .from("clients")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw Error("Falha ao carregar cliente.");
  if (!data) notFound();
  return data;
}
export async function linkingLead(id: string | undefined, admin: boolean) {
  if (id === undefined) return null;
  if (!admin || !z.uuid().safeParse(id).success) notFound();
  const db = await createClient();
  const { data, error } = await db
    .from("leads")
    .select("id,client_id,revision,name,phone,email,city,state")
    .eq("id", id)
    .maybeSingle();
  if (error) throw Error("Falha ao conferir oportunidade.");
  if (!data || data.client_id) notFound();
  return data;
}
export async function clientList(page: number, q: string) {
  const db = await createClient();
  let query = db
    .from("clients")
    .select("*", { count: "exact" })
    .order("name")
    .order("id");
  if (q) {
    const phone = /^[+()0-9 -]+$/.test(q) && /[0-9]/.test(q);
    const field = phone ? "phone_digits" : q.includes("@") ? "email" : "name";
    const term = phone ? q.replace(/\D/g, "") : q.replace(/[\\%_]/g, "\\$&");
    query = query.ilike(field, "%" + term + "%");
  }
  const { data, count, error } = await query.range(
    (page - 1) * 25,
    page * 25 - 1,
  );
  if (error) throw Error("Falha ao carregar clientes.");
  return { clients: data, total: count ?? 0 };
}
export async function clientEvents(id: string) {
  const db = await createClient();
  const { data, error } = await db
    .from("client_events")
    .select("*")
    .eq("client_id", id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(10);
  if (error) throw Error("Falha ao carregar histórico do cliente.");
  return data;
}
