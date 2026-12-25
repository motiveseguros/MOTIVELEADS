"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Bell } from "lucide-react";

// A successful transition can remove the submitting form. Observe the
// revalidated history instead, which also covers assignments and follow-ups.
export function LeadNotificationRefresh({
  eventCount,
}: {
  eventCount: number;
}) {
  const previous = useRef(eventCount);
  useEffect(() => {
    if (previous.current === eventCount) return;
    previous.current = eventCount;
    window.dispatchEvent(new Event("motive:notifications-changed"));
  }, [eventCount]);
  return null;
}

function Counter() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let current: AbortController | undefined;
    async function refresh() {
      current?.abort();
      if (document.visibilityState !== "visible") return;
      const controller = new AbortController();
      current = controller;
      try {
        const response = await fetch("/notifications/count", {
          signal: controller.signal,
          cache: "no-store",
          redirect: "error",
        });
        const data = response.ok ? await response.json() : null;
        if (!controller.signal.aborted)
          setCount(
            Number.isSafeInteger(data?.count) && data.count >= 0
              ? data.count
              : null,
          );
      } catch {
        if (!controller.signal.aborted) setCount(null);
      }
    }
    window.addEventListener("motive:notifications-changed", refresh);
    void refresh();
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      current?.abort();
      window.removeEventListener("motive:notifications-changed", refresh);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return (
    <span aria-live="polite">
      {count === null ? (
        <span className="sr-only">Contagem indisponível</span>
      ) : count > 0 ? (
        <span className="notice-count">
          {count > 99 ? "99+" : count}
          <span className="sr-only">
            {count === 1 ? " não lida" : " não lidas"}
          </span>
        </span>
      ) : (
        <span className="sr-only">Nenhuma não lida</span>
      )}
    </span>
  );
}

export function NotificationBell() {
  const path = usePathname();
  return (
    <Link
      href="/notifications"
      prefetch={false}
      className="notification-bell"
      title="Notificações"
      aria-current={path === "/notifications" ? "page" : undefined}
    >
      <Bell size={19} aria-hidden="true" />
      <span className="sr-only">Notificações</span>
      {path !== "/notifications" && <Counter key={path} />}
    </Link>
  );
}
