import { Field, SelectField } from "./fields";
import type { Lead, Product } from "@/domain/types";
export function LeadFields({
  products,
  lead,
}: {
  products: Product[];
  lead?: Lead;
}) {
  return (
    <>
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
