"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ChartNoAxesCombined,
  ContactRound,
  CalendarDays,
  Inbox,
  ListFilter,
  Users,
  History,
  MessageSquare,
} from "lucide-react";
import type { Role } from "@/domain/types";
const items = [
  { href: "/", title: "Dashboard", icon: LayoutDashboard },
  { href: "/agenda", title: "Agenda", icon: CalendarDays },
  { href: "/leads/new", title: "Novos Leads", icon: Inbox },
  { href: "/leads", title: "Todos os Leads", icon: ListFilter },
  { href: "/clients", title: "Clientes", icon: ContactRound },
  { href: "/reports", title: "Relatórios", icon: ChartNoAxesCombined },
  { href: "/conversations", title: "Conversas", icon: MessageSquare },
  { href: "/employees", title: "Funcionários", icon: Users, admin: true },
  { href: "/history", title: "Histórico", icon: History },
];
export function Navigation({ role }: { role: Role }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Navegação principal">
      {items
        .filter((i) => !i.admin || role === "ADMIN")
        .map(({ href, title, icon: Icon }) => {
          const active =
            href === "/"
              ? pathname === "/"
              : href === "/leads"
                ? pathname.startsWith("/leads") &&
                  !pathname.startsWith("/leads/new")
                : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={"nav-item " + (active ? "active" : "")}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={18} />
              {title}
            </Link>
          );
        })}
    </nav>
  );
}
