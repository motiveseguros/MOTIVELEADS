import { z } from "zod";
export const bucketLabels = {
  OVERDUE: "Atrasados",
  TODAY: "Hoje",
  UPCOMING: "Próximos",
} as const;
export type Bucket = keyof typeof bucketLabels;
export type Appointment = {
  id: string;
  lead_id: string;
  due_at: string;
  purpose: string;
  revision: number;
  lead_name: string;
  owner_name: string | null;
  bucket: Bucket;
};
export type Followup = Omit<
  Appointment,
  "lead_name" | "owner_name" | "bucket"
> & {
  created_by: string;
  created_at: string;
  status: "PENDING" | "COMPLETED" | "CANCELLED";
  resolved_at: string | null;
  resolved_by: string | null;
};
const common = {
  lead_id: z.uuid(),
  request_id: z.uuid(),
  note: z.string().trim().min(1).max(500),
};
const pending = {
  followup_id: z.uuid(),
  expected_revision: z
    .string()
    .regex(/^(0|[1-9]\d*)$/)
    .transform(Number)
    .pipe(z.int().max(2147483647)),
};
const due_local = z.iso
  .datetime({ local: true, precision: -1 })
  .refine((value) => value.length === 16);
export const activitySchema = z.discriminatedUnion("action", [
  z.object({ ...common, action: z.literal("INTERACTION") }),
  z.object({ ...common, action: z.literal("SCHEDULE"), due_local }),
  z.object({
    ...common,
    ...pending,
    action: z.literal("RESCHEDULE"),
    due_local,
  }),
  z.object({ ...common, ...pending, action: z.enum(["COMPLETE", "CANCEL"]) }),
]);
export type Activity = z.infer<typeof activitySchema>["action"];
export function localInput(iso: string) {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const part = (name: string) => parts.find((p) => p.type === name)?.value;
  return (
    part("year") +
    "-" +
    part("month") +
    "-" +
    part("day") +
    "T" +
    part("hour") +
    ":" +
    part("minute")
  );
}
