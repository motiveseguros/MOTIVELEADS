"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download } from "lucide-react";
import { Button } from "./ui/button";

export function matchesApplied(
  data: FormData,
  applied: Record<string, string>,
) {
  return Object.entries(applied).every(
    ([key, value]) => (data.get(key) ?? "") === value,
  );
}

export function ReportFilters({
  applied,
  canExport,
  children,
}: {
  applied: Record<string, string>;
  canExport: boolean;
  children: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [clean, setClean] = useState<boolean | null>(null);
  useEffect(() => {
    const check = () => {
      if (form.current)
        setClean(matchesApplied(new FormData(form.current), applied));
    };
    check();
    window.addEventListener("pageshow", check);
    return () => window.removeEventListener("pageshow", check);
  }, [applied]);
  return (
    <form
      ref={form}
      method="get"
      className="report-filters"
      onChange={(e) =>
        setClean(matchesApplied(new FormData(e.currentTarget), applied))
      }
      onSubmit={(e) => {
        if (
          e.nativeEvent instanceof SubmitEvent &&
          e.nativeEvent.submitter?.hasAttribute("formaction") &&
          !matchesApplied(new FormData(e.currentTarget), applied)
        ) {
          e.preventDefault();
          setClean(false);
        }
      }}
    >
      {children}
      {canExport && (
        <Button
          type="submit"
          formAction="/reports/export"
          variant="outline"
          disabled={!clean}
        >
          <Download size={16} />
          Exportar CSV
        </Button>
      )}
      <div className="report-warning" role="status">
        {clean === false &&
          "Filtros alterados. Clique em Aplicar para atualizar os resultados antes de exportar."}
      </div>
    </form>
  );
}
