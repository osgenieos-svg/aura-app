// SIMULATION mit erfundenen Daten. Läuft nur, wenn die Mini-App außerhalb von Telegram geöffnet wird
// (oder mit ?simulation). Nichts davon ist echt, nichts geht an Agenda, Kunden oder Behörden.
(function () {
  'use strict';
  const jetzt = Date.now();
  const vor = (min) => new Date(jetzt - min * 60000).toISOString();
  const tag = (d) => new Date(jetzt + d * 86400000).toISOString().slice(0, 10);
  let n = 0;
  const id = () => '00000000-0000-4000-8000-' + String(++n).padStart(12, '0');

  const AGENTEN = [
    ['buero_chef', 'Büro-Chef', 'buero', null, 'AURA 10'], ['annahme', 'Annahme & Zuordnung', 'buero', 'buero_chef', 'AURA 10'],
    ['belege', 'Belege lesen', 'buero', 'buero_chef', 'AURA 10'], ['kundenfragen', 'Kundenfragen', 'buero', 'buero_chef', 'AURA 10'],
    ['vertrieb', 'Vertrieb', 'buero', 'buero_chef', 'AURA 31'], ['buchung', 'Buchung vorbereiten', 'buero', 'buero_chef', 'AURA 10'],
    ['pruef', 'Prüf-Agent', 'buero', 'buero_chef', 'AURA 20'], ['beleg_jaeger', 'Beleg-Jäger', 'buero', 'buero_chef', 'AURA 21'],
    ['briefing', 'Morgen-Briefing', 'buero', 'buero_chef', 'AURA 22'], ['fristen', 'Fristen-Wächter', 'buero', 'buero_chef', 'AURA 23'],
    ['bank', 'Bank-Abgleich', 'buero', 'buero_chef', 'AURA 24'], ['mahnwesen', 'Mahnwesen', 'buero', 'buero_chef', 'AURA 25'],
    ['lohn', 'Lohn-Vorbereitung', 'buero', 'buero_chef', 'AURA 26'], ['aufnahme', 'Aufnahme neuer Kunden', 'buero', 'buero_chef', 'AURA 27'],
    ['monatsbericht', 'Monatsbericht', 'buero', 'buero_chef', 'AURA 28'], ['telefon', 'Telefon-Agent', 'buero', 'buero_chef', 'AURA 29'],
    ['wissen', 'Wissens-Agent', 'buero', 'buero_chef', 'AURA 30'],
    ['marketing_chef', 'Marketing-Chef', 'marketing', null, 'AURA 11'], ['trends', 'Trends finden', 'marketing', 'marketing_chef', 'AURA 11'],
    ['beitraege', 'Beiträge schreiben', 'marketing', 'marketing_chef', 'AURA 11'], ['reels', 'Reels & Videos', 'marketing', 'marketing_chef', 'AURA 11'],
    ['anzeigen', 'Anzeigen planen', 'marketing', 'marketing_chef', 'AURA 11'], ['auswertung', 'Auswertung', 'marketing', 'marketing_chef', 'AURA 11'],
  ].map(([schluessel, name, abteilung, chef, workflow]) => ({ schluessel, name, abteilung, chef, workflow, aufgabe: '', aktiv: true }));
  const agentName = (s) => (AGENTEN.find((a) => a.schluessel === s) || {}).name || s;

  const KUNDEN = [
    ['SIM-MIRA', 'Salon Mira (Simulation)', 'Friseur', 'aktiv'], ['SIM-KORN', 'Bäckerei Korn (Simulation)', 'Bäckerei', 'aktiv'],
    ['SIM-LIND', 'Café Lindenblatt (Simulation)', 'Gastronomie', 'aktiv'], ['SIM-PARK', 'Physio am Park (Simulation)', 'Gesundheit', 'aktiv'],
    ['SIM-ELYI', 'Elektro Yilmaz (Simulation)', 'Handwerk', 'aktiv'], ['SIM-ROSA', 'Blumenhaus Rosa (Simulation)', 'Einzelhandel', 'onboarding'],
    ['SIM-NORD', 'Kfz-Werkstatt Nord (Simulation)', 'Kfz', 'aktiv'], ['SIM-HOLZ', 'Tischlerei Holzwerk (Simulation)', 'Handwerk', 'pausiert'],
  ].map(([kuerzel, firmenname, branche, status]) => ({ id: id(), kuerzel, firmenname, branche, status, paket: 'basis', ist_testkunde: true,
    pausiert: status === 'pausiert', agenda_verbunden: status !== 'onboarding' }));
  const K = Object.fromEntries(KUNDEN.map((k) => [k.kuerzel, k]));

  const VORGAENGE = [
    ['SIM-MIRA', 'beleg', 'Belege Dezember', 'in_pruefung', 'system', tag(3)],
    ['SIM-KORN', 'klaerung', 'Tankbeleg ohne Fahrzeug', 'wartet_auf_selcuk', 'selcuk', tag(0)],
    ['SIM-KORN', 'kontoauszug', 'Kontoauszug November', 'abweichung', 'selcuk', null],
    ['SIM-LIND', 'beleg', 'Wareneinkauf Großhandel', 'wartet_auf_kunde', 'kunde', tag(2)],
    ['SIM-PARK', 'monatsabschluss', 'Monat November abschließen', 'wartet_auf_selcuk', 'selcuk', tag(1)],
    ['SIM-ELYI', 'lohn_monat', 'Lohn Dezember', 'wartet_auf_kunde', 'kunde', tag(4)],
    ['SIM-NORD', 'technik', 'Bankabruf hängt', 'fehler', 'system', null],
    ['SIM-ROSA', 'onboarding', 'Einrichtung Blumenhaus', 'in_pruefung', 'system', tag(5)],
  ].map(([k, typ, titel, status, wartet_auf, faellig_am]) => ({ id: id(), kunden_id: K[k].id, kuerzel: k, typ, titel, status, wartet_auf, faellig_am,
    monat: '2026-12', erstellt: vor(600), abgeschlossen: null }));

  const FREIGABEN = [
    ['buchung', 'SIM-MIRA', 'buchungsvorschlag', 'Buchungsvorschlag: Haarpflege-Großhandel', 'Wareneinkauf 119,00 € (19 %), Konto 3400. Prüf-Agent: passt zu Vormonaten.', 11900, 25],
    ['kundenfragen', 'SIM-LIND', 'nachricht', 'Antwort an Café Lindenblatt', 'Hallo Frau Lindner, danke für die Rechnung. Uns fehlt noch der Beleg über 86,40 € vom 3.12. Können Sie ihn hier hochladen?', null, 50],
    ['beleg_jaeger', 'SIM-KORN', 'nachricht', 'Erinnerung: 3 fehlende Belege November', 'Freundliche Erinnerung an Bäckerei Korn: Tankbeleg 2.11., Telekom 5.11., Metro 19.11.', null, 80],
    ['marketing_chef', null, 'entwurf', 'Wochenpaket KW 51: 3 Beiträge, 1 Reel', 'Thema: E-Rechnung ab 2027 für kleine Betriebe. Instagram, LinkedIn. Budget 0 €.', null, 140],
    ['anzeigen', null, 'entwurf', 'Meta-Anzeige: Buchhaltung für Friseure', 'Laufzeit 7 Tage, Tagesbudget 10 €, Region 30 km.', 7000, 200],
  ].map(([agent, k, art, titel, zus, betrag, min]) => ({ quelle: 'e', id: id(), agent, agent_name: agentName(agent),
    abteilung: (AGENTEN.find((a) => a.schluessel === agent) || {}).abteilung, kunden_id: k ? K[k].id : null, kuerzel: k,
    firmenname: k ? K[k].firmenname : null, aktion: art, titel, zusammenfassung: zus, inhalt: { zusammenfassung: zus },
    pruefung: { ok: true, hinweis: 'Simulation' }, betrag_cent: betrag, angefordert_am: vor(min), entscheidung: null,
    entschieden_am: null, gueltig_bis: null, status: 'offen' }));

  const ERGEBNISSE = [
    ['belege', 'SIM-MIRA', 'bericht', 'Rechnung Haarpflege-Großhandel gelesen', 30],
    ['annahme', 'SIM-LIND', 'hinweis', 'Telegram-Nachricht Café Lindenblatt zugeordnet', 55],
    ['bank', 'SIM-KORN', 'hinweis', 'Kontoumsatz −86,40 € ohne Beleg', 90],
    ['fristen', null, 'bericht', 'UStVA November: 4 Kunden bis 10.01.', 120],
    ['trends', null, 'hinweis', 'Thema der Woche: E-Rechnung 2027', 160],
    ['vertrieb', null, 'entwurf', 'Angebot für Interessent Pizzeria (Simulation)', 230],
    ['lohn', 'SIM-ELYI', 'frage', 'Stunden Dezember fehlen noch', 300],
  ].map(([agent, k, art, titel, min]) => ({ id: id(), agent, agent_name: agentName(agent), abteilung: 'buero', art, titel,
    status: 'erledigt', zeit: vor(min), kunden_id: k ? K[k].id : null, kuerzel: k }));

  const KLAERUNGEN = [
    ['SIM-KORN', 'Zu welchem Fahrzeug gehört der Tankbeleg vom 2.11.?'],
    ['SIM-LIND', 'Fehlt noch: Beleg über 86,40 € vom 3.12.'],
  ].map(([k, frage]) => ({ id: id(), kunden_id: K[k].id, frage, antwort: null, beantwortet_am: null, erinnerungen: 1 }));

  let notAus = false;

  function offene() { return FREIGABEN.filter((f) => f.status === 'offen'); }

  function uebersicht() {
    return {
      jetzt: new Date().toISOString(), not_aus: notAus,
      zahlen: {
        freigaben_offen: offene().length,
        heute_faellig: VORGAENGE.filter((v) => v.faellig_am && v.faellig_am <= tag(0)).length,
        wartet_auf_mich: VORGAENGE.filter((v) => v.wartet_auf === 'selcuk').length,
        wartet_auf_kunde: VORGAENGE.filter((v) => v.wartet_auf === 'kunde').length,
        haengt: VORGAENGE.filter((v) => ['fehler', 'abweichung'].includes(v.status)).length,
        kunden_aktiv: KUNDEN.filter((k) => k.status === 'aktiv' || k.status === 'onboarding').length,
      },
      briefing: { titel: 'Guten Morgen! 5 Freigaben, 2 Fristen diese Woche, 1 Abruf hängt.', zeit: vor(170),
        inhalt: { text: 'Simulation: Bäckerei Korn hat 3 fehlende Belege. Physio am Park kann abgeschlossen werden. Bankabruf Kfz-Werkstatt Nord prüfen.' } },
      heute: VORGAENGE.filter((v) => (v.faellig_am && v.faellig_am <= tag(1)) || v.wartet_auf === 'selcuk'),
      haengt: VORGAENGE.filter((v) => ['fehler', 'abweichung'].includes(v.status)).map((v) => Object.assign({ art: 'vorgang' }, v)),
      meldungen: ERGEBNISSE,
      portal: [{ kunden_id: K['SIM-MIRA'].id, kuerzel: 'SIM-MIRA', firmenname: K['SIM-MIRA'].firmenname, neue_eingaenge: 2, offene_geraetecodes: 0 }],
    };
  }

  function kunden() {
    return KUNDEN.map((k) => Object.assign({}, k, {
      offene_vorgaenge: VORGAENGE.filter((v) => v.kunden_id === k.id).length,
      wartet_auf_mich: VORGAENGE.filter((v) => v.kunden_id === k.id && v.wartet_auf === 'selcuk').length,
      freigaben_offen: offene().filter((f) => f.kunden_id === k.id).length,
      klaerungen_offen: KLAERUNGEN.filter((c) => c.kunden_id === k.id).length,
    })).sort((a, b) => a.firmenname.localeCompare(b.firmenname, 'de'));
  }

  function kunde(kid) {
    const k = KUNDEN.find((x) => x.id === kid);
    if (!k) return null;
    return {
      kunde: k,
      vorgaenge: VORGAENGE.filter((v) => v.kunden_id === kid),
      belege: k.kuerzel === 'SIM-MIRA' ? [{ id: id(), art: 'rechnung', herkunft: 'telegram', empfangen_am: vor(40), gegenpartei: 'Haarpflege-Großhandel (Simulation)', betrag_brutto_cent: 11900, monat: '2026-12' }] : [],
      nachrichten: k.kuerzel === 'SIM-LIND' ? [{ id: id(), kanal: 'telegram', text: 'Hier die Rechnung vom Großhandel 🙂', status: 'gesendet', erstellt: vor(60), ist_simulation: true }] : [],
      klaerungen: KLAERUNGEN.filter((c) => c.kunden_id === kid),
      freigaben: FREIGABEN.filter((f) => f.kunden_id === kid),
      ergebnisse: ERGEBNISSE.filter((r) => r.kunden_id === kid),
      zeitleiste: [{ zeit: vor(40), art: 'agent_ergebnis', ausloeser: 'ki' }, { zeit: vor(60), art: 'nachricht_eingegangen', ausloeser: 'kunde' }],
    };
  }

  function abteilungen() {
    return AGENTEN.map((a) => {
      const letzte = ERGEBNISSE.find((r) => r.agent === a.schluessel) || FREIGABEN.find((f) => f.agent === a.schluessel);
      return Object.assign({}, a, {
        letzte: letzte ? { titel: letzte.titel, zeit: letzte.zeit || letzte.angefordert_am } : null,
        ergebnisse_7_tage: ERGEBNISSE.filter((r) => r.agent === a.schluessel).length + FREIGABEN.filter((f) => f.agent === a.schluessel).length,
        abgelehnt_7_tage: FREIGABEN.filter((f) => f.agent === a.schluessel && f.status === 'abgelehnt').length,
        freigaben_offen: offene().filter((f) => f.agent === a.schluessel).length,
      });
    });
  }

  function netz() {
    const knoten = [{ id: 'buero', typ: 'zentrale', name: 'Büro' },
      { id: 'abt:buero', typ: 'abteilung', name: 'Büro-Team' }, { id: 'abt:marketing', typ: 'abteilung', name: 'Marketing' }];
    const kanten = [{ von: 'buero', nach: 'abt:buero' }, { von: 'buero', nach: 'abt:marketing' }];
    for (const k of KUNDEN) {
      const braucht = offene().some((f) => f.kunden_id === k.id) || VORGAENGE.some((v) => v.kunden_id === k.id && v.wartet_auf === 'selcuk');
      knoten.push({ id: 'kunde:' + k.id, typ: 'kunde', name: k.firmenname.replace(' (Simulation)', ''), kuerzel: k.kuerzel, status: k.status, ref: k.id, braucht_mich: braucht });
      kanten.push({ von: 'buero', nach: 'kunde:' + k.id });
    }
    for (const a of AGENTEN) { knoten.push({ id: 'agent:' + a.schluessel, typ: 'agent', name: a.name, ref: a.schluessel }); kanten.push({ von: 'abt:' + a.abteilung, nach: 'agent:' + a.schluessel }); }
    for (const v of VORGAENGE) { knoten.push({ id: 'vorgang:' + v.id, typ: 'vorgang', name: v.titel, status: v.status, ref: v.id, kunden_id: v.kunden_id }); kanten.push({ von: 'kunde:' + v.kunden_id, nach: 'vorgang:' + v.id }); }
    for (const f of offene()) {
      knoten.push({ id: 'freigabe:e:' + f.id, typ: 'freigabe', name: f.titel, ref: f.id, quelle: 'e', kunden_id: f.kunden_id });
      kanten.push({ von: f.kunden_id ? 'kunde:' + f.kunden_id : 'abt:' + f.abteilung, nach: 'freigabe:e:' + f.id, art: 'freigabe' });
      kanten.push({ von: 'agent:' + f.agent, nach: 'freigabe:e:' + f.id, art: 'agent' });
    }
    for (const r of ERGEBNISSE) if (r.kunden_id) kanten.push({ von: 'agent:' + r.agent, nach: 'kunde:' + r.kunden_id, art: 'arbeit' });
    for (const c of KLAERUNGEN) { knoten.push({ id: 'klaerung:' + c.id, typ: 'klaerung', name: c.frage, ref: c.id, kunden_id: c.kunden_id }); kanten.push({ von: 'kunde:' + c.kunden_id, nach: 'klaerung:' + c.id }); }
    return { knoten, kanten };
  }

  async function anfrage(pfad, o) {
    await new Promise((r) => setTimeout(r, 120));
    const [weg, such] = pfad.split('?');
    const t = weg.split('/').filter(Boolean);
    const M = (o.methode || 'GET').toUpperCase();
    if (M === 'GET' && t[0] === 'uebersicht') return uebersicht();
    if (M === 'GET' && t[0] === 'freigaben') return such === 'alle=1' ? FREIGABEN.slice().reverse() : offene().slice().reverse();
    if (M === 'POST' && t[0] === 'freigaben') {
      const f = FREIGABEN.find((x) => x.id === t[2]);
      if (!f) throw Object.assign(new Error('UNBEKANNT'), { status: 409, daten: { ergebnis: 'UNBEKANNT' } });
      if (f.status !== 'offen') throw Object.assign(new Error('x'), { status: 409, daten: { ergebnis: 'BEREITS_ENTSCHIEDEN' } });
      if (notAus && o.body.entscheidung === 'freigegeben') throw Object.assign(new Error('x'), { status: 409, daten: { ergebnis: 'NOT_AUS' } });
      f.status = o.body.entscheidung; f.entscheidung = o.body.entscheidung; f.entschieden_am = new Date().toISOString();
      return { ergebnis: 'OK', freigabe: f };
    }
    if (M === 'GET' && t[0] === 'kunden' && !t[1]) return kunden();
    if (M === 'GET' && t[0] === 'kunden') return kunde(t[1]);
    if (M === 'GET' && t[0] === 'abteilungen') return abteilungen();
    if (M === 'GET' && t[0] === 'netz') return netz();
    if (M === 'POST' && t[0] === 'notaus') { notAus = !!o.body.an; return { not_aus: notAus }; }
    if (M === 'POST' && t[0] === 'portal-link') return { schluessel: 'SIMULATION-kein-echter-link' };
    throw Object.assign(new Error('PFAD'), { status: 404, daten: {} });
  }

  window.AuraSimulation = { anfrage };
})();
