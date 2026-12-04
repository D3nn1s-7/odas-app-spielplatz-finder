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
