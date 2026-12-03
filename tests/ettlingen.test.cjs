const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const app = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../app/app.js'), 'utf8'), app);

test('Ettlinger Zeile: Name aus Spielplatz, Straße aus Lage, Bezirk nur zur Anzeige', () => {
  const [row] = app.parseCSV('﻿Spielplatz;Bezirk;Lage;Größe\r\nBernhardiner;Ettlingen West;Josef-Stöhrer-Weg;1.266 m²\r\n');
  const sp = app.normalisiereSpielplatz(row);
  assert.equal(sp.name, 'Bernhardiner');
  assert.equal(sp.strasse, 'Josef-Stöhrer-Weg');
  assert.equal(sp.ortsteil, 'Ettlingen West');
  assert.equal(sp.suchOrtsteil, '');
  assert.equal(sp.flaeche, '1.266 m²');
  assert.equal(app.spGeocodeQuery(sp, 'Ettlingen'), 'Josef-Stöhrer-Weg, Ettlingen');
});

test('Berlin-Suchtext unverändert', () => {
  const sp = app.normalisiereSpielplatz({ name: 'A', strasse: 'Teltower Damm 1', plz: '14169', ortsteil: 'Zehlendorf' });
  assert.equal(sp.suchOrtsteil, 'Zehlendorf');
  assert.equal(app.spGeocodeQuery(sp, 'Berlin'), 'Teltower Damm 1, 14169, Zehlendorf, Berlin');
  assert.equal(app.spGeocodeQuery({ strasse: '', plz: '', suchOrtsteil: '' }, 'Berlin'), '');
});

test('Untertitel: Berlin wie bisher, sonst Ort', () => {
  assert.equal(app.spUntertitel('Berlin'), 'Steglitz-Zehlendorf · Berlin Open Data');
  assert.equal(app.spUntertitel('Ettlingen'), 'Ettlingen · Open Data');
});

test('Geocode-Schlüssel: Berlin unverändert, andere Orte mit Ort (kein geteilter Cache)', () => {
  const sp = { strasse: 'Teltower Damm 1', plz: '14169', ortsteil: 'Zehlendorf' };
  assert.equal(app.spGeocodeKey(sp, 'Berlin'), 'teltower damm 1|14169|zehlendorf');
  const et = { strasse: 'Josef-Stöhrer-Weg', plz: '', ortsteil: 'Ettlingen West' };
  assert.equal(app.spGeocodeKey(et, 'Ettlingen'), 'josef-stöhrer-weg|ettlingen west|ettlingen');
  assert.notEqual(app.spGeocodeKey(et, 'Ettlingen'), app.spGeocodeKey(et, 'Berlin'));
  assert.equal(app.spGeocodeKey({ strasse: '', plz: '', ortsteil: '' }, 'Ettlingen'), '');
});

test('Vorberechnete Berliner Koordinaten nur für Berlin', () => {
  assert.deepEqual([...app.spVorberechneteKoordinaten('Am Erlenbusch SP', 'Berlin')], [52.464327, 13.302443]);
  assert.equal(app.spVorberechneteKoordinaten('Am Erlenbusch SP', 'Ettlingen'), null);
  assert.equal(app.spVorberechneteKoordinaten('Unbekannt', 'Berlin'), null);
});
