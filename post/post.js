document.addEventListener('DOMContentLoaded', () => {
  const postsListEl = document.getElementById('posts-list');
  const postTitleEl = document.getElementById('post-title');
  const postMetaEl = document.getElementById('post-meta');
  const postTagsEl = document.getElementById('post-tags');
  const postContentEl = document.getElementById('post-content');

  // 0. ÍNDICE EN MÓVIL (drawer)
  //    En escritorio el botón está oculto por CSS y esto no tiene efecto visible.
  const menuBtn = document.getElementById('menu-btn');
  const backdropEl = document.getElementById('sidebar-backdrop');
  const mobileQuery = window.matchMedia('(max-width: 768px)');

  function setSidebar(open) {
    document.body.classList.toggle('sidebar-open', open);
    if (!menuBtn) return;
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Cerrar índice de publicaciones' : 'Abrir índice de publicaciones');
    menuBtn.innerHTML = open ? '<i class="fa-solid fa-xmark"></i>' : '<i class="fa-solid fa-bars"></i>';
  }

  if (menuBtn) {
    menuBtn.addEventListener('click', () => {
      setSidebar(!document.body.classList.contains('sidebar-open'));
    });
  }
  if (backdropEl) backdropEl.addEventListener('click', () => setSidebar(false));

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') setSidebar(false);
  });

  // Si se pasa de móvil a escritorio con el drawer abierto, se resetea
  mobileQuery.addEventListener('change', e => {
    if (!e.matches) setSidebar(false);
  });

  if (typeof postsData === 'undefined' || postsData.length === 0) return;

  // Catálogo de series (opcional). Si no existe, todo cae en "Otros".
  const seriesList = (typeof seriesData !== 'undefined') ? seriesData : [];
  const FALLBACK_SERIES = { id: 'otros', title: 'Otros' };

  const mainEl = document.querySelector('main');

  // Sesión (cookies). Si session.js no está cargado, la página funciona igual sin guardar nada.
  const session = window.PortfolioSession || null;
  const savedReading = session ? session.reading.get() : null;

  // 1. LEER LA URL: Buscamos si hay un "?id=nombre-del-post"
  const urlParams = new URLSearchParams(window.location.search);
  const postIdFromUrl = urlParams.get('id');

  // Determinamos el post actual: el de la URL, si no el último leído en esta sesión, si no el primero
  let currentPost =
    postsData.find(p => p.id === postIdFromUrl) ||
    (savedReading && postsData.find(p => p.id === savedReading.id)) ||
    postsData[0];

  // 1b. PROGRESO DE LECTURA (porcentaje de scroll del <main>)
  let restoring = false;      // mientras se restaura no se guarda, para no pisar el valor
  let cancelRestore = null;
  let saveTimer = null;

  function getProgress() {
    const max = mainEl.scrollHeight - mainEl.clientHeight;
    return max > 0 ? (mainEl.scrollTop / max) * 100 : 0;
  }

  function saveProgress() {
    if (!session || restoring) return;
    session.reading.set(currentPost.id, getProgress());
  }

  // Las imágenes y vídeos cambian la altura al cargar, así que el scroll se
  // vuelve a aplicar cada vez que termina uno. Si el usuario toca el scroll, se cancela.
  function restoreProgress(pct) {
    if (cancelRestore) cancelRestore();
    restoring = true;
    let done = false;

    const apply = () => {
      if (done) return;
      const max = mainEl.scrollHeight - mainEl.clientHeight;
      mainEl.scrollTop = (max * pct) / 100;
    };

    const userEvents = ['wheel', 'touchstart', 'mousedown'];
    const stop = () => {
      if (done) return;
      done = true;
      restoring = false;
      cancelRestore = null;
      userEvents.forEach(ev => mainEl.removeEventListener(ev, stop));
      window.removeEventListener('keydown', stop);
      clearTimeout(safety);
    };
    cancelRestore = stop;

    userEvents.forEach(ev => mainEl.addEventListener(ev, stop, { passive: true }));
    window.addEventListener('keydown', stop);
    const safety = setTimeout(stop, 8000); // por si algún recurso no llega a cargar nunca

    apply();

    const pending = [...postContentEl.querySelectorAll('img, video')].filter(m =>
      m.tagName === 'IMG' ? !m.complete : m.readyState < 1);

    if (!pending.length) { stop(); return; }

    let left = pending.length;
    pending.forEach(m => {
      const onReady = () => { apply(); if (--left === 0) stop(); };
      m.addEventListener(m.tagName === 'IMG' ? 'load' : 'loadedmetadata', onReady, { once: true });
      m.addEventListener('error', onReady, { once: true });
    });
  }

  mainEl.addEventListener('scroll', () => {
    if (restoring) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveProgress, 200);
  }, { passive: true });

  // Al salir de la página (cerrar pestaña, volver al juego...) se guarda el último valor
  window.addEventListener('pagehide', () => {
    clearTimeout(saveTimer);
    saveProgress();
  });

  // 2. AGRUPAR POSTS POR SERIE
  //    - El orden de las series lo marca seriesData.
  //    - Dentro de cada serie, los posts mantienen el orden de postsData.
  //    - Posts sin serie (o con un id de serie que no existe) van a "Otros", al final.
  function groupBySeries() {
    const knownIds = new Set(seriesList.map(s => s.id));
    const groups = seriesList
      .filter(s => s.id !== FALLBACK_SERIES.id)
      .map(s => ({ series: s, posts: postsData.filter(p => p.series === s.id) }));

    const orphans = postsData.filter(p =>
      !p.series || !knownIds.has(p.series) || p.series === FALLBACK_SERIES.id);

    if (orphans.length) {
      const fallback = seriesList.find(s => s.id === FALLBACK_SERIES.id) || FALLBACK_SERIES;
      groups.push({ series: fallback, posts: orphans });
    }

    if (seriesList.length) {
      postsData
        .filter(p => p.series && !knownIds.has(p.series))
        .forEach(p => console.warn(`[blog] El post "${p.id}" usa la serie "${p.series}", que no está en seriesData. Se muestra en "Otros".`));
    }

    return groups.filter(g => g.posts.length > 0);
  }

  // 3. RENDERIZAR LA BARRA LATERAL
  function renderSidebar() {
    postsListEl.innerHTML = '';

    groupBySeries().forEach(({ series, posts }) => {
      const groupLi = document.createElement('li');
      groupLi.className = 'series-group';

      const header = document.createElement('div');
      header.className = 'series-header';
      header.innerHTML = `<div class="series-title">${series.title}</div>`;
      if (series.description) {
        const desc = document.createElement('div');
        desc.className = 'series-desc';
        desc.textContent = series.description;
        header.appendChild(desc);
      }

      const ul = document.createElement('ul');
      ul.className = 'series-posts';

      posts.forEach(post => {
        const li = document.createElement('li');
        li.className = 'post-item';
        li.dataset.id = post.id;
        li.innerHTML = `
          <div class="post-item-title">${post.title}</div>
          <div class="post-item-date">${post.date}</div>
        `;

        li.addEventListener('click', () => {
          // En móvil, elegir un post cierra el índice
          setSidebar(false);
          if (post.id === currentPost.id) return;
          loadPost(post);
          // Actualizar la URL del navegador sin recargar la página
          window.history.pushState({ id: post.id }, '', `${window.location.pathname}?id=${encodeURIComponent(post.id)}`);
        });

        ul.appendChild(li);
      });

      groupLi.append(header, ul);
      postsListEl.appendChild(groupLi);
    });
  }

  // Marca en la barra lateral el post activo
  function markActive() {
    postsListEl.querySelectorAll('.post-item').forEach(el => {
      el.classList.toggle('active', el.dataset.id === currentPost.id);
    });
  }

  // 4. CARGAR EL CONTENIDO DEL POST
  //    restorePct: si se pasa, se vuelve a ese % de scroll en vez de ir arriba
  function loadPost(post, restorePct = null) {
    if (cancelRestore) cancelRestore();
    currentPost = post;
    postTitleEl.textContent = post.title;
    postMetaEl.textContent = `${post.date} · Por Adrián Gómez-Lobo Núñez`;

    // Renderizar Tags
    postTagsEl.innerHTML = '';
    if (post.tags) {
      post.tags.forEach(t => {
        const tagSpan = document.createElement('span');
        tagSpan.className = 'tag';
        tagSpan.textContent = t;
        postTagsEl.appendChild(tagSpan);
      });
    }

    // Inyectar HTML del contenido
    postContentEl.innerHTML = post.content;

    markActive();

    if (restorePct > 0) {
      restoreProgress(restorePct);
    } else {
      mainEl.scrollTo(0, 0);
      saveProgress();
    }
  }

  // Inicializar la página por primera vez
  renderSidebar();

  // Si venimos del último post leído, se recupera también su progreso
  const resumePct = (savedReading && savedReading.id === currentPost.id) ? savedReading.progress : null;
  loadPost(currentPost, resumePct);

  // Si se abrió sin ?id, se refleja en la URL el post que se ha recuperado
  if (!postIdFromUrl || postIdFromUrl !== currentPost.id) {
    window.history.replaceState({ id: currentPost.id }, '', `${window.location.pathname}?id=${encodeURIComponent(currentPost.id)}`);
  }

  // 5. SOPORTE DE NAVEGACIÓN: botones "Atrás/Adelante" del navegador
  window.addEventListener('popstate', () => {
    const id = new URLSearchParams(window.location.search).get('id');
    setSidebar(false);
    loadPost(postsData.find(p => p.id === id) || postsData[0]);
  });
});

// Función de copiar código
function copyCode(button) {
  const code = button.nextElementSibling.innerText;
  navigator.clipboard.writeText(code).then(() => {
    button.textContent = 'Copied!';
    button.style.background = '#059669';
    button.style.color = '#fff';
    setTimeout(() => {
      button.textContent = 'Copy';
      button.style.background = '#1c202d';
      button.style.color = '#9ca3af';
    }, 2000);
  });
}