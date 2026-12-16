// Kundenportal. Alles läuft über die Edge Function "portal"; diese Seite trifft keine Entscheidung selbst.
// Link-Schlüssel und Gerätesitzung liegen nur im Browser (localStorage) und gehen nur an die Edge Function.
(() => {
  'use strict';
  const K = window.AURA_PORTAL;
  const $ = (id) => document.getElementById(id);
  const zeige = (id, an = true) => { $(id).hidden = !an; };

  // ---------------------------------------------------------------- Link-Schlüssel aus #k=…
  const ausHash = new URLSearchParams(location.hash.slice(1)).get('k');
  if (ausHash && /^[0-9a-f]{64}$/.test(ausHash)) {
    if (localStorage.getItem('aura.k') !== ausHash) localStorage.removeItem('aura.sitzung');
    localStorage.setItem('aura.k', ausHash);
    history.replaceState(null, '', location.pathname); // Schlüssel nicht in der Adresszeile stehen lassen
  }
  const k = localStorage.getItem('aura.k');
  $('buero').textContent = K.buero;

  async function api(aktion, daten = {}) {
    const r = await fetch(K.api, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ aktion, k, sitzung: localStorage.getItem('aura.sitzung') ?? undefined, ...daten }) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 || j.ergebnis === 'ZUGANG') { ungueltig(); throw new Error('ZUGANG'); }
    if (!r.ok && !j.ergebnis) throw new Error(j.fehler || 'Verbindung gestört');
    return j;
  }

  function ungueltig() {
    localStorage.removeItem('aura.k'); localStorage.removeItem('aura.sitzung');
    for (const id of ['hochladen', 'freischalten', 'stand']) zeige(id, false);
    zeige('ohne-link');
  }

  // ---------------------------------------------------------------- Hilfen
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const zeile = (name, status, art = '') => {
    const li = el('li'); li.append(el('span', 'name', name));
    const m = el('span', `marke-status ${art}`, status); li.append(m); return { li, m };
  };
  const euro = (cent) => (cent / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  const datum = (s) => new Date(s.length === 10 ? `${s}T12:00:00Z` : s).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' });
  const monatText = (m) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('de-DE', { month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' });
  const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

  const UPLOAD_TEXT = {
    eingegangen: ['angekommen', ''], uebernommen: ['in Bearbeitung', ''], dublette: ['hatten wir schon', 'warten'],
    abgelehnt: ['nicht möglich', 'fehler'],
  };
  const PUNKT_TEXT = {
    bank_belege: 'Alle Bankumsätze haben einen Beleg oder eine Klärung', offene_vorgaenge: 'Keine offenen Vorgänge',
    kontoauszug: 'Kontoauszug vollständig', lohn: 'Lohn übergeben', pruef_agent: 'Prüfung durch das Büro',
    ustva: 'UStVA übermittelt', monat_vollstaendig: 'Von Ihnen als vollständig bestätigt',
  };

  // ---------------------------------------------------------------- Hochladen
  async function eineDatei(datei) {
    const { li, m } = zeile(datei.name, 'wird geprüft …', 'warten');
    $('liste').prepend(li);
    const fertig = (text, art = '') => { m.textContent = text; m.className = `marke-status ${art}`; };
    try {
      if (datei.size > 25 * 1024 * 1024) return fertig('größer als 25 MB', 'fehler');
      const sha256 = hex(await crypto.subtle.digest('SHA-256', await datei.arrayBuffer()));
      const v = await api('upload_vorbereiten', { dateiname: datei.name, groesse: datei.size, sha256 });
      if (v.ergebnis === 'DUBLETTE') return fertig('hatten wir schon', 'warten');
      if (v.ergebnis !== 'NEU') return fertig(v.grund || 'nicht möglich', 'fehler');
      fertig('wird hochgeladen …', 'warten');
      const form = new FormData(); form.append('cacheControl', '3600'); form.append('', datei);
      const up = await fetch(v.upload_adresse, { method: 'PUT', body: form, headers: { 'x-upsert': 'false' } });
      if (!up.ok) return fertig('Übertragung fehlgeschlagen, bitte nochmal', 'fehler');
      const b = await api('upload_bestaetigen', { eingang_id: v.eingang_id });
      if (b.ergebnis === 'EINGEGANGEN') fertig('angekommen');
      else if (b.ergebnis === 'DUBLETTE') fertig('hatten wir schon', 'warten');
      else fertig(b.grund || 'nicht möglich', 'fehler');
    } catch (e) {
      if (e.message !== 'ZUGANG') fertig('Verbindung gestört, bitte nochmal', 'fehler');
    }
  }
  async function hochladen(dateien) {
    for (const d of Array.from(dateien).slice(0, 30)) await eineDatei(d);
    if (localStorage.getItem('aura.sitzung')) standLaden();
  }
  $('datei').addEventListener('change', (e) => { hochladen(e.target.files); e.target.value = ''; });
  const ablage = $('ablage');
  ablage.addEventListener('dragover', (e) => { e.preventDefault(); ablage.classList.add('drueber'); });
  ablage.addEventListener('dragleave', () => ablage.classList.remove('drueber'));
  ablage.addEventListener('drop', (e) => { e.preventDefault(); ablage.classList.remove('drueber'); hochladen(e.dataTransfer.files); });

  // ---------------------------------------------------------------- Gerät freischalten
  $('code-anfordern').addEventListener('click', async () => {
    const knopf = $('code-anfordern'); knopf.disabled = true;
    try {
      const r = await api('code_anfordern');
      if (r.ergebnis === 'LIMIT') { $('code-hinweis').textContent = 'Zu viele Codes in kurzer Zeit. Bitte in einer Stunde nochmal.'; return; }
      if (r.ergebnis === 'KEIN_KONTAKT') { $('code-hinweis').textContent = 'Für Sie ist noch kein Kontakt hinterlegt. Bitte melden Sie sich kurz im Büro.'; return; }
      localStorage.setItem('aura.sitzung', r.sitzung);
      zeige('code-feld'); $('code').focus();
      $('code-hinweis').textContent = r.kanal === 'telegram' ? 'Der Code kommt per Telegram.' : 'Der Code kommt per E-Mail.';
      knopf.textContent = 'Neuen Code schicken'; knopf.className = 'zweit';
    } catch { $('code-hinweis').textContent = 'Verbindung gestört, bitte nochmal.'; }
    finally { knopf.disabled = false; }
  });
  async function codeSenden() {
    const code = $('code').value.trim();
    if (!/^\d{6}$/.test(code)) { $('code-hinweis').textContent = 'Bitte die 6 Ziffern eingeben.'; return; }
    const r = await api('code_bestaetigen', { code });
    if (r.ergebnis === 'BESTAETIGT') { zeige('freischalten', false); standLaden(); }
    else if (r.ergebnis === 'FALSCH') $('code-hinweis').textContent = 'Der Code stimmt nicht. Bitte nochmal prüfen.';
    else $('code-hinweis').textContent = 'Der Code ist abgelaufen. Bitte einen neuen anfordern.';
  }
  $('code-senden').addEventListener('click', () => codeSenden().catch(() => {}));
  $('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') codeSenden().catch(() => {}); });

  // ---------------------------------------------------------------- Stand
  async function standLaden() {
    const s = await api('stand');
    if (s.ergebnis === 'GERAET') { localStorage.removeItem('aura.sitzung'); zeige('stand', false); zeige('freischalten'); return; }
    if (s.ergebnis !== 'OK') return;
    zeige('freischalten', false); zeige('stand');
    $('firma').textContent = s.firmenname;
    $('belege-monat').textContent = s.belege_monat;
    $('monat').textContent = monatText(s.monat);
    $('fragen-zahl').textContent = s.offene_fragen.length;

    $('fragen').replaceChildren(...s.offene_fragen.map((f) => zeile(f.frage, `seit ${datum(f.seit)}`, 'warten').li));
    zeige('fragen-karte', s.offene_fragen.length > 0);

    $('uploads').replaceChildren(...(s.uploads.length ? s.uploads.map((x) => {
      const [t, art] = UPLOAD_TEXT[x.status] ?? ['wird geprüft', 'warten'];
      return zeile(`${x.dateiname} · ${datum(x.zeit)}`, t, art).li;
    }) : [el('li', 'leise', 'Noch nichts über das Portal hochgeladen.')]));

    $('checkliste-monat').textContent = monatText(s.checkliste_monat);
    $('checkliste').replaceChildren(...s.checkliste.map((p) =>
      zeile(PUNKT_TEXT[p.punkt] ?? p.punkt, p.status === 'erledigt' ? 'erledigt' : 'offen', p.status === 'erledigt' ? '' : 'warten').li));
    zeige('checkliste-karte', s.checkliste.length > 0);

    $('rechnungen').replaceChildren(...(s.rechnungen.length ? s.rechnungen.map((r) => {
      const li = el('li');
      const links = el('span', 'name', `Rechnung ${r.nummer} · ${datum(r.datum)} · `);
      links.append(el('span', 'betrag', euro(r.betrag_brutto_cent)));
      li.append(links);
      const rechts = el('span', 'reihe');
      rechts.append(el('span', `marke-status ${r.status === 'bezahlt' ? '' : 'warten'}`, r.status === 'bezahlt' ? 'bezahlt' : 'offen'));
      if (r.hat_datei) {
        const b = el('button', 'zweit', 'PDF'); b.type = 'button';
        b.addEventListener('click', async () => {
          const d = await api('rechnung', { rechnung_id: r.id });
          if (d.adresse) location.href = d.adresse;
        });
        rechts.append(b);
      }
      li.append(rechts); return li;
    }) : [el('li', 'leise', 'Noch keine Rechnungen.')]));
  }

  // ---------------------------------------------------------------- Start
  if (!k || !/^[0-9a-f]{64}$/.test(k)) { ungueltig(); return; }
  zeige('hochladen');
  if (localStorage.getItem('aura.sitzung')) standLaden().catch(() => zeige('freischalten'));
  else zeige('freischalten');
})();
