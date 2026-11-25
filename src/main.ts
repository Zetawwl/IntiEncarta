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
import { closeMinigameModal } from "./components/MinigamePlayerModal";

const navbar = document.getElementById("navbar")!;
const viewEl = document.getElementById("view")!;

// Renderizar barra de navegación fija (con botones atrás/adelante y búsqueda)
navbar.innerHTML = renderNavBar();
renderSearchBar(document.getElementById("search-bar-container")!);

// Botones de historial
document.getElementById("btn-back")!.addEventListener("click", () => router.back());
document.getElementById("btn-forward")!.addEventListener("click", () => router.forward());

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
  } else {
    document.body.classList.remove("is-home-view");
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
        html = await WorldView(route.id);
        if (currentSeq !== navSeq) return;
        viewEl.innerHTML = html;
        initWorldEvents(route.id);
        break;
      case "category":
        html = await CategoryView(route.id);
        if (currentSeq !== navSeq) return;
        viewEl.innerHTML = html;
        break;
      case "article":
        html = await ArticleView(route.id);
        if (currentSeq !== navSeq) return;
        viewEl.innerHTML = html;
        attachArticleHandlers();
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
  document.querySelectorAll(".gallery-thumb").forEach((img) => {
    (img as HTMLImageElement).addEventListener("click", () => {
      const src = (img as HTMLImageElement).dataset.full ?? (img as HTMLImageElement).src;
      lightbox.innerHTML = `
        <div class="lightbox-bg"></div>
        <div class="lightbox-content">
          <img src="${src}" alt="" />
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
    });
  });
}
