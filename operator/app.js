// AURA Operator als Telegram-Mini-App.
// Daten kommen nur von der Supabase-Funktion "operator"; jede Anfrage trägt die von Telegram signierten
// Startdaten. Außerhalb von Telegram (oder mit ?simulation) läuft eine gekennzeichnete Simulation mit
// erfundenen Daten. Ein Simulationserfolg ist nie ein echter Erfolg.
(function () {
  'use strict';
  const tg = window.Telegram && window.Telegram.WebApp;
  const initData = (tg && tg.initData) || '';
  const SIM = !initData || new URLSearchParams(location.search).has('simulation');
  const API = (window.AURA_OPERATOR && window.AURA_OPERATOR.api) || '';

  // ------------------------------------------------------------ Hilfen
  function el(tag, attrs, ...kinder) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'klasse') e.className = v;
      else if (k === 'style') e.style.cssText = v; // über CSSOM, damit die CSP keine Inline-Stile braucht
      else if (k.startsWith('bei')) e.addEventListener(k.slice(3).toLowerCase(), v);
      else e.setAttribute(k, v === true ? '' : String(v));
    }
    for (const kind of kinder.flat()) {
      if (kind === null || kind === undefined || kind === false) continue;
      e.append(kind instanceof Node ? kind : document.createTextNode(String(kind)));
    }
    return e;
  }
  const $ = (s) => document.querySelector(s);
  /** Ersetzt den Inhalt; Listen werden flach gemacht, leere Einträge übersprungen. */
  function setze(ziel, ...kinder) {
    ziel.replaceChildren(...kinder.flat(3).filter((k) => k !== null && k !== undefined && k !== false));
  }
  const euro = (c) => (c === null || c === undefined || c === '') ? '' :
    (Number(c) / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  const zeit = (iso) => iso ? new Date(iso).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
  const datum = (iso) => iso ? new Date(iso + (String(iso).length === 10 ? 'T12:00:00Z' : '')).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
  const STATUS = {
    eingegangen: 'eingegangen', zugeordnet: 'zugeordnet', in_pruefung: 'in Prüfung', wartet_auf_kunde: 'wartet auf Kunde',
    wartet_auf_freigabe: 'wartet auf Freigabe', freigegeben: 'freigegeben', bereit: 'bereit', uebergeben: 'übergeben',
    bestaetigt: 'bestätigt', abweichung: 'Abweichung', wartet_auf_selcuk: 'wartet auf dich', abgeschlossen: 'abgeschlossen',
    quarantaene: 'Quarantäne', fehler: 'Fehler', gestoppt: 'gestoppt', offen: 'offen', abgelehnt: 'abgelehnt',
    erledigt: 'erledigt', verwendet: 'ausgeführt', aktiv: 'aktiv', onboarding: 'Einrichtung', interessent: 'Interessent',
    pausiert: 'pausiert', gekuendigt: 'gekündigt',
  };
  const status = (s) => STATUS[s] || s || '';
  const ART = { entwurf: 'Entwurf', nachricht: 'Nachricht', hinweis: 'Hinweis', frage: 'Frage', buchungsvorschlag: 'Buchungsvorschlag',
    bericht: 'Bericht', aufgabe: 'Aufgabe' };

  function meldung(text) {
    const m = $('#meldung'); m.textContent = text; m.hidden = false;
    clearTimeout(meldung.t); meldung.t = setTimeout(() => { m.hidden = true; }, 2600);
  }
  function haptik(art) { try { tg && tg.HapticFeedback && tg.HapticFeedback.notificationOccurred(art); } catch (_) { /* egal */ } }

  // ------------------------------------------------------------ Schnittstelle
  async function api(pfad, optionen) {
    if (SIM) return window.AuraSimulation.anfrage(pfad, optionen || {});
    const r = await fetch(API + pfad, {
      method: (optionen && optionen.methode) || 'GET',
      headers: { authorization: 'tma ' + initData, 'content-type': 'application/json' },
      body: optionen && optionen.body ? JSON.stringify(optionen.body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.fehler || 'HTTP ' + r.status); e.status = r.status; e.daten = j; throw e; }
    return j;
  }

  function fehlerAnzeigen(ziel, e) {
    setze(ziel);
    if (e.status === 403) {
      ziel.append(el('div', { klasse: 'karte' },
        el('div', { klasse: 'titel' }, 'Dieses Telegram-Konto ist nicht gekoppelt.'),
        el('p', { klasse: 'unter' }, 'Schreib deinem Büro-Bot einmal „/koppeln“ und deinen Koppelcode. Danach öffnet sich hier dein Büro.')));
    } else if (e.status === 401) {
      ziel.append(el('div', { klasse: 'fehler' }, 'Anmeldung über Telegram fehlgeschlagen. Bitte die Mini-App neu öffnen.'));
    } else {
      ziel.append(el('div', { klasse: 'fehler' }, 'Das hat nicht geklappt. Bitte gleich noch einmal versuchen.'));
    }
  }

  // ------------------------------------------------------------ Seiten
  let seite = 'start';
  let netz = null;
  const inhalt = $('#inhalt');

  async function zeige(name) {
    seite = name;
    for (const b of document.querySelectorAll('#leiste button')) {
      if (b.dataset.seite === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
    if (netz) { netz.stopp(); netz = null; }
    setze(inhalt, el('div', { klasse: 'laden' }, 'Lädt …'));
    try {
      if (name === 'start') await start();
      else if (name === 'freigaben') await freigaben(false);
      else if (name === 'netz') await netzSeite();
      else if (name === 'kunden') await kunden();
      else if (name === 'team') await team();
    } catch (e) { fehlerAnzeigen(inhalt, e); }
  }

  function zaehler(n) {
    const z = $('#zaehler'); z.textContent = String(n); z.hidden = !n;
  }

  async function start() {
    const u = await api('/uebersicht');
    const z = u.zahlen || {};
    zaehler(z.freigaben_offen);
    $('#hinweis').hidden = !u.not_aus && !SIM;
    if (u.not_aus) { $('#hinweis').textContent = 'Not-Aus an'; $('#hinweis').className = 'pille'; }
    const kachel = (zahl, text, klasse, ziel) => el('button', { klasse: 'kachel ' + (klasse || ''), beiClick: ziel ? () => zeige(ziel) : null },
      el('b', {}, zahl ?? 0), el('span', {}, text));
    setze(inhalt, 
      el('h1', {}, begruessung()),
      u.briefing ? el('div', { klasse: 'karte briefing' },
        el('div', { klasse: 'klein' }, 'Morgen-Briefing · ' + zeit(u.briefing.zeit)),
        el('div', { klasse: 'titel' }, u.briefing.titel),
        textAus(u.briefing.inhalt) ? el('div', { klasse: 'text' }, textAus(u.briefing.inhalt)) : null) : null,
      el('div', { klasse: 'kacheln' },
        kachel(z.freigaben_offen, 'warten auf dein Ja', z.freigaben_offen ? 'gold' : '', 'freigaben'),
        kachel(z.wartet_auf_mich, 'Vorgänge bei dir', z.wartet_auf_mich ? 'gold' : ''),
        kachel(z.heute_faellig, 'heute fällig', ''),
        kachel(z.haengt, 'hängt', z.haengt ? 'rot' : 'mint'),
        el('div', { klasse: 'kachel breit' }, el('span', {}, 'Wartet auf Kunden: ' + (z.wartet_auf_kunde ?? 0)),
          el('span', {}, (z.kunden_aktiv ?? 0) + ' Kunden aktiv'))),
      u.haengt && u.haengt.length ? [el('h2', {}, 'Hängt'), u.haengt.map((h) => el('div', { klasse: 'zeile' },
        el('span', { klasse: 'punkt rot' }),
        el('div', { klasse: 'mitte' }, el('div', {}, h.titel), el('div', {}, [h.kuerzel, status(h.status), h.fehler].filter(Boolean).join(' · ')))))] : null,
      u.heute && u.heute.length ? [el('h2', {}, 'Heute dran'), u.heute.map((v) => el('button', { klasse: 'zeile', beiClick: () => kundeOeffnen(v.kunden_id) },
        el('span', { klasse: 'punkt ' + (v.wartet_auf === 'selcuk' ? 'gold' : '') }),
        el('div', { klasse: 'mitte' }, el('div', {}, v.titel), el('div', {}, [v.kuerzel, status(v.status), v.faellig_am ? 'fällig ' + datum(v.faellig_am) : ''].filter(Boolean).join(' · ')))))] : null,
      u.portal && u.portal.length ? [el('h2', {}, 'Kundenportal'), u.portal.map((p) => el('button', { klasse: 'zeile', beiClick: () => kundeOeffnen(p.kunden_id) },
        el('span', { klasse: 'punkt' }),
        el('div', { klasse: 'mitte' }, el('div', {}, p.firmenname || p.kuerzel),
          el('div', {}, [p.neue_eingaenge ? p.neue_eingaenge + ' neue Belege' : '', p.offene_geraetecodes ? p.offene_geraetecodes + ' Gerätecodes offen' : ''].filter(Boolean).join(' · ')))))] : null,
      el('h2', {}, 'Zuletzt von den Agenten'),
      (u.meldungen || []).length ? u.meldungen.map((m) => el('div', { klasse: 'zeile' },
        el('span', { klasse: 'punkt ' + (m.status === 'offen' ? 'gold' : m.status === 'abgelehnt' ? 'rot' : 'grau') }),
        el('div', { klasse: 'mitte' }, el('div', {}, m.titel), el('div', {}, [m.agent_name, m.kuerzel, zeit(m.zeit)].filter(Boolean).join(' · ')))))
        : el('div', { klasse: 'leer' }, 'Noch nichts.'),
      el('button', { klasse: 'aktion' + (u.not_aus ? '' : ' warn'), beiClick: () => notAus(!u.not_aus) },
        u.not_aus ? 'Not-Aus ausschalten' : 'Not-Aus: alles anhalten'),
    );
  }

  function begruessung() {
    const h = Number(new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', hour12: false }));
    return h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend';
  }
  function textAus(inh) {
    if (!inh || typeof inh !== 'object') return '';
    return inh.zusammenfassung || inh.text || inh.entwurf || '';
  }

  async function notAus(an) {
    const ok = await bestaetigen(an ? 'Not-Aus einschalten? Dann geht nichts mehr raus.' : 'Not-Aus ausschalten? Ausgänge laufen wieder.');
    if (!ok) return;
    try { await api('/notaus', { methode: 'POST', body: { an } }); haptik('warning'); meldung(an ? 'Not-Aus ist an.' : 'Not-Aus ist aus.'); zeige('start'); }
    catch (e) { meldung('Das hat nicht geklappt.'); }
  }
  function bestaetigen(text) {
    return new Promise((ok) => {
      if (tg && tg.showConfirm && !SIM) tg.showConfirm(text, ok); else ok(window.confirm(text));
    });
  }

  // Freigaben
  let alleFreigaben = false;
  async function freigaben() {
    const liste = await api('/freigaben' + (alleFreigaben ? '?alle=1' : ''));
    if (!alleFreigaben) zaehler(liste.length);
    const umschalter = el('div', { klasse: 'umschalter' },
      el('button', { 'aria-pressed': String(!alleFreigaben), beiClick: () => { alleFreigaben = false; zeige('freigaben'); } }, 'Offen'),
      el('button', { 'aria-pressed': String(alleFreigaben), beiClick: () => { alleFreigaben = true; zeige('freigaben'); } }, 'Letzte 30 Tage'));
    setze(inhalt, el('h1', {}, 'Freigaben'), umschalter,
      liste.length ? [...liste].reverse().map(freigabeKarte) : el('div', { klasse: 'leer' }, alleFreigaben ? 'Keine Freigaben in den letzten 30 Tagen.' : 'Nichts wartet auf dich. 🎉'));
  }

  function freigabeKarte(f) {
    const offen = f.status === 'offen';
    const knoepfe = offen ? el('div', { klasse: 'knoepfe' },
      el('button', { klasse: 'nein', beiClick: (ev) => entscheide(f, 'abgelehnt', ev.currentTarget) }, '❌ Nein'),
      el('button', { klasse: 'ja', beiClick: (ev) => entscheide(f, 'freigegeben', ev.currentTarget) }, '✅ Ja')) : null;
    const zusatz = f.inhalt && Object.keys(f.inhalt).length ? el('details', {}, el('summary', {}, 'Alle Angaben'),
      el('pre', {}, JSON.stringify(f.inhalt, null, 2)), f.pruefung ? el('pre', {}, 'Prüfung: ' + JSON.stringify(f.pruefung, null, 2)) : null) : null;
    return el('div', { klasse: 'karte', id: 'f-' + f.quelle + '-' + f.id },
      el('div', { klasse: 'marken' },
        el('span', { klasse: 'marke-k ' + (offen ? 'gold' : f.status === 'abgelehnt' ? 'rot' : 'mint') }, status(f.status)),
        f.aktion ? el('span', { klasse: 'marke-k' }, ART[f.aktion] || f.aktion) : null,
        f.abteilung === 'marketing' ? el('span', { klasse: 'marke-k' }, 'Marketing') : null),
      el('div', { klasse: 'titel', style: 'margin-top:8px' }, f.titel),
      el('div', { klasse: 'unter' }, [f.firmenname ? f.firmenname + ' (' + f.kuerzel + ')' : (f.kuerzel || 'Büro-intern'), f.agent_name, zeit(f.angefordert_am)].filter(Boolean).join(' · ')),
      f.betrag_cent !== null && f.betrag_cent !== undefined ? el('div', { klasse: 'titel', style: 'margin-top:6px' }, euro(f.betrag_cent)) : null,
      f.zusammenfassung ? el('div', { klasse: 'text' }, f.zusammenfassung) : null,
      zusatz, knoepfe,
      !offen && f.entschieden_am ? el('div', { klasse: 'klein', style: 'margin-top:8px' }, 'Entschieden ' + zeit(f.entschieden_am) + (f.gueltig_bis ? ' · gültig bis ' + zeit(f.gueltig_bis) : '')) : null);
  }

  async function entscheide(f, entscheidung, knopf) {
    const karte = knopf.closest('.karte');
    for (const b of karte.querySelectorAll('button')) b.disabled = true;
    try {
      const r = await api('/freigaben/' + f.quelle + '/' + f.id, { methode: 'POST', body: { entscheidung } });
      haptik(entscheidung === 'freigegeben' ? 'success' : 'warning');
      meldung(entscheidung === 'freigegeben' ? 'Freigegeben ✅' : 'Abgelehnt ❌');
      karte.replaceWith(freigabeKarte(r.freigabe || Object.assign({}, f, { status: entscheidung })));
      const z = $('#zaehler'); zaehler(Math.max(0, Number(z.textContent || 0) - 1));
    } catch (e) {
      const grund = e.daten && e.daten.ergebnis;
      meldung(grund === 'NOT_AUS' ? 'Not-Aus ist an. Freigeben geht erst, wenn er aus ist.' :
        grund === 'BEREITS_ENTSCHIEDEN' ? 'Schon entschieden.' : 'Das hat nicht geklappt.');
      haptik('error');
      for (const b of karte.querySelectorAll('button')) b.disabled = false;
    }
  }

  // Netz
  async function netzSeite() {
    const daten = await api('/netz');
    const feld = el('div', { id: 'netzfeld' });
    const info = el('div', { id: 'netzinfo' });
    const F = window.AuraNetz.FARBE;
    const leg = (farbe, text) => el('span', {}, el('i', { style: 'background:' + farbe }), text);
    setze(inhalt, 
      el('div', { klasse: 'legende' }, leg(F.kunde, 'Kunde'), leg('#ffc46d', 'braucht dich'), leg(F.vorgang, 'Vorgang'),
        leg(F.agent, 'Agent'), leg(F.klaerung, 'Frage'), leg('#ff7a85', 'hängt')),
      feld);
    feld.append(info);
    netz = window.AuraNetz.zeichne(feld, daten, { beiTippen: (k) => netzInfo(info, k) });
  }

  function netzInfo(info, k) {
    setze(info);
    if (!k) return;
    const typ = { zentrale: 'Büro', abteilung: 'Abteilung', kunde: 'Kunde', vorgang: 'Vorgang', freigabe: 'Freigabe', agent: 'Agent', klaerung: 'Offene Frage' }[k.typ];
    const knopf = k.typ === 'kunde' ? el('button', { klasse: 'aktion', beiClick: () => kundeOeffnen(k.ref) }, 'Alles zu diesem Kunden')
      : k.typ === 'freigabe' ? el('button', { klasse: 'aktion', beiClick: () => zeige('freigaben') }, 'Zur Freigabe')
      : (k.kunden_id ? el('button', { klasse: 'aktion', beiClick: () => kundeOeffnen(k.kunden_id) }, 'Zum Kunden') : null);
    info.append(el('div', { klasse: 'karte' },
      el('div', { klasse: 'klein' }, typ + (k.status ? ' · ' + status(k.status) : '') + ' · ' + k.nach.size + ' Verbindungen'),
      el('div', { klasse: 'titel' }, k.name), knopf));
  }

  // Kunden
  let kundenListe = [];
  async function kunden() {
    kundenListe = await api('/kunden');
    const suche = el('input', { klasse: 'suche', type: 'search', placeholder: 'Kunde suchen …', 'aria-label': 'Kunde suchen' });
    const liste = el('div', {});
    const male = () => {
      const q = suche.value.trim().toLowerCase();
      const treffer = kundenListe.filter((k) => !q || (k.firmenname + ' ' + k.kuerzel).toLowerCase().includes(q));
      setze(liste, ...(treffer.length ? treffer.map(kundeZeile) : [el('div', { klasse: 'leer' }, 'Kein Kunde gefunden.')]));
    };
    suche.addEventListener('input', male);
    setze(inhalt, el('h1', {}, 'Kunden'), suche, liste);
    male();
  }
  function kundeZeile(k) {
    const braucht = k.freigaben_offen + k.wartet_auf_mich;
    return el('button', { klasse: 'zeile', beiClick: () => kundeOeffnen(k.id) },
      el('span', { klasse: 'punkt ' + (k.pausiert ? 'rot' : braucht ? 'gold' : k.status === 'aktiv' ? '' : 'grau') }),
      el('div', { klasse: 'mitte' }, el('div', {}, k.firmenname),
        el('div', {}, [k.kuerzel, status(k.status), k.offene_vorgaenge ? k.offene_vorgaenge + ' offen' : '', braucht ? braucht + ' für dich' : '',
          k.klaerungen_offen ? k.klaerungen_offen + ' Fragen' : '', k.ist_testkunde ? 'Test' : ''].filter(Boolean).join(' · '))));
  }

  // Blatt mit allen Details eines Kunden
  async function kundeOeffnen(id) {
    if (!id) return;
    const ziel = $('#blattinhalt');
    blattAuf();
    setze(ziel, el('div', { klasse: 'laden' }, 'Lädt …'));
    try {
      const d = await api('/kunden/' + id);
      const k = d.kunde;
      setze(ziel, 
        el('h1', {}, k.firmenname),
        el('div', { klasse: 'marken' },
          el('span', { klasse: 'marke-k' }, k.kuerzel), el('span', { klasse: 'marke-k ' + (k.status === 'aktiv' ? 'mint' : '') }, status(k.status)),
          k.branche ? el('span', { klasse: 'marke-k' }, k.branche) : null, el('span', { klasse: 'marke-k' }, 'Paket ' + k.paket),
          k.pausiert ? el('span', { klasse: 'marke-k rot' }, 'pausiert') : null,
          el('span', { klasse: 'marke-k ' + (k.agenda_verbunden ? 'mint' : 'gold') }, k.agenda_verbunden ? 'Agenda verbunden' : 'Agenda fehlt'),
          k.ist_testkunde ? el('span', { klasse: 'marke-k' }, 'Testkunde') : null),
        abschnitt('Freigaben', d.freigaben, freigabeKarte),
        abschnitt('Vorgänge', d.vorgaenge, (v) => el('div', { klasse: 'zeile' },
          el('span', { klasse: 'punkt ' + (v.abgeschlossen ? 'grau' : v.wartet_auf === 'selcuk' ? 'gold' : ['fehler', 'abweichung', 'quarantaene'].includes(v.status) ? 'rot' : '') }),
          el('div', { klasse: 'mitte' }, el('div', {}, v.titel), el('div', {}, [status(v.status), v.monat, v.faellig_am ? 'fällig ' + datum(v.faellig_am) : ''].filter(Boolean).join(' · '))))),
        abschnitt('Offene Fragen an den Kunden', d.klaerungen.filter((c) => !c.beantwortet_am), (c) => el('div', { klasse: 'zeile' },
          el('span', { klasse: 'punkt gold' }), el('div', { klasse: 'mitte' }, el('div', {}, c.frage), el('div', {}, c.erinnerungen ? c.erinnerungen + '× erinnert' : 'noch nicht erinnert')))),
        abschnitt('Belege', d.belege, (b) => el('div', { klasse: 'zeile' },
          el('span', { klasse: 'punkt' }), el('div', { klasse: 'mitte' }, el('div', {}, b.gegenpartei || b.art || 'Beleg'),
            el('div', {}, [euro(b.betrag_brutto_cent), b.monat, b.herkunft, zeit(b.empfangen_am)].filter(Boolean).join(' · '))))),
        abschnitt('Nachrichten', d.nachrichten, (n) => el('div', { klasse: 'karte' },
          el('div', { klasse: 'klein' }, [n.kanal, status(n.status), zeit(n.erstellt), n.ist_simulation ? 'Simulation' : ''].filter(Boolean).join(' · ')),
          el('div', { klasse: 'text' }, n.text))),
        abschnitt('Was die Agenten getan haben', d.ergebnisse, (r) => el('div', { klasse: 'zeile' },
          el('span', { klasse: 'punkt ' + (r.status === 'offen' ? 'gold' : r.status === 'abgelehnt' ? 'rot' : 'grau') }),
          el('div', { klasse: 'mitte' }, el('div', {}, r.titel), el('div', {}, [r.agent_name, ART[r.art] || r.art, status(r.status), zeit(r.zeit)].filter(Boolean).join(' · '))))),
        el('details', {}, el('summary', {}, 'Zeitleiste (' + d.zeitleiste.length + ')'),
          ...d.zeitleiste.map((e) => el('div', { klasse: 'klein', style: 'margin-top:6px' }, zeit(e.zeit) + ' · ' + e.art + ' · ' + e.ausloeser))),
        el('button', { klasse: 'aktion', beiClick: () => portalLink(k) }, 'Kundenportal-Link erzeugen'),
      );
    } catch (e) { fehlerAnzeigen(ziel, e); }
  }
  function abschnitt(titel, liste, karte) {
    return [el('h2', {}, titel + (liste.length ? ' (' + liste.length + ')' : '')),
      liste.length ? liste.map(karte) : el('div', { klasse: 'klein' }, 'Nichts.')];
  }
  async function portalLink(k) {
    const ok = await bestaetigen('Neuen Portal-Link für ' + k.firmenname + ' erzeugen? Ein alter Link wird dabei gesperrt.');
    if (!ok) return;
    try {
      const r = await api('/portal-link', { methode: 'POST', body: { kuerzel: k.kuerzel } });
      const link = location.origin + location.pathname.replace(/operator\/?(index\.html)?$/, 'portal/') + '#k=' + r.schluessel;
      try { await navigator.clipboard.writeText(link); meldung('Link kopiert. Er wird nur dieses eine Mal angezeigt.'); }
      catch (_) { meldung('Link erzeugt.'); }
      $('#blattinhalt').append(el('div', { klasse: 'karte' }, el('div', { klasse: 'klein' }, 'Nur jetzt sichtbar. Schick ihn dem Kunden direkt.'),
        el('div', { klasse: 'text' }, link)));
    } catch (e) {
      meldung(e.daten && e.daten.fehler === 'PORTAL_FEHLT' ? 'Das Kundenportal ist noch nicht eingerichtet.' : 'Das hat nicht geklappt.');
    }
  }

  function blattAuf() {
    $('#blatt').hidden = false; $('#schleier').hidden = false; $('#blatt').scrollTop = 0;
    if (tg && tg.BackButton) { tg.BackButton.show(); }
  }
  function blattZu() {
    $('#blatt').hidden = true; $('#schleier').hidden = true;
    if (tg && tg.BackButton) tg.BackButton.hide();
  }

  // Team
  async function team() {
    const agenten = await api('/abteilungen');
    const gruppe = (abt, titel) => {
      const liste = agenten.filter((a) => a.abteilung === abt);
      return [el('h2', {}, titel + ' · ' + liste.length + ' Agenten'), liste.map((a) => el('div', { klasse: 'zeile' },
        el('span', { klasse: 'punkt ' + (a.freigaben_offen ? 'gold' : a.ergebnisse_7_tage ? '' : 'grau') }),
        el('div', { klasse: 'mitte' },
          el('div', {}, a.name + (a.chef ? '' : ' (Chef)')),
          el('div', {}, a.letzte ? (a.letzte.titel + ' · ' + zeit(a.letzte.zeit)) : a.aufgabe),
          el('div', {}, [a.workflow, a.ergebnisse_7_tage + ' Ergebnisse in 7 Tagen', a.freigaben_offen ? a.freigaben_offen + ' warten auf dich' : '',
            a.abgelehnt_7_tage ? a.abgelehnt_7_tage + ' abgelehnt' : ''].filter(Boolean).join(' · ')))))];
    };
    setze(inhalt, el('h1', {}, 'Dein Team'), gruppe('leitung', 'Leitung'), gruppe('buero', 'Büro'), gruppe('marketing', 'Marketing'));
  }

  // ------------------------------------------------------------ Start
  for (const b of document.querySelectorAll('#leiste button')) b.addEventListener('click', () => zeige(b.dataset.seite));
  $('#schleier').addEventListener('click', blattZu);
  if (tg) {
    try {
      tg.ready(); tg.expand();
      tg.setHeaderColor && tg.setHeaderColor('#050915'); tg.setBackgroundColor && tg.setBackgroundColor('#050915');
      tg.BackButton && tg.BackButton.onClick(blattZu);
    } catch (_) { /* ältere Telegram-Versionen */ }
  }
  if (SIM) { const h = $('#hinweis'); h.hidden = false; h.className = 'pille sim'; h.textContent = 'Simulation'; }
  const sprung = new URLSearchParams(location.search).get('seite');
  zeige(['start', 'freigaben', 'netz', 'kunden', 'team'].includes(sprung) ? sprung : 'start');
})();
