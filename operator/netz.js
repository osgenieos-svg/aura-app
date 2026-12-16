// Netz-Ansicht: alles, was im Büro zusammenhängt, als Knoten und Kanten (ähnlich der Graph-Ansicht in Obsidian).
// Eigene kleine Kräfte-Simulation auf einem Canvas, ohne fremde Bibliotheken.
(function () {
  'use strict';
  const FARBE = {
    zentrale: '#f2f5ff', abteilung: '#b39bff', kunde: '#88c7ff', agent: '#8f86d9',
    vorgang: '#67e6c7', freigabe: '#ffc46d', klaerung: '#ff9f6b',
  };
  const RADIUS = { zentrale: 15, abteilung: 11, kunde: 10, agent: 6, vorgang: 5, freigabe: 7, klaerung: 5 };
  const LAENGE = { zentrale: 120, abteilung: 90, kunde: 150, agent: 55, vorgang: 50, freigabe: 55, klaerung: 45 };
  const IMMER_BESCHRIFTET = new Set(['zentrale', 'abteilung', 'kunde']);

  function farbe(k) {
    if (k.typ === 'kunde' && k.braucht_mich) return '#ffc46d';
    if (k.typ === 'vorgang' && ['fehler', 'abweichung', 'quarantaene', 'gestoppt'].includes(k.status)) return '#ff7a85';
    if (k.typ === 'vorgang' && k.erledigt) return '#56607a';
    return FARBE[k.typ] || '#9ea8c3';
  }

  function zeichne(feld, daten, optionen) {
    const canvas = document.createElement('canvas');
    feld.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    let breite = 0, hoehe = 0, dpr = 1;

    const knoten = daten.knoten.map((k, i) => {
      const w = (i / Math.max(1, daten.knoten.length)) * Math.PI * 2 * 7;
      const r = 40 + i * 3;
      return Object.assign({}, k, { x: Math.cos(w) * r, y: Math.sin(w) * r, vx: 0, vy: 0, r: RADIUS[k.typ] || 5, nach: new Set() });
    });
    const index = new Map(knoten.map((k) => [k.id, k]));
    const kanten = daten.kanten.map((e) => ({ a: index.get(e.von), b: index.get(e.nach), art: e.art })).filter((e) => e.a && e.b);
    for (const e of kanten) { e.a.nach.add(e.b); e.b.nach.add(e.a); }
    const zentrale = index.get('buero');
    if (zentrale) { zentrale.x = 0; zentrale.y = 0; }

    let alpha = 1, gewaehlt = null, ziehe = null;
    const sicht = { x: 0, y: 0, z: 0.85 };

    function groesse() {
      const r = feld.getBoundingClientRect();
      dpr = window.devicePixelRatio || 1;
      breite = r.width; hoehe = r.height;
      canvas.width = Math.round(breite * dpr); canvas.height = Math.round(hoehe * dpr);
      male();
    }

    function schritt() {
      const n = knoten.length;
      for (let i = 0; i < n; i++) {
        const a = knoten[i];
        for (let j = i + 1; j < n; j++) {
          const b = knoten[j];
          let dx = b.x - a.x, dy = b.y - a.y; let d2 = dx * dx + dy * dy;
          if (d2 < 0.01) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 0.5; }
          if (d2 > 250000) continue;
          const f = (2200 * alpha) / d2;
          const d = Math.sqrt(d2);
          a.vx -= (dx / d) * f; a.vy -= (dy / d) * f; b.vx += (dx / d) * f; b.vy += (dy / d) * f;
        }
      }
      for (const e of kanten) {
        const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y; const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const soll = LAENGE[e.b.typ] || 50;
        const f = ((d - soll) / d) * 0.06 * alpha;
        e.a.vx += dx * f; e.a.vy += dy * f; e.b.vx -= dx * f; e.b.vy -= dy * f;
      }
      for (const k of knoten) {
        k.vx -= k.x * 0.004 * alpha; k.vy -= k.y * 0.004 * alpha;
        if (k === ziehe || (k === zentrale && !ziehe)) { k.vx = 0; k.vy = 0; continue; }
        k.vx *= 0.82; k.vy *= 0.82; k.x += k.vx; k.y += k.vy;
      }
      alpha = Math.max(0, alpha * 0.985 - 0.0005);
    }

    // Ganze Ansicht in das Feld einpassen
    function einpassen() {
      if (!knoten.length || !breite) return;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const k of knoten) { x0 = Math.min(x0, k.x); x1 = Math.max(x1, k.x); y0 = Math.min(y0, k.y); y1 = Math.max(y1, k.y); }
      const z = Math.min(breite / (x1 - x0 + 80), hoehe / (y1 - y0 + 80));
      sicht.z = Math.min(1.6, Math.max(0.3, z));
      sicht.x = -((x0 + x1) / 2) * sicht.z; sicht.y = -((y0 + y1) / 2) * sicht.z;
    }

    function nahe(k) { return !gewaehlt || k === gewaehlt || gewaehlt.nach.has(k); }

    function male() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, breite, hoehe);
      ctx.translate(breite / 2 + sicht.x, hoehe / 2 + sicht.y);
      ctx.scale(sicht.z, sicht.z);
      for (const e of kanten) {
        const hell = gewaehlt && (e.a === gewaehlt || e.b === gewaehlt);
        ctx.strokeStyle = hell ? 'rgba(136,199,255,.75)' : gewaehlt ? 'rgba(160,175,210,.06)' : 'rgba(160,175,210,.18)';
        ctx.lineWidth = (hell ? 1.6 : 1) / sicht.z;
        ctx.beginPath(); ctx.moveTo(e.a.x, e.a.y); ctx.lineTo(e.b.x, e.b.y); ctx.stroke();
      }
      for (const k of knoten) {
        const f = farbe(k);
        ctx.globalAlpha = nahe(k) ? 1 : 0.18;
        if (k.typ === 'freigabe' || (k.typ === 'kunde' && k.braucht_mich)) { ctx.shadowColor = f; ctx.shadowBlur = 14; }
        ctx.fillStyle = f;
        ctx.beginPath(); ctx.arc(k.x, k.y, k.r, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        if (k === gewaehlt) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / sicht.z; ctx.stroke(); }
        const beschriften = IMMER_BESCHRIFTET.has(k.typ) || sicht.z > 1.5 || (gewaehlt && nahe(k));
        if (beschriften) {
          const s = Math.max(10, 12 / sicht.z);
          ctx.font = `${k.typ === 'zentrale' ? 700 : 400} ${s}px DM, system-ui, sans-serif`;
          ctx.fillStyle = 'rgba(242,245,255,.9)'; ctx.textAlign = 'center';
          const t = String(k.name || '').slice(0, 28);
          ctx.fillText(t, k.x, k.y + k.r + s + 1);
        }
        ctx.globalAlpha = 1;
      }
    }

    let laeuft = true;
    function takt() {
      if (!laeuft) return;
      if (alpha > 0.002) { schritt(); schritt(); male(); }
      requestAnimationFrame(takt);
    }

    function welt(px, py) { return { x: (px - breite / 2 - sicht.x) / sicht.z, y: (py - hoehe / 2 - sicht.y) / sicht.z }; }
    function treffer(px, py) {
      const p = welt(px, py); let best = null, bd = Infinity;
      for (const k of knoten) {
        const d = Math.hypot(k.x - p.x, k.y - p.y) - k.r;
        if (d < bd) { bd = d; best = k; }
      }
      return bd < 14 / sicht.z ? best : null;
    }

    const zeiger = new Map(); let start = null, bewegt = false, pinch = null;
    function pos(ev) { const r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }
    canvas.addEventListener('pointerdown', (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      zeiger.set(ev.pointerId, pos(ev));
      if (zeiger.size === 1) {
        const p = pos(ev); start = { p, sx: sicht.x, sy: sicht.y }; bewegt = false;
        const k = treffer(p.x, p.y); ziehe = k && k !== zentrale ? k : null;
      } else if (zeiger.size === 2) {
        const [a, b] = [...zeiger.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: sicht.z }; ziehe = null;
      }
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (!zeiger.has(ev.pointerId)) return;
      zeiger.set(ev.pointerId, pos(ev));
      if (pinch && zeiger.size === 2) {
        const [a, b] = [...zeiger.values()];
        sicht.z = Math.min(4, Math.max(0.3, pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d));
        bewegt = true; male(); return;
      }
      if (!start) return;
      const p = pos(ev);
      if (Math.hypot(p.x - start.p.x, p.y - start.p.y) > 6) bewegt = true;
      if (!bewegt) return;
      if (ziehe) { const w = welt(p.x, p.y); ziehe.x = w.x; ziehe.y = w.y; alpha = Math.max(alpha, 0.3); }
      else { sicht.x = start.sx + p.x - start.p.x; sicht.y = start.sy + p.y - start.p.y; male(); }
    });
    function ende(ev) {
      zeiger.delete(ev.pointerId);
      if (zeiger.size < 2) pinch = null;
      if (zeiger.size === 0) {
        if (!bewegt && start) {
          const k = treffer(start.p.x, start.p.y);
          gewaehlt = k && k !== gewaehlt ? k : null;
          male();
          optionen.beiTippen && optionen.beiTippen(gewaehlt);
        }
        ziehe = null; start = null;
      }
    }
    canvas.addEventListener('pointerup', ende);
    canvas.addEventListener('pointercancel', ende);
    canvas.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      sicht.z = Math.min(4, Math.max(0.3, sicht.z * (ev.deltaY < 0 ? 1.1 : 0.9))); male();
    }, { passive: false });

    const beob = new ResizeObserver(groesse); beob.observe(feld);
    groesse();
    // Vorlauf, damit das Bild beim Öffnen schon ruhig steht
    for (let i = 0; i < 260; i++) schritt();
    einpassen();
    male();
    requestAnimationFrame(takt);

    return {
      stopp() { laeuft = false; beob.disconnect(); },
      waehle(id) { gewaehlt = index.get(id) || null; male(); },
      knoten: (id) => index.get(id),
    };
  }

  window.AuraNetz = { zeichne, FARBE };
})();
