// src/main.ts — Punto de entrada: inicializa NavBar, SearchBar y el router
import "./style.css";
import { router, type Route } from "./router";
import { renderNavBar } from "./components/NavBar";
import { renderSearchBar } from "./components/SearchBar";
import { HomeView } from "./views/HomeView";
import { WorldView } from "./views/WorldView";
import { CategoryView } from "./views/CategoryView";
import { ArticleView } from "./views/ArticleView";
import { SearchView } from "./views/SearchView";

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

// Enrutador
router.init(async (route: Route) => {
  viewEl.innerHTML = '<div class="loading-spinner">⏳</div>';

  try {
    switch (route.name) {
      case "home":
        viewEl.innerHTML = await HomeView();
        break;
      case "world":
        viewEl.innerHTML = await WorldView(route.id);
        break;
      case "category":
        viewEl.innerHTML = await CategoryView(route.id);
        break;
      case "article":
        viewEl.innerHTML = await ArticleView(route.id);
        attachArticleHandlers();
        break;
      case "search":
        viewEl.innerHTML = await SearchView(route.query);
        break;
    }
    // Scroll al tope en cada navegación
    viewEl.scrollTop = 0;
    window.scrollTo(0, 0);
  } catch (err) {
    viewEl.innerHTML = `<div class="error-view"><h2>Error cargando contenido</h2><pre>${err}</pre></div>`;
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
