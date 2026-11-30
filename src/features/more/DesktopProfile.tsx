import {
  ChevronRight,
  Database,
  FlaskConical,
  Moon,
  Palette,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun
} from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { MONTHS_GEN, parseDay } from "../../lib/dates";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { Avatar } from "../../ui/primitives";
import { ProgressPanel } from "./ProgressPanel";
import { getLang, locale, tr } from "../../i18n/i18n";

/**
 * Desktop Profile & Personalization Hub (>= 1024px).
 * Focused strictly on identity, visual themes, privacy, security, backups,
 * and secondary progress — without duplicating financial modules that already
 * live in the desktop sidebar.
 */
export function DesktopProfile() {
  const demo = useData((s) => s.meta.demo);
  const name = useData((s) => s.settings.name);
  const theme = useData((s) => s.settings.theme);
  const palette = useData((s) => s.settings.palette);
  const updateSettings = useData((s) => s.updateSettings);
  const createdAt = useData((s) => s.meta.createdAt);

  const since = !createdAt
    ? ""
    : getLang() === "ru"
      ? `${MONTHS_GEN[parseDay(createdAt.slice(0, 10)).getMonth()]} ${createdAt.slice(0, 4)}`
      : new Intl.DateTimeFormat(locale(), { month: "long", year: "numeric" }).format(
          parseDay(createdAt.slice(0, 10))
        );

  const cards = [
    {
      icon: Sparkles,
      title: tr("Визуальные концепции"),
      sub: tr("Preview: Atmosphere, Obsidian, Pearl, Studio и шрифты"),
      badge: "Preview",
      go: () => nav.push("designPreview")
    },
    {
      icon: Palette,
      title: tr("Оформление и интерфейс"),
      sub: tr("Палитра «{0}», акценты, шрифты цифр, размер текста", palette ?? "ardessa"),
      go: () => nav.push("settings")
    },
    {
      icon: ShieldCheck,
      title: tr("Приватность и защита"),
      sub: tr("Скрытие сумм, PIN-код, локальное хранение"),
      go: () => nav.push("settings")
    },
    {
      icon: Database,
      title: tr("Данные и резервные копии"),
      sub: tr("Экспорт, импорт, локальные снимки, сброс"),
      go: () => nav.push("data")
    }
  ];

  return (
    <div className="px-6 pb-10 pt-6">
      <header className="mb-6 flex items-end justify-between gap-4">
        <div>
          <div className="text-[12px] font-medium text-ink-3">
            {tr("Профиль")} <span className="mx-1 opacity-50">/</span> {tr("Персонализация и аккаунт")}
          </div>
          <h1 className="mt-1 font-display text-[28px] font-bold leading-tight tracking-[-0.03em] text-ink">
            {tr("Мой профиль")}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => nav.push("settings")}
          className="flex h-9 items-center gap-1.5 rounded-[10px] bg-[var(--ink)] px-3.5 text-[13px] font-semibold text-[var(--bg)] transition-opacity hover:opacity-90"
        >
          <Settings size={15} />
          <span>{tr("Все настройки")}</span>
        </button>
      </header>

      <div className="grid grid-cols-12 items-start gap-5">
        {/* Left 4 cols: Identity + Quick Theme + Demo isolation */}
        <section className="col-span-4 space-y-4">
          <div className="panel rounded-[20px] p-5">
            <div className="flex items-center gap-3.5">
              <Avatar name={name || tr("Я")} size={54} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[18px] font-bold tracking-[-0.02em] text-ink">
                  {name || tr("Ваш профиль")}
                </div>
                <div className="mt-0.5 text-[12.5px] text-ink-3">
                  {since ? tr("В Ardessa с {0}", since) : tr("Личная операционная система")}
                </div>
              </div>
            </div>

            <div className="mt-5 border-t border-line pt-4">
              <div className="mb-2 text-[11.5px] font-medium text-ink-3">{tr("Режим темы")}</div>
              <div className="tile grid grid-cols-3 gap-1 rounded-[11px] p-1">
                {(
                  [
                    { id: "dark", label: tr("Тёмная"), icon: Moon },
                    { id: "light", label: tr("Светлая"), icon: Sun },
                    { id: "system", label: tr("Авто"), icon: Settings }
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateSettings({ theme: m.id })}
                    className={cn(
                      "flex h-8 items-center justify-center gap-1.5 rounded-[8px] text-[12px] font-medium transition-colors",
                      theme === m.id ? "bg-surface-press text-ink shadow-sm" : "text-ink-3 hover:text-ink"
                    )}
                  >
                    <m.icon size={13} />
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => nav.push("settings")}
              className="mt-4 flex w-full items-center justify-between rounded-[12px] bg-surface-2/80 px-3.5 py-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-surface-press"
            >
              <span>{tr("Валюта, язык, форматы")}</span>
              <ChevronRight size={15} className="text-ink-3" />
            </button>
          </div>

          {demo && (
            <div className="panel rounded-[18px] border border-line-strong p-4">
              <div className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
                <FlaskConical size={15} className="text-ink-2" />
                <span>{tr("Демонстрационные данные")}</span>
              </div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-2">
                {tr("Изолированный демо-профиль. Когда будете готовы, создайте чистый профиль или восстановите копию.")}
              </p>
              <button
                type="button"
                onClick={() => nav.push("data")}
                className="mt-3 h-8 rounded-[9px] bg-surface-2 px-3 text-[12.5px] font-medium text-ink hover:bg-surface-press"
              >
                {tr("Начать со своих данных")}
              </button>
            </div>
          )}
        </section>

        {/* Right 8 cols: Account & Personalization cards + Secondary Progress */}
        <section className="col-span-8 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            {cards.map((c) => (
              <button
                key={c.title}
                type="button"
                onClick={c.go}
                className="panel flex min-h-[124px] flex-col justify-between rounded-[18px] p-4 text-left transition-colors hover:bg-surface-press"
              >
                <div className="flex items-center justify-between">
                  <span className="tile grid h-9 w-9 place-items-center rounded-[11px] text-ink">
                    <c.icon size={18} />
                  </span>
                  {c.badge ? (
                    <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-accent-ink">
                      {c.badge}
                    </span>
                  ) : (
                    <ChevronRight size={15} className="text-ink-3" />
                  )}
                </div>
                <div>
                  <div className="text-[14.5px] font-semibold text-ink">{c.title}</div>
                  <div className="mt-0.5 text-[12px] leading-snug text-ink-2">{c.sub}</div>
                </div>
              </button>
            ))}
          </div>

          <div className="-mx-4">
            <ProgressPanel />
          </div>
        </section>
      </div>
    </div>
  );
}
