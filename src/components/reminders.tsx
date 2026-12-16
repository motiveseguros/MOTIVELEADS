import { AgendaRefresh } from "./agenda-refresh";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { bucketLabels, type Bucket } from "@/domain/agenda";
import { reminderCounts } from "@/lib/agenda";

export async function Reminders({
  active,
  agenda = false,
}: {
  active?: Bucket;
  agenda?: boolean;
}) {
  const counts = await reminderCounts();
  return (
    <nav className="panel reminders" aria-label="Lembretes comerciais">
      <AgendaRefresh />
      <Link
        href="/agenda"
        aria-current={agenda && !active ? "page" : undefined}
      >
        <CalendarDays size={18} />
        {agenda ? "Todos" : "Agenda"}
      </Link>
      {(["OVERDUE", "TODAY", "UPCOMING"] as const).map((key) => (
        <Link
          key={key}
          href={"/agenda?period=" + key}
          aria-current={active === key ? "page" : undefined}
        >
          <strong
            className={
              counts[key] > 0 && key === "OVERDUE" ? "text-red-800" : ""
            }
          >
            {counts[key]}
          </strong>{" "}
          {bucketLabels[key]}
        </Link>
      ))}
    </nav>
  );
}
