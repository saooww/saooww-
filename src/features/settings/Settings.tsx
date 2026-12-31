import "../more/profile.css";
import { matchesSetting } from "../more/profileTools";
import { profileShortcuts } from "../more/shortcuts";
import { usePrivateText } from "../../ui/privateText";
import { showcase, exitShowcase } from "../../store/showcase";
import { flushPersist, storageHealthy } from "../../store/storage";
import { useEffect, useRef, useState } from "react";
import { useLedger, useToday } from "../../store/hooks";
import { Money } from "../../ui/Money";
import { ALargeSmall, ChevronRight, Search, X, Smartphone, SlidersHorizontal, ArrowUp, Eye, Archive, Calendar, Zap, ClipboardPaste, Coins, Copy, Database, EyeOff, Globe, Landmark, RefreshCw, Share, ShieldCheck, Hash, HardDriveDownload, Info, Moon, Music, Palette, RotateCcw, Shapes, Sparkles, Trash2, Type, Upload, Vibrate, WalletCards } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { startOfMonth, formatDate, formatDateTime, pluralN } from "../../lib/dates";
import { refreshRatesIfStale } from "../../lib/rates";
import { haptic } from "../../lib/haptics";
import { setSounds, soundSupported, useSounds } from "../../lib/interfaceSounds";
import { CURRENCIES, currencySymbol, formatMoney } from "../../lib/money";
import { useData, exportJSON, parseImport, listBackups, freshData, wipeDevice, type BackupEntry } from "../../store/store";
import { storageStatus, type StorageStatus } from "../../store/storage";
import type { BackupArchive } from "../../lib/backupArchive";
import { BackupPassword } from "./BackupPassword";
import { canProtect, ProtectedFile } from "../../lib/protectedBackup";
import { BackupActionError, inspectProtectedBackup, inspectBackup, replaceWithBackup, saveLocalCopy, verifyPersisted } from "./restore";
import { exportNotice, isEmbedded, saveBackupFile } from "../../lib/backupFile";
import type { AppData, Settings } from "../../store/types";
import { nav, useUI } from "../../store/ui";
import { LifeScreen as Screen } from "../planner/LifeScreen";
import { Avatar, IconButton, FormRow, Group, IconChip, Row, Segmented, SwitchRow, Toggle, inputCls } from "../../ui/primitives";
import { Insignia, Engraving } from "../../ui/Signature";
import { FullLogo } from "../../ui/Brand";
import { Facet } from "../../ui/Facet";
import { ShortcutMark } from "../more/ShortcutMark";
import { Sheet, SheetAction, useSheet } from "../../ui/Sheet";
import { NUMBER_FONTS, type NumberFont } from "../../ui/numFont";
import { NEW_ACCENTS, PALETTES, paletteOf, type PaletteId } from "../../ui/palettes";
import { SecuritySettings } from "../lock/SecuritySettings";
import { WidgetExport } from "./WidgetExport";
import { StatementCheck } from "./StatementCheck";
import { LANGS, getLang, langInfo, languageName, switchLanguage, tr, type Lang } from "../../i18n/i18n";

function SettingHeading({ icon, text }: { icon: string; text: string }) {
  return <span data-setting={icon} className="af-life-setting-heading"><ShortcutMark name={icon} size={25}/>{text}</span>;
}

const offlineBundle = typeof location !== "undefined" && location.protocol === "file:";

interface SettingLink {
  key: string;
  label: string;
  title: string;
  sub: string;
  icon: typeof Palette;
  section?: string;
}

/** Keep live search local. A keystroke shouldn't re-render every theme preview and widget. */
function SettingsIndex({links, terms, jump, inputRef}: {
  links: SettingLink[];
  terms: Record<string,string[]>;
  jump: (key:string)=>void;
  inputRef: React.RefObject<HTMLInputElement>;
}) {
  const [query, setQuery] = useState("");
  const searching = !!query.trim();
  const matches = links.filter(item => searching
    ? matchesSetting(query, item.label, item.title, item.section && item.section !== "system" ? "" : item.sub, ...terms[item.key] ?? [])
    : !item.section);
  const results = matches.filter(item => !matches.some(child => child.section === item.key && child.key !== item.key));
  function choose(key: string) {
    if (!searching) return jump(key);
    inputRef.current?.blur();
    setQuery("");
    // Wait for the default index height before positioning the selected control.
    requestAnimationFrame(() => { if (inputRef.current) jump(key); });
  }
  return <>
    <div className="settings-find">
      <Facet name="search" size={22} tone="silver"/>
      <input ref={inputRef} type="search" autoComplete="off" enterKeyHint="search" value={query} aria-label={tr("Поиск по настройкам")} placeholder={tr("Поиск по настройкам")}
        onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{
          if (event.key === "Escape" && query) {event.stopPropagation(); setQuery("");}
          if (event.key === "Enter" && results.length && !event.nativeEvent.isComposing) {event.preventDefault(); choose(results[0].key);}
        }}/>
      {query && <IconButton icon={X} label={tr("Очистить")} onClick={()=>{setQuery("");inputRef.current?.focus();}}/>}
    </div>
    <nav className="personal-index" data-filtering={searching} aria-label={tr("Разделы настроек")}>
      {!results.length && <span role="status" className="p-3 text-subhead text-ink-2">{tr("Ничего не найдено")}</span>}
      {results.map(({key, section, label, title, sub, icon: Icon}) => (
        <button type="button" aria-label={label} key={key} data-section={section ?? key} onClick={() => choose(key)}>
          <ShortcutMark name={section && section!=="system" ? section : key} icon={Icon} />
          <span className="min-w-0 flex-1">
            <span className="block text-body font-semibold">{title}</span>
            <span className="mt-1 block text-footnote text-ink-2">{sub}</span>
          </span>
          <ChevronRight className="text-ink-3" size={17} />
        </button>
      ))}
    </nav>
  </>;
}

export function SettingsScreen({section}: {section?: string}) {
  const s = useData((st) => st.settings);
  const wallets = useData((st) => st.wallets);
  const update = useData((st) => st.updateSettings);
  const scroll = useRef<HTMLDivElement>(null);
  const today = useToday();
  const inputRef = useRef<HTMLInputElement>(null);
  const display = usePrivateText();
  const sounds = useSounds(state=>state.enabled);
  const amountPreview = s.hideAmounts ? "••••" : formatMoney(1234567, {currency: s.baseCurrency});
  const quick = profileShortcuts();
  const active = wallets.filter(w => !w.archived);
  const terms:Record<string,string[]> = {
    size:[tr("Крупный"),tr("Огромный")],
    font:[tr("Цифры")],
    accent:[tr("Цвет акцента")],
    style:[tr("Кино"),tr("Стекло"),tr("Компакт")],
    palette:[tr("Тема"),tr("Режим"),tr("Тёмный"),tr("Светлый"),tr("Темы, свой цвет, шрифт цифр"),tr("Стиль"),tr("Текст"),tr("Анимации"),tr("Быстрая смена счёта"),tr("Тактильный отклик"),tr("Звуки интерфейса"),tr("Акцент")],
    home:[tr("Открывать"),tr("Новый расход"),tr("Профиль"),tr("Главная"),tr("Быстрые действия")],
    wallet:[tr("Основная валюта"),tr("Курсы валют"),tr("Категории"),tr("Счёт по умолчанию")],
    lock:[tr("Блокировать"),tr("Скрывать при запуске"),"Face ID","PIN"],
    backup:[tr("Импорт"),tr("Экспорт"),"JSON","CSV",tr("Данные")],
    categories:[tr("Дата"),tr("Числа"),tr("Копейки")],
    widgets:[tr("Сегодня"),tr("Платёж"),tr("Английский"),"iOS","WidgetKit"]
  };
  const links = [
    {key:"palette", label:tr("Внешний вид"), title:tr("Оформление"), sub: [paletteOf(s.palette).name, NUMBER_FONTS.find(f=>f.id===s.numberFont)?.label].join(" · "), icon:Palette},
    {key:"home", label:tr("Быстрый запуск"), title:tr("Быстрый запуск"), sub:s.launchAction==="expense"?tr("Новый расход"):tr("Главная"), icon:Zap},
    {key:"lock", label:tr("Доступ"), title:tr("Приватность и защита"), sub:tr("Скрыть суммы") + " · " + tr("Код-пароль"), icon:ShieldCheck},
    {key:"backup", label:tr("Копии"), title:tr("Резервные копии"), sub:tr("Сохранить или восстановить"), icon:Database},
    {key:"wallet", label:tr("Финансы"), title:tr("Счета и валюта"), sub:tr("Кошельки") + " · " + wallets.filter(w=>!w.archived).length + " · " + s.baseCurrency, icon:WalletCards},
    ...(!isEmbedded() ? [{key:"widgets",label:tr("Открыть виджеты"),title:tr("Виджеты iPhone"),sub:tr("Сегодня, платёж и английский"),icon:Smartphone}] : []),
    {key:"categories", label:tr("Форматы"), title:tr("Форматы"), sub:amountPreview + " · " + formatDate(today), icon:Hash}
  ];
  // Jump directly to a control for a specific query. Section links stay short at rest.
  const direct: [string, string, string, typeof Palette][] = [
    ["palette","style",tr("Стиль"),Palette],
    ["palette","accent",tr("Акцент"),Sparkles],
    ["palette","font",tr("Шрифт сумм"),Type],
    ["palette","size",tr("Текст"),ALargeSmall],
    ["palette","motion",tr("Анимации"),Sparkles],
    ["palette","vibration",tr("Тактильный отклик"),Vibrate],
    ["palette","sound",tr("Звуки интерфейса"),Music],
    ["wallet","base",tr("Основная валюта"),Coins],
    ["wallet","rates",tr("Курсы валют"),Hash],
    ["wallet","categoryList",tr("Категории"),Shapes],
    ["home","shortcut",tr("Кнопка в профиле"),SlidersHorizontal],
    ["home","layout",tr("Настроить главную"),SlidersHorizontal],
    ["lock","hide",tr("Скрыть суммы"),EyeOff],
    ["lock","onLaunch",tr("Скрывать при запуске"),EyeOff],
    ["categories","date",tr("Дата"),Calendar],
    ["categories","number",tr("Числа"),Hash],
    ["categories","fraction",tr("Копейки"),Palette]
  ];
  if (s.animations) direct.push(["palette","camera",tr("Быстрая смена счёта"),Sparkles]);
  if (active.length) direct.push(["wallet","default",tr("Счёт по умолчанию"),WalletCards]);
  const index = [...links,
    {key:"language",label:tr("Выбрать язык"),title:tr("Язык"),sub:langInfo().name,icon:Globe,section:"system"},
    {key:"about",label:tr("Версия"),title:tr("Версия"),sub:__APP_VERSION__,icon:Info,section:"system"},
    ...direct.map(([section,key,title,icon])=>({
      section,key,label:title,title,icon,sub:links.find(link=>link.key===section)!.title
    }))
  ];
  function jump(key:string) {
    if (key === "language") { pickLanguage(); return; }
    if (key === "backup") { nav.push("data"); return; }
    if (key === "categoryList") { nav.push("categories"); return; }
    if (key === "rates") { nav.push("currencies"); return; }
    if (key === "layout") { nav.sheet("homeLayout"); return; }
    const root = scroll.current;
    const anchor = Array.from(root?.querySelectorAll<HTMLElement>("[data-setting]") ?? []).find(el => el.dataset.setting === key);
    if (!anchor || !root) return;
    const target = anchor.closest<HTMLElement>("label") ?? anchor.closest<HTMLElement>(".optics-group-material > div") ?? anchor;
    target.tabIndex = -1;
    target.focus({preventScroll:true});
    const inset = parseFloat(getComputedStyle(root).paddingTop);
    root.scrollTo({ top: root.scrollTop + target.getBoundingClientRect().top - root.getBoundingClientRect().top - inset - 12,
      behavior: s.animations && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
  }
  useEffect(() => {
    if (!section) return;
    const frame = requestAnimationFrame(() => jump(section));
    return () => cancelAnimationFrame(frame);
  }, [section]);

  return (
    <Screen title={tr("Настройки")} scrollRef={scroll} className="personal-settings profile-settings"
      actions={<IconButton icon={Search} label={tr("Найти настройку")} onClick={()=>{
        scroll.current?.scrollTo({top:0});
        inputRef.current?.focus({preventScroll:true});
      }}/>}>
      <div className="flex flex-col gap-5">
        <Group>
          <div className="af-life-account-row signature-settings flex items-center gap-3 px-4 py-5">
            <Engraving />
            <Avatar name={s.name || tr("Я")} size={48} />
            <div className="min-w-0 flex-1">
              <div className="text-caption text-ink-2">{tr("Как к вам обращаться")}</div>
              <input aria-label={tr("Как к вам обращаться")} value={s.name} onChange={(e) => update({ name: e.target.value })} placeholder={tr("Ваше имя")} maxLength={30} className={cn(inputCls, "text-headline font-semibold")} />
            </div>
            <Insignia />
          </div>
        </Group>

        <SettingsIndex links={index} terms={terms} jump={jump} inputRef={inputRef}/>
        <Group>
          <Row leading={<Facet name="globe" tone="silver" size={30}/>} title={tr("Язык")} value={langInfo().name} chevron onClick={pickLanguage} />
        </Group>

        <Group header={<SettingHeading icon="wallet" text={tr("Деньги")} />}>
          <FormRow label={<span data-setting="base" className="flex items-center gap-3"><Facet name="money" tone="mint" size={30}/>{tr("Основная валюта")}</span>}>
            <select
              value={s.baseCurrency}
              onChange={(e) => {
                const next = e.target.value;
                // keep existing rates meaningful only when switching away from RUB is explicit
                update({ baseCurrency: next, rates: {} });
                if (!offlineBundle && useData.getState().settings.autoRates) {
                  void refreshRatesIfStale(true);
                  nav.toast(tr("Основная валюта — {0}. Курсы ЦБ пересчитаются сами.", next));
                } else nav.toast(tr("Основная валюта — {0}. Задайте курсы для остальных валют.", next));
              }}
              className={cn(inputCls, "appearance-none text-right")}
              dir="rtl"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {`\u200e${c.code} · ${c.symbol}\u200e`}
                </option>
              ))}
            </select>
          </FormRow>
          {active.length > 0 && <FormRow label={<span data-setting="default">{tr("Счёт по умолчанию")}</span>} className="profile-dropdown">
            <select aria-label={tr("Счёт по умолчанию")} value={active.find(w=>w.id===s.defaultWalletId)?.id ?? ""}
              onChange={e=>update({defaultWalletId:e.target.value || undefined})}>
              <option value="">{tr("Первый доступный")}</option>
              {active.map(w=><option value={w.id} key={w.id}>{display(w.name)} · {w.currency}</option>)}
            </select>
          </FormRow>}
          <Row leading={<Facet name="transfer" tone="ice" size={30}/>} title={tr("Курсы валют")} value={Object.keys(s.rates).length ? `${Object.keys(s.rates).length}` : tr("не заданы")} chevron onClick={() => nav.push("currencies")} />
          <Row leading={<Facet name="widgets" tone="silver" size={30}/>} title={tr("Категории")} chevron onClick={() => nav.push("categories")} />
          <Row leading={<Facet name="wallet" tone="mint" size={30}/>} title={tr("Кошельки")} value={String(wallets.filter((w) => !w.archived).length)} chevron onClick={() => nav.tab("wallets")} />
        </Group>

        <Group header={<SettingHeading icon="palette" text={tr("Оформление")} />}>
          <div className="personal-appearance">
            <FullLogo size={12} layout="row" />
            <span className="mb-1 mt-9 block text-footnote">{tr("Пример суммы")}</span>
            <Money className="num-display text-title-1" privacy value={1234567} currency={s.baseCurrency} />
          </div>
          <ThemeGallery value={paletteOf(s.palette).id} onChange={(palette) => update({ palette, accent: palette === "ardessa" ? "ardessa" : "theme" })} />
          {!paletteOf(s.palette).mode && (
            <SwitchRow
              icon={Moon}
              label={tr("Режим")}
              width="lg"
              value={s.theme}
              onChange={(theme) => update({ theme })}
              options={[
                { value: "dark", label: tr("Тёмный") },
                { value: "light", label: tr("Светлый") },
                { value: "system", label: tr("Авто") }
              ]}
            />
          )}
          <AccentPicker value={s.accent} custom={s.customAccent} themeAccent={paletteOf(s.palette).accent} onChange={(accent, customAccent) => update(customAccent ? { accent, customAccent } : { accent })} />
          <SwitchRow icon={Palette} label={<span data-setting="style">{tr("Стиль")}</span>} width="lg" value={s.appearance ?? "cinema"}
            onChange={(appearance) => update({ appearance })}
            options={[{ value: "cinema", label: tr("Кино") }, { value: "glass", label: tr("Стекло") }, { value: "compact", label: tr("Компакт") }]} />
          <NumberFontPicker value={s.numberFont} onChange={(numberFont) => update({ numberFont })} />
          <SwitchRow
            icon={ALargeSmall}
            label={<span data-setting="size">{tr("Текст")}</span>}
            width="lg"
            value={s.textSize}
            onChange={(textSize) => update({ textSize })}
            options={[
              { value: "m", label: tr("Обычный") },
              { value: "l", label: tr("Крупный") },
              { value: "xl", label: tr("Огромный") }
            ]}
          />
          <FormRow label={<span data-setting="motion" className="flex items-center gap-3"><Facet name="spark" size={30}/>{tr("Анимации")}</span>}>
            <Toggle checked={s.animations} onChange={(v) => update({ animations: v })} label={tr("Анимации")} />
          </FormRow>
          {s.animations && <FormRow label={<span data-setting="camera">{tr("Быстрая смена счёта")}</span>}>
            <Toggle checked={!!s.quickCamera} onChange={(quickCamera) => update({ quickCamera })} label={tr("Быстрая смена счёта")} />
          </FormRow>}
          <FormRow label={<span data-setting="vibration" className="flex items-center gap-3"><IconChip icon={Vibrate} size={30} />{tr("Тактильный отклик")}</span>}>
            <Toggle checked={s.haptics} onChange={(v) => update({ haptics: v })} label={tr("Тактильный отклик")} />
          </FormRow>
          <FormRow label={<span data-setting="sound" className="flex items-center gap-3"><IconChip icon={Music} size={30} />{tr("Звуки интерфейса")}</span>}>
            <Toggle checked={sounds} onChange={setSounds} disabled={!sounds && !soundSupported()} label={tr("Звуки интерфейса")} />
          </FormRow>
          <p className="px-4 pb-3 text-footnote text-ink-2">
            {!soundSupported() ? tr("В этом браузере звуки недоступны.") :
              tr("Короткие сигналы при первом касании и сохранении операций и целей. При скрытых суммах звуки отключены.")}
          </p>
        </Group>

        <Group header={<SettingHeading icon="home" text={tr("Запуск")} />} footer={s.launchAction === "expense" ? tr("При открытии сразу появляется ввод расхода — сумма, категория, готово. Закройте его, чтобы попасть на главную.") : tr("Самый быстрый способ записывать траты — открывать сразу ввод расхода.")}>
          <FormRow label={<span data-setting="shortcut">{tr("Кнопка в профиле")}</span>} className="profile-dropdown">
            <select aria-label={tr("Кнопка в профиле")} value={quick.find(q=>q.key===s.profileShortcut)?.key ?? "home"}
              onChange={e=>update({profileShortcut:quick.find(q=>q.key===e.target.value)?.key})}>
              {quick.map(q=><option value={q.key} key={q.key}>{q.title}</option>)}
            </select>
          </FormRow>
          <Row leading={<Facet name="home" tone="red" size={30}/>} title={tr("Настроить главную")} chevron onClick={()=>nav.sheet("homeLayout")} />
          <SwitchRow
            icon={Zap}
            label={tr("Открывать")}
            value={s.launchAction}
            onChange={(launchAction) => update({ launchAction })}
            options={[
              { value: "home", label: tr("Главную") },
              { value: "expense", label: tr("Новый расход") }
            ]}
          />
        </Group>

        {!isEmbedded() && <div data-setting="widgets"><WidgetExport key={String(s.hideAmounts)} /></div>}

        <Group header={<SettingHeading icon="categories" text={tr("Форматы")} />} >
          <div className="px-4 py-4">
            <p className="text-subhead text-ink-2">{tr("Пример")}</p>
            <div className="num-display my-1 text-title-1">{amountPreview}</div>
            <p className="text-footnote text-ink-2">{formatDate(today, {year:"always"})}</p>
          </div>
          <SwitchRow icon={Calendar} label={<span data-setting="date">{tr("Дата")}</span>} width="sm" value={s.dateStyle} onChange={(dateStyle) => update({ dateStyle })} options={[{ value: "short", label: tr("21 окт") }, { value: "numeric", label: "21.10.26" }]} />
          <SwitchRow icon={Hash} label={<span data-setting="number">{tr("Числа")}</span>} width="sm" value={s.numberFormat} onChange={(numberFormat) => update({ numberFormat })} options={[{ value: "ru", label: "1 234,5" }, { value: "en", label: "1,234.5" }]} />
          <SwitchRow icon={Palette} label={<span data-setting="fraction">{tr("Копейки")}</span>} width="lg" value={s.kopecks} onChange={(kopecks) => update({ kopecks })} options={[{ value: "auto", label: tr("Авто") }, { value: "always", label: tr("Всегда") }, { value: "never", label: tr("Нет") }]} />
        </Group>

        <Group header={<SettingHeading icon="lock" text={tr("Приватность")} />} footer={tr("Скрытые суммы заменяются точками на картах, в капитале и целях. Коснитесь «глаза» на карте, чтобы переключить.")}>
          <FormRow label={<span data-setting="hide" className="flex items-center gap-3"><IconChip icon={EyeOff} size={30} />{tr("Скрыть суммы")}</span>}>
            <Toggle checked={s.hideAmounts} onChange={(v) => update({ hideAmounts: v })} label={tr("Скрыть суммы")} />
          </FormRow>
          <FormRow label={<span data-setting="onLaunch">{tr("Скрывать при каждом запуске")}</span>}>
            <Toggle checked={s.hideOnLaunch} onChange={(v) => update({ hideOnLaunch: v })} label={tr("Скрывать при запуске")} />
          </FormRow>
          <div className="personal-security flex items-center justify-between gap-3 p-4">
            <div>
              <div className="text-footnote text-ink-2">{tr("Пример суммы")}</div>
              <Money value={1234567} currency={s.baseCurrency} className="text-title-2" />
            </div>
            {s.hideAmounts ? <EyeOff size={20} /> : <Eye size={20} />}
          </div>
        </Group>

        {!showcase && <SecuritySettings />}

        <Group header={<SettingHeading icon="backup" text={tr("Данные")} />}>
          <Row leading={<ShortcutMark name="backup" size={30}/>} title={tr("Резервные копии и данные")} chevron onClick={() => nav.push("data")} />
        </Group>

        <Group footer={offlineBundle ? tr("Курсы задаются вручную.") : tr("Ardessa хранит все данные только на этом устройстве. На сервер уходит только запрос курсов валют ЦБ — без ваших данных. Чтобы перенести данные на другое устройство, сохраните копию в Файлы и загрузите её там.")}>
          <div data-setting="about"><Row icon={Info} title={tr("Версия")} value={__APP_VERSION__} /></div>
        </Group>

        <button className="mx-auto flex min-h-11 items-center gap-2 text-subhead font-semibold text-ink-2" onClick={()=>scroll.current?.scrollTo({top:0})} type="button"><ArrowUp size={16}/>{tr("Наверх")}</button>
        <div className="flex justify-center pb-2 pt-4 opacity-90">
          <FullLogo size={17} />
        </div>
      </div>
    </Screen>
  );
}

export function CurrenciesScreen() {
  const s = useData((st) => st.settings);
  const wallets = useData((st) => st.wallets);
  const update = useData((st) => st.updateSettings);
  const automatic = s.autoRates && !offlineBundle;
  const used = new Set([...wallets.map((w) => w.currency), ...Object.keys(s.rates)]);
  used.delete(s.baseCurrency);
  const [extra, setExtra] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const list = [...new Set([...used, ...extra])];
  const available = CURRENCIES.filter((c) => c.code !== s.baseCurrency && !list.includes(c.code));

  const refresh = async () => {
    setBusy(true);
    const r = await refreshRatesIfStale(true);
    setBusy(false);
    if (r === "updated") nav.toast(tr("Курсы обновлены"), { tone: "positive" });
    else nav.toast(tr("Не удалось загрузить курсы — проверьте интернет"), { tone: "warning" });
  };

  return (
    <Screen title={tr("Курсы валют")} large>
      <div className="flex flex-col gap-5">
        <Group
          footer={
            automatic
              ? s.ratesDate
                ? tr("Официальные курсы ЦБ РФ на {0}. Обновляются сами раз в день, когда есть интернет.", formatDate(s.ratesDate, { year: "auto" }))
                : tr("Курсы ЦБ РФ загрузятся, когда появится интернет.")
              : tr("Курсы задаются вручную.")
          }
        >
          {!offlineBundle && <FormRow label={<span className="flex items-center gap-3"><IconChip icon={Landmark} size={30} />{tr("Курсы ЦБ автоматически")}</span>}>
            <Toggle
              checked={automatic}
              onChange={(v) => {
                update({ autoRates: v });
                if (v) void refreshRatesIfStale(true);
              }}
              label={tr("Курсы ЦБ автоматически")}
            />
          </FormRow>}
          {automatic && <Row icon={RefreshCw} title={busy ? tr("Обновляем…") : tr("Обновить сейчас")} onClick={busy ? undefined : refresh} />}
        </Group>

        <Group footer={tr("Сколько {0} стоит одна единица валюты. Без курса суммы в этой валюте не попадают в общий баланс и аналитику — мы не складываем разные валюты наугад.", s.baseCurrency)}>
          {list.length === 0 && <div className="px-4 py-4 text-callout text-ink-2">{tr("Все кошельки в")}{" "}{s.baseCurrency}{tr(". Курсы не нужны.")}</div>}
          {list.map((code) => (
            <FormRow key={`${code}-${s.rates[code] ?? ""}`} label={<span className="tnum">1 {code} =</span>}>
              <input
                inputMode="decimal"
                defaultValue={s.rates[code] ? String(s.rates[code]).replace(".", ",") : ""}
                placeholder={tr("не задан")}
                readOnly={automatic && !!s.rates[code]}
                onFocus={() => automatic && s.rates[code] && nav.toast(tr("Чтобы задать курс вручную, выключите курсы ЦБ"))}
                onBlur={(e) => {
                  if (automatic && s.rates[code]) return;
                  const v = Number(e.target.value.replace(",", ".").replace(/\s/g, ""));
                  const rates = { ...s.rates };
                  if (v > 0) rates[code] = v;
                  else delete rates[code];
                  update({ rates });
                }}
                className={cn(inputCls, "num text-right")}
              />
              <span className="ml-1.5 text-ink-2">{currencySymbol(s.baseCurrency)}</span>
            </FormRow>
          ))}
        </Group>
        {available.length > 0 && (
          <Group header={tr("Добавить валюту")}>
            <div className="flex flex-wrap gap-2 p-3">
              {available.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => {
                    setExtra((x) => [...x, c.code]);
                    if (automatic) {
                      update({ rates: { ...s.rates } });
                      void refreshRatesIfStale(true, [c.code]);
                    }
                  }}
                  className="h-8 rounded-full tile px-3 text-subhead font-medium active:opacity-60"
                >
                  {c.code} {c.symbol}
                </button>
              ))}
            </div>
          </Group>
        )}
      </div>
    </Screen>
  );
}

export function CategoriesScreen() {
  const categories = useData((s) => s.categories);
  const transactions = useData((s) => s.transactions);
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [showArchived, setShowArchived] = useState(false);
  const [query, setQuery] = useState("");
  const q = query.trim().toLocaleLowerCase();
  const matches = (c: { name: string }) => c.name.toLocaleLowerCase().includes(q);
  const today = useToday();
  const {entries, skipped} = useLedger();
  const hide = useData(s => s.settings.hideAmounts);
  const base = useData(s => s.settings.baseCurrency);
  const totals = new Map<string,number>();
  const from = startOfMonth(today);
  for (const e of entries) {
    const id = e.tx.categoryId;
    if (id && e.tx.kind === kind && e.day >= from && e.day <= today) totals.set(id, (totals.get(id) ?? 0) + e.base);
  }
  const counts = new Map<string, number>();
  for (const t of transactions) if (t.categoryId) counts.set(t.categoryId, (counts.get(t.categoryId) ?? 0) + 1);
  const list = categories.filter((c) => c.kind === kind && !c.archived && matches(c));
  if (!hide && !skipped) list.sort((a,b) => (totals.get(b.id) ?? 0) - (totals.get(a.id) ?? 0));
  const archived = categories.filter((c) => c.kind === kind && c.archived && matches(c));

  return (
    <Screen title={tr("Категории")} className="personal-categories" actions={<button type="button" className="h-9 px-1 text-body font-semibold text-accent-ink" onClick={() => nav.sheet("category", { kind })}>{tr("Добавить")}</button>}>
      <div className="px-4 pb-4">
        <Segmented value={kind} onChange={v => { setKind(v); setQuery(""); }} options={[{ value: "expense", label: tr("Расходы") }, { value: "income", label: tr("Доходы") }]} />
      </div>
      <div className="px-4 pb-3">
        <input type="search" aria-label={tr("Поиск категорий")} placeholder={tr("Поиск категорий")} className="nf-search"
          value={query} onChange={e => setQuery(e.target.value)} />
      </div>
      {q && !list.length && !archived.length && <p className="px-5 py-3 text-subhead text-ink-2">{tr("Ничего не найдено")}</p>}
      {list.length > 0 && <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-3">
        <h2 className="font-semibold">{kind==="income"?tr("Источники дохода"):tr("Категории расходов")}</h2>
        {!hide && !skipped && <span className="text-footnote text-ink-2">{tr("За этот месяц")}</span>}
      </div>}
      <Group>
        {list.map((c) => (
          <Row
            key={c.id}
            leading={<IconChip name={c.icon} color={c.color} size={34} />}
            title={<span className="block whitespace-normal [overflow-wrap:anywhere]">{c.name}</span>}
            value={!hide && !skipped && totals.has(c.id) ? <Money value={totals.get(c.id)!} currency={base} className="text-subhead" /> : undefined}
            subtitle={counts.get(c.id) ? pluralN(counts.get(c.id)!, ["операция", "операции", "операций"]) : ""}
            chevron
            onClick={() => nav.sheet("category", { editId: c.id })}
          />
        ))}
      </Group>
      {archived.length > 0 && (
        <div className="mt-5">
          <button type="button" onClick={() => setShowArchived((v) => !v)} className="flex items-center gap-2 px-5 pb-2 text-footnote font-medium text-ink-2">
            <Archive size={14} />{tr("Скрытые ·")}{" "}{archived.length}
          </button>
          {showArchived && (
            <Group footer={tr("Скрытые категории не предлагаются при вводе, но остаются в истории и аналитике.")}>
              {archived.map((c) => (
                <Row key={c.id} iconName={c.icon} title={c.name} trailing={<button type="button" className="text-subhead font-semibold text-accent-ink" onClick={() => useData.getState().updateCategory(c.id, { archived: false })}>{tr("Вернуть")}</button>} />
              ))}
            </Group>
          )}
        </div>
      )}
    </Screen>
  );
}

export function DataScreen() {
  if (showcase) return (
    <Screen title={tr("Демонстрационные данные")}>
      <Group footer={tr("Демо откроется отдельно. Изменения в нём действуют до перезагрузки.")}>
        <Row leading={<Facet name="spark" size={30}/>} title={tr("Выйти из демо")} onClick={exitShowcase} />
      </Group>
    </Screen>
  );
  return <PersonalData />;
}

function PersonalData() {
  const meta = useData((s) => s.meta);
  const counts = useData((s) => ({ tx: s.transactions.length, wallets: s.wallets.length }));
  const autoOn = useData((s) => s.settings.autoBackup);
  const lastExternal = useData((s) => s.settings.lastExternalBackup);
  const file = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [includePhotos,setIncludePhotos] = useState(true);
  const [passwordPrompt,setPasswordPrompt] = useState<"new" | ProtectedFile | null>(null);
  const visible = useUI(s=>!s.locked && s.stacks[s.tab].slice(-1)[0]?.name === "data");
  useEffect(()=>{ if (!visible) setPasswordPrompt(null); },[visible]);
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [unreadable, setUnreadable] = useState(false);
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const embedded = isEmbedded();

  const refresh = () => {
    listBackups().then((entries) => {
      setBackups(entries);
      setUnreadable(false);
    }).catch(() => {
      setBackups([]);
      setUnreadable(true);
    });
    storageStatus().then(setStatus);
  };
  useEffect(refresh, []);

  const runBackupAction = async (action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setBackupBusy(true);
    try {
      await action();
    } catch (error) {
      nav.toast(error instanceof BackupActionError ? error.message : tr("Не удалось завершить работу с резервной копией"), { tone: "warning" });
    } finally {
      busy.current = false;
      setBackupBusy(false);
    }
  };

  const saveToFiles = (protection?: {password:string}) => runBackupAction(async () => {
    const r = await saveBackupFile(undefined,{includePhotos,protection});
    if (r === "shared" || r === "downloaded") {
      setPasswordPrompt(null);
      haptic("success");
      nav.toast(exportNotice(r), { tone: "positive" });
    } else if (r === "failed") nav.toast(protection ? tr("Не удалось сохранить защищённый файл") : tr("Не получилось сохранить файл — скопируйте копию как текст"), { tone: "warning" });
  });

  const replace = async (data: AppData, message: string, archive?: BackupArchive) => {
    const { previous, applied } = await replaceWithBackup(data, archive);
    useUI.setState({ homeCardIndex: 0 });
    refresh();
    nav.toast(message, {
      tone: "positive",
      action: {
        label: tr("Отменить"),
        run: () => void runBackupAction(async () => {
          if (useData.getState() !== applied) {
            throw new BackupActionError(tr("Данные уже изменились. Предыдущее состояние доступно в локальных копиях."));
          }
          await replaceWithBackup(previous);
          refresh();
        })
      }
    });
  };

  const confirmReplace = (data: AppData, from: string, archive?: BackupArchive) => {
    const existing = useData.getState();
    const ids = new Set(data.transactions.map(tx=>tx.id));
    const missingEntries = existing.transactions.filter(tx=>!ids.has(tx.id)).length;
    const current = new Map(existing.transactions.map(tx => [tx.id, tx]));
    const incoming = data.transactions.filter(tx => !current.has(tx.id)).length;
    const changed = data.transactions.filter(tx => {
      const other = current.get(tx.id);
      return other && (other.amount !== tx.amount || other.toAmount !== tx.toAmount);
    }).length;
    const comparison = tr("Операций только на устройстве — {0}, только в копии — {1}.", missingEntries, incoming) +
      (changed ? tr(" Операций с изменённой суммой — {0}.", changed) : "");
    const detail = archive
      ? tr("Дата копии: {0}. Фото в файле: {1}.", formatDateTime(archive.exportedAt), archive.photos.size)
      : tr("Текстовые копии и старые файлы содержат записи без вложений.");
    const missing = archive?.missingPhotos ? tr(" Фото, которых уже не было на устройстве: {0}.", archive.missingPhotos) : "";
    nav.sheet("confirm", {
      title: tr("Заменить данные {0}?", from),
      message: `${tr("Там {0} и {1}. Текущие данные будут заменены — до этого мы сохраним их резервную копию.", pluralN(data.transactions.length, ["операция", "операции", "операций"]), pluralN(data.wallets.length, ["кошелёк", "кошелька", "кошельков"]))} ${detail}${missing} ${comparison}`,
      confirmLabel: tr("Заменить"),
      onConfirm: () => void runBackupAction(async () => {
        await replace(data, tr("Данные загружены"), archive);
        useUI.getState().popToRoot("more");
      })
    });
  };

  const onFile = (f: File | undefined) => {
    if (!f || busy.current) return;
    void runBackupAction(async () => {
      try {
        setPasswordPrompt(null);
        const {data,archive} = await inspectBackup(f);
        confirmReplace(data, tr("из файла"), archive);
      } catch (error) {
        if (error instanceof ProtectedFile) {
          if (canProtect()) setPasswordPrompt(error);
          else nav.toast(tr("Шифрование недоступно в этом браузере"), {tone:"warning"});
          return;
        }
        nav.toast(tr("Резервная копия повреждена или имеет неподдерживаемый формат"), { tone: "warning" });
      } finally {
        if (file.current) file.current.value = "";
      }
    });
  };

  function unlock(protectedFile: ProtectedFile, password: string) {
    void runBackupAction(async ()=>{
      try {
        const archive = await inspectProtectedBackup(protectedFile,password);
        setPasswordPrompt(null);
        const ui = useUI.getState();
        if (!ui.locked && ui.stacks[ui.tab].slice(-1)[0]?.name === "data") confirmReplace(archive.data,tr("из файла"),archive);
      } catch {
        nav.toast(tr("Неверный пароль или файл повреждён"), {tone:"warning"});
      }
    });
  }

  const copyText = async () => {
    const text = exportJSON();
    try {
      await navigator.clipboard.writeText(text);
      haptic("success");
      nav.toast(tr("Скопировано — {0} КБ текста", Math.max(1, Math.round(text.length / 1024))), { tone: "positive" });
    } catch {
      nav.sheet("backupText", { text });
    }
  };

  const start = () =>
    nav.sheet("confirm", {
      title: tr("Начать с чистого листа?"),
      message: tr("Все операции, кошельки, цели и заметки будут удалены. Категории и настройки останутся. Перед этим мы сохраним резервную копию."),
      confirmLabel: tr("Очистить"),
      onConfirm: () => void runBackupAction(async () => {
        const { settings, categories, meta } = useData.getState();
        const fresh = freshData("empty");
        fresh.categories = categories;
        fresh.settings = {
          ...fresh.settings, ...settings, defaultWalletId: fresh.settings.defaultWalletId,
          name: meta.demo ? "" : settings.name, travelEnglish: undefined
        };
        await replace(fresh, tr("Данные очищены"));
      })
    });

  const usedMb = status?.usage != null ? status.usage / (1024 * 1024) : null;

  return (
    <Screen title={tr("Резервные копии")} className="personal-backup">
      <div className="flex flex-col gap-5">
        <div className="mx-5 border-b border-line pb-5 pt-4">
          <ShortcutMark name="backup" size={42}/>
          <h2 className="mb-1 mt-5 text-title-2 font-semibold">{tr("Данные на этом устройстве")}</h2>
          <p className="text-subhead text-ink-2">{pluralN(counts.wallets,["кошелёк","кошелька","кошельков"])} · {pluralN(counts.tx,["операция","операции","операций"])}</p>
        </div>
        {!embedded && (
          <Group
            header={tr("Экспорт в файл")}
            footer={tr("Обычная копия не зашифрована. Файл содержит финансовые записи и заметки. Проверьте, что он сохранён в личной папке.")}
          >
            <FormRow label={tr("Включить фотографии")}>
              <Toggle checked={includePhotos} disabled={backupBusy} label={tr("Включить фотографии")} onChange={setIncludePhotos}/>
            </FormRow>
            {!includePhotos && <p className="px-4 pb-3 text-footnote text-ink-2">{tr("Без вложений и личных фото на картах")}</p>}
            {passwordPrompt === "new" && visible ? <BackupPassword creating busy={backupBusy}
              submit={password=>void saveToFiles({password})} cancel={()=>setPasswordPrompt(null)}/> : <>
            <Row icon={ShieldCheck} title={tr("Защищённая копия")} subtitle={canProtect() ? tr("Задать пароль для файла") : tr("Шифрование недоступно в этом браузере")}
              onClick={canProtect() ? ()=>{if(!busy.current)setPasswordPrompt("new");} : undefined}/>
            <Row
              icon={Share}
              iconTone="accent"
              title={tr("Сохранить копию в Файлы")}
              subtitle={backupBusy ? tr("Подготавливаем резервную копию…") : lastExternal ? tr("Последний экспорт — {0}", formatDateTime(lastExternal)) : tr("Ещё ни разу")}
              onClick={()=>void saveToFiles()}
            />
            </>}
          </Group>
        )}

        <Group footer={tr("Текстовая копия без шифрования и фотографий. Не передавайте её другим людям. При импорте сначала можно проверить содержимое.") + (meta.importedFromV1 ? tr(" Данные перенесены из прошлой версии приложения.") : "")}>
          <Row icon={Upload} title={tr("Импорт из файла")} subtitle={tr("Из резервной копии Ardessa или Капитала")} onClick={() => file.current?.click()} />
          {passwordPrompt instanceof ProtectedFile && visible && <BackupPassword key="unlock" creating={false} busy={backupBusy}
            cancel={()=>setPasswordPrompt(null)} submit={password=>unlock(passwordPrompt,password)}/>}
          <Row icon={Copy} title={tr("Скопировать как текст")} subtitle={tr("Если сохранить файл не получается")} onClick={copyText} />
          <Row icon={ClipboardPaste} title={tr("Вставить из текста")} subtitle={tr("Восстановить из скопированной копии")} onClick={() => nav.sheet("backupText", { onImport: (data: AppData) => confirmReplace(data, tr("из текста")) })} />
        </Group>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        <StatementCheck busy={backupBusy} commit={(prepare, finish) => void runBackupAction(async () => {
          await replace(prepare(), tr("Операции добавлены"));
          finish();
        })} />

        <Group header={tr("Локальные копии")} footer={tr("Здесь хранятся до трёх последних копий на этом устройстве. Они исчезнут при очистке данных браузера. Для переноса на другой телефон сохраните файл.")}>
          <FormRow label={<span className="flex items-center gap-3"><IconChip icon={HardDriveDownload} size={30} />{tr("Ежедневная копия")}</span>}>
            <Toggle checked={autoOn} onChange={(v) => useData.getState().updateSettings({ autoBackup: v })} label={tr("Ежедневная копия")} />
          </FormRow>
          {unreadable && (
            <p role="alert" className="px-4 py-3 text-footnote text-warning">
              {tr("Не удалось прочитать локальные копии. Сохраните текущие данные в файл.")}
            </p>
          )}
          {backups.map((b, i) => (
            <Row
              key={`${b.at}-${i}`}
              icon={RotateCcw}
              title={formatDateTime(b.at)}
              subtitle={pluralN(b.data.transactions?.length ?? 0, ["операция", "операции", "операций"])}
              onClick={() =>
                nav.sheet("confirm", {
                  title: tr("Восстановить эту копию?"),
                  message: tr("Данные вернутся к состоянию на {0}. Сначала сохраним текущие записи в локальную копию.", formatDateTime(b.at)),
                  confirmLabel: tr("Восстановить"),
                  destructive: false,
                  onConfirm: () => void runBackupAction(() => replace(b.data, tr("Копия восстановлена")))
                })
              }
            />
          ))}
          <Row
            icon={HardDriveDownload}
            title={tr("Сохранить копию сейчас")}
            onClick={() => void runBackupAction(async () => {
              await saveLocalCopy();
              refresh();
              nav.toast(tr("Локальная копия сохранена и проверена"), { tone: "positive" });
            })}
          />
        </Group>

        {status && (status.persisted !== null || usedMb !== null) && (
          <Group
            header={tr("Хранилище")}
            footer={status.persisted === false ? tr("Браузер может очистить данные, если на устройстве кончится место. Установите приложение на экран «Домой» и сохраняйте копию в Файлы.") : tr("Данные хранятся только на этом устройстве.")}
          >
            {status.persisted !== null && <Row icon={ShieldCheck} title={tr("Защита от автоочистки")} value={status.persisted ? tr("Включена") : tr("Нет")} />}
            {usedMb !== null && <Row icon={Database} title={tr("Занято")} value={usedMb < 1 ? tr("{0} КБ", Math.max(1, Math.round(usedMb * 1024))) : tr("{0} МБ", usedMb.toFixed(1).replace(".", ","))} />}
          </Group>
        )}

        <Group footer={tr("Демо откроется отдельно. Изменения в нём действуют до перезагрузки.")}>
          <Row leading={<Facet name="spark" size={30}/>} title={tr("Открыть демо")} onClick={async () => {
            await flushPersist();
            if (!storageHealthy()) return nav.toast(tr("Не удалось сохранить данные"), { tone:"warning" });
            window.location.assign(window.location.pathname + "?demo=1");
          }} />
        </Group>
        <Group header={tr("Начать заново")}>
          <Row icon={Trash2} iconTone="negative" destructive title={tr("Очистить все данные")} onClick={start} />
        </Group>

        <Group footer={tr("Полное удаление стирает данные приложения, фото чеков и копии с этого устройства. Отменить это нельзя.")}>
          <Row
            icon={Trash2}
            iconTone="negative"
            destructive
            title={tr("Стереть всё с устройства")}
            onClick={() =>
              nav.sheet("confirm", {
                title: tr("Стереть всё безвозвратно?"),
                message: tr("Будут удалены данные, настройки, фото чеков и автокопии. Если нужно — сначала сохраните копию в Файлы."),
                confirmLabel: tr("Стереть всё"),
                onConfirm: () => void runBackupAction(async () => {
                  const empty = freshData("empty");
                  try {
                    await wipeDevice(true);
                    setSounds(false);
                    useData.getState().replaceAll(empty);
                    await verifyPersisted(empty);
                  } catch {
                    throw new BackupActionError(tr("Не удалось подтвердить полное удаление данных с устройства."));
                  }
                  useUI.setState({ homeCardIndex: 0 });
                  useUI.getState().popToRoot("more");
                  nav.toast(tr("Все данные стёрты"));
                })
              })
            }
          />
        </Group>
      </div>
    </Screen>
  );
}

/** Shows a backup as selectable text, or takes one pasted back in. */
export function BackupTextSheet({ text, onImport }: { text?: string; onImport?: (data: AppData) => void }) {
  const { close } = useSheet();
  const [value, setValue] = useState(text ?? "");
  const [error, setError] = useState<string | null>(null);
  const reading = !onImport;
  return (
    <Sheet
      title={reading ? tr("Резервная копия") : tr("Вставить копию")}
      left={<SheetAction onClick={close}>{reading ? tr("Готово") : tr("Отмена")}</SheetAction>}
      right={
        reading ? undefined : (
          <SheetAction
            strong
            disabled={!value.trim()}
            onClick={() => {
              try {
                const data = parseImport(value);
                close();
                onImport!(data);
              } catch (e) {
                setError(e instanceof Error ? e.message : tr("Текст не похож на резервную копию"));
              }
            }}
          >{tr("Загрузить")}</SheetAction>
        )
      }
    >
      <div className="flex flex-col gap-3 px-4">
        <p className="text-footnote text-ink-2">
          {reading ? tr("Скопируйте текст в защищённое место. Он не зашифрован и содержит личные данные.") : tr("Вставьте сюда текст, который вы раньше скопировали кнопкой «Скопировать как текст».")}
        </p>
        <textarea
          id="backup-text"
          value={value}
          readOnly={reading}
          onFocus={(e) => reading && e.currentTarget.select()}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          placeholder="{ &quot;app&quot;: &quot;kapital&quot;, … }"
          rows={10}
          className="w-full resize-none panel rounded-md p-3 font-mono text-caption text-ink outline-none"
        />
        {error && <div className="text-footnote text-negative">{error}</div>}
      </div>
    </Sheet>
  );
}

/** Four typefaces for amounts, each tile showing a sample in its own face. */
function NumberFontPicker({ value, onChange }: { value: NumberFont; onChange: (v: NumberFont) => void }) {
  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-3">
        <IconChip icon={Type} size={30} />
        <span data-setting="font" className="text-body">{tr("Цифры")}</span>
      </div>
      <div className="personal-fonts mt-3 grid grid-cols-4 gap-2" role="radiogroup" aria-label={tr("Шрифт сумм")}>
        {NUMBER_FONTS.map((f) => {
          const on = f.id === value;
          return (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                if (!on) haptic();
                onChange(f.id);
              }}
              className={cn("flex h-[68px] flex-col items-center justify-center gap-1 rounded-[14px] transition-colors duration-200", on ? "bg-ink text-ink-inverse" : "tile text-ink")}
            >
              <span data-num={f.id} className="num-display inline-block text-[21px] leading-none" style={{ transform: `scale(${f.scale})` }}>
                1 250
              </span>
              <span className={cn("text-[11px] font-medium", on ? "opacity-70" : "text-ink-2")}>{f.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const ACCENTS: Array<{ id: Settings["accent"]; label: string; color: string }> = [
  { id: "ardessa", label: "Ardessa", color: "#fa0717" },
  { id: "mint", label: tr("Мята"), color: NEW_ACCENTS.mint },
  { id: "iris", label: tr("Ирис"), color: NEW_ACCENTS.iris },
  { id: "copper", label: tr("Медь"), color: NEW_ACCENTS.copper },
  { id: "glacier", label: tr("Лёд"), color: NEW_ACCENTS.glacier },
  { id: "vermilion", label: tr("Киноварь"), color: "#f4532b" },
  { id: "indigo", label: tr("Индиго"), color: "#5b7cfa" },
  { id: "sakura", label: tr("Роза"), color: "#f06a8e" },
  { id: "gold", label: tr("Золото"), color: "#d9a441" }
];

/** Each theme as a tiny screen: its background, a card, the accent and a sphere. */
/** All ten languages, each also named in the current one; choosing restarts the app in it. */
export function pickLanguage() {
  nav.sheet("picker", {
    title: tr("Язык"),
    value: getLang(),
    options: LANGS.map((l) => ({ value: l.id, label: l.name, sub: l.id === getLang() ? undefined : languageName(l.id) })),
    onSelect: (v: string) => {
      if (v !== getLang()) switchLanguage(v as Lang);
    }
  });
}

function ThemeGallery({ value, onChange }: { value: PaletteId; onChange: (v: PaletteId) => void }) {
  return (
    <div className="py-3">
      <div className="flex items-center gap-3 px-4">
        <Facet name="palette" size={30}/>
        <span className="text-body">{tr("Тема")}</span>
      </div>
      <div className="scroll-x mt-2 flex gap-3 px-4 py-1" role="radiogroup" aria-label={tr("Тема оформления")}>
        {PALETTES.map((p) => {
          const on = p.id === value;
          const bg = p.bg ?? "#070708";
          const card = p.surface ?? "#111113";
          const ink = p.mode === "light" ? "#15130f" : "#f5f3f0";
          const accent = p.accent ?? "#fa0717";
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={p.name}
              onClick={() => {
                if (!on) haptic();
                onChange(p.id);
              }}
              className="flex shrink-0 flex-col items-center gap-1.5"
            >
              <span
                className="relative block h-[118px] w-[78px] overflow-hidden rounded-[16px] transition-[outline-color] duration-200"
                style={{ background: bg, outline: `2px solid ${on ? "var(--ink)" : "transparent"}`, outlineOffset: 2, boxShadow: "inset 0 0 0 0.5px var(--line-strong)" }}
              >
                <span className="nf-preview" data-swatch={p.id} style={{ backgroundColor: bg }} />
                <span className="absolute left-2 top-6 h-[5px] w-7 rounded-full bg-white/90" />
                <span className="absolute inset-x-2 bottom-6 h-[22px] rounded-md" style={{ background: card }}>
                  <span className="absolute left-1.5 top-1.5 h-[3px] w-6 rounded-full" style={{ background: ink, opacity: .8 }} />
                  <span className="absolute bottom-1.5 left-1.5 h-[3px] w-9 rounded-full" style={{ background: accent }} />
                </span>
                <span className="absolute bottom-2 left-2 h-2.5 w-10 rounded-full" style={{ background: ink, opacity: .22 }} />
                <span className="absolute bottom-2 right-2 h-2.5 w-2.5 rounded-full" style={{ background: accent }} />
              </span>
              <span className={cn("text-[11px] font-medium", on ? "text-ink" : "text-ink-2")}>{p.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The accent: the theme's own, one of the house colours, or any colour at all. */
function AccentPicker({ value, custom, themeAccent, onChange }: { value: Settings["accent"]; custom?: string; themeAccent?: string; onChange: (v: Settings["accent"], custom?: string) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const options: Array<{ id: Settings["accent"]; label: string; color: string }> = [
    ...(themeAccent ? [{ id: "theme" as const, label: tr("Из темы"), color: themeAccent }] : []),
    ...ACCENTS,
    { id: "custom", label: tr("Свой"), color: custom ?? "#8e7ce3" }
  ];
  const current = value === "theme" && !themeAccent ? "ardessa" : value;
  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-3">
        <Facet name="spark" size={30}/>
        <span data-setting="accent" className="text-body">{tr("Акцент")}</span>
      </div>
      <div className="-mx-1 mt-3 flex flex-wrap gap-1 px-1" role="radiogroup" aria-label={tr("Цвет акцента")}>
        {options.map((a) => {
          const on = a.id === current;
          return (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                if (a.id === "custom") {
                  picker.current?.click();
                  return;
                }
                if (!on) haptic();
                onChange(a.id);
              }}
              className="flex w-[62px] shrink-0 flex-col items-center gap-1.5 py-1"
            >
              <span
                className="grid h-10 w-10 place-items-center rounded-full transition-[outline-color] duration-200"
                style={{
                  background: a.id === "custom" && !custom ? "conic-gradient(#fa0717, #f0b14e, #3cc896, #5b8cff, #e879b9, #fa0717)" : a.color,
                  outline: `2px solid ${on ? "var(--ink)" : "transparent"}`,
                  outlineOffset: 3
                }}
              >
                {a.id === "custom" && <Palette size={16} className="text-white mix-blend-difference" />}
              </span>
              <span className={cn("text-[11px] font-medium", on ? "text-ink" : "text-ink-2")}>{a.label}</span>
            </button>
          );
        })}
      </div>
      <input
        ref={picker}
        type="color"
        aria-label={tr("Свой цвет акцента")}
        value={custom ?? "#8e7ce3"}
        onChange={(e) => onChange("custom", e.target.value)}
        className="pointer-events-none absolute h-0 w-0 opacity-0"
      />
    </div>
  );
}
