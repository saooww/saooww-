import type { CardDesign, CardStyle, Wallet, Category, WalletKind, CardPattern } from "./types";
import { tr } from "../i18n/i18n";

/**
 * Chart palette: muted, evenly weighted hues. Colour is used only for data
 * (charts, the small key dot next to a category) — never to decorate icons.
 */
export const CHART_COLORS = [
  "#FF6A3D",
  "#E9A23B",
  "#5DB98A",
  "#4E9FD1",
  "#8E7CE3",
  "#D06AA2",
  "#45B3A8",
  "#C8B25A",
  "#D9805F",
  "#7A90B8",
  "#9BB06A",
  "#B88AD4"
];

export const OTHER_COLOR = "#7C7C84";

export const DEFAULT_EXPENSE_CATEGORIES: Array<Omit<Category, "kind">> = [
  { id: "c-groceries", name: tr("Продукты"), icon: "ShoppingBasket", color: CHART_COLORS[0] },
  { id: "c-cafe", name: tr("Кафе и рестораны"), icon: "Coffee", color: CHART_COLORS[1] },
  { id: "c-transport", name: tr("Транспорт"), icon: "TramFront", color: CHART_COLORS[3] },
  { id: "c-taxi", name: tr("Такси"), icon: "CarTaxiFront", color: CHART_COLORS[9] },
  { id: "c-car", name: tr("Автомобиль"), icon: "Car", color: CHART_COLORS[7] },
  { id: "c-home", name: tr("Дом и ЖКХ"), icon: "House", color: CHART_COLORS[2] },
  { id: "c-connect", name: tr("Связь и интернет"), icon: "Wifi", color: CHART_COLORS[6] },
  { id: "c-subs", name: tr("Подписки"), icon: "Repeat", color: CHART_COLORS[4] },
  { id: "c-health", name: tr("Здоровье"), icon: "HeartPulse", color: CHART_COLORS[5] },
  { id: "c-sport", name: tr("Спорт"), icon: "Dumbbell", color: CHART_COLORS[10] },
  { id: "c-shopping", name: tr("Покупки"), icon: "ShoppingBag", color: CHART_COLORS[8] },
  { id: "c-clothes", name: tr("Одежда"), icon: "Shirt", color: CHART_COLORS[11] },
  { id: "c-fun", name: tr("Развлечения"), icon: "Ticket", color: CHART_COLORS[4] },
  { id: "c-travel", name: tr("Путешествия"), icon: "Plane", color: CHART_COLORS[3] },
  { id: "c-education", name: tr("Образование"), icon: "GraduationCap", color: CHART_COLORS[6] },
  { id: "c-gifts", name: tr("Подарки"), icon: "Gift", color: CHART_COLORS[5] },
  { id: "c-beauty", name: tr("Красота"), icon: "Sparkles", color: CHART_COLORS[11] },
  { id: "c-pets", name: tr("Питомцы"), icon: "PawPrint", color: CHART_COLORS[7] },
  { id: "c-other", name: tr("Прочее"), icon: "CircleDashed", color: OTHER_COLOR }
];

export const DEFAULT_INCOME_CATEGORIES: Array<Omit<Category, "kind">> = [
  { id: "i-salary", name: tr("Зарплата"), icon: "BriefcaseBusiness", color: CHART_COLORS[2] },
  { id: "i-freelance", name: tr("Фриланс"), icon: "Laptop", color: CHART_COLORS[3] },
  { id: "i-invest", name: tr("Проценты и дивиденды"), icon: "TrendingUp", color: CHART_COLORS[6] },
  { id: "i-cashback", name: tr("Кешбэк"), icon: "BadgePercent", color: CHART_COLORS[1] },
  { id: "i-gifts", name: tr("Подарки"), icon: "Gift", color: CHART_COLORS[5] },
  { id: "i-sale", name: tr("Продажа вещей"), icon: "Tag", color: CHART_COLORS[7] },
  { id: "i-other", name: tr("Прочее"), icon: "CircleDashed", color: OTHER_COLOR }
];

export function defaultCategories(): Category[] {
  return [
    ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({ ...c, kind: "expense" as const })),
    ...DEFAULT_INCOME_CATEGORIES.map((c) => ({ ...c, kind: "income" as const }))
  ];
}

/** Icons offered when creating a category */
export const CATEGORY_ICON_CHOICES = [
  "ShoppingBasket", "Coffee", "UtensilsCrossed", "Pizza", "Wine", "TramFront", "Bus", "CarTaxiFront", "Car", "Fuel",
  "House", "Lightbulb", "Wifi", "Smartphone", "Repeat", "HeartPulse", "Pill", "Dumbbell", "ShoppingBag", "Shirt",
  "Ticket", "Clapperboard", "Gamepad2", "Plane", "Hotel", "GraduationCap", "BookOpen", "Gift", "Sparkles", "Scissors",
  "PawPrint", "Baby", "Wrench", "Sofa", "Music", "Tv", "Cloud", "BriefcaseBusiness", "Laptop", "TrendingUp",
  "BadgePercent", "Tag", "Coins", "HandCoins", "Landmark", "Receipt", "Package", "Flower2", "Leaf", "CircleDashed"
];

export const GOAL_ICON_CHOICES = ["Target", "House", "Car", "Plane", "LifeBuoy", "GraduationCap", "Laptop", "Gem", "Baby", "Mountain", "Sofa", "Gift"];

export const WALLET_KINDS: Array<{ kind: WalletKind; label: string; icon: string }> = [
  { kind: "card", label: tr("Банковская карта"), icon: "CreditCard" },
  { kind: "cash", label: tr("Наличные"), icon: "Banknote" },
  { kind: "savings", label: tr("Накопления"), icon: "PiggyBank" },
  { kind: "bank", label: tr("Банковский счёт"), icon: "Landmark" },
  { kind: "investment", label: tr("Инвестиции"), icon: "ChartCandlestick" },
  { kind: "other", label: tr("Другое"), icon: "Wallet" }
];

export function walletKindInfo(kind: WalletKind) {
  return WALLET_KINDS.find((k) => k.kind === kind) ?? WALLET_KINDS[5];
}

export interface CardMaterial {
  design?: CardDesign;
  accent?: string;
  id: CardStyle;
  /** Line-work drawn on the card (default: the sail) */
  pattern?: CardPattern;
  name: string;
  /** Card surface */
  background: string;
  /** Text on the card */
  ink: string;
  inkMuted: string;
  /** Fine line-work */
  line: string;
  /** Small swatch for pickers */
  swatch: string;
  /** Ambient light the card casts on the page around it */
  glow: string;
  light?: boolean;
}

/**
 * A lit slab: a soft specular highlight from the top-left, a shadowed
 * lower-right corner and a three-stop body gradient.
 */
function lit(from: string, mid: string, to: string, spec: number): string {
  return [
    `radial-gradient(130% 95% at 0% 0%, rgba(255,255,255,${spec}), transparent 52%)`,
    "radial-gradient(90% 70% at 100% 100%, rgba(0,0,0,0.32), transparent 70%)",
    `linear-gradient(155deg, ${from} 0%, ${mid} 46%, ${to} 100%)`
  ].join(", ");
}

/** Card colours in the Ardessa palette: the brand red, blacks and greys, a deep wine, paper white. */
export const CARD_MATERIALS: CardMaterial[] = [
  {
    id: "ardessa",
    name: "Ardessa",
    background: lit("#ff3b46", "#df0714", "#5e0206", 0.24),
    ink: "#FFF7F6",
    inkMuted: "rgba(255,247,246,0.72)",
    line: "rgba(255,255,255,0.14)",
    swatch: "#df0714",
    glow: "rgba(250,7,23,0.42)"
  },
  {
    id: "obsidian",
    name: tr("Обсидиан"),
    background: lit("#1d1d20", "#0d0d0f", "#020203", 0.1),
    ink: "#F6F5F3",
    inkMuted: "rgba(246,245,243,0.56)",
    line: "rgba(250,7,23,0.22)",
    swatch: "#0f0f11",
    glow: "rgba(250,7,23,0.16)"
  },
  {
    id: "graphite",
    name: tr("Графит"),
    background: lit("#3a3a40", "#232327", "#111113", 0.13),
    ink: "#F6F5F3",
    inkMuted: "rgba(246,245,243,0.58)",
    line: "rgba(255,255,255,0.085)",
    swatch: "#2a2a2f",
    glow: "rgba(160,160,175,0.20)"
  },
  {
    id: "titanium",
    name: tr("Титан"),
    background: lit("#a19d96", "#6a6762", "#33322e", 0.3),
    ink: "#FCFBF9",
    inkMuted: "rgba(252,251,249,0.7)",
    line: "rgba(255,255,255,0.12)",
    swatch: "#76736e",
    glow: "rgba(205,198,188,0.22)"
  },
  {
    id: "bordeaux",
    name: tr("Бордо"),
    background: lit("#86202b", "#4f0d15", "#1c0306", 0.18),
    ink: "#FFF5F5",
    inkMuted: "rgba(255,245,245,0.64)",
    line: "rgba(255,255,255,0.1)",
    swatch: "#5c111a",
    glow: "rgba(170,25,45,0.34)"
  },
  {
    id: "ivory",
    name: tr("Белая"),
    background: lit("#fbfaf6", "#ece8df", "#d6d0c4", 0.9),
    ink: "#16140F",
    inkMuted: "rgba(22,20,15,0.58)",
    line: "rgba(250,7,23,0.09)",
    swatch: "#ece8df",
    glow: "rgba(255,244,220,0.22)",
    light: true
  }
];

/** Retired colours from earlier versions, shown as their nearest current one. */
const RETIRED: Partial<Record<CardStyle, CardStyle>> = {
  ember: "ardessa",
  sand: "titanium",
  midnight: "obsidian",
  forest: "graphite",
  plum: "bordeaux"
};

/** The overview card: sumi black with a low vermilion sun. */
export const TOTAL_MATERIAL: CardMaterial = {
  id: "graphite",
  name: tr("Все счета"),
  background: [
    // follows the chosen accent colour
    "radial-gradient(75% 65% at 92% 108%, color-mix(in srgb, var(--accent) 42%, transparent), color-mix(in srgb, var(--accent) 8%, transparent) 55%, transparent 75%)",
    "radial-gradient(130% 95% at 0% 0%, rgba(255,255,255,0.11), transparent 52%)",
    "linear-gradient(155deg, #26262a 0%, #141416 48%, #08080a 100%)"
  ].join(", "),
  ink: "#F6F5F3",
  inkMuted: "rgba(246,245,243,0.56)",
  line: "rgba(255,255,255,0.07)",
  swatch: "#1a1a1d",
  glow: "color-mix(in srgb, var(--accent) 30%, transparent)"
};

/** A card in any colour: the same lit slab, built from one hex. */
/** Colours a goal can wear. */
export const GOAL_COLORS = ["#fa0717", "#ff7a59", "#f0b14e", "#3cc896", "#2bb3c0", "#5b8cff", "#8e7ce3", "#e879b9"];

export function customMaterial(hex: string): CardMaterial {
  const v = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.62;
  return {
    id: "graphite",
    name: tr("Свой цвет"),
    background: lit(`color-mix(in srgb, ${hex} 78%, white)`, hex, `color-mix(in srgb, ${hex} 45%, black)`, light ? 0.6 : 0.22),
    ink: light ? "#16140F" : "#FFFAF6",
    inkMuted: light ? "rgba(22,20,15,0.58)" : "rgba(255,250,246,0.7)",
    line: light ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.13)",
    swatch: hex,
    glow: `color-mix(in srgb, ${hex} 35%, transparent)`,
    light
  };
}

export type CardLook = Pick<Wallet, "style" | "customColor" | "pattern" | "design">;

/** Atlas positions are fixed at build time. A backup can only select a known artwork or a local photo id. */
const DEFAULT_ARTWORK = [
  { id: "ivory", name: tr("Дракон"), pos: "var(--art-nocturne) 0% 0% / 201% 201%", color: "#e7bb72", light: false },
  { id: "koi", name: tr("Кои"), pos: "var(--art-nocturne) 100% 0% / 201% 201%", color: "#fa4f52", light: false },
  { id: "midnight", name: tr("Полночь"), pos: "var(--art-nocturne) 0% 100% / 201% 201%", color: "#427ffd", light: false },
  { id: "silk", name: tr("Шёлк"), pos: "var(--art-nocturne) 100% 100% / 201% 201%", color: "#38d5ab", light: false },
  { id: "fuji", name: tr("Фудзи"), pos: "var(--art-east) 0% 0% / 201% 201%", color: "#f35e46", light: false },
  { id: "wave", name: tr("Прибой"), pos: "var(--art-east) 100% 0% / 201% 201%", color: "#6fb5ff", light: false },
  { id: "panther", name: tr("Пантера"), pos: "var(--art-east) 0% 100% / 201% 201%", color: "#e5aa61", light: false },
  { id: "aurora", name: tr("Полярная ночь"), pos: "var(--art-east) 100% 100% / 201% 201%", color: "#54efd8", light: false },
  { id: "crane", name: tr("Журавль"), pos: "var(--art-west) 0% 0% / 201% 201%", color: "#cd914b", light: true },
  { id: "veloce", name: tr("Скорость"), pos: "var(--art-west) 100% 0% / 201% 201%", color: "#ff4658", light: false },
  { id: "orbit", name: tr("Орбита"), pos: "var(--art-west) 0% 100% / 201% 201%", color: "#94cdff", light: false },
  { id: "opal", name: tr("Опал"), pos: "var(--art-west) 100% 100% / 201% 201%", color: "#c5a5ff", light: true },
  { id: "tower", name: "Nightfall", pos: "var(--art-tower) 52% 38% / cover", color: "#fb4057", light: false },
  { id: "metal", name: "Ardessa", pos: "var(--art-metal) center / cover", color: "#cf273a", light: false }
];

/** Keep the rotation for new wallets stable as the studio catalogue grows. */
export function defaultCardArt(walletCount: number) {
  return DEFAULT_ARTWORK[walletCount % DEFAULT_ARTWORK.length].id;
}

export const ARTWORK = [
  { id: "horse", name: tr("Мустанг"), pos: "var(--art-horse) center top / cover", color: "#e5aa61", light: false },
  { id: "falcon", name: tr("Сапсан"), pos: "var(--art-falcon) center top / cover", color: "#94cdff", light: false },
  { id: "summit", name: tr("Вершина"), pos: "var(--art-summit) center top / cover", color: "#ff845e", light: false },
  { id: "whale", name: tr("Глубина"), pos: "var(--art-whale) center top / cover", color: "#54efd8", light: false },
  ...DEFAULT_ARTWORK
];

/** Applying a cover replaces the image source, preserving the selected finish, pattern and layout. */
export function withCardArtwork(look: CardLook, item: typeof ARTWORK[number]): CardLook {
  return {
    ...look, pattern: look.pattern ?? "none", customColor: undefined,
    design: { ...look.design, art: item.id, photo: undefined, crop: undefined }
  };
}

const hex = (color?: string) => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined;
export function materialFor(w: CardLook): CardMaterial {
  const design = w.design;
  const own = hex(w.customColor);
  const base = own ? customMaterial(own) : materialOf(w.style);
  const photo = design?.photo && /^p-[\w-]+$/.test(design.photo);
  const art = ARTWORK.find(a => a.id === design?.art);
  const accent = hex(design?.accent) ?? art?.color ?? base.swatch;
  if (!art && !photo) return { ...base, design, accent, pattern:w.pattern };
  const light = !photo && !!art?.light;
  const ink = light ? "#1e1922" : "#ffffff";
  const tint = light ? "255,249,242" : "2,7,16";
  const underlay = photo ? "var(--art-photo,linear-gradient(#142132,#060d17)) " +
    Math.min(100, Math.max(0, Number(design?.crop ?? 50) || 0)) + "% " +
    Math.min(100, Math.max(0, Number(design?.crop ?? 50) || 0)) + "% / cover" : art!.pos;
  const background = [
    "linear-gradient(90deg,rgba(" + tint + "," + (photo ? ".78" : ".54") + "),rgba(" + tint + ",.32) 40%,transparent 86%)",
    "linear-gradient(0deg,rgba(" + tint + ",.56),transparent 42%,transparent 76%,rgba(" + tint + ",.22))",
    underlay + " no-repeat"
  ].join(", ");
  return { ...base, name: photo ? tr("Моё фото") : art!.name, design, pattern:w.pattern ?? "none", accent, light, ink, background,
    inkMuted:light ? "#39303b" : "#f2f5fc", line:light ? "#20152527" : "#fff3", glow:accent + "5c", swatch:accent };
}

export function materialOf(style: CardStyle): CardMaterial {
  const id = RETIRED[style] ?? style;
  return CARD_MATERIALS.find((m) => m.id === id) ?? CARD_MATERIALS[0];
}
