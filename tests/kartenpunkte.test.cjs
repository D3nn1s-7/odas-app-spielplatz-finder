const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const app = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../app/app.js'), 'utf8'), app);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('Kürzung der 11 Ettlinger Fehlschläge', () => {
  const erwartet = {
    'Anlage Odertalweg': 'Odertalweg',
    'Bolzplatz im Wasen': 'Wasen',
    'Albgrün - an der Scheffelstraße': 'Albgrün',
    'Belchenstraße / Im Weilig': 'Belchenstraße',
    'Sachsenstraße Bolzplatz': 'Sachsenstraße',
    'Grünzug ehemalige Rheinlandkaserne': 'ehemalige Rheinlandkaserne',
    'Entenseeanlage': '',
    'Hannessen': '',
    'Festplatz': '',
    'Hardtweg': '',
    'Talwiese': '',
  };
  for (const [lage, kurz] of Object.entries(erwartet)) assert.equal(app.spGekuerzteLage(lage), kurz, lage);
});

test('Zweite Suche: Ettlingen mit Kürzung, Berlin nie', () => {
  const sp = app.normalisiereSpielplatz({ spielplatz: 'Dinosaurier', bezirk: 'Ettlingen West', lage: 'Anlage Odertalweg' });
  assert.equal(app.spZweiteSuche(sp, 'Ettlingen'), 'Odertalweg, Ettlingen');
  assert.equal(app.spZweiteSuche(sp, 'Berlin'), '');
  assert.equal(app.spZweiteSuche({ ...sp, strasse: 'Hardtweg' }, 'Ettlingen'), '');
});

test('Auftrag: gespeichertes „nicht gefunden“ löst den zweiten Versuch genau einmal aus', () => {
  const sp = app.normalisiereSpielplatz({ spielplatz: 'Dinosaurier', bezirk: 'Ettlingen West', lage: 'Anlage Odertalweg' });
  const k1 = app.spGeocodeKey(sp, 'Ettlingen');
  const k2 = k1 + '|gekuerzt';
  assert.equal(app.spZweitSchluessel(k1), k2);
  assert.equal(app.spZweitSchluessel(''), '');
  assert.deepEqual(plain(app.spGeocodeAuftrag(sp, 'Ettlingen', new Map())), { key: k1, query: 'Anlage Odertalweg, Ettlingen' });
  assert.deepEqual(plain(app.spGeocodeAuftrag(sp, 'Ettlingen', new Map([[k1, null]]))), { key: k2, query: 'Odertalweg, Ettlingen' });
  assert.equal(app.spGeocodeAuftrag(sp, 'Ettlingen', new Map([[k1, null], [k2, null]])), null);
  assert.deepEqual(plain(app.spGeocodeAuftrag(sp, 'Ettlingen', new Map([[k1, null], [k2, [48.95, 8.38]]]))), { coords: [48.95, 8.38] });
  assert.deepEqual(plain(app.spGeocodeAuftrag(sp, 'Ettlingen', new Map([[k1, [48.9, 8.4]]]))), { coords: [48.9, 8.4] });
});

test('Auftrag: Berlin ohne zweiten Versuch', () => {
  const sp = { strasse: 'Teltower Damm 1', plz: '14169', ortsteil: 'Zehlendorf', suchOrtsteil: 'Zehlendorf' };
  const k1 = app.spGeocodeKey(sp, 'Berlin');
  assert.equal(app.spGeocodeAuftrag(sp, 'Berlin', new Map([[k1, null]])), null);
  assert.equal(app.spGeocodeAuftrag({ strasse: '', plz: '', ortsteil: '' }, 'Berlin', new Map()), null);
});

test('Startansicht: Berlin wie bisher, sonst Deutschland bis der Ort gefunden ist', () => {
  assert.deepEqual(plain(app.spStartansicht('Berlin')), { center: [52.43, 13.32], zoom: 12 });
  assert.deepEqual(plain(app.spStartansicht('Ettlingen')), { center: [51.16, 10.45], zoom: 6 });
  assert.equal(app.spOrtSchluessel(' Ettlingen '), 'ort:ettlingen');
});

test('Leere Angaben: Ettlinger Liste blendet alle vier aus, Berliner Zeile keine', () => {
  const [row] = app.parseCSV('Spielplatz;Bezirk;Lage;Größe\r\nBernhardiner;Ettlingen West;Josef-Stöhrer-Weg;1.266 m²\r\n');
  const ettlingen = app.normalisiereSpielplatz(row);
  assert.deepEqual(plain(app.spLeereAngaben([ettlingen])),
    { art: true, barrierefrei: true, ballspielen: true, tischtennis: true });
  const berlin = app.normalisiereSpielplatz({ name: 'A', art: 'Spielplatz', behindertengerecht: 'nein', ballspielen: 'ja', tischtennis_anzahl: '2' });
  assert.deepEqual(plain(app.spLeereAngaben([ettlingen, berlin])),
    { art: false, barrierefrei: false, ballspielen: false, tischtennis: false });
});

test('Statuszeile nennt fehlende Punkte erst nach der Suche', () => {
  assert.equal(app.spKartenStatusText(50, 46, 0, 4), '46 Marker auf Karte · 4 ohne Kartenpunkt');
  assert.equal(app.spKartenStatusText(50, 46, 3, 4), '46 Marker auf Karte · 3 Adresse(n) werden ermittelt …');
  assert.equal(app.spKartenStatusText(5, 0, 0, 5), 'Für diese Auswahl konnten keine Koordinaten ermittelt werden.');
  assert.equal(app.spKartenStatusText(3, 3, 0, 0), '3 Marker auf Karte');
});

test('Ortssuche nur bei Orten außer Berlin und nur, wenn Einträgen Koordinaten fehlen (Review)', () => {
  const ohne = app.normalisiereSpielplatz({ spielplatz: 'Bernhardiner', bezirk: 'Ettlingen West', lage: 'Josef-Stöhrer-Weg' });
  const mit = app.normalisiereSpielplatz({ spielplatz: 'Ente', lage: 'Entenseeanlage', lat: '48.95', lon: '8.38' });
  const null0 = app.normalisiereSpielplatz({ spielplatz: 'X', lage: 'Y', lat: '0', lon: '0' });
  assert.equal(app.spOrtSuchen('Ettlingen', [mit, ohne]), true);
  assert.equal(app.spOrtSuchen('Ettlingen', [mit]), false);
  assert.equal(app.spOrtSuchen('Ettlingen', [mit, null0]), true);
  assert.equal(app.spOrtSuchen('Berlin', [ohne]), false);
});

test('Kürzung, die nur Leerzeichen ändert, löst keinen zweiten Versuch aus (Review)', () => {
  assert.equal(app.spGekuerzteLage('Hauptstraße  5'), '');
  assert.equal(app.spGekuerzteLage(' Hardtweg '), '');
  assert.equal(app.spGekuerzteLage('Bolzplatz  im Wasen'), 'Wasen');
});

test('Nach aufgegebenem Fehler kein zweiter Versuch in dieser Sitzung (Review)', () => {
  const sp = app.normalisiereSpielplatz({ spielplatz: 'Dinosaurier', bezirk: 'Ettlingen West', lage: 'Anlage Odertalweg' });
  const k1 = app.spGeocodeKey(sp, 'Ettlingen');
  const cache = new Map();
  app.spGeocodeAufgeben(cache, k1);
  assert.equal(cache.get(k1), null);
  assert.equal(app.spGeocodeAuftrag(sp, 'Ettlingen', cache), null);
  const zweit = new Map([[k1, null]]);
  app.spGeocodeAufgeben(zweit, k1 + '|gekuerzt');
  assert.deepEqual([...zweit.keys()].sort(), [k1, k1 + '|gekuerzt'].sort());
});

test('Ortsansicht nur bei Orten außer Berlin (Review: Schlüssel ort:berlin)', () => {
  const cache = new Map([['ort:berlin', [52.52, 13.4]], ['ort:ettlingen', [48.93, 8.41]]]);
  assert.equal(app.spOrtAnsicht('Berlin', cache), null);
  assert.deepEqual(plain(app.spOrtAnsicht('Ettlingen', cache)), [48.93, 8.41]);
  assert.equal(app.spOrtAnsicht('Karlsruhe', cache), null);
  assert.equal(app.spOrtAnsicht('Ettlingen', new Map([['ort:ettlingen', null]])), null);
});
