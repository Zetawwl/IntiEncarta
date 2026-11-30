// src/views/WorldView.ts — Explorador clásico de mundo y sección "Juega y aprende"
import { api, assetUrl, type MinigameItem } from "../api";
import { router } from "../router";
import { getSubcategoryIconHtml } from "../utils/categoryIcons";
import { renderClassicCategoryExplorer } from "./CategoryView";

export async function WorldView(worldId: string, areaParam?: string): Promise<string> {
  const cleanId = worldId.trim().replace(/^['"]+|['"]+$/g, "");

  // Si es "Juega y aprende", renderizar la vista clásica fiel a 04_juega_y_aprende_* y menu_juegos.png
  if (cleanId === "1121541368") {
    return renderJuegaYAprende(cleanId, areaParam);
  }

  const [categories, allArticles] = await Promise.all([
    api.getCategories(cleanId),
    api.getArticlesForCategory(cleanId),
  ]);

  const worldName = categories[0]?.world_name ?? allArticles[0]?.world_name ?? "Mundo temático";

  // Seleccionar la primera subcategoría con artículos (como en 02_categoria.png -> "La Tierra")
  const defaultCat = categories.find((c) => c.article_count > 0) ?? categories[0];
  const activeCatId = defaultCat?.id ?? cleanId;
  const activeCatName = defaultCat?.title ?? worldName;
  const articles = defaultCat
    ? allArticles.filter((a) => a.category_id === defaultCat.id)
    : allArticles;

  return renderClassicCategoryExplorer({
    worldId: cleanId,
    worldName,
    categories,
    activeCategoryId: activeCatId,
    activeCategoryName: activeCatName,
    articles: articles.length > 0 ? articles : allArticles,
  });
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
  "0015dc53.iax": "¿Conoces estos compositores?",
  "00127cec.iax": "¿Ave o mamífero?",
  "001773b2.iax": "Comunidades y ciudades de España",
  "001773ae.iax": "Mapa de los estados de México",
  "00173861.iax": "¿Conoces a estos escritores?",
  "0015a883.iax": "¡Oink! ¡Guau! ¡Mu!",
  "00174d64.iax": "Quiz del cuerpo humano",
  "0017271d.iax": "Medios de transporte",
};

function isMainActivity(m: MinigameItem): boolean {
  const fn = m.filename.toLowerCase();
  if (fn.includes("/")) return false;
  const ext = m.extension.toLowerCase();
  return ext === ".iax" && /^[0-9a-f]{8}\.iax$/i.test(fn);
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

/** Renderiza "Juega y aprende" con barra lateral azul curva y cuadrícula clásica de miniaturas */
async function renderJuegaYAprende(worldId: string, areaParam?: string): Promise<string> {
  const [categories, minigames] = await Promise.all([
    api.getCategories(worldId),
    api.getMinigames(),
  ]);

  minigames.forEach((m) => {
    m.title = resolveDisplayTitle(m);
  });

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

  const mainActivitiesCount = sortedMinigames.filter(isMainActivity).length;
  const swfCount = sortedMinigames.filter(isStandaloneSwf).length;
  const techCount = sortedMinigames.filter((m) => !isMainActivity(m) && !isStandaloneSwf(m)).length;

  const initialAreaCode = areaParam ? getAreaCode(areaParam) : "all";

  // Orden clásico de las áreas de Juega y aprende (como en 04_juega_y_aprende_menu.png)
  const orderedAreaNames = [
    "Juegos con arte",
    "Juega con las ciencias",
    "Juega con la Geografía",
    "Juegos de palabras",
    "El arte en imágenes",
    "Deporte en acción",
    "Explora el mundo",
    "Naturaleza en acción",
    "Área de estudio",
  ];
  const catByLower = new Map(categories.map((c) => [c.title.toLowerCase(), c]));
  const orderedCats = orderedAreaNames
    .map((name) => catByLower.get(name.toLowerCase()) ?? { id: "", title: name, world_id: worldId, world_name: "Juega y aprende", article_count: 0 })
    .concat(categories.filter((c) => !orderedAreaNames.some((n) => n.toLowerCase() === c.title.toLowerCase())));

  const sidebarItems = `
    <button type="button" class="blue-sidebar-item area-pill-btn ${initialAreaCode === "all" ? "active" : ""}" data-area="all">
      <span class="sidebar-item-icon"><img src="inti://localhost/media/ui/worlds/1121541368_icon.webp" class="sidebar-cat-img" alt="" onerror="this.style.display='none'" /></span>
      <span class="sidebar-item-label">Todas las actividades</span>
    </button>
    ${orderedCats
      .map((c) => {
        const code = getAreaCode(c.title);
        return `
        <button type="button" class="blue-sidebar-item area-pill-btn ${initialAreaCode === code ? "active" : ""}" data-area="${code}">
          <span class="sidebar-item-icon">${getSubcategoryIconHtml(c.id, c.title)}</span>
          <span class="sidebar-item-label">${esc(c.title)}</span>
        </button>`;
      })
      .join("")}
  `;

  const minigameTiles = sortedMinigames
    .map((m) => {
      const ext = m.extension.toLowerCase();
      const isMain = isMainActivity(m);
      const isSub = m.filename.includes("/");
      const area = detectTheme(m);
      const thumbUrl = m.thumb_path ? assetUrl(m.thumb_path) : "";
      const fallbackIcon = ext === ".swf" ? "⚡" : ext === ".iax" ? "🎮" : "🕹️";

      return `
        <div class="encarta-grid-tile minigame-card ${isMain ? "mg-card-primary" : "mg-card-auxiliary"}"
             tabindex="0"
             role="button"
             data-ext="${ext}"
             data-size-bytes="${m.size_bytes}"
             data-is-main="${isMain ? "1" : "0"}"
             data-is-sub="${isSub ? "1" : "0"}"
             data-area="${area}"
             data-title="${esc(m.title)}"
             data-filename="${esc(m.filename)}"
             title="${esc(m.title)}">
          <div class="encarta-tile-thumb-box">
            ${
              thumbUrl
                ? `<img src="${thumbUrl}" alt="${esc(m.title)}" class="encarta-tile-img" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling?.classList.remove('hidden');" />
                   <div class="encarta-tile-placeholder hidden">${fallbackIcon}</div>`
                : `<div class="encarta-tile-placeholder">${fallbackIcon}</div>`
            }
          </div>
          <span class="encarta-tile-label">${esc(m.title)}</span>
        </div>
      `;
    })
    .join("");

  return `
    <div class="classic-explorer-page juega-y-aprende-view" data-initial-area="${esc(initialAreaCode)}">
      <header class="classic-page-header jya-classic-header">
        <h1 class="classic-orange-title">Juega y aprende</h1>
        <div class="jya-compact-controls">
          <div class="mg-filters-cluster">
            <button class="mg-filter-btn active" data-filter="main">Actividades (${mainActivitiesCount})</button>
            <button class="mg-filter-btn" data-filter=".swf">Flash (${swfCount})</button>
            <button class="mg-filter-btn" data-filter="technical">Sub-recursos (${techCount})</button>
            <button class="mg-filter-btn" data-filter="all">Todos (${sortedMinigames.length})</button>
          </div>
          <div class="mg-search-box">
            <span class="mg-search-lens">🔍</span>
            <input type="text" id="minigame-search" placeholder="Filtrar actividades..." />
          </div>
          <span class="classic-count-pill" id="visible-mg-count">${mainActivitiesCount} mostrados</span>
        </div>
      </header>

      <div class="classic-explorer-body">
        <aside class="encarta-blue-sidebar">
          <nav class="blue-sidebar-list">
            ${sidebarItems}
          </nav>
        </aside>

        <section class="classic-explorer-content">
          <div class="encarta-thumb-grid" id="minigames-grid">
            ${minigameTiles}
          </div>
        </section>
      </div>
    </div>
  `;
}

/** Inicializa los eventos de clic, filtrado y navegación integrada en Juega y Aprende */
export function initWorldEvents(worldId: string) {
  const cleanId = worldId.trim().replace(/^['"]+|['"]+$/g, "");
  if (cleanId !== "1121541368") return;

  const pageEl = document.querySelector<HTMLElement>(".juega-y-aprende-view");
  const searchInput = document.getElementById("minigame-search") as HTMLInputElement | null;
  const filterBtns = document.querySelectorAll(".mg-filter-btn");
  const areaBtns = document.querySelectorAll(".area-pill-btn");
  const cards = document.querySelectorAll<HTMLElement>(".minigame-card");
  const countBadge = document.getElementById("visible-mg-count");

  let currentFilter = "main";
  let currentArea = pageEl?.dataset.initialArea || "all";
  let currentQuery = "";

  function applyFilter() {
    let visible = 0;
    cards.forEach((card) => {
      const ext = card.dataset.ext || "";
      const isMain = card.dataset.isMain === "1";
      const isSub = card.dataset.isSub === "1";
      const area = card.dataset.area || "";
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
      } else {
        matchFilter = true;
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

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      currentQuery = searchInput.value.trim().toLowerCase();
      applyFilter();
    });
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentFilter = (btn as HTMLElement).dataset.filter || "all";
      applyFilter();
    });
  });

  areaBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      areaBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentArea = (btn as HTMLElement).dataset.area || "all";
      applyFilter();
    });
  });

  // Clic en tarjetas para abrir la vista clásica integrada del juego/actividad
  cards.forEach((card) => {
    const filename = card.dataset.filename || "";
    const openCard = () => {
      if (filename) {
        router.navigate(`#/minigame/${encodeURIComponent(filename)}`);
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

  applyFilter();
}

function getAreaCode(title: string): string {
  const t = title.toLowerCase();
  if (t.includes("juegos con arte")) return "juegos_arte";
  if (t.includes("arte en imágenes")) return "arte_imagenes";
  if (t.includes("explora el mundo")) return "explora_mundo";
  if (t.includes("geograf")) return "geografia";
  if (t.includes("palabra")) return "palabras";
  if (t.includes("naturaleza")) return "naturaleza";
  if (t.includes("ciencia")) return "ciencias";
  if (t.includes("deporte")) return "deporte";
  if (t.includes("estudio")) return "estudio";
  if (t.includes("arte")) return "juegos_arte";
  if (t.includes("mundo")) return "explora_mundo";
  return "general";
}

function detectTheme(m: MinigameItem): string {
  const text = `${m.title} ${m.caption || ""} ${m.filename}`.toLowerCase();

  if (
    text.includes("pan:") ||
    text.includes("ciudad") ||
    text.includes("palacio") ||
    text.includes("catedral") ||
    text.includes("pirámide") ||
    text.includes("monasterio") ||
    text.includes("coliseo") ||
    text.includes("templo") ||
    text.includes("mezquita") ||
    text.includes("perú") ||
    text.includes("china") ||
    text.includes("inca")
  ) {
    return "explora_mundo";
  }

  if (
    text.includes("geograf") ||
    text.includes("mapa") ||
    text.includes("país") ||
    text.includes("continente") ||
    text.includes("globo") ||
    text.includes("puzle") ||
    text.includes("brussels") ||
    text.includes("volcan") ||
    text.includes("relieve") ||
    text.includes("río") ||
    text.includes("desierto") ||
    text.includes("océano") ||
    text.includes("latitud")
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
    text.includes("oraciones") ||
    text.includes("idioma") ||
    text.includes("lengua") ||
    text.includes("escritor") ||
    text.includes("alfabeto")
  ) {
    return "palabras";
  }

  if (
    text.includes("animal") ||
    text.includes("ave") ||
    text.includes("mamífero") ||
    text.includes("reptil") ||
    text.includes("anfibio") ||
    text.includes("insecto") ||
    text.includes("dinosaur") ||
    text.includes("planta") ||
    text.includes("árbol") ||
    text.includes("ecosistem") ||
    text.includes("flora") ||
    text.includes("fauna") ||
    text.includes("naturaleza") ||
    text.includes("flor") ||
    text.includes("fruto") ||
    text.includes("oink") ||
    text.includes("peligro")
  ) {
    return "naturaleza";
  }

  if (
    text.includes("música") ||
    text.includes("music") ||
    text.includes("orquesta") ||
    text.includes("compositor") ||
    text.includes("pintura") ||
    text.includes("arquitectura") ||
    text.includes("románico") ||
    text.includes("gótico") ||
    text.includes("moda") ||
    text.includes("joya") ||
    text.includes("monstruo")
  ) {
    return text.includes("foto") || text.includes("cine") || text.includes("teatro") || text.includes("pintura") || text.includes("museo")
      ? "arte_imagenes"
      : "juegos_arte";
  }

  if (text.includes("arte") || text.includes("dibujo") || text.includes("color") || text.includes("fotograf")) {
    return "arte_imagenes";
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
    text.includes("ciencia") ||
    text.includes("digestiv") ||
    text.includes("cuerpo") ||
    text.includes("esqueleto") ||
    text.includes("músculo") ||
    text.includes("respirat") ||
    text.includes("solar") ||
    text.includes("luna") ||
    text.includes("átomo") ||
    text.includes("energía") ||
    text.includes("física") ||
    text.includes("química") ||
    text.includes("planeta") ||
    text.includes("célula") ||
    text.includes("eclipse")
  ) {
    return "ciencias";
  }

  if (
    text.includes("matemátic") ||
    text.includes("polígono") ||
    text.includes("número") ||
    text.includes("sumamos") ||
    text.includes("restamos") ||
    text.includes("multiplicamos") ||
    text.includes("dividimos") ||
    text.includes("hora") ||
    text.includes("ábaco") ||
    text.includes("cálculo") ||
    text.includes("historia") ||
    text.includes("estaciones") ||
    text.includes("imperio") ||
    text.includes("revolución")
  ) {
    return "estudio";
  }

  return "estudio";
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
