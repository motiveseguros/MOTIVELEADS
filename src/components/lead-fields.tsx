import { Field, SelectField } from "./fields";
import type { Lead, Product } from "@/domain/types";
import type { ReactNode } from "react";
export function ContactFields({
  contact: lead,
  children,
}: {
  contact?: Pick<Lead, "name" | "phone" | "email" | "city" | "state">;
  children?: ReactNode;
}) {
  return (
    <div className="form-grid">
      <Field
        label="Nome completo *"
        name="name"
        defaultValue={lead?.name ?? ""}
        required
        minLength={2}
        maxLength={120}
      />
      <Field
        label="Telefone * (8 a 15 dígitos)"
        name="phone"
        defaultValue={lead?.phone ?? ""}
        type="tel"
        required
        minLength={8}
        maxLength={25}
      />
      <Field
        label="E-mail"
        name="email"
        defaultValue={lead?.email ?? ""}
        type="email"
        maxLength={254}
      />
      {children}
      <Field
        label="Cidade"
        name="city"
        defaultValue={lead?.city ?? ""}
        maxLength={120}
      />
      <Field
        label="UF"
        name="state"
        defaultValue={lead?.state ?? ""}
        maxLength={2}
        placeholder="SP"
      />
    </div>
  );
}
export function LeadFields({
  products,
  lead,
}: {
  products: Product[];
  lead?: Lead;
}) {
  return (
    <>
      <ContactFields contact={lead}>
        <SelectField
          label="Produto de interesse *"
          name="product_id"
          required
          defaultValue={lead?.product_id ?? ""}
        >
          <option value="" disabled>
            Selecione o produto
          </option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {!p.active ? " (inativo)" : ""}
            </option>
          ))}
        </SelectField>
      </ContactFields>
      <label className="field">
        <span>Observações</span>
        <textarea
          name="notes"
          defaultValue={lead?.notes ?? ""}
          maxLength={5000}
          placeholder="Informações relevantes para o atendimento"
        />
      </label>
    </>
  );
}
