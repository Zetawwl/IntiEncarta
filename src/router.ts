// src/router.ts — Enrutador simple basado en hash con historial

export type Route =
  | { name: "home" }
  | { name: "setup" }
  | { name: "world"; id: string; area?: string }
  | { name: "category"; id: string; worldId: string }
  | { name: "article"; id: string }
  | { name: "minigame"; id: string; articleId?: string }
  | { name: "search"; query: string };

type RouteHandler = (route: Route) => void;

class Router {
  private handler: RouteHandler | null = null;
  private history: string[] = [];
  private pos = -1;

  init(handler: RouteHandler) {
    this.handler = handler;
    window.addEventListener("hashchange", () => this._dispatch(location.hash));
    // Ruta inicial
    this._dispatch(location.hash || "#/");
  }

  private _dispatch(hash: string) {
    const route = this._parse(hash);
    // Añadir al historial (descartando futuros si retrocedimos)
    if (this.history[this.pos] !== hash) {
      this.history = this.history.slice(0, this.pos + 1);
      this.history.push(hash);
      this.pos = this.history.length - 1;
    }
    this.handler?.(route);
    this._updateNav();
  }

  private _parse(hash: string): Route {
    const h = hash.replace(/^#/, "") || "/";
    if (h === "/" || h === "") return { name: "home" };
    if (h === "/setup") return { name: "setup" };

    const m_world = h.match(/^\/world\/([^/?#]+)(?:\?area=([^&#]*))?$/);
    if (m_world) {
      return {
        name: "world",
        id: decodeURIComponent(m_world[1]),
        area: m_world[2] ? decodeURIComponent(m_world[2]) : undefined,
      };
    }

    const m_cat = h.match(/^\/category\/([^/?#]+)(?:\?world=([^&#]*))?$/);
    if (m_cat) {
      return {
        name: "category",
        id: decodeURIComponent(m_cat[1]),
        worldId: decodeURIComponent(m_cat[2] ?? "")
      };
    }

    const m_art = h.match(/^\/article\/([^/?#]+)$/);
    if (m_art) return { name: "article", id: decodeURIComponent(m_art[1]) };

    const m_mg = h.match(/^\/minigame\/([^/?#]+)(?:\?article=([^&#]*))?$/);
    if (m_mg) {
      return {
        name: "minigame",
        id: decodeURIComponent(m_mg[1]),
        articleId: m_mg[2] ? decodeURIComponent(m_mg[2]) : undefined,
      };
    }

    const m_search = h.match(/^\/search(?:\?q=(.*))?$/);
    if (m_search) return { name: "search", query: decodeURIComponent(m_search[1] ?? "") };

    return { name: "home" };
  }

  navigate(hash: string) {
    if (location.hash === hash) {
      this._dispatch(hash);
      return;
    }
    location.hash = hash;
  }

  back() {
    if (this.pos > 0) {
      this.pos--;
      window.removeEventListener("hashchange", this._onHash);
      location.hash = this.history[this.pos];
      window.addEventListener("hashchange", this._onHash);
      this.handler?.(this._parse(this.history[this.pos]));
      this._updateNav();
    }
  }

  forward() {
    if (this.pos < this.history.length - 1) {
      this.pos++;
      window.removeEventListener("hashchange", this._onHash);
      location.hash = this.history[this.pos];
      window.addEventListener("hashchange", this._onHash);
      this.handler?.(this._parse(this.history[this.pos]));
      this._updateNav();
    }
  }

  private _onHash = () => this._dispatch(location.hash);

  private _updateNav() {
    const btnBack = document.getElementById("btn-back") as HTMLButtonElement | null;
    const btnFwd = document.getElementById("btn-forward") as HTMLButtonElement | null;
    if (btnBack) btnBack.disabled = this.pos <= 0;
    if (btnFwd) btnFwd.disabled = this.pos >= this.history.length - 1;
  }

  canGoBack() { return this.pos > 0; }
  canGoForward() { return this.pos < this.history.length - 1; }
}

export const router = new Router();
