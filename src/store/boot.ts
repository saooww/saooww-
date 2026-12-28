import { showcase } from "./showcase";
import { createDemoData } from "./seed";
import { paletteOf } from "../ui/palettes";
import { nowISO } from "../lib/dates";
import { migrateFromV1, V1_KEY } from "./migrate";
import { backupPhotoIds } from "../lib/backupArchive";
import { prunePhotos } from "./photos";
import { hadStoredData, onStorageFailure, requestPersistence } from "./storage";
import { listBackups, useData } from "./store";
import type { Settings } from "./types";
import { nav, useUI } from "./ui";
import { tr } from "../i18n/i18n";

/** Small mirror of visual settings, read synchronously by index.html before first paint. */
export const PREFS_KEY = "kapital-prefs";

type Prefs = Pick<Settings, "theme" | "numberFont" | "accent" | "textSize">;

function writePrefs(s: Settings) {
  const prefs: Prefs = { theme: paletteOf(s.palette).mode ?? s.theme, numberFont: s.numberFont, accent: s.accent, textSize: s.textSize };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

let started = false;

/**
 * Runs once at startup. Saved data is read from IndexedDB asynchronously;
 * when it arrives we decide what the first screen is: the app, the lock
 * screen, or — on a first launch — the welcome flow.
 */
export function startBoot() {
  if (started) return;
  started = true;

  const finish = () => {
    if (showcase) {
      const sample = createDemoData();
      sample.settings = { ...sample.settings, autoBackup: false, autoRates: false, palette:"aurora", accent:"theme" };
      useData.getState().replaceAll(sample);
      useUI.setState({ booted:true, onboarding:false, locked:false });
      return;
    }
    let onboarding = false;
    if (!hadStoredData()) {
      let migrated = null;
      try {
        const v1 = localStorage.getItem(V1_KEY);
        migrated = v1 ? migrateFromV1(v1) : null;
      } catch {
        /* no legacy data */
      }
      if (migrated) useData.getState().replaceAll(migrated);
      else onboarding = true;
    }
    // The app became Ardessa: the old default accent takes the brand red once.
    // Not during the welcome flow: saving anything then would make a restart
    // (a language switch, a closed tab) skip the welcome with empty data.
    const before = useData.getState().settings;
    if (!onboarding && !before.ardessa) useData.getState().updateSettings({ ardessa: true, accent: before.accent === "vermilion" ? "ardessa" : before.accent });
    // The bold look: heavy figures, like a bank's balance — once, for everyone.
    if (!onboarding && (useData.getState().settings.look ?? 0) < 5) useData.getState().updateSettings({ look: 5, numberFont: "bold" });

    const s = useData.getState().settings;
    useUI.setState({ booted: true, onboarding, locked: !onboarding && s.lockEnabled && !!s.lockPinHash });

    writePrefs(s);
    useData.subscribe((state, prev) => {
      if (state.settings !== prev.settings) writePrefs(state.settings);
    });

    if (!onboarding) void requestPersistence();

    // Photos of operations that no longer exist (deleted, or a draft never saved).
    window.setTimeout(() => {
      void listBackups().then((backups) => {
        const refs = backupPhotoIds(useData.getState());
        for (const { data } of backups) for (const id of backupPhotoIds(data)) refs.add(id);
        return prunePhotos(refs);
      }).catch(() => {
        // Unreadable backup references must never be treated as an empty list.
      });
    }, 4000);
  };

  if (useData.persist.hasHydrated()) finish();
  else useData.persist.onFinishHydration(finish);

  let lastWarning = 0;
  onStorageFailure(() => {
    if (Date.now() - lastWarning < 60_000) return;
    lastWarning = Date.now();
    nav.toast(tr("Не получилось сохранить изменения — на устройстве мало места. Сохраните копию в Файлы."), {
      tone: "warning",
      action: { label: tr("Копия"), run: () => void import("../lib/backupFile").then((m) => m.saveBackupFile()) }
    });
  });
}

/** Finishes the welcome flow with the data the person chose. */
export function completeOnboarding(data: Parameters<ReturnType<typeof useData.getState>["replaceAll"]>[0]) {
  useData.getState().replaceAll({ ...data, meta: { ...data.meta, createdAt: data.meta.createdAt || nowISO() } });
  useUI.setState({ onboarding: false });
  void requestPersistence();
}
