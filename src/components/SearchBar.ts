// src/components/SearchBar.ts — Buscador global con debounce
import { router } from "../router";

export function renderSearchBar(container: HTMLElement) {
  container.innerHTML = `
    <div class="search-bar">
      <span class="search-icon">🔍</span>
      <input
        id="global-search"
        type="search"
        placeholder="Buscar en IntiEncarta…"
        autocomplete="off"
        spellcheck="false"
      />
    </div>
  `;

  const input = document.getElementById("global-search") as HTMLInputElement;
  let timer: ReturnType<typeof setTimeout>;

  input.addEventListener("input", () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (!q) return;
    timer = setTimeout(() => {
      router.navigate(`#/search?q=${encodeURIComponent(q)}`);
    }, 320);
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q) router.navigate(`#/search?q=${encodeURIComponent(q)}`);
    }
  });
}
