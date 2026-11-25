// src/views/WorldView.ts — Cuadrícula de subcategorías y actividades interactivas del mundo
import { api, assetUrl, type MinigameItem } from "../api";
import { openMinigameModal } from "../components/MinigamePlayerModal";

// Caché en memoria para abrir los minijuegos al hacer clic en sus tarjetas
let currentMinigamesCache: Map<string, MinigameItem> = new Map();

export async function WorldView(worldId: string): Promise<string> {
  const cleanId = worldId.trim().replace(/^['"]+|['"]+$/g, "");

  // Si es "Juega y aprende", conectamos directamente los 1,011 interactivos de inventory.json
  if (cleanId === "1121541368") {
    return renderJuegaYAprende(cleanId);
  }

  const [categories, articles] = await Promise.all([
    api.getCategories(cleanId),
    api.getArticlesForCategory(cleanId),
  ]);

  const worldName = categories[0]?.world_name ?? articles[0]?.world_name ?? "Mundo temático";

  const categoryCards = categories
    .map(
      (c) => `
      <a href="#/category/${c.id}?world=${c.world_id}" class="category-pill-card">
        <span class="cat-pill-title">${esc(c.title)}</span>
        <span class="cat-pill-count">${c.article_count}</span>
      </a>`
    )
    .join("");

  const articleCards = articles
    .map((a) => {
      const thumb = a.thumb_path ? assetUrl(a.thumb_path) : "";
      const imgEl = thumb
        ? `<img src="${thumb}" alt="${esc(a.title)}" class="article-thumb" loading="lazy" />`
        : `<div class="article-thumb placeholder">📄</div>`;
      const badges = [
        a.has_images ? `<span class="badge badge-img" title="Tiene imágenes">🖼</span>` : "",
        a.has_video ? `<span class="badge badge-vid" title="Tiene video">▶</span>` : "",
        a.has_audio ? `<span class="badge badge-aud" title="Tiene audio">🔊</span>` : "",
      ].join("");
      return `
        <a href="#/article/${a.id}" class="article-card">
          ${imgEl}
          <div class="article-card-body">
            <span class="article-subcat-badge">${esc(a.category_name)}</span>
            <h3 class="article-card-title">${esc(a.title)}</h3>
            ${a.preview ? `<p class="article-card-preview">${esc(a.preview.slice(0, 110))}…</p>` : ""}
            <div class="article-card-badges">${badges}</div>
          </div>
        </a>`;
    })
    .join("");

  return `
    <div class="world-view">
      <nav class="breadcrumb">
        <a href="#/">🏠 Inicio</a>
        <span class="bc-sep">›</span>
        <span>${esc(worldName)}</span>
      </nav>

      <div class="world-header-banner">
        <h1 class="page-title">${esc(worldName)}</h1>
        <span class="world-total-count">${articles.length} artículo${articles.length !== 1 ? "s" : ""}</span>
      </div>

      ${
        categories.length > 0
          ? `
        <section class="subcategories-section">
          <h2 class="section-subtitle">Categorías de este mundo:</h2>
          <div class="category-pills-wrap">${categoryCards}</div>
        </section>
        `
          : ""
      }

      <section class="world-articles-section">
        <h2 class="section-subtitle">Artículos disponibles:</h2>
        ${
          articles.length > 0
            ? `<div class="articles-grid">${articleCards}</div>`
            : `<div class="empty-view"><p>Este mundo no contiene artículos directamente.</p></div>`
        }
      </section>
    </div>
  `;
}

const IAX_TITLE_TRANSLATIONS: Record<string, string> = {
  "001773be.iax": "Mapa de las provincias de Argentina",
  "0016f338.iax": "Construyendo un globo terráqueo",
  "0017397c.iax": "Juego de música clásica",
  "0017272a.iax": "Coloca los continentes",
  "001773b6.iax": "Puzle de provincias de España",
  "001773ba.iax": "Puzle de provincias de Argentina",
  "0015f7cb.iax": "Descubre los animales",
  "001773c2.iax": "Puzle de estados de México",
  "00174d68.iax": "Quiz del reino animal",
  "0015dc53.iax": "¿Quién es este compositor?",
  "00127cec.iax": "¿Ave o mamífero?",
  "001773b2.iax": "Comunidades y ciudades de España",
  "001773ae.iax": "Mapa de los estados de México",
  "00173861.iax": "¿Conoces a estos escritores?",
  "0015a883.iax": "¡Sonidos de animales!",
  "00174d64.iax": "Quiz del cuerpo humano",
  "0017271d.iax": "Medios de transporte",
};

function isMainActivity(m: MinigameItem): boolean {
  const fn = m.filename.toLowerCase();
  if (fn.includes("/")) return false;
  const ext = m.extension.toLowerCase();
  if (ext === ".iax") {
    return /^[0-9a-f]{8}\.iax$/i.test(fn);
  }
  return false;
}

function isStandaloneSwf(m: MinigameItem): boolean {
  return m.extension.toLowerCase() === ".swf" && !m.filename.includes("/") && m.size_bytes >= 10 * 1024;
}

function resolveDisplayTitle(m: MinigameItem): string {
  const base = m.filename.split("/").pop()?.toLowerCase() || "";
  if (IAX_TITLE_TRANSLATIONS[base]) {
    return IAX_TITLE_TRANSLATIONS[base];
  }
  if (m.title.startsWith("Actividad interactiva") && m.caption) {
    return m.caption;
  }
  return m.title;
}

/** Renderiza la vista enriquecida de Juega y Aprende con los 1,011 interactivos */
async function renderJuegaYAprende(worldId: string): Promise<string> {
  const [categories, minigames] = await Promise.all([
    api.getCategories(worldId),
    api.getMinigames(),
  ]);

  // Normalizar títulos para actividades maestras
  minigames.forEach((m) => {
    m.title = resolveDisplayTitle(m);
  });

  // Ordenar para mostrar primero los interactivos principales (.iax)
  const sortedMinigames = [...minigames].sort((a, b) => {
    const isMainA = isMainActivity(a);
    const isMainB = isMainActivity(b);
    if (isMainA && !isMainB) return -1;
    if (!isMainA && isMainB) return 1;

    const extA = a.extension.toLowerCase();
    const extB = b.extension.toLowerCase();
    if (extA === ".iax" && extB !== ".iax") return -1;
    if (extA !== ".iax" && extB === ".iax") return 1;
    return a.title.localeCompare(b.title);
  });

  // Actualizar caché para los eventos de clic
  currentMinigamesCache = new Map(sortedMinigames.map((m) => [m.filename, m]));

  const mainActivitiesCount = sortedMinigames.filter(isMainActivity).length;
  const swfCount = sortedMinigames.filter(isStandaloneSwf).length;
  const techCount = sortedMinigames.filter((m) => !isMainActivity(m) && !isStandaloneSwf(m)).length;

  const areaPills = `
    <button class="area-pill-btn active" data-area="all">
      <span class="area-pill-icon">🌟</span>
      <span class="cat-pill-title">Todas las áreas</span>
      <span class="area-pill-count">${mainActivitiesCount}</span>
    </button>
    ${categories
      .map(
        (c) => `
      <button class="area-pill-btn" data-area="${getAreaCode(c.title)}">
        <span class="area-pill-icon">${getAreaIcon(c.title)}</span>
        <span class="cat-pill-title">${esc(c.title)}</span>
      </button>`
      )
      .join("")}
  `;

  const minigameCards = sortedMinigames
    .map((m) => {
      const ext = m.extension.toLowerCase();
      const isMain = isMainActivity(m);
      const isNamed = m.caption || !m.title.includes("(");
      const isSub = m.filename.includes("/");
      const extTag = ext.replace(".", "").toUpperCase();
      const icon = ext === ".swf" ? "⚡" : ext === ".iax" ? "🎮" : "🕹️";
      const sizeKb = (m.size_bytes / 1024).toFixed(1);
      const area = detectTheme(m);
      const thumbUrl = m.thumb_path ? assetUrl(m.thumb_path) : "";

      return `
        <div class="minigame-card ${isMain ? "mg-card-primary" : "mg-card-auxiliary"}"
             tabindex="0"
             role="button"
             data-ext="${ext}"
             data-size-bytes="${m.size_bytes}"
             data-is-main="${isMain ? "1" : "0"}"
             data-is-sub="${isSub ? "1" : "0"}"
             data-has-title="${isNamed ? "1" : "0"}"
             data-area="${area}"
             data-title="${esc(m.title)}"
             data-filename="${esc(m.filename)}">
          <div class="mg-card-top">
            ${
              thumbUrl
                ? `<div class="mg-thumb-container"><img src="${thumbUrl}" alt="" class="mg-card-thumb" loading="lazy" /></div>`
                : `<div class="mg-icon-box">${icon}</div>`
            }
            <div class="mg-badge-row">
              <span class="mg-badge mg-badge-${extTag.toLowerCase()}">${extTag}</span>
              ${isMain ? `<span class="mg-badge-editorial">Principal</span>` : ""}
              <span class="mg-size-badge">${sizeKb} KB</span>
            </div>
          </div>
          <div class="mg-card-body">
            <h3 class="mg-title" title="${esc(m.title)}">${esc(m.title)}</h3>
            <span class="mg-filename">${esc(m.filename)}</span>
            ${m.caption ? `<p class="mg-caption">${esc(m.caption)}</p>` : ""}
          </div>
          <div class="mg-card-footer">
            <span class="mg-package-tag">📦 ${esc(m.source_package)}</span>
            <span class="mg-play-hint">▶ Jugar / Ver</span>
          </div>
        </div>
      `;
    })
    .join("");

  return `
    <div class="world-view juega-y-aprende-view">
      <nav class="breadcrumb">
        <a href="#/">🏠 Inicio</a>
        <span class="bc-sep">›</span>
        <span>Juega y aprende</span>
      </nav>

      <div class="world-header-banner jya-banner">
        <div class="jya-header-left">
          <span class="jya-header-icon">🎮</span>
          <div>
            <h1 class="page-title">Juega y aprende</h1>
            <p class="jya-subtitle">Actividades interactivas, recorridos y juegos educativos auténticos de Encarta</p>
          </div>
        </div>
        <div class="jya-header-counts">
          <span class="world-total-count">${mainActivitiesCount} actividades interactivas principales</span>
          <span class="mg-live-count" id="visible-mg-count">${mainActivitiesCount} mostrados</span>
        </div>
      </div>

      <section class="subcategories-section">
        <h2 class="section-subtitle">Áreas de actividades Encarta:</h2>
        <div class="area-pills-wrap">${areaPills}</div>
      </section>

      <div class="minigames-control-bar">
        <div class="mg-filters-cluster">
          <button class="mg-filter-btn active" data-filter="main">🎮 Actividades Principales (${mainActivitiesCount})</button>
          <button class="mg-filter-btn" data-filter=".swf">⚡ Animaciones Flash (${swfCount})</button>
          <button class="mg-filter-btn" data-filter="technical">🛠️ Sub-recursos técnicos (${techCount})</button>
          <button class="mg-filter-btn" data-filter="all">Todos los archivos (${sortedMinigames.length})</button>
        </div>
        <div class="mg-search-box">
          <span class="mg-search-lens">🔍</span>
          <input type="text" id="minigame-search" placeholder="Buscar actividad por nombre o archivo..." />
        </div>
      </div>

      <section class="minigames-gallery-section">
        <div class="minigames-grid" id="minigames-grid">
          ${minigameCards}
        </div>
      </section>
    </div>
  `;
}

/** Inicializa los eventos de clic, filtrado y búsqueda instantánea en Juega y Aprende */
export function initWorldEvents(worldId: string) {
  const cleanId = worldId.trim().replace(/^['"]+|['"]+$/g, "");
  if (cleanId !== "1121541368") return;

  const searchInput = document.getElementById("minigame-search") as HTMLInputElement | null;
  const filterBtns = document.querySelectorAll(".mg-filter-btn");
  const areaBtns = document.querySelectorAll(".area-pill-btn");
  const cards = document.querySelectorAll<HTMLElement>(".minigame-card");
  const countBadge = document.getElementById("visible-mg-count");

  // Mostrar por defecto las 228 actividades principales oficiales ("main")
  let currentFilter = "main";
  let currentArea = "all";
  let currentQuery = "";

  function applyFilter() {
    let visible = 0;
    cards.forEach((card) => {
      const ext = card.dataset.ext || "";
      const isMain = card.dataset.isMain === "1";
      const isSub = card.dataset.isSub === "1";
      const area = card.dataset.area || "";
      const hasTitle = card.dataset.hasTitle === "1";
      const title = (card.dataset.title || "").toLowerCase();
      const fn = (card.dataset.filename || "").toLowerCase();

      const sizeBytes = parseInt(card.dataset.sizeBytes || "0", 10);
      const isStandalone = ext === ".swf" && !isSub && sizeBytes >= 10 * 1024;

      let matchFilter = false;
      if (currentFilter === "main") {
        matchFilter = isMain;
      } else if (currentFilter === ".swf") {
        matchFilter = isStandalone;
      } else if (currentFilter === "technical") {
        matchFilter = !isMain && !isStandalone;
      } else if (currentFilter === "title") {
        matchFilter = hasTitle;
      } else {
        matchFilter = true; // "all"
      }

      let matchArea = false;
      if (currentArea === "all") matchArea = true;
      else matchArea = area === currentArea;

      let matchQuery = true;
      if (currentQuery) {
        matchQuery = title.includes(currentQuery) || fn.includes(currentQuery);
      }

      if (matchFilter && matchArea && matchQuery) {
        card.style.display = "";
        visible++;
      } else {
        card.style.display = "none";
      }
    });

    if (countBadge) {
      countBadge.textContent = `${visible} mostrados`;
    }
  }

  // Filtrado por texto
  if (searchInput) {
    searchInput.addEventListener("input", () => {
      currentQuery = searchInput.value.trim().toLowerCase();
      applyFilter();
    });
  }

  // Filtrado por formato / categoría
  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentFilter = (btn as HTMLElement).dataset.filter || "all";
      applyFilter();
    });
  });

  // Ejecutar filtro inicial (Actividades Principales por defecto)
  applyFilter();

  // Filtrado por área temática de actividades
  areaBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      areaBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentArea = (btn as HTMLElement).dataset.area || "all";
      applyFilter();
    });
  });

  // Clic en tarjetas para abrir el reproductor modal
  cards.forEach((card) => {
    const filename = card.dataset.filename || "";
    const openCard = () => {
      const item = currentMinigamesCache.get(filename);
      if (item) {
        openMinigameModal(item);
      }
    };

    card.addEventListener("click", openCard);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openCard();
      }
    });
  });

  // Aplicar filtro inicial (muestra primero las 228 actividades principales completas .iax)
  applyFilter();
}

/** Asigna un código de área temática normalizado */
function getAreaCode(title: string): string {
  const t = title.toLowerCase();
  if (t.includes("geograf") || t.includes("mundo")) return "geografia";
  if (t.includes("palabra")) return "palabras";
  if (t.includes("naturaleza")) return "naturaleza";
  if (t.includes("ciencia")) return "ciencias";
  if (t.includes("arte") || t.includes("imágenes")) return "arte";
  if (t.includes("deporte")) return "deporte";
  if (t.includes("estudio")) return "estudio";
  return "general";
}

/** Icono representativo para cada una de las 9 áreas */
function getAreaIcon(title: string): string {
  const t = title.toLowerCase();
  if (t.includes("mundo")) return "🌍";
  if (t.includes("geograf")) return "🗺️";
  if (t.includes("palabra")) return "📝";
  if (t.includes("naturaleza")) return "🐾";
  if (t.includes("ciencia")) return "🔬";
  if (t.includes("arte") || t.includes("imágenes")) return "🎨";
  if (t.includes("deporte")) return "⚽";
  if (t.includes("estudio")) return "📐";
  return "⭐";
}

/** Clasifica un minijuego dentro de un área temática según su título y metadatos */
function detectTheme(m: MinigameItem): string {
  const text = `${m.title} ${m.caption || ""} ${m.filename}`.toLowerCase();

  if (
    text.includes("pan:") ||
    text.includes("geograf") ||
    text.includes("mapa") ||
    text.includes("mundo") ||
    text.includes("país") ||
    text.includes("continente") ||
    text.includes("ciudad") ||
    text.includes("peru") ||
    text.includes("inca") ||
    text.includes("brussels") ||
    text.includes("volcan") ||
    text.includes("globe")
  ) {
    return "geografia";
  }

  if (
    text.includes("palabra") ||
    text.includes("homófono") ||
    text.includes("homophone") ||
    text.includes("acento") ||
    text.includes("accent") ||
    text.includes("verbo") ||
    text.includes("verb") ||
    text.includes("letra") ||
    text.includes("letter") ||
    text.includes("oración") ||
    text.includes("sentence") ||
    text.includes("idioma") ||
    text.includes("lengua") ||
    text.includes("writing")
  ) {
    return "palabras";
  }

  if (
    text.includes("animal") ||
    text.includes("planta") ||
    text.includes("árbol") ||
    text.includes("ecosistem") ||
    text.includes("ecosystem") ||
    text.includes("flora") ||
    text.includes("fauna") ||
    text.includes("naturaleza") ||
    text.includes("flor") ||
    text.includes("selva") ||
    text.includes("bosque")
  ) {
    return "naturaleza";
  }

  if (
    text.includes("ciencia") ||
    text.includes("digestiv") ||
    text.includes("cuerpo") ||
    text.includes("solar") ||
    text.includes("luna") ||
    text.includes("átomo") ||
    text.includes("energía") ||
    text.includes("física") ||
    text.includes("química") ||
    text.includes("planeta") ||
    text.includes("system")
  ) {
    return "ciencias";
  }

  if (
    text.includes("música") ||
    text.includes("music") ||
    text.includes("orquesta") ||
    text.includes("arte") ||
    text.includes("art") ||
    text.includes("pintura") ||
    text.includes("dibujo") ||
    text.includes("teatro") ||
    text.includes("cine") ||
    text.includes("danza") ||
    text.includes("palacio")
  ) {
    return "arte";
  }

  if (
    text.includes("deporte") ||
    text.includes("sport") ||
    text.includes("fútbol") ||
    text.includes("baloncesto") ||
    text.includes("atletismo") ||
    text.includes("olímp")
  ) {
    return "deporte";
  }

  if (
    text.includes("matemátic") ||
    text.includes("polígono") ||
    text.includes("polygon") ||
    text.includes("número") ||
    text.includes("ábaco") ||
    text.includes("cálculo") ||
    text.includes("historia") ||
    text.includes("faraón") ||
    text.includes("pirámide")
  ) {
    return "estudio";
  }

  return "general";
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
