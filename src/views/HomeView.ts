// src/views/HomeView.ts — Pantalla de inicio clásica de IntiEncarta (100vh sin scroll)
import { api, type Category, type World } from "../api";
import { getSubcategoryIconHtml } from "../utils/categoryIcons";
import { renderIntiEmblemSvg } from "../utils/intiLogo";

const categoriesCache = new Map<string, Category[]>();

export function clearHomeCategoriesCache(): void {
  categoriesCache.clear();
}

export async function HomeView(): Promise<string> {
  const worlds = await api.getWorlds();

  const worldMap = new Map<string, World>();
  for (const w of worlds) {
    worldMap.set(w.id, w);
  }

  // Precargar categorías en segundo plano para menú azul instantáneo al pasar el ratón
  Promise.all(
    worlds.map(async (w) => {
      if (!categoriesCache.has(w.id)) {
        try {
          const cats = await api.getCategories(w.id);
          categoriesCache.set(w.id, cats);
        } catch (_) {}
      }
    })
  );

  // 5 mundos columna izquierda (ilustración a la izquierda)
  const leftIds = [
    "1121538714", // Paisajes y regiones
    "1121538715", // Los seres vivos (Tigre)
    "1121538716", // Ciencia y técnica
    "1121538717", // Matemáticas (Ábaco)
    "1121538718", // Deportes
  ];

  // 5 mundos columna derecha (ilustración a la derecha)
  const rightIds = [
    "1121538719", // Historia (Faraón)
    "1121538720", // Nuestra sociedad
    "1121538721", // Lengua y literatura
    "1121538722", // Las artes (Paleta)
    "1121541368", // Juega y aprende
  ];

  const renderCard = (id: string, isRightCol: boolean) => {
    const w = worldMap.get(id) || {
      id,
      name: fallbackName(id),
      article_count: id === "1121541368" ? 228 : 0,
      category_count: 0,
      icon: "",
      color: "#76c800",
    };

    const sideClass = isRightCol ? "card-right-side" : "card-left-side";
    const countText =
      id === "1121541368"
        ? `${w.article_count || 228} actividades`
        : `${w.article_count} artículos`;

    return `
      <a href="#/world/${w.id}"
         class="encarta-world-card ${sideClass}"
         title="${esc(w.name)} (${countText})"
         data-world-id="${w.id}"
         data-side="${isRightCol ? "right" : "left"}">
        <div class="world-card-art-wrap">
          <img src="inti://localhost/media/ui/worlds/${w.id}_icon.webp"
               data-anim="inti://localhost/media/ui/worlds/${w.id}_icon_anim.webp"
               data-static="inti://localhost/media/ui/worlds/${w.id}_icon.webp"
               class="world-card-hero-img"
               alt="${esc(w.name)}"
               onerror="this.onerror=null; this.src='inti://localhost/media/ui/worlds/${w.id}_icon.png';"
               loading="eager" />
        </div>
        <div class="world-card-text">
          <h3 class="world-card-title">${esc(w.name)}</h3>
        </div>
      </a>
    `;
  };

  const leftCardsHtml = leftIds.map((id) => renderCard(id, false)).join("");
  const rightCardsHtml = rightIds.map((id) => renderCard(id, true)).join("");

  return `
    <div class="home-view encarta-home-container">
      <!-- Ondas curvas naranja/dorado intenso con esquinas superiores y curva amplia blanca inferior (como 01_portada.png) -->
      <div class="home-curved-waves" aria-hidden="true">
        <svg class="wave wave-full" viewBox="0 0 1440 800" preserveAspectRatio="none">
          <defs>
            <linearGradient id="home-gold-base" x1="0%" y1="0%" x2="100%" y2="85%">
              <stop offset="0%" stop-color="#ffb800" />
              <stop offset="45%" stop-color="#ff9900" />
              <stop offset="100%" stop-color="#f27900" />
            </linearGradient>
            <linearGradient id="home-wave-bright" x1="0%" y1="15%" x2="95%" y2="75%">
              <stop offset="0%" stop-color="#ffd54f" stop-opacity="0.52" />
              <stop offset="60%" stop-color="#ffb300" stop-opacity="0.35" />
              <stop offset="100%" stop-color="#ff8f00" stop-opacity="0.1" />
            </linearGradient>
            <linearGradient id="home-wave-deep" x1="15%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#ef6c00" stop-opacity="0.16" />
              <stop offset="100%" stop-color="#e65100" stop-opacity="0.38" />
            </linearGradient>
          </defs>

          <!-- Cuerpo principal dorado/naranja recortado por las curvas blancas superior e inferior -->
          <path fill="url(#home-gold-base)"
                d="M 0,46 C 280,10 620,6 960,12 C 1180,16 1340,20 1440,26 L 1440,735 C 1250,765 980,792 710,775 C 440,758 210,695 0,635 Z" />

          <!-- Ondas internas luminosas y cálidas estilo 01_portada.png -->
          <path fill="url(#home-wave-bright)"
                d="M 0,140 C 310,45 780,75 1180,180 C 1300,210 1385,220 1440,215 L 1440,560 C 1180,455 820,420 430,520 C 240,568 110,605 0,615 Z" />

          <path fill="url(#home-wave-deep)"
                d="M 180,715 C 440,545 860,440 1440,540 L 1440,735 C 1250,765 980,792 710,775 C 480,760 310,732 180,715 Z" />

          <path fill="rgba(255, 238, 120, 0.28)"
                d="M 0,290 C 360,185 880,175 1440,340 L 1440,375 C 880,220 360,225 0,325 Z" />

          <path fill="rgba(255, 255, 255, 0.16)"
                d="M 220,722 C 510,595 920,570 1440,655 L 1440,678 C 920,595 515,620 260,728 Z" />
        </svg>
      </div>

      <div class="home-main-layout" id="home-main-layout">
        <!-- Columna Izquierda: 5 mundos -->
        <div class="worlds-column worlds-left">
          ${leftCardsHtml}
        </div>

        <!-- Centro: Logotipo oficial IntiEncarta o menú azul de subcategorías al pasar el ratón -->
        <div class="home-center-stage" id="home-center-stage">
          <div class="center-emblem" id="home-center-emblem">
            <div class="inti-classic-lockup">
              <div class="inti-lockup-badge-row">
                ${renderIntiEmblemSvg("hero", "hero-inti-svg")}
              </div>
              <h1 class="lockup-inti-encarta">
                <span class="word-inti">Inti</span><span class="word-encarta">Encarta</span><sup class="word-reg">®</sup>
              </h1>
              <div class="lockup-reflection" aria-hidden="true">IntiEncarta</div>
            </div>
          </div>

          <div class="home-hover-menu hidden" id="home-hover-menu"></div>
        </div>

        <!-- Columna Derecha: 5 mundos -->
        <div class="worlds-column worlds-right">
          ${rightCardsHtml}
        </div>
      </div>
    </div>
  `;
}

function fallbackName(id: string): string {
  switch (id) {
    case "1121538714": return "Paisajes y regiones";
    case "1121538715": return "Los seres vivos";
    case "1121538716": return "Ciencia y técnica";
    case "1121538717": return "Matemáticas";
    case "1121538718": return "Deportes";
    case "1121538719": return "Historia";
    case "1121538720": return "Nuestra sociedad";
    case "1121538721": return "Lengua y literatura";
    case "1121538722": return "Las artes";
    case "1121541368": return "Juega y aprende";
    default: return "Mundo";
  }
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Activa los efectos interactivos de la portada (hover animado + panel azul de subcategorías como en 01.1 / 01.2) */
export function initHomeEvents(): void {
  const layoutEl = document.getElementById("home-main-layout");
  const emblemEl = document.getElementById("home-center-emblem");
  const menuEl = document.getElementById("home-hover-menu");
  const cards = document.querySelectorAll<HTMLElement>(".encarta-world-card");

  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let activeWorldId: string | null = null;

  const clearHide = () => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  };

  const resetMenu = () => {
    clearHide();
    hideTimer = setTimeout(() => {
      activeWorldId = null;
      cards.forEach((c) => {
        c.classList.remove("is-hovered");
        const im = c.querySelector<HTMLImageElement>(".world-card-hero-img");
        if (im && im.dataset.static) im.src = im.dataset.static;
      });
      menuEl?.classList.add("hidden");
      if (menuEl) menuEl.innerHTML = "";
      emblemEl?.classList.remove("hidden");
    }, 240);
  };

  const showWorldMenu = async (worldId: string) => {
    clearHide();
    if (activeWorldId === worldId && menuEl && !menuEl.classList.contains("hidden")) return;
    activeWorldId = worldId;

    let cats = categoriesCache.get(worldId);
    if (!cats) {
      try {
        cats = await api.getCategories(worldId);
        categoriesCache.set(worldId, cats);
      } catch (_) {
        cats = [];
      }
    }
    if (activeWorldId !== worldId || !menuEl || !emblemEl) return;

    if (cats.length === 0) {
      emblemEl.classList.remove("hidden");
      menuEl.classList.add("hidden");
      return;
    }

    const isJya = worldId === "1121541368";
    const itemsHtml = cats
      .map((c) => {
        const href = isJya
          ? `#/world/1121541368?area=${encodeURIComponent(c.title)}`
          : `#/category/${c.id}?world=${worldId}`;
        return `
          <a href="${href}" class="hover-menu-item">
            <span class="hover-menu-icon">${getSubcategoryIconHtml(c.id, c.title)}</span>
            <span class="hover-menu-label">${esc(c.title)}</span>
          </a>`;
      })
      .join("");

    menuEl.innerHTML = `<div class="hover-menu-list">${itemsHtml}</div>`;
    emblemEl.classList.add("hidden");
    menuEl.classList.remove("hidden");
  };

  cards.forEach((card) => {
    const img = card.querySelector<HTMLImageElement>(".world-card-hero-img");
    const worldId = card.dataset.worldId || "";

    card.addEventListener("mouseenter", () => {
      clearHide();
      cards.forEach((c) => {
        c.classList.remove("is-hovered");
        const im = c.querySelector<HTMLImageElement>(".world-card-hero-img");
        if (im && im.dataset.static && c !== card) im.src = im.dataset.static;
      });
      card.classList.add("is-hovered");
      if (img?.dataset.anim) img.src = img.dataset.anim;
      if (worldId) showWorldMenu(worldId);
    });

    card.addEventListener("mouseleave", () => {
      resetMenu();
    });
  });

  menuEl?.addEventListener("mouseenter", () => {
    clearHide();
  });
  menuEl?.addEventListener("mouseleave", () => {
    resetMenu();
  });
  layoutEl?.addEventListener("mouseleave", () => {
    resetMenu();
  });
}
