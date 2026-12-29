import { useFace } from "./cardFace";
import { memo, useId, type ReactNode } from "react";
import { motion, useMotionValue, useTransform, type MotionValue } from "framer-motion";
import { Eye, EyeOff, type LucideIcon } from "./glyphs";
import { cn } from "../lib/cn";
import { moneyParts, type Minor } from "../lib/money";
import type { CardMaterial } from "../store/catalog";
import { useData } from "../store/store";
import { LogoWord } from "./Brand";
import { Insignia, Engraving } from "./Signature";
import { INTRO_SHIFT } from "./intro";
import { displayGroups, useCountMotion } from "./Money";
import { numberFontScale } from "./numFont";
import { tr } from "../i18n/i18n";

export const CARD_RATIO = 1.586; // ISO/IEC 7810 ID-1

export interface WalletCardProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  ident?: string;
  amount: Minor;
  currency: string;
  material: CardMaterial;
  hidden?: boolean;
  onToggleHidden?: () => void;
  /** Small label next to the identifier, e.g. a currency code */
  badge?: string;
  footnote?: ReactNode;
  /** Caption above the balance */
  label?: string;
  className?: string;
  /** Signed carousel offset (-1…1): moves the light across the surface */
  sheen?: MotionValue<number>;
  /** First appearance: the balance counts up and a light sweeps across once */
  intro?: boolean;
  /** In a stack only the top edge shows, so the card's name goes first */
  stacked?: boolean;
}

function amountSize(text: string): number {
  const len = text.length;
  if (len <= 9) return 46;
  if (len <= 11) return 41;
  if (len <= 13) return 36;
  if (len <= 15) return 31;
  return 27;
}

/** A metal contact chip and the contactless sign, as on a real card. */
function CardChip({ light }: { light: boolean }) {
  const uid = useId().replace(/:/g, "");
  const gradId = `chip-metal-${uid}`;
  return (
    <span className="flex items-center gap-1.5" aria-hidden="true">
      <svg width="26" height="20" viewBox="0 0 26 20">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f1e4c3" />
            <stop offset="0.5" stopColor="#c9b07a" />
            <stop offset="1" stopColor="#e9d7a8" />
          </linearGradient>
        </defs>
        <rect x="0.5" y="0.5" width="25" height="19" rx="4.5" fill={`url(#${gradId})`} stroke="rgba(0,0,0,0.25)" strokeWidth="0.6" />
        <path d="M9 0.5v19M17 0.5v19M0.5 7h8.5M17 7h8.5M0.5 13h8.5M17 13h8.5M9 10h8" stroke="rgba(90,70,30,0.45)" strokeWidth="0.8" fill="none" />
      </svg>
      <svg width="12" height="16" viewBox="0 0 12 16" fill="none" stroke={light ? "rgba(0,0,0,0.55)" : "rgba(255,255,255,0.8)"} strokeWidth="1.4" strokeLinecap="round">
        <path d="M2 5.5a4 4 0 0 1 0 5" />
        <path d="M5 3.5a7 7 0 0 1 0 9" />
        <path d="M8 1.5a10 10 0 0 1 0 13" />
      </svg>
    </span>
  );
}

/** Fine flowing lines from the lower edge. */
const Waves = memo(function Waves({ color }: { color: string }) {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 320 200" preserveAspectRatio="none" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path key={i} d={`M -10 ${150 + i * 9} C 80 ${110 + i * 12}, 170 ${200 + i * 4}, 330 ${120 + i * 10}`} fill="none" stroke={color} strokeWidth="0.8" />
      ))}
    </svg>
  );
});

/** A dot grid fading in from the right. */
const Dots = memo(function Dots({ color }: { color: string }) {
  const uid = useId().replace(/:/g, "");
  const patId = `card-dots-${uid}`;
  const fadeId = `card-dots-fade-${uid}`;
  const maskId = `card-dots-mask-${uid}`;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <pattern id={patId} width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.1" fill={color} />
        </pattern>
        <linearGradient id={fadeId} x1="0" x2="1">
          <stop offset="0.35" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity="1" />
        </linearGradient>
        <mask id={maskId}>
          <rect width="100%" height="100%" fill={`url(#${fadeId})`} />
        </mask>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patId})`} mask={`url(#${maskId})`} />
    </svg>
  );
});

/**
 * A wallet card. The balance leads — top left, where the eye lands first;
 * the card's identity sits along the bottom edge, as on a real card
 * (reversed when `stacked`).
 */
export const WalletCard = memo(function WalletCard({
  title,
  subtitle,
  icon: Icon,
  ident,
  amount,
  currency,
  material,
  hidden,
  onToggleHidden,
  badge,
  footnote,
  label = tr("Баланс"),
  className,
  sheen,
  intro,
  stacked
}: WalletCardProps) {
  const face = useFace(material);
  const { layout, finish } = material.design ?? {};
  const artwork = !!(material.design?.art || material.design?.photo);
  const minimal = layout === "minimal";
  const reversed = stacked || layout === "classic";
  const fontScale = numberFontScale(useData((s) => s.settings.numberFont));
  const count = useCountMotion(amount, intro ? { from: 0, delay: 0.45 + INTRO_SHIFT, duration: 1.3 } : { duration: 0.7 });
  // While counting, keep whole units (or kopecks, if the balance has them) so
  // the figure doesn't change width as it runs.
  const hasKopecks = amount % 100 !== 0;
  const partsAt = (v: number) => moneyParts(hasKopecks ? Math.round(v) : Math.round(v / 100) * 100, { currency, kopecks: hasKopecks ? "always" : undefined });
  const intText = useTransform(count, (v) => {
    const p = partsAt(v);
    return p.sign + displayGroups(p.int);
  });
  const fracText = useTransform(count, (v) => partsAt(v).frac);
  const final = moneyParts(amount, { currency });
  const size = Math.round(amountSize(`${final.sign}${final.int}${final.frac}`) * fontScale);

  const resting = useMotionValue(0);
  const light = sheen ?? resting;
  const sheenX = useTransform(light, [-1, 0, 1], ["170%", "-20%", "-200%"]);
  const sheenOpacity = useTransform(light, [-1, 0, 1], [0.2, 1, 0.2]);
  const chip = material.light ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.11)";
  const kindLabel = minimal || subtitle === title ? undefined : subtitle;
  const visibleIdent = hidden ? undefined : ident;

  const brand = (
    <span className="shrink-0" style={{ opacity: material.light ? 0.9 : 0.78 }}>
      <LogoWord size={9} color={material.ink} />
    </span>
  );

  const balanceBlock = (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase leading-none tracking-[0.16em]" style={{ color: material.inkMuted }}>
          {label}
        </span>
        {!reversed && (
          <span className="flex items-center gap-2.5">
            {!minimal && !artwork && <CardChip light={!!material.light} />}
            {brand}
          </span>
        )}
      </div>
      <div
        className="num-display mt-2.5 whitespace-nowrap leading-none"
        style={{ fontSize: "min(" + size + "px, " + (hidden ? 13 : Math.min(13, 135 / (final.int.length + final.frac.length * .55 + 1))) + "cqw)", transform: "translateZ(0)" }}
        aria-label={hidden ? tr("Баланс скрыт") : `${final.sign}${final.int}${final.frac} ${final.symbol}`}
      >
        {hidden ? (
          <span className="tracking-[0.08em]">
            ••••••<span className="ml-2 text-[0.5em] font-medium tracking-normal" style={{ fontFamily: "inherit", color: material.inkMuted }}>{final.symbol}</span>
          </span>
        ) : (
          <span aria-hidden="true">
            <motion.span>{intText}</motion.span>
            <motion.span className="text-[0.55em]" style={{ color: material.inkMuted }}>
              {fracText}
            </motion.span>
            <span className="ml-[0.18em] align-[0.04em] text-[0.5em] font-medium tracking-normal" style={{ color: material.inkMuted, fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif" }}>
              {final.symbol}
            </span>
          </span>
        )}
      </div>
      {footnote && (
        <div className="mt-2 truncate text-caption" style={{ color: material.inkMuted }}>
          {footnote}
        </div>
      )}
    </div>
  );

  const identityRow = (
    <div className="flex items-center gap-3">
      {Icon && !minimal && (
        <span
          className={artwork ? "shrink-0 rounded-lg" : "grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px]"}
          style={{ background: chip, boxShadow: material.light ? "inset 0 0 0 0.5px rgba(0,0,0,0.06)" : "inset 0 0.5px 0 rgba(255,255,255,0.16)" }}
        >
          {artwork ? <CardChip light={!!material.light} /> : <Icon size={16} strokeWidth={1.9} />}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-callout font-semibold tracking-[-0.012em]">{title}</div>
        {(kindLabel || visibleIdent || badge) && (
          <div className="flex min-w-0 items-center gap-1.5 text-caption" style={{ color: material.inkMuted }}>
            {kindLabel && <span className="truncate">{kindLabel}</span>}
            {visibleIdent && <span className="tnum shrink-0 whitespace-nowrap">{kindLabel && "· "}•• {visibleIdent}</span>}
            {badge && (
              <span className="shrink-0 rounded-[5px] px-1.5 py-[1px] text-micro font-semibold" style={{ background: chip, color: material.ink }}>
                {badge}
              </span>
            )}
          </div>
        )}
      </div>
      {onToggleHidden && (
        <button
          type="button"
          data-no-tap=""
          aria-label={hidden ? tr("Показать баланс") : tr("Скрыть баланс")}
          onClick={(e) => {
            e.stopPropagation();
            onToggleHidden();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="-mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-full transition-opacity active:opacity-50"
          style={{ background: chip }}
        >
          {hidden ? <EyeOff size={15} strokeWidth={2} /> : <Eye size={15} strokeWidth={2} />}
        </button>
      )}
      {reversed && brand}
    </div>
  );

  return (
    <div
      className={cn("ard-face relative w-full overflow-hidden rounded-[22px]", className)}
      data-finish={finish ?? "silk"} data-layout={layout} data-art={material.design?.photo ? "photo" : material.design?.art}
      style={{
        aspectRatio: String(CARD_RATIO),
        ...face.style,
        boxShadow: [
          material.design?.accent ? "inset 0 0 0 1.5px var(--edge), inset 0 -12px 40px -15px var(--edge)" : "inset 0 0 transparent",
          material.light ? "inset 0 0 0 0.5px rgba(0,0,0,0.09)" : "inset 0 0 0 0.5px rgba(255,255,255,0.13)",
          material.light ? "inset 0 1px 0 rgba(255,255,255,0.9)" : "inset 0 1px 0 rgba(255,255,255,0.18)",
          "inset 0 -1px 0 rgba(0,0,0,0.22)",
          "var(--card-drop)"
        ].join(", ")
      }}
    >
      {!artwork && (material.id !== "ardessa" || !!material.design) && material.pattern !== "none" && <div className="signature-card" data-pattern={material.pattern ?? "sail"} data-material={material.id} data-light={!!material.light} data-compact={stacked || final.int.length > 8}>
        {(material.pattern ?? "sail") === "sail" && <Engraving metal />}
        <Insignia silver={!material.light && material.id !== "obsidian" && material.id !== "graphite"} />
      </div>}
      {artwork && material.pattern === "sail" && <Engraving metal />}
      {material.pattern === "waves" && <Waves color={material.line} />}
      {material.pattern === "dots" && <Dots color={material.line} />}

      {/* moving light */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-y-1/4 left-0 w-[70%]"
        style={{
          x: sheenX,
          opacity: finish === "matte" ? 0 : sheenOpacity,
          willChange: sheen ? "transform, opacity" : undefined,
          background: `linear-gradient(105deg, transparent 20%, ${material.light ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.075)"} 50%, transparent 80%)`
        }}
      />
      {intro && finish !== "matte" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2"
          style={{
            background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.14), transparent)",
            animation: `sheen 1.6s ${0.7 + INTRO_SHIFT}s cubic-bezier(0.22, 1, 0.36, 1) both`
          }}
        />
      )}

      <div className="ard-face-body relative flex h-full flex-col justify-between">
        {reversed ? (
          <>
            {identityRow}
            {balanceBlock}
          </>
        ) : (
          <>
            {balanceBlock}
            {identityRow}
          </>
        )}
      </div>
    </div>
  );
});
