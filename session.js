/* =======================================================================
   SESIÓN DEL PORTFOLIO (cookies de sesión)
   -----------------------------------------------------------------------
   - Son cookies SIN Expires ni Max-Age: el navegador las borra al cerrarse.
   - Este archivo va en la RAÍZ del sitio (junto a index.html). La carpeta
     desde la que se carga marca el "path" de las cookies, así el juego y
     la página de posts las comparten, pero no se mezclan con otros repos
     que tengas bajo el mismo dominio *.github.io.
   - En local NO funciona abriendo el HTML con doble clic (file://): Chrome
     ignora las cookies ahí. Usa un servidor local (Live Server,
     `python -m http.server`, etc.).

   API pública (window.PortfolioSession):
     coins.get()            -> número de monedas (0 si no hay)
     coins.set(n)           -> fija las monedas y devuelve el valor guardado
     coins.add(n)           -> suma (o resta si n < 0) y devuelve el total
     reading.get()          -> { id, progress } de la última publicación, o null
     reading.set(id, pct)   -> guarda la última publicación y su % de scroll
     clear()                -> borra todas las cookies del portfolio
   ======================================================================= */
(function () {
  const PREFIX = 'adrian_';
  const scriptSrc = document.currentScript && document.currentScript.src;
  const COOKIE_PATH = scriptSrc ? new URL('.', scriptSrc).pathname : '/';
  const SECURE = location.protocol === 'https:' ? '; Secure' : '';

  function setCookie(name, value) {
    document.cookie = `${PREFIX}${name}=${encodeURIComponent(value)}; path=${COOKIE_PATH}; SameSite=Lax${SECURE}`;
  }

  function getCookie(name) {
    const key = `${PREFIX}${name}=`;
    const found = document.cookie.split('; ').find(c => c.startsWith(key));
    return found ? decodeURIComponent(found.slice(key.length)) : null;
  }

  function removeCookie(name) {
    document.cookie = `${PREFIX}${name}=; path=${COOKIE_PATH}; Max-Age=0; SameSite=Lax${SECURE}`;
  }

  // --- MONEDAS ---
  const coins = {
    get() {
      const n = parseInt(getCookie('coins'), 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    },
    set(n) {
      setCookie('coins', Math.max(0, Math.floor(Number(n) || 0)));
      return coins.get();
    },
    add(n) {
      return coins.set(coins.get() + (Number(n) || 0));
    }
  };

  // --- ÚLTIMA PUBLICACIÓN LEÍDA ---
  const reading = {
    get() {
      const id = getCookie('last_post');
      if (!id) return null;
      const p = parseFloat(getCookie('last_post_progress'));
      return { id, progress: Number.isFinite(p) ? Math.min(100, Math.max(0, p)) : 0 };
    },
    set(id, progress) {
      setCookie('last_post', id);
      setCookie('last_post_progress', (Number(progress) || 0).toFixed(1));
    }
  };

  function clear() {
    ['coins', 'last_post', 'last_post_progress'].forEach(removeCookie);
  }

  window.PortfolioSession = { coins, reading, clear };
})();