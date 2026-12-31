import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@mantine/core";
import { IconChevronRight } from "@tabler/icons-react";
import { api } from "./api";
import { sourceAllowed } from "./assistantModel";

type Briefing = {
  day: string;
  generated_at: string;
  items: { text: string; href: string; priority: boolean }[];
};

const moscowDay = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function OwnerBriefing({
  sections,
  onNavigate,
}: {
  sections: readonly string[];
  onNavigate: () => void;
}) {
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const day = moscowDay.format(new Date());
    setError(false);
    setBriefing(null);
    // Only the local, deterministic summary is automatic. Asking Timeweb is explicit.
    api<Briefing>("/assistant/briefing", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((value) => {
        if (!controller.signal.aborted) setBriefing(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    const checkDate = () => {
      if (
        document.visibilityState === "visible" &&
        moscowDay.format(new Date()) !== day
      )
        setVersion((v) => v + 1);
    };
    const timer = window.setInterval(checkDate, 60_000);
    document.addEventListener("visibilitychange", checkDate);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", checkDate);
    };
  }, [version]);
  return (
    <section className="assistant-briefing" aria-label="Сводка владельца">
      <div className="assistant-briefing-title">
        <strong>Сегодня в фокусе</strong>
        <Button
          size="compact-xs"
          variant="subtle"
          disabled={!briefing && !error}
          onClick={() => setVersion((v) => v + 1)}
        >
          Обновить
        </Button>
      </div>
      {error ? (
        <p role="status">Не удалось загрузить сводку. Попробуйте обновить.</p>
      ) : !briefing ? (
        <p role="status">Собираю сводку…</p>
      ) : (
        <>
          <small>
            {moscowDay.format(new Date(briefing.generated_at))} ·{" "}
            {new Intl.DateTimeFormat("ru-RU", {
              timeZone: "Europe/Moscow",
              hour: "2-digit",
              minute: "2-digit",
            }).format(new Date(briefing.generated_at))}{" "}
            МСК
          </small>
          {briefing.items.map(({ text, href, priority }, index) =>
            sourceAllowed(
              { kind: "link", label: text, href },
              sections,
              false,
            ) ? (
              <Link
                key={index}
                to={href}
                target={href.includes("start=") ? "_blank" : undefined}
                rel="noopener"
                data-priority={priority}
                onClick={href.includes("start=") ? undefined : onNavigate}
              >
                <span>{text}</span>
                <IconChevronRight size={14} aria-hidden />
              </Link>
            ) : null,
          )}
        </>
      )}
    </section>
  );
}
