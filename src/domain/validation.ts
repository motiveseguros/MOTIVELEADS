import { z } from "zod";
import { availabilityValues, statusValues } from "./types";
const id = z.uuid();
const name = z
  .string()
  .trim()
  .min(2, "Informe ao menos 2 caracteres.")
  .max(120);
const optionalEmail = z
  .string()
  .trim()
  .pipe(z.union([z.email().max(254), z.literal("")]));
export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1).max(128),
});
export const leadSchema = z.object({
  name,
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{8,25}$/, "Informe um telefone válido.")
    .refine(
      (value) => /^[0-9]{8,15}$/.test(value.replace(/\D/g, "")),
      "Informe um telefone com 8 a 15 dígitos.",
    ),
  email: optionalEmail,
  city: z.string().trim().max(120),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^([A-Z]{2})?$/, "Use a UF com duas letras."),
  product_id: id,
  notes: z.string().max(5000),
});
export const editLeadSchema = leadSchema.extend({
  lead_id: id,
  expected_revision: z
    .string()
    .regex(/^(0|[1-9]\d*)$/, "Recarregue a ficha.")
    .transform(Number)
    .pipe(z.int().nonnegative().max(2147483647)),
});
const revision = editLeadSchema.shape.expected_revision;
export const clientSchema = leadSchema
  .omit({ product_id: true, notes: true })
  .extend({
    request_id: id,
    client_id: id.optional(),
    expected_revision: revision.optional(),
    lead_id: id.optional(),
    confirm_shared: z.boolean(),
  })
  .refine((d) => Boolean(d.client_id) === (d.expected_revision !== undefined));
export const linkClientSchema = z.object({
  lead_id: id,
  expected_revision: revision,
  client_id: id,
  client_revision: revision,
  operation: z.enum(["link", "unlink"]),
  confirmed: z.literal("on"),
});
export const manualLeadSchema = leadSchema.extend({ request_id: id });
export const conversionSchema = leadSchema.extend({ conversation_id: id });
export const employeeSchema = z.object({
  name,
  email: z.email().max(254).toLowerCase(),
  phone: z.string().max(25),
  password: z.string().min(12, "Use pelo menos 12 caracteres.").max(128),
  products: z
    .array(id)
    .min(1, "Escolha uma especialidade.")
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Especialidade repetida.",
    ),
});
export const employeeEditSchema = employeeSchema
  .omit({ email: true, password: true })
  .extend({
    id,
    active: z.boolean(),
    expected_revision: revision,
    confirm_reactivation: z.boolean(),
  });
export const assignmentSchema = z.object({
  lead_id: id,
  employee_id: id,
  expected_employee_id: z.union([id, z.literal("")]),
});
export const transitionSchema = z.object({
  lead_id: id,
  status: z.enum(statusValues),
  expected_status: z.enum(statusValues),
});
export const availabilitySchema = z.object({
  employee_id: id,
  availability: z.enum(availabilityValues),
});
export const productSchema = z.object({
  id: z.union([id, z.literal("")]),
  name: z.string().trim().min(2).max(80),
  active: z.boolean(),
});
export type ActionState = {
  error?: string;
  success?: string;
  nextRequestId?: string;
};
