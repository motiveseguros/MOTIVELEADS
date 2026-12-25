import Link from "next/link";
import { ReportFilters } from "@/components/report-filters";
import { requireActor } from "@/lib/auth";
import { catalog, pageNumber, team } from "@/lib/data";
import { commercialReport } from "@/lib/reports";
import {
  parseFilters,
  groupNames,
  openCount,
  rate,
  columns,
  values,
  type ReportQuery,
} from "@/domain/reports";
import { Field, SelectField } from "@/components/fields";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { Button } from "@/components/ui/button";

export default async function Reports({
  searchParams,
}: {
  searchParams: Promise<ReportQuery>;
}) {
  const actor = await requireActor();
  const admin = actor.profile.role === "ADMIN";
  const query = await searchParams;
  const parsed = parseFilters(query);
  const title = admin ? "Relatórios comerciais" : "Meu desempenho";
  if (
    !parsed.success ||
    (!admin &&
      parsed.data.employee &&
      parsed.data.employee !== actor.employee.id)
  ) {
    return (
      <>
        <PageHeader
          title={title}
          description="Não foi possível aplicar esses filtros."
        />
        <p role="alert" className="notice error">
          Confira o período e os filtros disponíveis para seu perfil.
        </p>
        <Link className="text-link" href="/reports">
          Voltar ao mês atual
        </Link>
      </>
    );
  }
  const f = admin ? parsed.data : { ...parsed.data, employee: "" };
  const page = pageNumber(
    typeof query.page === "string" ? query.page : undefined,
  );
  const [{ totals: t, lines }, products, employees] = await Promise.all([
    commercialReport(f),
    catalog(),
    admin ? team().then((t) => t.employees) : [],
  ]);
  const visible = lines.slice((page - 1) * 25, page * 25);
  const href = "/reports/export?" + new URLSearchParams(f);
  return (
    <>
      <PageHeader
        title={title}
        description={
          admin
            ? "Acompanhe os resultados da equipe e a carteira atual."
            : "Resultados e atividades da sua carteira visível."
        }
      />
      <section className="panel mb-6" aria-label="Filtros do relatório">
        <ReportFilters key={href} applied={f} canExport={lines.length > 0}>
          <Field
            label="De"
            name="start"
            type="date"
            defaultValue={f.start}
            required
          />
          <Field
            label="Até"
            name="end"
            type="date"
            defaultValue={f.end}
            required
          />
          {admin && (
            <SelectField
              name="employee"
              label="Funcionário"
              defaultValue={f.employee}
            >
              <option value="">Toda a equipe</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                  {!e.active ? " (inativo)" : ""}
                </option>
              ))}
            </SelectField>
          )}
          <SelectField name="product" label="Produto" defaultValue={f.product}>
            <option value="">Todos os produtos</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {!p.active ? " (inativo)" : ""}
              </option>
            ))}
          </SelectField>
          <SelectField name="group" label="Agrupar por" defaultValue={f.group}>
            {Object.entries(groupNames).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </SelectField>
          <div className="flex items-center gap-3 flex-wrap">
            <Button type="submit">Aplicar</Button>
            <Link className="text-link" href="/reports">
              Mês atual
            </Link>
          </div>
        </ReportFilters>
      </section>
      <section aria-label="Resultados do período">
        <h2>Resultados do período</h2>
        <p className="muted text-xs mt-1 mb-4">
          Dias completos no horário de Brasília. A taxa considera somente as
          oportunidades encerradas.
        </p>
        <div className="metrics report-metrics">
          {(
            [
              ["Ganhos", t.won, "Vendas fechadas"],
              ["Perdas", t.lost, "Sem fechamento"],
              [
                "Taxa de fechamento",
                rate(t),
                t.won +
                  t.lost +
                  (t.won + t.lost === 1 ? " encerrado" : " encerrados"),
              ],
              ["Interações", t.interactions, "Contatos registrados"],
              ["Retornos concluídos", t.completed, "Cancelamentos excluídos"],
            ] as const
          ).map(([label, value, note]) => (
            <div key={label} className="metric">
              <div className="metric-top">{label}</div>
              <strong>{value}</strong>
              <small>{note}</small>
            </div>
          ))}
        </div>
      </section>
      <section className="panel mb-6">
        <div className="panel-heading">
          <h2>Carteira atual</h2>
        </div>
        <div className="panel-body">
          <p className="muted text-xs">
            Posição de agora, independente das datas. Os filtros de produto e
            funcionário continuam valendo.
          </p>
          <dl className="report-stock">
            {(
              [
                ["Em aberto", openCount(t)],
                ["Sem responsável", t.unassigned],
                ["Distribuídos", t.assigned],
                ["Em atendimento", t.in_progress],
                ["Retornos atrasados", t.overdue],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <section className="panel">
        <div className="panel-heading">
          <h2>Detalhes por {groupNames[f.group].toLowerCase()}</h2>
          {visible.length > 0 && (
            <span className="report-hint">
              Role para os lados para ver todos os indicadores ↔
            </span>
          )}
        </div>
        {visible.length ? (
          <div
            className="table-scroll report-scroll"
            role="region"
            aria-label="Indicadores por grupo, role para ver todas as colunas"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">{groupNames[f.group]}</th>
                  {columns.map((c) => (
                    <th key={c} scope="col">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((line) => (
                  <tr key={line.key}>
                    <th scope="row">{line.label}</th>
                    {values(line.metrics).map((value, i) => (
                      <td key={columns[i]}>
                        <span className="report-mobile-label">
                          {columns[i]}
                        </span>
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <h3>
              {lines.length
                ? "Página sem registros"
                : "Nenhum resultado ou lead aberto para esses filtros"}
            </h3>
            <Link className="text-link" href="/reports">
              Ver mês atual
            </Link>
          </div>
        )}
        <Pagination
          base="/reports"
          total={lines.length}
          page={page}
          params={f}
        />
      </section>
      <details className="return-form mt-6">
        <summary>Como os indicadores são calculados?</summary>
        <div className="space-y-2 text-sm muted">
          <p>
            O ganho ou a perda conta para o responsável no fechamento, mesmo que
            a administração tenha registrado o resultado. Transferências não
            contam como venda. A taxa é ganhos divididos por ganhos mais perdas.
            Sem encerramentos, aparece “Sem base”.
          </p>
          <p>
            Interações e retornos concluídos são creditados a quem registrou a
            ação. Reagendamentos e cancelamentos não contam como conclusões. O
            produto é o atual da ficha. Agentes veem apenas suas ações e
            resultados em leads que ainda podem consultar.
          </p>
          <p>
            A carteira soma leads novos, distribuídos e em atendimento. Retornos
            atrasados são um subconjunto. O CSV consulta novamente todas as
            páginas com os filtros aplicados.
          </p>
        </div>
      </details>
    </>
  );
}
