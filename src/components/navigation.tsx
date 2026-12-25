"use client";
import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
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
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const menu = nav.current;
    if (!menu) return;
    function reveal() {
      const active = menu?.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active || !menu) return;
      const item = active.getBoundingClientRect(),
        box = menu.getBoundingClientRect();
      if (item.left < box.left || item.right > box.right)
        menu.scrollLeft += item.left - box.left - (box.width - item.width) / 2;
    }
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(menu);
    return () => observer.disconnect();
  }, [pathname]);
  function move(direction: number) {
    if (nav.current)
      nav.current.scrollBy({
        left: direction * (nav.current.clientWidth - 48),
      });
  }
  return (
    <div className="navigation-strip">
      <button
        type="button"
        aria-label="Ver seções anteriores"
        aria-controls="sections"
        onClick={() => move(-1)}
      >
        <ChevronLeft size={18} />
      </button>
      <nav id="sections" ref={nav} aria-label="Navegação principal">
        {items
          .filter((i) => !i.admin || role === "ADMIN")
          .map(({ href, title, icon: Icon }) => {
            const active =
              href === "/"
                ? pathname === "/"
                : href === "/leads"
                  ? pathname.startsWith("/leads") &&
                    !pathname.startsWith("/leads/new")
                  : pathname.startsWith(href) ||
                    (href === "/employees" && pathname === "/products");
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
      <button
        type="button"
        aria-label="Ver próximas seções"
        aria-controls="sections"
        onClick={() => move(1)}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
}
