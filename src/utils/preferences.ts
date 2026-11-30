// src/utils/preferences.ts — Preferencias persistentes de audio (independiente), idioma y escala HiDPI

export interface UserPreferences {
  language: string;
  mediaVolume: number; // 0.0 .. 1.0 (artículos: <audio>, <video>)
  gamesVolume: number; // 0.0 .. 1.0 (minijuegos: audio Blob, WebAudio chimes, Ruffle)
  muted: boolean;
  uiScale: number; // 0.9 | 1.0 | 1.1 | 1.25
}

export const UI_SCALE_OPTIONS = [0.9, 1.0, 1.1, 1.25] as const;

const PREFS_KEY = "inti_encarta_prefs";
const LEGACY_LANG_KEY = "inti_encarta_language";

const DEFAULT_PREFS: UserPreferences = {
  language: "es",
  mediaVolume: 0.85,
  gamesVolume: 0.85,
  muted: false,
  uiScale: 1.0,
};

type PrefListener = (prefs: UserPreferences) => void;
const listeners = new Set<PrefListener>();

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0.85;
  return Math.max(0, Math.min(1, v));
}

function normalizeScale(s: number): number {
  if (!Number.isFinite(s)) return 1.0;
  let best: number = UI_SCALE_OPTIONS[1];
  let bestDiff = Infinity;
  for (const opt of UI_SCALE_OPTIONS) {
    const diff = Math.abs(opt - s);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = opt;
    }
  }
  return best;
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    const legacyLang = localStorage.getItem(LEGACY_LANG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      return {
        language: typeof parsed.language === "string" ? parsed.language : legacyLang || DEFAULT_PREFS.language,
        mediaVolume: clamp01(parsed.mediaVolume ?? DEFAULT_PREFS.mediaVolume),
        gamesVolume: clamp01(parsed.gamesVolume ?? DEFAULT_PREFS.gamesVolume),
        muted: Boolean(parsed.muted),
        uiScale: normalizeScale(parsed.uiScale ?? DEFAULT_PREFS.uiScale),
      };
    }
    if (legacyLang) {
      return { ...DEFAULT_PREFS, language: legacyLang };
    }
  } catch (_) {}
  return { ...DEFAULT_PREFS };
}

export function savePreferences(partial: Partial<UserPreferences>): UserPreferences {
  const next: UserPreferences = {
    ...loadPreferences(),
    ...partial,
  };
  next.mediaVolume = clamp01(next.mediaVolume);
  next.gamesVolume = clamp01(next.gamesVolume);
  next.uiScale = normalizeScale(next.uiScale);

  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    localStorage.setItem(LEGACY_LANG_KEY, next.language);
  } catch (_) {}

  applyPreferencesToDom(next);
  listeners.forEach((cb) => {
    try {
      cb(next);
    } catch (_) {}
  });
  return next;
}

export function getEffectiveMediaVolume(): number {
  const p = loadPreferences();
  return p.muted ? 0 : p.mediaVolume;
}

export function getEffectiveGamesVolume(): number {
  const p = loadPreferences();
  return p.muted ? 0 : p.gamesVolume;
}

export function onPreferencesChange(cb: PrefListener): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function applyPreferencesToDom(prefs: UserPreferences = loadPreferences()): void {
  // Escalar tipografía raíz en rem + barra superior sin alterar coordenadas exactas en px de DragDrop
  const basePx = (16 * prefs.uiScale).toFixed(2);
  document.documentElement.style.fontSize = `${basePx}px`;
  document.documentElement.style.setProperty("--nav-height", `${Math.round(64 * prefs.uiScale)}px`);
  document.documentElement.dataset.uiScale = String(prefs.uiScale);

  // Sincronizar elementos <audio> y <video> activos en artículos
  syncArticleMediaVolumes(document, prefs);
}

export function syncArticleMediaVolumes(root: ParentNode = document, prefs: UserPreferences = loadPreferences()): void {
  const vol = prefs.muted ? 0 : prefs.mediaVolume;
  root.querySelectorAll<HTMLMediaElement>(".article-audio, .article-video").forEach((el) => {
    el.muted = prefs.muted || vol === 0;
    el.volume = vol;
  });
}

let zoomToastTimer: ReturnType<typeof setTimeout> | null = null;

export function showUiFeedbackToast(message: string): void {
  let toast = document.getElementById("mg-audio-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "mg-audio-toast";
    toast.className = "mg-audio-toast";
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add("visible");
  if (zoomToastTimer) clearTimeout(zoomToastTimer);
  zoomToastTimer = setTimeout(() => toast?.classList.remove("visible"), 2000);
}

export function stepUiScale(delta: -1 | 0 | 1): UserPreferences {
  const cur = loadPreferences().uiScale;
  let nextScale: number;
  if (delta === 0) {
    nextScale = 1.0;
  } else {
    const idx = UI_SCALE_OPTIONS.indexOf(cur as (typeof UI_SCALE_OPTIONS)[number]);
    const safeIdx = idx === -1 ? 1 : idx;
    const targetIdx = Math.max(0, Math.min(UI_SCALE_OPTIONS.length - 1, safeIdx + delta));
    nextScale = UI_SCALE_OPTIONS[targetIdx];
  }
  const updated = savePreferences({ uiScale: nextScale });
  showUiFeedbackToast(`🔍 Escala de interfaz: ${Math.round(updated.uiScale * 100)}%`);
  return updated;
}
