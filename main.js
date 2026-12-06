(() => {
  'use strict';

  const cfg = window.NOCTIS_CONFIG;
  if (!cfg) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isFinePointer = window.matchMedia('(pointer: fine)').matches;

  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  const padNumber = (n, width) => String(n).padStart(width, '0');

  const isMobileViewport = () => window.innerWidth < cfg.breakpoints.mobileFramesWidth;

  function getFrameUrl(sectionKey, zeroBasedIndex, mobile) {
    const sec = cfg.sections[sectionKey];
    const base = mobile ? sec.mobilePath : sec.desktopPath;
    const num = padNumber(zeroBasedIndex + 1, sec.filePad);
    return `${base}${sec.filePrefix}${num}${sec.fileExt}`;
  }

  /* ========================================================================
     1. Preloader & Frame Sequence Manager
     ======================================================================== */
  const preloaderEl = document.getElementById('preloader');
  const preloaderBar = document.getElementById('preloader-bar');
  const preloaderCount = document.getElementById('preloader-count');

  function dismissPreloader() {
    if (!preloaderEl || preloaderEl.classList.contains('is-leaving')) return;
    preloaderBar.style.transform = 'scaleX(1)';
    preloaderCount.textContent = '100';
    preloaderEl.classList.add('is-bright');

    window.setTimeout(() => {
      preloaderEl.classList.add('is-leaving');
      document.body.classList.remove('is-loading');
    }, 180);
  }

  function createSequenceStore(sectionKey) {
    const count = cfg.sections[sectionKey].frameCount;
    return {
      key: sectionKey,
      count,
      mobile: isMobileViewport(),
      images: new Array(count).fill(null),
      ready: new Array(count).fill(false),
      loading: new Array(count).fill(false),
      version: 0,
    };
  }

  function loadSingleFrame(store, index, onReady) {
    if (index < 0 || index >= store.count) return Promise.resolve();
    if (store.ready[index] || store.loading[index]) return Promise.resolve();

    store.loading[index] = true;
    const myVersion = store.version;
    const url = getFrameUrl(store.key, index, store.mobile);

    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';

      const finalize = (ok) => {
        if (store.version !== myVersion) {
          resolve();
          return;
        }
        store.loading[index] = false;
        if (ok) {
          store.images[index] = img;
          store.ready[index] = true;
          if (onReady) onReady(index);
        }
        resolve();
      };

      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(() => finalize(true)).catch(() => finalize(true));
        } else {
          finalize(true);
        }
      };
      img.onerror = () => finalize(false);
      img.src = url;
    });
  }

  async function loadRangeWithConcurrency(store, indices, concurrency, onEachDone) {
    let cursor = 0;
    const workers = new Array(Math.min(concurrency, indices.length)).fill(null).map(async () => {
      while (cursor < indices.length) {
        const idx = indices[cursor++];
        await loadSingleFrame(store, idx, onEachDone);
      }
    });
    await Promise.all(workers);
  }

  function findNearestLoaded(store, targetIdx) {
    if (store.ready[targetIdx]) return { img: store.images[targetIdx], exact: true };
    for (let d = 1; d < store.count; d++) {
      if (targetIdx - d >= 0 && store.ready[targetIdx - d]) {
        return { img: store.images[targetIdx - d], exact: false };
      }
      if (targetIdx + d < store.count && store.ready[targetIdx + d]) {
        return { img: store.images[targetIdx + d], exact: false };
      }
    }
    return { img: null, exact: false };
  }

  /* ========================================================================
     2. Canvas Drawing Helpers (Cover on Landscape, Contain on Portrait)
     ======================================================================== */
  function resizeCanvasToStage(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, cfg.canvas.maxDpr);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      return true;
    }
    return false;
  }

  function drawFrameToCanvas(canvas, ctx, img) {
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.fillStyle = '#07080A';
    ctx.fillRect(0, 0, cw, ch);

    if (!img || !img.naturalWidth || !img.naturalHeight) {
      return { dx: 0, dy: 0, dw: cw, dh: ch };
    }

    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const isPortrait = window.innerHeight > window.innerWidth;

    const scale = isPortrait
      ? Math.min(cw / iw, ch / ih)
      : Math.max(cw / iw, ch / ih);

    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (cw - dw) * 0.5;
    const dy = (ch - dh) * 0.5;

    ctx.drawImage(img, dx, dy, dw, dh);
    return { dx, dy, dw, dh };
  }

  /* ========================================================================
     3. Film-Grain Overlay (8 fps noise shift, 3.5% opacity, no vignette)
     ======================================================================== */
  function initFilmGrain() {
    const overlay = document.getElementById('grain-overlay');
    if (!overlay) return;

    const size = cfg.grain.tileSize;
    const offscreen = document.createElement('canvas');
    offscreen.width = size;
    offscreen.height = size;
    const octx = offscreen.getContext('2d');
    const imgData = octx.createImageData(size, size);
    const data = imgData.data;

    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    octx.putImageData(imgData, 0, 0);

    overlay.style.opacity = String(cfg.grain.opacity);
    overlay.style.backgroundImage = `url(${offscreen.toDataURL('image/png')})`;

    if (prefersReducedMotion) return;

    const intervalMs = Math.round(1000 / cfg.grain.fps);
    window.setInterval(() => {
      const rx = Math.floor(Math.random() * size);
      const ry = Math.floor(Math.random() * size);
      overlay.style.backgroundPosition = `${rx}px ${ry}px`;
    }, intervalMs);
  }

  /* ========================================================================
     4. Custom Cursor ("The Headlight")
     ======================================================================== */
  function initCustomCursor() {
    if (!isFinePointer || prefersReducedMotion) return;

    const cursor = document.getElementById('cursor');
    const labelEl = document.getElementById('cursor-label');
    if (!cursor || !labelEl) return;

    document.documentElement.classList.add('has-custom-cursor');

    let targetX = -100;
    let targetY = -100;
    let curX = -100;
    let curY = -100;
    let visible = false;

    const resolveCursorState = (el) => {
      if (!el) return { bar: false, label: '' };

      // Check lineup slide first
      const slide = el.closest('.lineup-slide');
      if (slide) {
        if (el.closest('.configure-link')) {
          return { bar: true, label: 'CONFIGURE' };
        }
        if (el.closest('.swatch-btn')) {
          return { bar: true, label: 'FINISH' };
        }
        if (slide.classList.contains('is-open')) {
          return { bar: true, label: 'CONFIGURE' };
        }
        return { bar: true, label: 'OPEN' };
      }

      const interactive = el.closest('a, button, select, input, [data-cursor-label]');
      if (interactive) {
        const custom = interactive.getAttribute('data-cursor-label');
        return { bar: true, label: custom || 'VIEW' };
      }

      return { bar: false, label: '' };
    };

    window.addEventListener(
      'mousemove',
      (e) => {
        targetX = e.clientX;
        targetY = e.clientY;
        if (!visible) {
          visible = true;
          curX = targetX;
          curY = targetY;
          cursor.classList.add('is-visible');
        }
        const state = resolveCursorState(e.target);
        cursor.classList.toggle('is-bar', state.bar);
        if (state.label !== labelEl.textContent) {
          labelEl.textContent = state.label;
        }
      },
      { passive: true }
    );

    document.addEventListener('mouseleave', () => {
      visible = false;
      cursor.classList.remove('is-visible');
    });

    window.addEventListener('mousedown', () => {
      cursor.classList.add('is-pressed');
      window.setTimeout(() => {
        cursor.classList.remove('is-pressed');
      }, cfg.cursor.clickFlashMs);
    });

    const tickCursor = () => {
      if (visible) {
        curX += (targetX - curX) * cfg.cursor.lerp;
        curY += (targetY - curY) * cfg.cursor.lerp;
        cursor.style.transform = `translate3d(${curX.toFixed(2)}px, ${curY.toFixed(2)}px, 0)`;
      }
      window.requestAnimationFrame(tickCursor);
    };
    window.requestAnimationFrame(tickCursor);
  }

  /* ========================================================================
     5. Navigation Hide / Show on Scroll
     ======================================================================== */
  function initNav() {
    const nav = document.getElementById('site-nav');
    if (!nav) return;

    let lastY = window.scrollY;
    window.addEventListener(
      'scroll',
      () => {
        const y = window.scrollY;
        if (y <= 80 || y < lastY) {
          nav.classList.remove('is-hidden');
        } else if (y > lastY + 4) {
          nav.classList.add('is-hidden');
        }
        lastY = y;
      },
      { passive: true }
    );
  }

  /* ========================================================================
     6. Line-by-line IntersectionObserver Reveals & Statement Word Reveal
     ======================================================================== */
  function initLineReveals() {
    const targets = document.querySelectorAll('.reveal-lines');
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.25 }
    );
    targets.forEach((el) => observer.observe(el));
  }

  function initStatementWords() {
    const container = document.getElementById('statement');
    const textEl = document.getElementById('statement-text');
    if (!container || !textEl) return;

    const raw = textEl.textContent.trim();
    const words = raw.split(/\s+/);
    textEl.textContent = '';

    const spans = words.map((word, idx) => {
      const span = document.createElement('span');
      span.className = 'statement-word';
      span.textContent = word;
      textEl.appendChild(span);
      if (idx < words.length - 1) {
        textEl.appendChild(document.createTextNode(' '));
      }
      return span;
    });

    if (prefersReducedMotion) {
      spans.forEach((s) => (s.style.opacity = '1'));
      return () => {};
    }

    return function updateStatement() {
      const rect = container.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      // Progress 0 as top hits 85% viewport, 1 when top hits 18% viewport
      const progress = clamp((vh * 0.85 - rect.top) / (vh * 0.67), 0, 1);
      const total = spans.length;
      for (let i = 0; i < total; i++) {
        const start = (i / total) * 0.78;
        const end = start + 0.22;
        const wordProg = clamp((progress - start) / (end - start), 0, 1);
        spans[i].style.opacity = (0.15 + wordProg * 0.85).toFixed(3);
      }
    };
  }

  /* ========================================================================
     7. Dismantle Callouts Setup & Coordinate Projection
     ======================================================================== */
  function initDismantleCallouts() {
    const wrap = document.getElementById('dismantle-callouts');
    const svg = document.getElementById('dismantle-lines');
    if (!wrap || !svg) return null;

    const items = cfg.sections.dismantle.callouts.map((c) => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      line.setAttribute('class', 'dismantle-line');
      svg.appendChild(line);

      const dot = document.createElement('div');
      dot.className = 'callout-dot';
      wrap.appendChild(dot);

      const card = document.createElement('div');
      card.className = 'callout-card';
      card.innerHTML = `
        <p class="mono callout-card-label">${c.label}</p>
        <p class="callout-card-text">${c.text}</p>
      `;
      wrap.appendChild(card);

      return { cfg: c, line, dot, card, visible: false };
    });

    function positionCallouts(box) {
      if (!box || window.innerWidth < cfg.breakpoints.mobileFramesWidth) return;
      const dpr = Math.min(window.devicePixelRatio || 1, cfg.canvas.maxDpr);
      const bx = box.dx / dpr;
      const by = box.dy / dpr;
      const bw = box.dw / dpr;
      const bh = box.dh / dpr;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      items.forEach((item) => {
        const c = item.cfg;
        const dotPxX = clamp(bx + (c.dotX / 100) * bw, 24, vw - 24);
        const dotPxY = clamp(by + (c.dotY / 100) * bh, 80, vh - 24);
        const lblPxX = clamp((c.labelX / 100) * vw, 24, vw - 250);
        const lblPxY = clamp((c.labelY / 100) * vh, 90, vh - 80);

        item.dot.style.left = `${dotPxX.toFixed(1)}px`;
        item.dot.style.top = `${dotPxY.toFixed(1)}px`;
        item.card.style.left = `${lblPxX.toFixed(1)}px`;
        item.card.style.top = `${lblPxY.toFixed(1)}px`;

        // Hairline connector from dot to card corner
        const anchorX = lblPxX > dotPxX ? lblPxX - 10 : lblPxX + 180;
        const anchorY = lblPxY + 8;
        const elbowX = (dotPxX + anchorX) * 0.5;
        item.line.setAttribute(
          'points',
          `${dotPxX.toFixed(1)},${dotPxY.toFixed(1)} ${elbowX.toFixed(1)},${anchorY.toFixed(1)} ${anchorX.toFixed(1)},${anchorY.toFixed(1)}`
        );
      });
    }

    function updateVisibility(progress) {
      const start = cfg.sections.dismantle.calloutsStart;
      const step = cfg.sections.dismantle.calloutStagger;
      items.forEach((item, i) => {
        const show = progress >= start + i * step;
        if (show !== item.visible) {
          item.visible = show;
          item.line.classList.toggle('is-visible', show);
          item.dot.classList.toggle('is-visible', show);
          item.card.classList.toggle('is-visible', show);
        }
      });
    }

    return { positionCallouts, updateVisibility };
  }

  /* ========================================================================
     8. Section 4 — Lineup Hover Accordion
     ======================================================================== */
  function initLineup() {
    const track = document.getElementById('lineup-track');
    const reserveSelect = document.getElementById('reserve-model');
    const reserveTrigger = document.getElementById('reserve-trigger');
    const reservePanel = document.getElementById('reserve-panel');
    if (!track) return;

    const models = cfg.lineup.models;
    const slides = [];
    let openId = cfg.lineup.defaultOpenId;
    let hoverTimer = null;

    function setOpenSlide(modelId, animate = true) {
      if (openId === modelId && animate) return;
      openId = modelId;
      slides.forEach((entry) => {
        const isOpen = entry.model.id === modelId;
        entry.el.classList.toggle('is-open', isOpen);
        entry.trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      });
    }

    models.forEach((model, idx) => {
      const slide = document.createElement('div');
      slide.className = 'lineup-slide';
      slide.dataset.modelId = model.id;
      slide.style.transitionDelay = `${idx * 0.08}s`;

      const isDefault = model.id === openId;
      if (isDefault) slide.classList.add('is-open');

      // Semantic button trigger for keyboard/tap + aria-expanded
      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'lineup-trigger';
      trigger.setAttribute('aria-expanded', isDefault ? 'true' : 'false');
      trigger.setAttribute('aria-label', `${model.number} NOCTIS ${model.name} — ${model.tagline}`);

      const media = document.createElement('div');
      media.className = 'slide-media';

      const img = document.createElement('img');
      img.className = 'slide-img';
      img.src = model.image;
      img.alt = model.alt;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.style.setProperty('--closed-focus', model.closedFocus || '85% 58%');
      media.appendChild(img);

      const floor = document.createElement('div');
      floor.className = 'slide-floor';

      const closedMeta = document.createElement('div');
      closedMeta.className = 'slide-closed-meta';
      closedMeta.innerHTML = `
        <span class="mono slide-number">${model.number}</span>
        <span class="mono slide-vertical-name">${model.name}</span>
      `;

      const openTitle = document.createElement('div');
      openTitle.className = 'slide-open-title';
      openTitle.innerHTML = `
        <p class="mono slide-open-index">${model.number} &mdash; NOCTIS</p>
        <h3 class="display-type slide-model-display">${model.name}</h3>
      `;

      trigger.appendChild(media);
      trigger.appendChild(floor);
      trigger.appendChild(closedMeta);
      trigger.appendChild(openTitle);

      // Details panel positioned below the 72% floor line (sibling of button)
      const details = document.createElement('div');
      details.className = 'slide-details';

      const swatchesHtml = model.swatches
        .map(
          (sw, sIdx) => `
          <button
            type="button"
            class="swatch-btn${sIdx === 0 ? ' is-active' : ''}"
            style="background-color: ${sw.hex};"
            aria-label="${model.name} finish ${sw.name}"
            aria-pressed="${sIdx === 0 ? 'true' : 'false'}"
            data-swatch-name="${sw.name}"
          ></button>`
        )
        .join('');

      details.innerHTML = `
        <p class="slide-tagline slide-detail-line">${model.tagline}</p>
        <div class="slide-specs slide-detail-line">
          <div class="spec-cell">
            <span class="mono spec-label">RANGE</span>
            <span class="mono spec-val">${model.specs.range}</span>
          </div>
          <div class="spec-cell">
            <span class="mono spec-label">0&ndash;100 KM/H</span>
            <span class="mono spec-val">${model.specs.accel}</span>
          </div>
          <div class="spec-cell">
            <span class="mono spec-label">POWER</span>
            <span class="mono spec-val">${model.specs.power}</span>
          </div>
        </div>
        <div class="slide-footer-row slide-detail-line">
          <div class="swatch-group" role="group" aria-label="${model.name} exterior finishes">
            ${swatchesHtml}
            <span class="mono swatch-name">${model.swatches[0].name}</span>
          </div>
          <a href="#reserve" class="mono configure-link" data-configure-model="${model.name}" data-cursor-label="CONFIGURE">Configure &rarr;</a>
        </div>
      `;

      slide.appendChild(trigger);
      slide.appendChild(details);
      track.appendChild(slide);

      // Swatch interactions
      const swatchBtns = details.querySelectorAll('.swatch-btn');
      const swatchLabel = details.querySelector('.swatch-name');
      swatchBtns.forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          swatchBtns.forEach((b) => {
            b.classList.remove('is-active');
            b.setAttribute('aria-pressed', 'false');
          });
          btn.classList.add('is-active');
          btn.setAttribute('aria-pressed', 'true');
          if (swatchLabel) swatchLabel.textContent = btn.dataset.swatchName || '';
        });
      });

      // Configure -> Reserve prefill
      const cfgLink = details.querySelector('.configure-link');
      if (cfgLink) {
        cfgLink.addEventListener('click', () => {
          if (reserveSelect) reserveSelect.value = model.name;
          if (reservePanel && reserveTrigger) {
            reservePanel.hidden = false;
            reserveTrigger.setAttribute('aria-expanded', 'true');
          }
        });
      }

      // Desktop hover with 80ms debounce
      slide.addEventListener('mouseenter', () => {
        if (!isFinePointer || isMobileViewport()) return;
        window.clearTimeout(hoverTimer);
        hoverTimer = window.setTimeout(() => setOpenSlide(model.id), cfg.lineup.hoverDebounceMs);
      });

      slide.addEventListener('mouseleave', () => {
        window.clearTimeout(hoverTimer);
      });

      // Click / Tap / Focus
      trigger.addEventListener('click', () => setOpenSlide(model.id));
      trigger.addEventListener('focus', () => setOpenSlide(model.id));

      // Arrow key navigation between slides
      trigger.addEventListener('keydown', (e) => {
        let nextIdx = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          nextIdx = (idx + 1) % slides.length;
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          nextIdx = (idx - 1 + slides.length) % slides.length;
        } else if (e.key === 'Home') {
          nextIdx = 0;
        } else if (e.key === 'End') {
          nextIdx = slides.length - 1;
        }

        if (nextIdx !== -1) {
          e.preventDefault();
          const target = slides[nextIdx];
          setOpenSlide(target.model.id);
          target.trigger.focus();
        }
      });

      slides.push({ el: slide, trigger, model });
    });

    // Clear entrance transitionDelay once revealed so flex-grow transitions stay instantaneous
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      track.classList.add('is-revealed');
      slides.forEach((s) => (s.el.style.transitionDelay = '0s'));
    } else {
      const obs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              track.classList.add('is-revealed');
              window.setTimeout(() => {
                slides.forEach((s) => (s.el.style.transitionDelay = '0s'));
              }, 950);
              obs.unobserve(track);
            }
          });
        },
        { threshold: 0.15 }
      );
      obs.observe(track);
    }

    // Footer vehicle links also open the matching slide
    document.querySelectorAll('[data-select-model]').forEach((link) => {
      link.addEventListener('click', () => {
        const id = link.getAttribute('data-select-model');
        if (id) setOpenSlide(id);
      });
    });
  }

  /* ========================================================================
     9. Section 5 — Reserve Panel Interaction
     ======================================================================== */
  function initReserve() {
    const trigger = document.getElementById('reserve-trigger');
    const panel = document.getElementById('reserve-panel');
    const form = document.getElementById('reserve-form');
    const status = document.getElementById('reserve-status');
    const emailInput = document.getElementById('reserve-email');
    const modelSelect = document.getElementById('reserve-model');
    if (!trigger || !panel || !form) return;

    trigger.addEventListener('click', () => {
      const expanded = trigger.getAttribute('aria-expanded') === 'true';
      trigger.setAttribute('aria-expanded', expanded ? 'false' : 'true');
      panel.hidden = expanded;
      if (!expanded && emailInput) {
        emailInput.focus();
      }
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!emailInput || !emailInput.value.trim() || !emailInput.checkValidity()) {
        status.textContent = 'ENTER A VALID EMAIL ADDRESS TO REQUEST ALLOCATION.';
        if (emailInput) emailInput.focus();
        return;
      }
      const chosen = modelSelect ? modelSelect.value : 'GT-E';
      const code = `NCT-${chosen.replace(/[^A-Z0-9]/g, '')}-${String(Math.floor(1000 + Math.random() * 9000))}`;
      status.textContent = `ALLOCATION DOSSIER ${code} LOGGED FOR NOCTIS ${chosen}.`;
      form.reset();
    });
  }

  /* ========================================================================
     10. Reduced Motion Static Sequence Builder
     ======================================================================== */
  function buildReducedMotionGalleries() {
    const heroGallery = document.getElementById('hero-reduced');
    const dismantleGallery = document.getElementById('dismantle-reduced');
    const mobile = isMobileViewport();

    if (heroGallery) {
      const stops = cfg.sections.hero.reducedMotionStops;
      const captions = [
        { title: 'NOCTIS', sub: 'The city is asleep.' },
        { title: '02/04', sub: "It doesn't need the city's light." },
        { title: '03/04', sub: 'It brings its own.' },
        { title: 'GT-E', sub: '0–100 KM/H 3.1S · 640 KM RANGE · DUAL MOTOR' },
      ];
      heroGallery.hidden = false;
      stops.forEach((pct, i) => {
        const frameIdx = Math.round(pct * (cfg.sections.hero.frameCount - 1));
        const card = document.createElement('figure');
        card.className = 'reduced-frame-card';
        card.innerHTML = `
          <img src="${getFrameUrl('hero', frameIdx, mobile)}" alt="NOCTIS GT-E night drive chapter ${i + 1}" loading="lazy">
          <figcaption class="reduced-frame-caption">
            <span class="mono" style="color: var(--xenon); display:block; margin-bottom:6px;">${captions[i].title}</span>
            <span>${captions[i].sub}</span>
          </figcaption>
        `;
        heroGallery.appendChild(card);
      });
    }

    if (dismantleGallery) {
      dismantleGallery.hidden = false;
      const indices = [0, cfg.sections.dismantle.frameCount - 1];
      const labels = ['Assembled architecture', 'Exploded architecture'];
      indices.forEach((frameIdx, i) => {
        const card = document.createElement('figure');
        card.className = 'reduced-frame-card';
        card.innerHTML = `
          <img src="${getFrameUrl('dismantle', frameIdx, mobile)}" alt="NOCTIS GT-E ${labels[i].toLowerCase()}">
          <figcaption class="reduced-frame-caption mono">${labels[i]}</figcaption>
        `;
        dismantleGallery.appendChild(card);
      });
    }
  }

  /* ========================================================================
     11. Main Boot & Scrollytelling Engine (Single rAF Loop)
     ======================================================================== */
  function init() {
    initFilmGrain();
    initCustomCursor();
    initNav();
    initLineReveals();
    const updateStatement = initStatementWords();
    initLineup();
    initReserve();

    if (prefersReducedMotion) {
      buildReducedMotionGalleries();
      dismissPreloader();
      return;
    }

    const heroSection = document.getElementById('hero');
    const dismantleSection = document.getElementById('dismantle');
    const heroCanvas = document.getElementById('hero-canvas');
    const dismantleCanvas = document.getElementById('dismantle-canvas');

    if (heroSection) heroSection.style.height = cfg.sections.hero.height;
    if (dismantleSection) dismantleSection.style.height = cfg.sections.dismantle.height;

    const heroCtx = heroCanvas.getContext('2d', { alpha: false });
    const dismantleCtx = dismantleCanvas.getContext('2d', { alpha: false });

    const heroStore = createSequenceStore('hero');
    const dismantleStore = createSequenceStore('dismantle');

    const heroProgressBar = document.getElementById('hero-progress-bar');
    const dismantleProgressBar = document.getElementById('dismantle-progress-bar');
    const hudChapterEl = document.getElementById('hud-chapter-index');
    const hudSpeedEl = document.getElementById('hud-speed');
    const hudDistanceEl = document.getElementById('hud-distance');
    const chapterEls = Array.from(document.querySelectorAll('.hero-chapter'));
    const calloutCtrl = initDismantleCallouts();

    // Scrollytelling state
    const state = {
      hero: {
        target: 0,
        current: 0,
        drawnIdx: -1,
        drawnExact: false,
      },
      dismantle: {
        target: 0,
        current: 0,
        drawnIdx: -1,
        drawnExact: false,
        lastBox: null,
      },
    };

    let activeChapterIndex = '01/04';
    let lastHeroProgress = -1;
    let lastDismantleProgress = -1;

    function computeProgress(wrapper) {
      const rect = wrapper.getBoundingClientRect();
      const scrollSpan = Math.max(1, wrapper.offsetHeight - window.innerHeight);
      return clamp(-rect.top / scrollSpan, 0, 1);
    }

    function updateHeroUI(progress) {
      if (Math.abs(progress - lastHeroProgress) < 0.0002) return;
      lastHeroProgress = progress;

      if (heroProgressBar) {
        heroProgressBar.style.transform = `scaleX(${progress.toFixed(4)})`;
      }

      // Fade canvas to solid black over last 5%
      const fadeStart = cfg.sections.hero.fadeToBlackStart;
      if (progress >= fadeStart) {
        const fade = clamp((1 - progress) / (1 - fadeStart), 0, 1);
        heroCanvas.style.opacity = fade.toFixed(3);
      } else if (heroCanvas.style.opacity !== '1') {
        heroCanvas.style.opacity = '1';
      }

      // Active chapters
      let currentHud = activeChapterIndex;
      cfg.sections.hero.chapters.forEach((ch, idx) => {
        const active = progress >= ch.start && progress <= ch.end;
        const el = chapterEls[idx];
        if (el) el.classList.toggle('is-active', active);
        if (progress >= ch.start) {
          currentHud = ch.index;
        }
      });

      if (currentHud !== activeChapterIndex) {
        activeChapterIndex = currentHud;
        if (hudChapterEl) hudChapterEl.textContent = currentHud;
      }

      if (hudSpeedEl) {
        const speed = Math.round(progress * cfg.sections.hero.hud.maxSpeedKmh);
        hudSpeedEl.textContent = `${padNumber(speed, 3)} KM/H`;
      }
      if (hudDistanceEl) {
        const dist = (progress * cfg.sections.hero.hud.maxDistanceKm).toFixed(1);
        hudDistanceEl.textContent = `${dist} KM`;
      }
    }

    function updateDismantleUI(progress) {
      if (Math.abs(progress - lastDismantleProgress) < 0.0002) return;
      lastDismantleProgress = progress;

      if (dismantleProgressBar) {
        dismantleProgressBar.style.transform = `scaleX(${progress.toFixed(4)})`;
      }
      if (calloutCtrl) {
        calloutCtrl.updateVisibility(progress);
      }
    }

    function renderSequence(store, seqState, canvas, ctx, onDrawn) {
      const resized = resizeCanvasToStage(canvas);
      seqState.current += (seqState.target - seqState.current) * cfg.canvas.scrubLerp;

      if (Math.abs(seqState.target - seqState.current) < 0.01) {
        seqState.current = seqState.target;
      }

      const rounded = clamp(Math.round(seqState.current), 0, store.count - 1);
      const needsExactRetry = !seqState.drawnExact && store.ready[rounded];

      if (resized || rounded !== seqState.drawnIdx || needsExactRetry) {
        const { img, exact } = findNearestLoaded(store, rounded);
        if (img) {
          const box = drawFrameToCanvas(canvas, ctx, img);
          seqState.drawnIdx = rounded;
          seqState.drawnExact = exact;
          if (onDrawn) onDrawn(box);
        }
      }
    }

    // Single requestAnimationFrame loop driving hero, dismantle, and statement
    function loop() {
      const heroProgress = computeProgress(heroSection);
      state.hero.target = heroProgress * (heroStore.count - 1);
      updateHeroUI(heroProgress);
      renderSequence(heroStore, state.hero, heroCanvas, heroCtx);

      const dismantleProgress = computeProgress(dismantleSection);
      state.dismantle.target = dismantleProgress * (dismantleStore.count - 1);
      updateDismantleUI(dismantleProgress);
      renderSequence(dismantleStore, state.dismantle, dismantleCanvas, dismantleCtx, (box) => {
        state.dismantle.lastBox = box;
        if (calloutCtrl) calloutCtrl.positionCallouts(box);
      });

      if (updateStatement) updateStatement();

      window.requestAnimationFrame(loop);
    }

    // Handle resize and 768px mobile/desktop asset switching
    let resizeTimer = null;
    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const nowMobile = isMobileViewport();
        if (nowMobile !== heroStore.mobile) {
          [heroStore, dismantleStore].forEach((store) => {
            store.version += 1;
            store.mobile = nowMobile;
            store.images.fill(null);
            store.ready.fill(false);
            store.loading.fill(false);
          });
          state.hero.drawnIdx = -1;
          state.dismantle.drawnIdx = -1;
          startBackgroundSequenceLoad();
        } else {
          state.hero.drawnIdx = -1;
          state.dismantle.drawnIdx = -1;
        }
      }, 150);
    });

    async function startBackgroundSequenceLoad() {
      const initialCount = Math.min(cfg.canvas.preloadInitialHero, heroStore.count);
      const initialIndices = Array.from({ length: initialCount }, (_, i) => i);
      let loadedInitial = 0;

      await loadRangeWithConcurrency(
        heroStore,
        initialIndices,
        cfg.canvas.preloadConcurrency,
        (idx) => {
          loadedInitial += 1;
          const pct = Math.min(1, loadedInitial / initialCount);
          if (preloaderBar) preloaderBar.style.transform = `scaleX(${pct.toFixed(3)})`;
          if (preloaderCount) preloaderCount.textContent = padNumber(Math.round(pct * 100), 3);
          if (idx === 0 && state.hero.drawnIdx === -1) {
            resizeCanvasToStage(heroCanvas);
            drawFrameToCanvas(heroCanvas, heroCtx, heroStore.images[0]);
            state.hero.drawnIdx = 0;
            state.hero.drawnExact = true;
          }
        }
      );

      dismissPreloader();

      // Load remaining hero frames, then dismantle frames in order
      const restHero = Array.from(
        { length: heroStore.count - initialCount },
        (_, i) => i + initialCount
      );
      await loadRangeWithConcurrency(heroStore, restHero, cfg.canvas.preloadConcurrency);

      const allDismantle = Array.from({ length: dismantleStore.count }, (_, i) => i);
      await loadRangeWithConcurrency(dismantleStore, allDismantle, cfg.canvas.preloadConcurrency);
    }

    // Kick off frame preloading and rAF loop
    updateHeroUI(0);
    updateDismantleUI(0);
    window.requestAnimationFrame(loop);
    startBackgroundSequenceLoad();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
