// src/components/SearchBar.ts — Buscador clásico con caja blanca redondeada y botón de flecha verde
import { router } from "../router";

export function renderSearchBar(container: HTMLElement) {
  container.innerHTML = `
    <div class="encarta-search-row">
      <label for="global-search" class="search-external-label">Buscar</label>
      <form class="encarta-search-pill" id="search-form" onsubmit="return false;">
        <input
          id="global-search"
          type="search"
          placeholder=""
          autocomplete="off"
          spellcheck="false"
        />
        <button type="submit" id="search-submit-btn" class="search-arrow-btn" title="Buscar">
          <span>➔</span>
        </button>
      </form>
    </div>
  `;

  const input = document.getElementById("global-search") as HTMLInputElement;
  const form = document.getElementById("search-form") as HTMLFormElement;
  let timer: ReturnType<typeof setTimeout>;

  const triggerSearch = () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q) {
      router.navigate(`#/search?q=${encodeURIComponent(q)}`);
    }
  };

  input.addEventListener("input", () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (!q) return;
    timer = setTimeout(() => {
      router.navigate(`#/search?q=${encodeURIComponent(q)}`);
    }, 380);
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    triggerSearch();
  });
}
