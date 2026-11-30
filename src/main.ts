// src/main.ts — Punto de entrada: inicializa NavBar, SearchBar y el router
import "./style.css";
import { router, type Route } from "./router";
import { renderNavBar } from "./components/NavBar";
import { renderSearchBar } from "./components/SearchBar";
import { HomeView, initHomeEvents } from "./views/HomeView";
import { WorldView, initWorldEvents } from "./views/WorldView";
import { CategoryView } from "./views/CategoryView";
import { ArticleView } from "./views/ArticleView";
import { SearchView } from "./views/SearchView";
import { closeMinigameModal, renderIntegratedMinigameView } from "./components/MinigamePlayerModal";
import { closeSettingsModal, openSettingsModal } from "./components/SettingsModal";

const navbar = document.getElementById("navbar")!;
const viewEl = document.getElementById("view")!;

// Renderizar barra de navegación fija (con botones atrás/adelante y búsqueda)
navbar.innerHTML = renderNavBar();
renderSearchBar(document.getElementById("search-bar-container")!);

// Botones de historial y configuración
document.getElementById("btn-back")!.addEventListener("click", () => router.back());
document.getElementById("btn-forward")!.addEventListener("click", () => router.forward());
document.getElementById("btn-settings")?.addEventListener("click", () => {
  openSettingsModal();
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
