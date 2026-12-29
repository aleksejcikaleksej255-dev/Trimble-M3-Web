/* GeoLab · Карьера геодезиста — interactive SVG station map (no walking avatar).
   Distinguishes setup stations (K1/K4 -> core.station), read-only reference points
   (K2/K3/G1 -> info only, never mutate station), and locked future stations (H06/H20/RF). */
(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v != null) node.setAttribute(k, String(v));
    }
    return node;
  }

  function htmlEl(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function getRouteInfo(from, to) {
    if (!from || !to) return { label: 'Земля → Земля', path: '' };
    let label = to.routeType || 'Земля → Земля';
    if (from.kind === 'ground' && to.kind === 'high') label = 'Земля → Высота';
    else if (from.kind === 'high' && to.kind === 'high') label = 'Межэтажный переход';
    else if (from.kind === 'check' || to.kind === 'check') label = 'Котлован → Подиум';
    else if (from.kind === 'roof' || to.kind === 'roof') label = 'Кровля → Земля';

    const mx = (from.x + to.x) / 2;
    const my = (from.y + to.y) / 2;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy) || 1;
    const lift = Math.min(54, Math.max(18, dist * 0.2));
    const cx = mx - (dy / dist) * lift;
    const cy = my + (dx / dist) * lift;
    const path = `M ${from.x} ${from.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${to.x} ${to.y}`;
    return { label, path, cx, cy };
  }

  // Presentation-only site-metre camera anchors (Z up) for 260x200 m site schematic.
  // Never derived from secret survey catalog or target coordinates.
  const SITE_BOUNDS = { width: 260, height: 200, svgX: 56, svgY: 42, svgW: 568, svgH: 306 };
  const SITE_FOCUS = [144, 128, 10];
  const STAGE_OBSTACLES = Object.freeze([
    Object.freeze({ min: [108, 94, 0], max: [180, 161, 20] }) // conservative 5-floor tower AABB
  ]);
  const CAMERA_ANCHORS = Object.freeze({
    K1: Object.freeze({ id: 'K1', position: [64, 52, 2.4], lookAt: [144, 128, 6] }),
    K4: Object.freeze({ id: 'K4', position: [200, 149, 2.4], lookAt: [144, 128, 6] }),
    S1: Object.freeze({ id: 'S1', position: [77, 56, 2.4], lookAt: [144, 128, 4] }),
    S2: Object.freeze({ id: 'S2', position: [184, 122, 2.4], lookAt: [144, 128, 4] })
  });

  function siteToSvg(pos) {
    const x = SITE_BOUNDS.svgX + (pos[0] / SITE_BOUNDS.width) * SITE_BOUNDS.svgW;
    const y = (SITE_BOUNDS.svgY + SITE_BOUNDS.svgH) - (pos[1] / SITE_BOUNDS.height) * SITE_BOUNDS.svgH;
    return [x, y];
  }

  function create(container, opts = {}) {
    let stations = [];
    let activeId = null;
    let instantPref = Boolean(opts.instantMode);
    let reducedPref = Boolean(opts.reducedMotion);
    let attemptActive = false;
    let accepted = false;
    let glideRaf = null;
    let activeFlight = null;
    let lastPlan = null;
    let visitIndex = 0;
    let previousVariant = '';
    let pendingTarget = null;
    let shift = opts.shift || 'day';

    function resolveFlightEngine() {
      if (typeof opts.getFlightEngine === 'function') return opts.getFlightEngine();
      return opts.flight || null;
    }

    const reducedMedia = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

    const root = htmlEl('section', 'cs-map-panel');
    root.setAttribute('aria-label', 'Карта станций стройплощадки');

    const head = htmlEl('div', 'cs-map-head');
    const titleBox = htmlEl('div', 'cs-map-titles');
    titleBox.append(
      htmlEl('h2', 'cs-section-title', 'Карта станций площадки'),
      htmlEl('p', 'cs-map-subtitle', 'Схема 260×200 м · ядро 160×120 м · башня 60×45 м (5/30 эт.)')
    );

    const controls = htmlEl('div', 'cs-map-controls');
    const instantToggle = htmlEl('button', 'cs-chip-btn', 'Мгновенный переход');
    instantToggle.type = 'button';
    instantToggle.setAttribute('aria-pressed', String(instantPref));
    instantToggle.onclick = () => {
      instantPref = !instantPref;
      syncToggle();
      if (instantPref && glideRaf) finishGlide();
    };
    controls.append(instantToggle);
    head.append(titleBox, controls);

    const stage = htmlEl('div', 'cs-map-stage');
    stage.dataset.csShift = shift;

    const svg = svgEl('svg', {
      viewBox: '0 0 680 390',
      class: 'cs-map-svg',
      role: 'img',
      'aria-label': 'План стройплощадки: станции установки K1 и K4, ориентиры и закрытые горизонты'
    });

    const bgLayer = svgEl('g', { class: 'cs-map-layer-base' });
    bgLayer.append(svgEl('rect', { x: 0, y: 0, width: 680, height: 390, rx: 12, fill: 'var(--cs-map-bg)' }));

    const grid = svgEl('g', { stroke: 'var(--cs-map-grid)', 'stroke-width': 0.8 });
    for (let x = 68; x < 680; x += 68) grid.append(svgEl('line', { x1: x, y1: 0, x2: x, y2: 390 }));
    for (let y = 65; y < 390; y += 65) grid.append(svgEl('line', { x1: 0, y1: y, x2: 680, y2: y }));
    bgLayer.append(grid);

    bgLayer.append(
      svgEl('rect', { x: 56, y: 42, width: 568, height: 306, rx: 8, fill: 'var(--cs-map-plot)', stroke: 'var(--cs-line-strong)', 'stroke-width': 1.2, 'stroke-dasharray': '7 5' }),
      svgEl('rect', { x: 74, y: 230, width: 520, height: 54, rx: 6, fill: 'var(--cs-map-road)' }),
      svgEl('path', { d: 'M 110 218 L 288 218 L 288 286', fill: 'none', stroke: 'var(--cs-map-route)', 'stroke-width': 1.8, 'stroke-dasharray': '6 4', opacity: 0.75 })
    );

    bgLayer.append(
      svgEl('rect', { x: 132, y: 92, width: 122, height: 96, rx: 4, fill: 'var(--cs-map-excavation)', stroke: 'var(--cs-line-strong)', 'stroke-width': 1 }),
      svgEl('line', { x1: 140, y1: 100, x2: 246, y2: 180, stroke: 'var(--cs-map-grid)', 'stroke-width': 0.9 }),
      svgEl('line', { x1: 246, y1: 100, x2: 140, y2: 180, stroke: 'var(--cs-map-grid)', 'stroke-width': 0.9 })
    );

    bgLayer.append(
      svgEl('polygon', { points: '96,294 188,294 198,332 96,332', fill: 'var(--cs-map-wing)', stroke: 'var(--cs-line-strong)', 'stroke-width': 1 }),
      svgEl('polygon', { points: '482,290 584,290 594,330 482,330', fill: 'var(--cs-map-wing)', stroke: 'var(--cs-line-strong)', 'stroke-width': 1 })
    );

    bgLayer.append(
      svgEl('polygon', { points: '292,102 414,102 448,144 426,204 292,204', fill: 'var(--cs-map-tower)', stroke: 'var(--cs-accent-text)', 'stroke-width': 1.5 }),
      svgEl('rect', { x: 336, y: 134, width: 58, height: 42, fill: 'var(--cs-map-concrete)', stroke: 'var(--cs-line-strong)', 'stroke-width': 1 }),
      svgEl('line', { x1: 292, y1: 204, x2: 396, y2: 204, stroke: 'var(--cs-map-glass)', 'stroke-width': 4 }),
      svgEl('line', { x1: 292, y1: 102, x2: 292, y2: 162, stroke: 'var(--cs-map-glass)', 'stroke-width': 4 })
    );

    const crane1 = svgEl('g', { stroke: 'var(--cs-map-crane)', fill: 'none', opacity: 0.72 });
    crane1.append(
      svgEl('circle', { cx: 268, cy: 108, r: 42, 'stroke-width': 0.9, 'stroke-dasharray': '4 4' }),
      svgEl('circle', { cx: 268, cy: 108, r: 4, fill: 'var(--cs-map-crane)' })
    );
    const crane2 = svgEl('g', { stroke: 'var(--cs-map-crane)', fill: 'none', opacity: 0.65 });
    crane2.append(
      svgEl('circle', { cx: 470, cy: 196, r: 36, 'stroke-width': 0.9, 'stroke-dasharray': '4 4' }),
      svgEl('circle', { cx: 470, cy: 196, r: 4, fill: 'var(--cs-map-crane)' })
    );
    bgLayer.append(crane1, crane2);

    function addLabel(x, y, text, cls, anchor = 'middle') {
      const t = svgEl('text', { x, y, class: cls, 'text-anchor': anchor });
      t.textContent = text;
      bgLayer.append(t);
    }
    addLabel(66, 62, 'ЯДРО ПЛОЩАДКИ 160×120 М', 'cs-map-tag', 'start');
    addLabel(180, 144, 'КОТЛОВАН', 'cs-map-tag-dim');
    addLabel(180, 158, 'подиум (−9 м)', 'cs-map-tag-dim');
    addLabel(364, 159, '5/30 эт.', 'cs-map-tag-strong');
    addLabel(144, 317, 'Корпус А', 'cs-map-tag-dim');
    addLabel(534, 315, 'Корпус Б', 'cs-map-tag-dim');
    addLabel(92, 240, 'Ворота', 'cs-map-tag-dim');
    addLabel(204, 212, 'маршрут техники (ограждение)', 'cs-map-tag-route', 'middle');

    const nightLayer = svgEl('g', { class: 'cs-map-lights' });
    nightLayer.append(
      svgEl('circle', { cx: 196, cy: 268, r: 44, fill: 'rgba(240,192,102,0.12)' }),
      svgEl('circle', { cx: 492, cy: 120, r: 40, fill: 'rgba(240,192,102,0.10)' }),
      svgEl('circle', { cx: 248, cy: 146, r: 34, fill: 'rgba(240,192,102,0.12)' })
    );

    const routeLayer = svgEl('g', { class: 'cs-map-layer-route' });
    const routeLine = svgEl('path', { class: 'cs-map-route-path', fill: 'none', d: '' });
    const cameraDot = svgEl('circle', { class: 'cs-map-camera-dot', r: 7, cx: -20, cy: -20 });
    routeLayer.append(routeLine, cameraDot);

    const stationLayer = svgEl('g', { class: 'cs-map-layer-stations' });
    svg.append(bgLayer, nightLayer, routeLayer, stationLayer);

    const flyHud = htmlEl('div', 'cs-map-flyhud');
    flyHud.hidden = true;
    const flyText = htmlEl('span', 'cs-map-flytext', '');
    const skipFlyBtn = htmlEl('button', 'cs-btn cs-btn-compact', 'Пропустить');
    skipFlyBtn.type = 'button';
    skipFlyBtn.onclick = () => finishGlide();
    flyHud.append(flyText, skipFlyBtn);

    const notice = htmlEl('p', 'cs-map-notice');
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
    notice.hidden = true;

    const legend = htmlEl('div', 'cs-map-legend');
    legend.innerHTML =
      '<span><i class="dot dot-active"></i>Текущая</span>' +
      '<span><i class="dot dot-open"></i>Станция (K1/K4)</span>' +
      '<span><i class="dot dot-ref"></i>Осмотр</span>' +
      '<span><i class="dot dot-locked"></i>Закрыта</span>' +
      '<span class="cs-map-legend-note">Секретные координаты и ответы на карте скрыты</span>';

    stage.append(svg, flyHud, notice);
    root.append(head, stage, legend);

    const strip = htmlEl('div', 'cs-station-strip');
    strip.setAttribute('role', 'group');
    strip.setAttribute('aria-label', 'Выбор станции списком');
    root.append(strip);

    container.append(root);

    function setNotice(text, isErr = false) {
      if (!text) {
        notice.hidden = true;
        notice.textContent = '';
        notice.classList.remove('is-locked', 'is-err');
        return;
      }
      notice.hidden = false;
      notice.textContent = text;
      notice.classList.toggle('is-err', Boolean(isErr));
      notice.classList.toggle('is-locked', !isErr);
    }

    function syncToggle() {
      const osReduced = Boolean(reducedMedia && reducedMedia.matches);
      const autoInstant = reducedPref || attemptActive || osReduced;
      instantToggle.setAttribute('aria-pressed', String(instantPref || autoInstant));
      instantToggle.textContent = autoInstant ? 'Мгновенный переход (авто)' : 'Мгновенный переход';
    }

    if (reducedMedia) {
      if (typeof reducedMedia.addEventListener === 'function') reducedMedia.addEventListener('change', syncToggle);
      else if (typeof reducedMedia.addListener === 'function') reducedMedia.addListener(syncToggle);
    }

    function shouldSkipAnimation() {
      const mediaReduced = Boolean(reducedMedia && reducedMedia.matches);
      return instantPref || reducedPref || mediaReduced || attemptActive;
    }

    function restoreFocusAfterArrival(force = false) {
      const active = document.activeElement;
      const isHiddenSkip = active === skipFlyBtn || flyHud.contains(active) || (active && active.getClientRects && active.getClientRects().length === 0);
      if (!force && active && active !== document.body && active !== document.documentElement && !isHiddenSkip) return;
      const target = strip.querySelector('.cs-station-chip.is-active')
        || strip.querySelector('.cs-station-chip:not([aria-disabled="true"])');
      if (target && typeof target.focus === 'function') target.focus();
    }

    function clearFlightVisual() {
      flyHud.hidden = true;
      cameraDot.setAttribute('cx', '-20');
      cameraDot.setAttribute('cy', '-20');
    }

    function cancelGlide() {
      if (activeFlight) {
        const f = activeFlight;
        activeFlight = null;
        f.cancel();
      }
      if (glideRaf) {
        cancelAnimationFrame(glideRaf);
        glideRaf = null;
      }
      pendingTarget = null;
      clearFlightVisual();
      if (typeof opts.onFlightStateChange === 'function') opts.onFlightStateChange(false);
    }

    function finishGlide() {
      const shouldFocus = flyHud.contains(document.activeElement)
        || document.activeElement === skipFlyBtn
        || document.activeElement === document.body;
      if (activeFlight) {
        const f = activeFlight;
        activeFlight = null;
        f.skip();
        if (shouldFocus) restoreFocusAfterArrival(true);
        return;
      }
      if (glideRaf) {
        cancelAnimationFrame(glideRaf);
        glideRaf = null;
      }
      clearFlightVisual();
      if (typeof opts.onFlightStateChange === 'function') opts.onFlightStateChange(false);
      if (pendingTarget) {
        const targetId = pendingTarget;
        pendingTarget = null;
        if (typeof opts.onSelectStation === 'function') {
          opts.onSelectStation(targetId, { instant: false });
        }
      }
      if (shouldFocus) restoreFocusAfterArrival(true);
    }

    function startGlide(fromStation, toStation) {
      cancelGlide();
      const info = getRouteInfo(fromStation, toStation);
      const mediaReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const shouldInstant = instantPref || reducedPref || mediaReduced || attemptActive;

      const engine = resolveFlightEngine();
      const fromAnchor = fromStation && CAMERA_ANCHORS[fromStation.id];
      const toAnchor = toStation && CAMERA_ANCHORS[toStation.id];

      if (engine && typeof engine.planFlight === 'function' && typeof engine.playFlight === 'function' && fromAnchor && toAnchor) {
        const stageCtx = typeof opts.getStageContext === 'function' ? opts.getStageContext() : {};
        const plan = engine.planFlight({
          from: fromAnchor,
          to: toAnchor,
          obstacles: Array.isArray(stageCtx?.obstacles) ? stageCtx.obstacles : STAGE_OBSTACLES,
          focus: Array.isArray(stageCtx?.focus) ? stageCtx.focus : SITE_FOCUS,
          stageKey: stageCtx?.stageKey || 'act1-f5',
          projectSeed: stageCtx?.projectSeed || 'default',
          visitIndex: visitIndex++,
          previousVariant,
          reducedMotion: reducedPref || mediaReduced,
          instant: instantPref || attemptActive
        });
        lastPlan = plan;
        if (plan.kind === 'flight') previousVariant = plan.variant;

        if (Array.isArray(plan.points) && plan.points.length >= 2) {
          const d = plan.points.map((pt, idx) => {
            const [sx, sy] = siteToSvg(pt);
            return `${idx === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
          }).join(' ');
          routeLine.setAttribute('d', d);
        } else {
          routeLine.setAttribute('d', info.path);
        }

        if (plan.kind === 'cut') {
          clearFlightVisual();
          engine.playFlight(plan, {
            onPose(pose) {
              if (typeof opts.onCameraPose === 'function') opts.onCameraPose(pose);
            },
            onArrive(stationId) {
              if (typeof opts.onSelectStation === 'function') {
                opts.onSelectStation(stationId, { instant: true, variant: plan.variant, reason: plan.reason });
              }
            }
          });
          return;
        }

        flyText.textContent = `Облёт: ${info.label} · ${plan.variant} (${fromStation.label} → ${toStation.label})`;
        flyHud.hidden = false;
        if (typeof opts.onFlightStateChange === 'function') opts.onFlightStateChange(true);

        const flight = engine.playFlight(plan, {
          onPose(pose) {
            const [sx, sy] = siteToSvg(pose.position);
            cameraDot.setAttribute('cx', sx.toFixed(1));
            cameraDot.setAttribute('cy', sy.toFixed(1));
            if (typeof opts.onCameraPose === 'function') opts.onCameraPose(pose);
            if (typeof opts.onFrameRendered === 'function') opts.onFrameRendered(performance.now());
          },
          onArrive(stationId) {
            activeFlight = null;
            clearFlightVisual();
            if (typeof opts.onFlightStateChange === 'function') opts.onFlightStateChange(false);
            if (typeof opts.onSelectStation === 'function') {
              opts.onSelectStation(stationId, { instant: false, variant: plan.variant });
            }
          },
          onCancel() {
            activeFlight = null;
            clearFlightVisual();
            if (typeof opts.onFlightStateChange === 'function') opts.onFlightStateChange(false);
          }
        });
        activeFlight = flight && flight.active ? flight : null;
        return;
      }

      // Fallback SVG quadratic glide when ES modules are unavailable (e.g. file://)
      routeLine.setAttribute('d', info.path);
      if (shouldInstant) {
        clearFlightVisual();
        if (typeof opts.onSelectStation === 'function') {
          opts.onSelectStation(toStation.id, { instant: true });
        }
        return;
      }

      pendingTarget = toStation.id;
      flyText.textContent = `Облёт: ${info.label} (${fromStation ? fromStation.label : '—'} → ${toStation.label})`;
      flyHud.hidden = false;
      if (typeof opts.onFlightStateChange === 'function') opts.onFlightStateChange(true);

      const t0 = performance.now();
      const dur = 1050;
      function step(now) {
        const raw = Math.min(1, (now - t0) / dur);
        const t = 1 - Math.pow(1 - raw, 3);
        const inv = 1 - t;
        const x = inv * inv * fromStation.x + 2 * inv * t * info.cx + t * t * toStation.x;
        const y = inv * inv * fromStation.y + 2 * inv * t * info.cy + t * t * toStation.y;
        cameraDot.setAttribute('cx', x.toFixed(1));
        cameraDot.setAttribute('cy', y.toFixed(1));
        if (typeof opts.onFrameRendered === 'function') opts.onFrameRendered(now);
        if (raw < 1) {
          glideRaf = requestAnimationFrame(step);
        } else {
          finishGlide();
        }
      }
      glideRaf = requestAnimationFrame(step);
    }

    function handlePick(st, world = false) {
      if (!st.open) {
        setNotice(`${st.name} недоступна: ${st.lockReason || 'этап не открыт'}`, false);
        return;
      }
      if (!st.selectable) {
        const suffix = accepted && st.id === 'K3'
          ? ' Решение F01: не использовать до выяснения.'
          : '';
        setNotice(`${st.name}: ${st.description || 'Точка осмотра площадки.'}${suffix}`, false);
        return;
      }
      if (typeof opts.canSelect === 'function') {
        const blocked = opts.canSelect(st.id);
        if (blocked) {
          setNotice(blocked, true);
          return;
        }
      }
      setNotice('', false);
      if (st.id === activeId) {
        routeLine.setAttribute('d', '');
        return;
      }
      const prev = stations.find(s => s.id === activeId) || st;
      // The visible 3D camera owns the transition, not the hidden map.
      if (world === true) {
        cancelGlide();
        opts.onSelectStation?.(st.id, { instant: true });
        return;
      }
      startGlide(prev, st);
    }

    function render() {
      const focusedChipId = document.activeElement?.closest?.('.cs-station-chip')?.dataset?.stationId || null;
      stationLayer.replaceChildren();
      strip.replaceChildren();

      for (const st of stations) {
        const isCurrent = st.id === activeId;
        const isFlagged = accepted && st.id === 'K3';
        const isAcceptedRef = accepted && (st.id === 'K1' || st.id === 'K4');
        const cls = isCurrent
          ? 'is-active'
          : !st.open
            ? 'is-locked'
            : !st.selectable
              ? (isFlagged ? 'is-ref is-flagged' : 'is-ref')
              : (isAcceptedRef ? 'is-open is-accepted' : 'is-open');

        const g = svgEl('g', {
          class: 'cs-station-node ' + cls,
          transform: `translate(${st.x}, ${st.y})`,
          role: 'button',
          tabindex: '0',
          'aria-disabled': st.open ? 'false' : 'true',
          'aria-label': st.open
            ? `${st.name} (${isCurrent ? 'текущая' : st.selectable ? 'станция установки' : 'осмотр'})`
            : `${st.name} — недоступна: ${st.lockReason || ''}`
        });

        const ringR = st.label.length >= 3 ? 16 : 12;
        if (isCurrent) {
          g.append(svgEl('circle', { r: ringR + 9, class: 'cs-station-pulse' }));
        }
        g.append(
          svgEl('circle', { r: ringR + 3, class: 'cs-station-hit' }),
          svgEl('circle', { r: ringR, class: 'cs-station-ring' })
        );
        const label = svgEl('text', { y: 3.5, 'text-anchor': 'middle', class: 'cs-station-label' });
        if (st.label.length >= 4) label.setAttribute('style', 'font-size:8.2px');
        label.textContent = st.label;
        g.append(label);

        g.addEventListener('click', () => handlePick(st));
        g.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handlePick(st);
          }
        });
        stationLayer.append(g);

        const btn = htmlEl('button', 'cs-station-chip ' + cls);
        btn.type = 'button';
        btn.dataset.stationId = st.id;
        btn.setAttribute('aria-pressed', String(isCurrent));
        btn.setAttribute('aria-disabled', st.open ? 'false' : 'true');
        btn.append(htmlEl('strong', null, st.label));
        const caption = !st.open
          ? 'Закрыта'
          : isCurrent
            ? 'На позиции'
            : st.selectable
              ? 'Установить'
              : (isFlagged ? 'Не исп.' : 'Осмотр');
        btn.append(htmlEl('span', null, caption));
        btn.onclick = () => handlePick(st);
        strip.append(btn);
      }
      if (focusedChipId) {
        const restoreBtn = strip.querySelector(`.cs-station-chip[data-station-id="${CSS.escape(focusedChipId)}"]`);
        if (restoreBtn) restoreBtn.focus();
      }
      syncToggle();
    }

    function update(next = {}) {
      if (Array.isArray(next.stations)) stations = next.stations;
      if ('activeId' in next) activeId = next.activeId || null;
      if (typeof next.reducedMotion === 'boolean') reducedPref = next.reducedMotion;
      if (typeof next.attemptActive === 'boolean') attemptActive = next.attemptActive;
      if (typeof next.accepted === 'boolean') accepted = next.accepted;
      if (typeof next.shift === 'string') {
        shift = next.shift;
        stage.dataset.csShift = shift;
      }
      render();
    }

    return {
      element: root,
      update,
      setNotice,
      flyTo(stationId, world = false) {
        const st = stations.find(s => s.id === stationId);
        if (st) handlePick(st, world);
      },
      skipGlide: finishGlide,
      cancelGlide,
      getLastFlightPlan: () => lastPlan
    };
  }

  window.GeoCareerMap = { create };
})();
