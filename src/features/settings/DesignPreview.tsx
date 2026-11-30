import { useMemo, useState } from "react";
import { ChevronLeft, Check, Eye, Sparkles, Type } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { addDays, startOfWeek, WEEKDAYS_SHORT } from "../../lib/dates";
import { balanceSeries, goalInfo, goalSaved, sumWallets, totalWallets } from "../../lib/finance";
import { formatCompact, formatMoney } from "../../lib/money";
import { dayPlan } from "../../lib/tasks";
import { useAppData, useBalances, useEnvelopes, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { Screen } from "../../nav/Screen";
import { tr } from "../../i18n/i18n";

type ConceptId = "atmosphere" | "obsidian" | "pearl" | "studio";
type FontId = "manrope" | "inter" | "golos" | "system";

interface ConceptSpec {
  id: ConceptId;
  name: string;
  tagline: string;
  traits: string[];
  canvasBg: string;
  railBg: string;
  railBorder: string;
  cardBg: string;
  cardBorder: string;
  cardShadow: string;
  heroBg: string;
  focusBg: string;
  ink: string;
  inkMuted: string;
  accent: string;
  chartStroke: string;
  chartFill: string;
  radius: string;
  blockColors: string[];
}

const CONCEPTS: ConceptSpec[] = [
  {
    id: "atmosphere",
    name: "ATMOSPHERE",
    tagline: tr("Живой свет, органические градиенты и глубокие материалы"),
    traits: [tr("Мягкое освещение"), tr("Стекло выборочно"), tr("Живые поверхности"), tr("Радиус 22px")],
    canvasBg: "radial-gradient(circle at 18% 12%, rgba(185, 28, 52, 0.22), transparent 44%), radial-gradient(circle at 82% 24%, rgba(30, 64, 175, 0.18), transparent 40%), #09090d",
    railBg: "linear-gradient(180deg, rgba(64, 18, 28, 0.72), rgba(16, 14, 20, 0.92))",
    railBorder: "rgba(255,255,255,0.08)",
    cardBg: "linear-gradient(160deg, rgba(255,255,255,0.065), rgba(255,255,255,0.02))",
    cardBorder: "rgba(255,255,255,0.10)",
    cardShadow: "0 18px 40px -18px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.12)",
    heroBg: "radial-gradient(circle at 80% 15%, rgba(223, 7, 20, 0.28), transparent 55%), linear-gradient(145deg, rgba(72, 22, 34, 0.78), rgba(22, 16, 24, 0.86))",
    focusBg: "linear-gradient(155deg, rgba(35, 52, 92, 0.78), rgba(19, 24, 42, 0.88))",
    ink: "#f7f5f3",
    inkMuted: "rgba(247, 245, 243, 0.62)",
    accent: "#f43f5e",
    chartStroke: "#fb7185",
    chartFill: "rgba(244, 63, 94, 0.18)",
    radius: "20px",
    blockColors: ["#3b4c7a", "#5f3246", "#2b5c54", "#6e4b3a"]
  },
  {
    id: "obsidian",
    name: "OBSIDIAN",
    tagline: tr("Строгий монохром, графит и хирургический красный акцент"),
    traits: [tr("Чистый чёрный фон"), tr("Тонкие разделители"), tr("Минимум декора"), tr("Радиус 14px")],
    canvasBg: "#050507",
    railBg: "#09090c",
    railBorder: "rgba(255,255,255,0.08)",
    cardBg: "#0e0f12",
    cardBorder: "rgba(255,255,255,0.09)",
    cardShadow: "none",
    heroBg: "#0e0f12",
    focusBg: "#121318",
    ink: "#f4f4f5",
    inkMuted: "#7e808a",
    accent: "#df0714",
    chartStroke: "#e4e4e7",
    chartFill: "rgba(255,255,255,0.05)",
    radius: "14px",
    blockColors: ["#23242b", "#2a2b33", "#1e1f26", "#2e3038"]
  },
  {
    id: "pearl",
    name: "PEARL",
    tagline: tr("Светлый премиальный интерфейс, матовые поверхности и воздух"),
    traits: [tr("Тёплый алебастр"), tr("Мягкие тени"), tr("Высокий контраст"), tr("Радиус 18px")],
    canvasBg: "#f2f1ed",
    railBg: "#e9e7e2",
    railBorder: "rgba(17,18,21,0.08)",
    cardBg: "#ffffff",
    cardBorder: "rgba(17,18,21,0.07)",
    cardShadow: "0 10px 26px -14px rgba(17,18,21,0.14), 0 1px 2px rgba(17,18,21,0.04)",
    heroBg: "#ffffff",
    focusBg: "#eceae4",
    ink: "#121316",
    inkMuted: "#6c6e76",
    accent: "#d91622",
    chartStroke: "#18191d",
    chartFill: "rgba(18,19,22,0.06)",
    radius: "18px",
    blockColors: ["#e2e6f3", "#f3e2e6", "#dff0e8", "#f3eadb"]
  },
  {
    id: "studio",
    name: "STUDIO",
    tagline: tr("Функциональный рабочий дашборд с цветовым кодированием"),
    traits: [tr("Цветные блоки"), tr("Высокая плотность"), tr("Проектный ритм"), tr("Радиус 12px")],
    canvasBg: "#111319",
    railBg: "#0d0f14",
    railBorder: "rgba(255,255,255,0.08)",
    cardBg: "#181b24",
    cardBorder: "rgba(255,255,255,0.09)",
    cardShadow: "0 8px 20px -12px rgba(0,0,0,0.45)",
    heroBg: "#1c202c",
    focusBg: "linear-gradient(145deg, #a78bfa, #818cf8)",
    ink: "#f3f4f8",
    inkMuted: "#959bb0",
    accent: "#60a5fa",
    chartStroke: "#93c5fd",
    chartFill: "rgba(96, 165, 250, 0.14)",
    radius: "12px",
    blockColors: ["#818cf8", "#86efac", "#fdba74", "#7dd3fc", "#f9a8d4"]
  }
];

const FONTS: Array<{ id: FontId; name: string; stack: string; note: string }> = [
  { id: "manrope", name: "Manrope", stack: "'Manrope', -apple-system, sans-serif", note: tr("Текущий геометрический гуманист с мягкой кириллицей") },
  { id: "inter", name: "Inter", stack: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif", note: tr("Строгий швейцарский стандарт для плотных интерфейсов") },
  { id: "golos", name: "Golos Text", stack: "'Golos Text', 'Manrope', -apple-system, sans-serif", note: tr("Современный русский UI-гротеск с выразительными цифрами") },
  { id: "system", name: "System UI (SF Pro)", stack: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', sans-serif", note: tr("Нативный шрифт macOS / iOS / Windows с нулевой задержкой") }
];

export function DesignPreviewScreen() {
  const data = useAppData();
  const balances = useBalances();
  const env = useEnvelopes();
  const today = useToday();
  const base = data.settings.baseCurrency;

  const [mode, setMode] = useState<"grid" | "focus" | "type">("grid");
  const [selected, setSelected] = useState<ConceptId>("atmosphere");
  const [font, setFont] = useState<FontId>("manrope");
  const activeVisual = useData((s) => s.settings.visualStyle ?? "atmosphere");

  const applyConcept = (id: ConceptId) => {
    const update = useData.getState().updateSettings;
    if (id === "pearl") {
      update({ visualStyle: id, theme: "light", palette: "ardessa" });
    } else {
      update({ visualStyle: id, theme: "dark", palette: "ardessa" });
    }
    nav.toast(tr("Концепция {0} применена", id.toUpperCase()), { tone: "positive" });
  };

  const liveWallets = useMemo(() => totalWallets(data.wallets), [data.wallets]);
  const total = useMemo(() => sumWallets(liveWallets, balances, data.settings).total, [liveWallets, balances, data.settings]);
  const series = useMemo(
    () => balanceSeries(data, balances, new Set(liveWallets.map((w) => w.id)), addDays(today, -29), today),
    [data, balances, liveWallets, today]
  );
  const plan = useMemo(() => dayPlan(data.tasks, today), [data.tasks, today]);
  const todayTasks = useMemo(() => [...plan.focus, ...plan.rest].slice(0, 4), [plan]);
  const doneCount = useMemo(() => [...plan.focus, ...plan.rest].filter((t) => t.done).length, [plan]);
  const totalTasksCount = plan.focus.length + plan.rest.length;

  const primaryGoal = useMemo(() => {
    const live = data.goals.filter((g) => !g.archived);
    return live.find((g) => g.primary) ?? live[0];
  }, [data.goals]);
  const goalPct = primaryGoal ? Math.round(goalInfo(primaryGoal, goalSaved(primaryGoal, env, balances), today).progress * 100) : 48;

  const weekStart = startOfWeek(today);
  const weekDays = useMemo(() => Array.from({ length: 5 }, (_, i) => addDays(weekStart, i)), [weekStart]);

  const activeFont = FONTS.find((f) => f.id === font) ?? FONTS[0];
  const activeConcept = CONCEPTS.find((c) => c.id === selected) ?? CONCEPTS[0];

  // Build normalized SVG polyline for the real 30-day wallet balance series
  const sparkPath = useMemo(() => {
    const pts = series.length > 1 ? series.map((s) => s.value) : [total * 0.92, total * 0.95, total * 0.94, total * 0.98, total];
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const span = Math.max(1, max - min);
    return pts
      .map((v, i) => {
        const x = (i / Math.max(1, pts.length - 1)) * 240;
        const y = 44 - ((v - min) / span) * 34;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [series, total]);

  const renderPreview = (c: ConceptSpec, large = false) => {
    const isLight = c.id === "pearl";
    const isStudio = c.id === "studio";
    return (
      <div
        key={c.id}
        style={{
          background: c.canvasBg,
          color: c.ink,
          fontFamily: activeFont.stack,
          borderRadius: c.radius,
          border: `1px solid ${c.cardBorder}`
        }}
        className={cn("overflow-hidden transition-all", large ? "p-5" : "p-3.5")}
      >
        <div className={cn("grid grid-cols-12", large ? "gap-4" : "gap-2.5")}>
          {/* Mini Rail */}
          <div
            className={cn("col-span-3 flex flex-col justify-between p-2.5", large ? "min-h-[340px]" : "min-h-[200px]")}
            style={{
              background: c.railBg,
              borderRadius: `calc(${c.radius} - 4px)`,
              border: `1px solid ${c.railBorder}`
            }}
          >
            <div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.accent }} />
                <span className={cn("font-bold tracking-[0.06em]", large ? "text-[12px]" : "text-[10px]")}>ARDESSA</span>
              </div>
              <div className={cn("mt-3 space-y-1.5", large ? "text-[12px]" : "text-[10px]")}>
                {[tr("Обзор"), tr("Календарь"), tr("Задачи"), tr("Финансы"), tr("Заметки")].map((item, idx) => (
                  <div
                    key={item}
                    className="truncate rounded-md px-2 py-1"
                    style={{
                      background: idx === 0 ? (isLight ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.09)") : "transparent",
                      color: idx === 0 ? c.ink : c.inkMuted,
                      fontWeight: idx === 0 ? 600 : 500
                    }}
                  >
                    {item}
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-1.5 pt-2" style={{ color: c.inkMuted }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: c.blockColors[0] }} />
              <span className={cn("truncate", large ? "text-[11px]" : "text-[9px]")}>ARDESSA Studio</span>
            </div>
          </div>

          {/* Main Preview Grid */}
          <div className="col-span-9 flex flex-col gap-2.5">
            <div className="flex items-center justify-between px-0.5">
              <div className={cn("font-bold tracking-[-0.02em]", large ? "text-[20px]" : "text-[14px]")}>{tr("Мой день")}</div>
              <span
                className={cn("rounded-full px-2 py-0.5 font-medium", large ? "text-[11px]" : "text-[9.5px]")}
                style={{ background: isLight ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.08)", color: c.inkMuted }}
              >
                {c.name}
              </span>
            </div>

            {/* Row 1: Balance + Focus */}
            <div className="grid grid-cols-12 gap-2.5">
              <div
                className="col-span-8 p-3"
                style={{
                  background: c.heroBg,
                  border: `1px solid ${c.cardBorder}`,
                  borderRadius: `calc(${c.radius} - 4px)`,
                  boxShadow: c.cardShadow
                }}
              >
                <div className={cn(large ? "text-[11.5px]" : "text-[9.5px]")} style={{ color: c.inkMuted }}>
                  {tr("Общий баланс")}
                </div>
                <div className={cn("mt-0.5 font-bold leading-tight tracking-[-0.03em] tnum", large ? "text-[26px]" : "text-[16px]")}>
                  {formatMoney(total, { currency: base })}
                </div>
                <svg viewBox="0 0 240 50" className={cn("mt-1.5 w-full", large ? "h-12" : "h-7")} preserveAspectRatio="none">
                  <polyline fill="none" stroke={c.chartStroke} strokeWidth={large ? "2" : "2.2"} strokeLinecap="round" strokeLinejoin="round" points={sparkPath} />
                </svg>
              </div>

              <div
                className="col-span-4 flex flex-col justify-between p-3"
                style={{
                  background: c.focusBg,
                  border: `1px solid ${c.cardBorder}`,
                  borderRadius: `calc(${c.radius} - 4px)`,
                  color: isStudio ? "#0f1117" : c.ink
                }}
              >
                <div className={cn("font-medium", large ? "text-[11.5px]" : "text-[9.5px]")} style={{ opacity: isStudio ? 0.78 : 0.7 }}>
                  {tr("Фокус дня")}
                </div>
                <div className={cn("font-bold tracking-[-0.03em] tnum", large ? "text-[28px]" : "text-[18px]")}>
                  {doneCount} / {Math.max(1, totalTasksCount)}
                </div>
                <div className={cn("truncate", large ? "text-[11px]" : "text-[9px]")} style={{ opacity: 0.72 }}>
                  {tr("Цель")}: {goalPct}%
                </div>
              </div>
            </div>

            {/* Row 2: Today Tasks + Schedule */}
            <div className="grid grid-cols-12 gap-2.5">
              <div
                className="col-span-6 p-3"
                style={{
                  background: c.cardBg,
                  border: `1px solid ${c.cardBorder}`,
                  borderRadius: `calc(${c.radius} - 4px)`,
                  boxShadow: c.cardShadow
                }}
              >
                <div className={cn("mb-2 font-semibold", large ? "text-[12px]" : "text-[10px]")} style={{ color: c.inkMuted }}>
                  {tr("Сегодня")}
                </div>
                <div className="space-y-1.5">
                  {todayTasks.slice(0, large ? 4 : 3).map((t) => (
                    <div key={t.id} className={cn("flex items-center gap-2 truncate", large ? "text-[12px]" : "text-[10px]")}>
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                        style={{ border: `1.5px solid ${t.done ? c.accent : c.inkMuted}`, background: t.done ? c.accent : "transparent" }}
                      />
                      <span className={cn("truncate", t.done && "line-through opacity-55")}>{t.title}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div
                className="col-span-6 p-3"
                style={{
                  background: c.cardBg,
                  border: `1px solid ${c.cardBorder}`,
                  borderRadius: `calc(${c.radius} - 4px)`,
                  boxShadow: c.cardShadow
                }}
              >
                <div className={cn("mb-2 font-semibold", large ? "text-[12px]" : "text-[10px]")} style={{ color: c.inkMuted }}>
                  {tr("Расписание")}
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {weekDays.map((d, idx) => (
                    <div key={d} className="flex flex-col items-center gap-1">
                      <span className="text-[8.5px]" style={{ color: c.inkMuted }}>
                        {WEEKDAYS_SHORT[idx]}
                      </span>
                      <div
                        className={cn("w-full rounded-[5px]", large ? "h-12" : "h-7")}
                        style={{
                          background: c.blockColors[idx % c.blockColors.length],
                          marginTop: `${(idx % 3) * (large ? 8 : 4)}px`
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <Screen wide noDesktopHeader title={tr("Визуальные концепции")}>
      <div className="px-6 pb-12 pt-6">
        {/* Header */}
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={() => nav.pop()}
              className="mb-1 inline-flex items-center gap-1.5 text-[12px] font-medium text-ink-3 hover:text-ink"
            >
              <ChevronLeft size={13} />
              <span>{tr("Назад")}</span>
            </button>
            <h1 className="font-display text-[28px] font-bold leading-tight tracking-[-0.03em] text-ink">
              {tr("Визуальные концепции и типографика")}
            </h1>
            <p className="mt-1 text-[13px] text-ink-2">
              {tr("Изолированный preview-режим на ваших реальных данных. Основная тема приложения не изменяется.")}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="tile flex h-9 items-center rounded-[10px] p-0.5">
              {(
                [
                  { id: "grid", label: tr("Все 4 рядом"), icon: Eye },
                  { id: "focus", label: tr("Крупный просмотр"), icon: Sparkles },
                  { id: "type", label: tr("Типографика"), icon: Type }
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={cn(
                    "flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] font-medium transition-colors",
                    mode === m.id ? "bg-surface-press text-ink shadow-sm" : "text-ink-3 hover:text-ink"
                  )}
                >
                  <m.icon size={13} />
                  <span>{m.label}</span>
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Mode 1: All 4 Concepts Side-by-Side */}
        {mode === "grid" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {CONCEPTS.map((c) => (
              <div key={c.id} className="panel rounded-[22px] p-4">
                {renderPreview(c, false)}
                <div className="mt-3.5 flex items-start justify-between gap-3 px-1">
                  <div>
                    <div className="text-[15px] font-bold tracking-[-0.01em] text-ink">{c.name}</div>
                    <div className="mt-0.5 text-[12.5px] text-ink-2">{c.tagline}</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {c.traits.map((t) => (
                        <span key={t} className="rounded-md bg-surface-2 px-2 py-0.5 text-[11px] text-ink-2">
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyConcept(c.id)}
                      className={cn(
                        "rounded-[9px] px-3 py-1.5 text-[12px] font-semibold transition-colors",
                        activeVisual === c.id
                          ? "bg-[var(--positive-soft)] text-positive"
                          : "bg-[var(--ink)] text-[var(--bg)] hover:opacity-90"
                      )}
                    >
                      {activeVisual === c.id ? tr("Активна") : tr("Применить")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(c.id);
                        setMode("focus");
                      }}
                      className="rounded-[9px] bg-surface-2 px-3 py-1.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-surface-press hover:text-ink"
                    >
                      {tr("Крупнее")} →
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Mode 2: Full Interactive Focus View */}
        {mode === "focus" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="tile flex items-center gap-1 rounded-[11px] p-1">
                {CONCEPTS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelected(c.id)}
                    className={cn(
                      "h-8 rounded-[8px] px-3 text-[12.5px] font-semibold transition-colors",
                      selected === c.id ? "bg-surface-press text-ink" : "text-ink-3 hover:text-ink"
                    )}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
              <div className="text-[12.5px] text-ink-2">{activeConcept.tagline}</div>
            </div>

            {renderPreview(activeConcept, true)}
          </div>
        )}

        {/* Mode 3: Typography Comparison Lab */}
        {mode === "type" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {FONTS.map((f) => {
                const isActive = font === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFont(f.id)}
                    style={{ fontFamily: f.stack }}
                    className={cn(
                      "panel rounded-[20px] p-5 text-left transition-all",
                      isActive ? "ring-2 ring-[var(--accent)]" : "hover:bg-surface-press"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] font-bold text-ink">{f.name}</span>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-accent-ink">
                          <Check size={12} /> {tr("В превью")}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-[12px] text-ink-3">{f.note}</div>

                    <div className="mt-4 border-t border-line pt-4">
                      <div className="text-[24px] font-bold leading-tight tracking-[-0.025em] text-ink">
                        {tr("Моя жизнь · Финансы и дела")}
                      </div>
                      <div className="mt-2 flex items-baseline gap-4 tnum">
                        <span className="text-[32px] font-bold leading-none tracking-[-0.03em] text-ink">
                          {formatMoney(total, { currency: base })}
                        </span>
                        <span className="text-[14px] font-semibold text-positive">
                          +{formatCompact(17609300, base)}
                        </span>
                      </div>
                      <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-2">
                        {tr("Подготовить презентацию для клиента · 11:00 · Ожидаемый доход 60 000 ₽ · Безопасный остаток на сегодня.")}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Screen>
  );
}
