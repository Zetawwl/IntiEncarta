// src/main.ts — Punto de entrada: inicializa NavBar, SearchBar, preferencias y el router
import "./style.css";
import { api } from "./api";
import { router, type Route } from "./router";
import { initNavBarAudioControls, renderNavBar } from "./components/NavBar";
import { renderSearchBar } from "./components/SearchBar";
import { HomeView, initHomeEvents } from "./views/HomeView";
import { WorldView, initWorldEvents } from "./views/WorldView";
import { CategoryView } from "./views/CategoryView";
import { ArticleView } from "./views/ArticleView";
import { SearchView } from "./views/SearchView";
import { SetupWizardView, cleanupSetupWizardListeners, initSetupWizardEvents } from "./views/SetupWizardView";
import { closeMinigameModal, renderIntegratedMinigameView } from "./components/MinigamePlayerModal";
import { closeSettingsModal, openSettingsModal } from "./components/SettingsModal";
import { applyPreferencesToDom, stepUiScale, syncArticleMediaVolumes } from "./utils/preferences";

// Aplicar escala HiDPI / Zoom y preferencias de audio al arrancar
applyPreferencesToDom();

const navbar = document.getElementById("navbar")!;
const viewEl = document.getElementById("view")!;

// Renderizar barra de navegación fija (con botones atrás/adelante, búsqueda, audio y configuración)
navbar.innerHTML = renderNavBar();
renderSearchBar(document.getElementById("search-bar-container")!);
initNavBarAudioControls(() => {
  void openSettingsModal();
});

// Botones de historial y configuración
document.getElementById("btn-back")!.addEventListener("click", () => router.back());
document.getElementById("btn-forward")!.addEventListener("click", () => router.forward());
document.getElementById("btn-settings")?.addEventListener("click", () => {
  void openSettingsModal();
});

// Atajos de teclado estándar para Zoom / HiDPI (Ctrl + +, Ctrl + -, Ctrl + 0)
window.addEventListener("keydown", (e) => {
  if (!e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "+" || e.key === "=" || e.code === "NumpadAdd") {
    e.preventDefault();
    stepUiScale(1);
  } else if (e.key === "-" || e.key === "_" || e.code === "NumpadSubtract") {
    e.preventDefault();
    stepUiScale(-1);
  } else if (e.key === "0" || e.code === "Numpad0") {
    e.preventDefault();
    stepUiScale(0);
  }
});

// Logo → inicio
document.getElementById("logo-link")!.addEventListener("click", (e) => {
  e.preventDefault();
  router.navigate("#/");
});

let navSeq = 0;

// Enrutador
router.init(async (route: Route) => {
  const currentSeq = ++navSeq;

  // Cerrar cualquier modal o visor superpuesto antes de cambiar de ruta
  closeMinigameModal();
  closeSettingsModal();
  cleanupSetupWizardListeners();
  const lightbox = document.getElementById("lightbox");
  if (lightbox) {
    lightbox.classList.add("hidden");
    lightbox.innerHTML = "";
  }

  // Limpiar por completo el contenedor principal para evitar vistas superpuestas
  viewEl.innerHTML = '<div class="loading-spinner">⏳</div>';
  viewEl.scrollTop = 0;
  window.scrollTo(0, 0);

  if (route.name === "home") {
    document.body.classList.add("is-home-view");
    document.body.classList.remove("is-interior-view");
  } else {
    document.body.classList.remove("is-home-view");
    document.body.classList.add("is-interior-view");
  }

  try {
    let html = "";
    switch (route.name) {
      case "home":
        html = await HomeView();
        if (currentSeq !== navSeq) return;
        viewEl.innerHTML = html;
        initHomeEvents();
        break;
      case "setup":
        html = await SetupWizardView();
        if (currentSeq !== navSeq) return;
        viewEl.innerHTML = html;
        initSetupWizardEvents();
        break;
      case "world":
        html = await WorldView(route.id, route.area);
        if (currentSeq !== navSeq) return;
        viewEl.innerHTML = html;
        initWorldEvents(route.id);
        break;
      case "category":
        html = await CategoryView(route.id, route.worldId);
        if (currentSeq !== navSeq) return;
        viewEl.innerHTML = html;
        break;
      case "article":
        html = await ArticleView(route.id);
        if (currentSeq !== navSeq) return;
        viewEl.innerHTML = html;
        attachArticleHandlers();
        syncArticleMediaVolumes(viewEl);
        break;
      case "minigame":
        if (currentSeq !== navSeq) return;
        await renderIntegratedMinigameView(route.id, viewEl, route.articleId);
        break;
      case "search":
        html = await SearchView(route.query);
        if (currentSeq !== navSeq) return;
        viewEl.innerHTML = html;
        break;
    }
    // Scroll al tope en cada navegación confirmada
    viewEl.scrollTop = 0;
    window.scrollTo(0, 0);
  } catch (err) {
    if (currentSeq === navSeq) {
      viewEl.innerHTML = `<div class="error-view"><h2>Error cargando contenido</h2><pre>${err}</pre></div>`;
    }
  }
});

// Si la aplicación arranca sin ningún paquete instalado en catalog.db, abrir asistente ISO
void (async () => {
  try {
    const status = await api.checkSetupStatus();
    if (!status.has_any_pack && !location.hash.startsWith("#/setup")) {
      router.navigate("#/setup");
    }
  } catch (_) {}
})();

/** Conecta el lightbox a las imágenes del artículo actual */
function attachArticleHandlers() {
  const lightbox = document.getElementById("lightbox")!;
  const openLightbox = (src: string, caption?: string) => {
    lightbox.innerHTML = `
      <div class="lightbox-bg"></div>
      <div class="lightbox-content">
        <img src="${src}" alt="" />
        ${caption ? `<p class="lightbox-caption">${caption}</p>` : ""}
        <button class="lightbox-close" id="lb-close">✕</button>
      </div>`;
    lightbox.classList.remove("hidden");
    document.getElementById("lb-close")!.addEventListener("click", () => {
      lightbox.classList.add("hidden");
      lightbox.innerHTML = "";
    });
    lightbox.querySelector(".lightbox-bg")!.addEventListener("click", () => {
      lightbox.classList.add("hidden");
      lightbox.innerHTML = "";
    });
  };

  const thumbs = Array.from(document.querySelectorAll<HTMLElement>(".gallery-thumb"));
  thumbs.forEach((el) => {
    const open = () => {
      const src = el.dataset.full ?? (el as HTMLImageElement).src;
      const cap = el.dataset.caption;
      if (src) openLightbox(src, cap);
    };
    el.addEventListener("click", open);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open();
      }
    });
  });

  document.getElementById("btn-view-images")?.addEventListener("click", () => {
    const first = thumbs[0];
    if (first?.dataset.full) {
      openLightbox(first.dataset.full, first.dataset.caption);
    }
  });
}
