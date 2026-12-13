# Plan 1 – Fundament und Gelände – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Installierbare PWA auf GitHub Pages, in der man ein Gelände umrandet, den OSM-Bestand lädt und korrigiert, die Größe prüft und ein Lochziel wählt – mit Speichern, Export/Import und Rückgängig.

**Architecture:** Vanilla TypeScript ohne UI-Framework. Ein zentraler Store hält das `Project` (mit Undo/Redo und Autosave in IndexedDB); MapLibre rendert Karte und Projekt-Layer aus dem Store; Terra Draw liefert das Zeichnen. Reine Logik (OSM-Klassifizierung, Flächenprüfung, Projektdatei) liegt in eigenen Modulen ohne DOM und wird mit Vitest getestet; UI-Module sind dünn und werden manuell geprüft.

**Tech Stack:** Vite, TypeScript (strict), maplibre-gl, terra-draw + terra-draw-maplibre-gl-adapter, @turf/turf (v7), osmtogeojson, idb-keyval, vite-plugin-pwa (+ @vite-pwa/assets-generator), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-opengolfmapper-design.md` (Regeln: `docs/regeln/`)

**Plan-Reihe** (jeder Plan liefert lauffähige Software):
1. **Fundament und Gelände** (dieser Plan) – Spec §3, §5, §6.1, §7 (Layout, Touch-Grundlagen)
2. Löcher und Regeln – Loch-Werkzeug, Regeltabelle, Live-Hinweise, Hinweisliste, Lupe beim Ziehen, Kartendrehung (§6.2 Loch, §6.3)
3. Clubhaus, Range, Wege, Merkmale, Bewertung (§6.2 Rest, §6.4, §6.5)

## Global Constraints

- Nur kostenlose, öffentliche Dienste; Quellenangaben sichtbar (MapLibre `attributionControl`).
- Hintergrundkarte: OpenFreeMap, Style `https://tiles.openfreemap.org/styles/liberty`. **Keine** osm.org-Kacheln.
- Höhe: AWS Terrain Tiles `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`, `encoding: 'terrarium'`, `maxzoom: 15`, als Hillshade.
- Bestand: Overpass `https://overpass-api.de/api/interpreter`.
- Esri World Imagery nur mit Nutzer-Schlüssel: `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=<KEY>`; Schlüssel nur in `localStorage` des Nutzers, nie im Repo.
- Vite `base: '/OpenGolfMapper/'`; PWA-Manifest `start_url` und `scope` = `/OpenGolfMapper/`.
- Oberfläche Deutsch; alle UI-Texte in `src/i18n/de.ts`, Zugriff nur über `t(key)`.
- Layout A ab Breite ≥ 1024 px, Layout B darunter (CSS-Media-Query, ein DOM).
- Touch-first: Bedienelemente ≥ 44 × 44 px; jede Funktion per Finger erreichbar.
- Regeln blockieren nie – Prüfergebnisse sind Hinweise, der Nutzer kann immer fortfahren.
- Rot nur für harte Konflikte; in diesem Plan ist Rot nur die Ampelfarbe der Flächenprüfung.

## Review Focus

1. **Overpass langsam, 429 oder Timeout** → verständliche Meldung, „Erneut versuchen“, Gelände und bisheriger Bestand bleiben erhalten. *(Test in Task 5)*
2. **Riesiges Gelände** (z. B. ganze Stadt umrandet) → Warnung vor dem Laden ab 2.000 ha Bruttofläche, kein Einfrieren. *(Test in Task 5)*
3. **Überlappende oder sich selbst schneidende Teilflächen** → Flächen werden vereinigt, nichts doppelt gezählt; ungültiges Polygon ergibt Meldung statt Absturz. *(Test in Task 7)*
4. **Kaputte oder fremde Projektdatei beim Import** → Fehlermeldung, aktuelles Projekt unverändert. *(Test in Task 3)*
5. **IndexedDB nicht verfügbar** (privates Fenster) → App läuft, Hinweis „Automatisches Speichern nicht möglich – bitte exportieren“. *(Test in Task 3)*

---

## Dateistruktur

```
index.html
vite.config.ts               base, VitePWA, vitest-Konfiguration
pwa-assets.config.ts         Icon-Generierung aus public/icon.svg
public/icon.svg
.github/workflows/deploy.yml
src/main.ts                  Bootstrap: Store, Karte, UI verdrahten
src/styles.css               Layout A/B, Touch-Größen
src/i18n/de.ts               Texte + t()
src/state/store.ts           Store mit Undo/Redo + subscribe
src/project/model.ts         Typen Project, ExistingFeature, ExistingKind
src/project/file.ts          Export/Import, Validierung
src/project/storage.ts       Autosave IndexedDB, Fallback
src/map/createMap.ts         MapLibre, Basiskarte, Hillshade
src/map/imagery.ts           Luftbildquellen (rein) + Umschalten
src/map/projectLayers.ts     Site/Bestand aus Store rendern
src/site/drawSite.ts         Terra Draw: Gelände + Sperrflächen zeichnen
src/osm/classify.ts          Tags → ExistingKind (rein)
src/osm/overpass.ts          Query bauen, laden, umwandeln
src/existing/edit.ts         Bestand-Operationen (rein)
src/existing/editTool.ts     Bestand-Werkzeug (UI)
src/site/check.ts            Flächen- und Formprüfung (rein)
src/ui/shell.ts              Werkzeugleiste, Panel/Karten, Statuszeile
src/ui/settings.ts           Einstellungen (Esri-Key, Luftbildquelle)
src/ui/sitePanel.ts          Prüfergebnis + Zielwahl
```
Tests liegen neben dem Modul: `src/**/X.test.ts`. Geo-Helfer (`square`, `rect`, `feat`, `bowtie`) in `src/test/geo.ts`, Projekt-Fixtures (`projWith`, `projWithSite`, `userTree`, `osmHouseOld/New`, `osmPath` …) in `src/test/fixtures.ts` – vom ersten Task angelegt, der sie braucht.

---

### Task 1: Gerüst, Karte, PWA, Deployment

**Files:**
- Create: `package.json`, `tsconfig.json`, `index.html`, `vite.config.ts`, `pwa-assets.config.ts`, `public/icon.svg`, `.github/workflows/deploy.yml`, `src/main.ts`, `src/styles.css`, `src/i18n/de.ts`, `src/map/createMap.ts`
- Test: `src/i18n/de.test.ts`

**Interfaces:**
- Produces: `t(key: keyof typeof de, vars?: Record<string, string | number>): string` (ersetzt `{name}`-Platzhalter); `createMap(container: HTMLElement): maplibregl.Map`.

- [ ] **Step 1:** Projekt manuell anlegen (Ordner ist nicht leer): `package.json` mit Scripts `dev: vite`, `build: tsc --noEmit && vite build`, `test: vitest run`, `preview: vite preview`; Abhängigkeiten aus Tech Stack installieren. `tsconfig.json` mit `"strict": true`.
- [ ] **Step 2: Failing test** `src/i18n/de.test.ts`:
```ts
import { t } from './de';
test('ersetzt Platzhalter', () => {
  expect(t('statusHoles', { n: 7, target: 18 })).toBe('Löcher 7/18');
});
test('alle Texte nicht leer', () => {
  for (const k of Object.keys(de)) expect(t(k as any).length).toBeGreaterThan(0);
});
```
- [ ] **Step 3:** `npm test` → FAIL (Modul fehlt).
- [ ] **Step 4:** `src/i18n/de.ts`: exportiert `de` (Objekt Schlüssel→Text, u. a. `statusHoles: 'Löcher {n}/{target}'`, `appTitle: 'OpenGolfMapper'`) und `t`.
- [ ] **Step 5:** `npm test` → PASS.
- [ ] **Step 6:** `createMap`: Style OpenFreeMap, Startansicht Mitteleuropa (`center [10.4, 51.1]`, `zoom 5`), `raster-dem`-Quelle Terrarium + `hillshade`-Layer (Werte aus Global Constraints), `NavigationControl`, `GeolocateControl`, `attributionControl` an. `index.html` mit `<div id="map">`, Titel `OpenGolfMapper`, `lang="de"`.
- [ ] **Step 7:** `vite.config.ts`: `base: '/OpenGolfMapper/'`; `VitePWA({ registerType: 'autoUpdate', pwaAssets: { config: true }, manifest: { name: 'OpenGolfMapper', short_name: 'GolfMapper', lang: 'de', start_url: '/OpenGolfMapper/', scope: '/OpenGolfMapper/', display: 'standalone', theme_color: '#2e7d32', background_color: '#ffffff' } })`; `test: { environment: 'node' }`. `pwa-assets.config.ts` mit Preset `minimal2023Preset`, Quelle `public/icon.svg` (einfaches Fahnen-Icon).
- [ ] **Step 8:** `.github/workflows/deploy.yml`: bei Push auf `main` → checkout, setup-node (Node 22), `npm ci`, `npm test`, `npm run build`, `actions/configure-pages`, `actions/upload-pages-artifact` (`path: dist`), `actions/deploy-pages`; jeweils aktuelle Major-Version; `permissions: pages: write, id-token: write`.
- [ ] **Step 9: Verify:** `npm run build` ohne Fehler; `npm run preview` → unter `http://localhost:4173/OpenGolfMapper/` erscheint Karte mit Hillshade beim Hineinzoomen (Alpen, zoom 10); DevTools → Application → Manifest ohne Fehler, Service Worker aktiv.
- [ ] **Step 10: Commit + Push**
```bash
git add -A && git commit -m "feat: scaffold PWA with MapLibre map and Pages deploy" && git push
```
- [ ] **Step 11:** Nutzer bitten: GitHub → Settings → Pages → Source „GitHub Actions“. Danach Actions-Lauf grün und `https://nitram2345.github.io/OpenGolfMapper/` zeigt die Karte.

---

### Task 2: Layout A/B, Werkzeugleiste, Einstellungen, Luftbild

**Files:**
- Create: `src/ui/shell.ts`, `src/ui/settings.ts`, `src/map/imagery.ts`
- Modify: `src/main.ts`, `src/styles.css`, `src/i18n/de.ts`
- Test: `src/map/imagery.test.ts`

**Interfaces:**
- Consumes: `t`, `createMap`.
- Produces:
  - `type ToolId = 'pan' | 'site' | 'existing'` (Plan 2/3 ergänzen `'hole' | 'measure' | 'clubhouse' | 'range' | 'path'`).
  - `createShell(root: HTMLElement, onTool: (id: ToolId) => void): Shell` mit `Shell = { mapEl: HTMLElement; panelEl: HTMLElement; statusEl: HTMLElement; setActiveTool(id: ToolId): void; setUndoState(canUndo: boolean, canRedo: boolean): void; onUndo(cb: () => void): void; onRedo(cb: () => void): void }`.
  - `interface Settings { imagery: 'none' | 'esri' | `wms:${string}`; esriKey: string }`; `loadSettings(): Settings`, `saveSettings(s: Settings): void` (localStorage-Schlüssel `ogm.settings`, try/catch, Defaults bei Fehler).
  - `imagerySource(s: Settings): { tiles: string[]; tileSize: number; attribution: string } | null`; `applyImagery(map, s): void` (Raster-Layer `imagery` unter den Projekt-Layern ein/aus).
  - `IMAGERY_PRESETS`: Liste freier WMS-Quellen `{ id, name, url, layers, attribution }` (WMS als `{bbox-epsg-3857}`-Kachel-URL, `tileSize 256`).

- [ ] **Step 1: Failing test** `imagery.test.ts`:
```ts
test('esri ohne Schlüssel → null', () => {
  expect(imagerySource({ imagery: 'esri', esriKey: '' })).toBeNull();
});
test('esri mit Schlüssel → Token in URL', () => {
  const s = imagerySource({ imagery: 'esri', esriKey: 'ABC' })!;
  expect(s.tiles[0]).toContain('World_Imagery/MapServer/tile/{z}/{y}/{x}?token=ABC');
  expect(s.attribution).toMatch(/Esri/);
});
test('none → null', () => expect(imagerySource({ imagery: 'none', esriKey: 'x' })).toBeNull());
test('wms preset → bbox-Platzhalter', () => {
  const id = IMAGERY_PRESETS[0].id;
  expect(imagerySource({ imagery: `wms:${id}`, esriKey: '' })!.tiles[0]).toContain('{bbox-epsg-3857}');
});
```
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** `imagery.ts` implementieren. `IMAGERY_PRESETS` mindestens ein Eintrag: LGB Brandenburg DOP (aktuellen offenen WMS-Endpunkt und Layernamen auf geobasis-bb.de nachschlagen). Im Browser prüfen, ob Kacheln laden (CORS); falls nicht, Eintrag mit Kommentar `// CORS blockiert – Proxy in späterem Plan` auskommentieren und einen anderen freien DE-Dienst (z. B. basemap.de / BKG DOP, falls offen) nehmen.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** `shell.ts` + CSS: **Layout A** (≥ 1024 px): Werkzeugleiste links (vertikal, Icon + Text), Panel rechts (Breite 300 px), Statuszeile über der Karte. **Layout B** (< 1024 px): Karte vollflächig, Werkzeugleiste unten als schwebende Pille, Panel als unten aufziehbare Karte (max. 50 % Höhe, zuklappbar), Statuszeile oben links schwebend. Rückgängig/Wiederholen-Knöpfe in beiden Layouts gut erreichbar (B: in der Werkzeug-Pille). Knöpfe ≥ 44 px. Zahnrad öffnet Einstellungen (`settings.ts`: Luftbildquelle wählen, Esri-Schlüssel-Feld mit Link zur Esri-Registrierung und Hinweis „wird nur in diesem Browser gespeichert“).
- [ ] **Step 6: Verify:** `npm run dev`; DevTools Gerätemodus 390 px → Layout B, 1280 px → Layout A; Werkzeugwechsel markiert Knopf; Luftbild „Brandenburg DOP“ zeigt Bilder bei Potsdam (zoom 16); Esri ohne Key nicht wählbar/ausgegraut, mit gültigem Key Luftbild sichtbar.
- [ ] **Step 7: Commit** `feat: responsive shell, settings and imagery sources`

---

### Task 3: Projektmodell, Store mit Undo/Redo, Speichern, Export/Import

**Files:**
- Create: `src/project/model.ts`, `src/state/store.ts`, `src/project/file.ts`, `src/project/storage.ts`
- Modify: `src/main.ts`, `src/ui/shell.ts` (Menü: Neu, Exportieren, Importieren)
- Test: `src/state/store.test.ts`, `src/project/file.test.ts`, `src/project/storage.test.ts`

**Interfaces:**
- Produces (`model.ts`):
```ts
export type ExistingKind = 'building' | 'water' | 'ditch' | 'path' | 'tree' | 'tree_row'
  | 'hedge' | 'forest' | 'sand' | 'power_line' | 'power_mast' | 'blocked';
export interface ExistingProps { id: string; kind: ExistingKind; source: 'osm' | 'user';
  public?: boolean; osmId?: string; tags?: Record<string, string>; widthM?: number }
export type ExistingFeature = GeoJSON.Feature<GeoJSON.Geometry, ExistingProps>;
export interface Target { holes: 9 | 18 | 27 | 36; profile: 'standard' | 'par3' }
export interface Project { schema: 1; id: string; name: string; createdAt: string; updatedAt: string;
  site: GeoJSON.Feature<GeoJSON.Polygon, { id: string }>[]; existing: ExistingFeature[];
  existingLoadedAt?: string; target?: Target }
export function newProject(name?: string): Project; // name default t('untitled')
```
- `createStore<T>(initial: T, opts?: { historyLimit?: number }): Store<T>` mit `get(): T`, `set(updater: (draft: T) => T, opts?: { history?: boolean }): void` (Default `history: true`), `undo(): void`, `redo(): void`, `canUndo(): boolean`, `canRedo(): boolean`, `subscribe(fn: (s: T) => void): () => void`, `replace(s: T): void` (setzt Zustand, leert Historie). `historyLimit` Default 100.
- `serializeProject(p: Project): string`; `parseProjectFile(text: string): Project` wirft `ProjectFileError` (Property `message` deutsch: `t('importInvalid')` bzw. `t('importNewerSchema')`).
- `createAutosave(store: Store<Project>, backend?: KeyValueBackend): { status: 'ok' | 'unavailable' }` – speichert debounced 500 ms unter Schlüssel `ogm.project.last`; `loadLastProject(backend?): Promise<Project | null>`. `KeyValueBackend = { get(k): Promise<unknown>; set(k, v): Promise<void> }`, Default idb-keyval.

- [ ] **Step 1: Failing tests**
```ts
// store.test.ts
test('undo/redo', () => {
  const s = createStore({ n: 0 });
  s.set(d => ({ n: d.n + 1 })); s.set(d => ({ n: d.n + 1 }));
  s.undo(); expect(s.get().n).toBe(1);
  s.redo(); expect(s.get().n).toBe(2);
});
test('neue Änderung verwirft Redo', () => {
  const s = createStore({ n: 0 }); s.set(() => ({ n: 1 })); s.undo(); s.set(() => ({ n: 5 }));
  expect(s.canRedo()).toBe(false);
});
test('history:false landet nicht im Undo', () => {
  const s = createStore({ n: 0 }); s.set(() => ({ n: 1 }), { history: false });
  expect(s.canUndo()).toBe(false);
});
// file.test.ts
test('Roundtrip', () => {
  const p = newProject('Test'); expect(parseProjectFile(serializeProject(p))).toEqual(p);
});
test('Müll → ProjectFileError', () => {
  expect(() => parseProjectFile('{"foo":1}')).toThrow(ProjectFileError);
  expect(() => parseProjectFile('nicht json')).toThrow(ProjectFileError);
});
test('neueres Schema → eigene Meldung', () => {
  const p = { ...newProject(), schema: 2 };
  expect(() => parseProjectFile(JSON.stringify(p))).toThrow(t('importNewerSchema'));
});
// storage.test.ts
test('Backend wirft → status unavailable, kein Absturz', async () => {
  const bad = { get: () => Promise.reject(new Error('x')), set: () => Promise.reject(new Error('x')) };
  expect(await loadLastProject(bad)).toBeNull();
  const a = createAutosave(createStore(newProject()), bad);
  await new Promise(r => setTimeout(r, 0));
  expect(a.status).toBe('unavailable');
});
```
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementieren. Store hält Snapshots (Projekt ist klein genug; `structuredClone` beim Speichern in die Historie). Validierung in `parseProjectFile`: `schema === 1`, `site` und `existing` Arrays, `id`/`name` Strings – mehr nicht. `createAutosave` prüft Verfügbarkeit sofort mit einem Test-`set` und setzt `status` auf `'unavailable'` bei Fehler.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Verdrahten: Start lädt letztes Projekt oder `newProject()`; Undo/Redo-Knöpfe an Store; Menü „Exportieren“ lädt `<name>.ogm.json` herunter, „Importieren“ öffnet Dateiauswahl, bei `ProjectFileError` Meldung (Toast) und Projekt unverändert; „Neu“ fragt nach Bestätigung. Bei `status 'unavailable'` dauerhafter Hinweis `t('autosaveUnavailable')` = „Automatisches Speichern nicht möglich – bitte exportieren“.
- [ ] **Step 6: Verify:** dev-Server; Projekt umbenennen, neu laden → Name bleibt; exportieren, Neu, importieren → wiederhergestellt; beliebige `.txt` importieren → Meldung.
- [ ] **Step 7: Commit** `feat: project model, undo store, autosave and file import/export`

---

### Task 4: Gelände-Werkzeug

**Files:**
- Create: `src/site/drawSite.ts`, `src/map/projectLayers.ts`
- Modify: `src/main.ts`, `src/i18n/de.ts`
- Test: `src/site/drawSite.test.ts`

**Interfaces:**
- Consumes: `Store<Project>`, `Shell`, `ToolId`.
- Produces:
  - `createDrawController(map: maplibregl.Map): DrawController` – kapselt **eine** Terra-Draw-Instanz für alle Zeichenwerkzeuge (Plan 2/3 hängen Modi an). `DrawController = { startPolygon(purpose: 'site' | 'blocked', onDone: (poly: GeoJSON.Polygon) => void): void; editPolygons(features: GeoJSON.Feature<GeoJSON.Polygon, { id: string }>[], onChange: (id: string, poly: GeoJSON.Polygon) => void): void; stop(): void }`.
  - `addSitePolygon(p: Project, poly: GeoJSON.Polygon): Project`, `updateSitePolygon(p, id, poly): Project`, `removeSitePolygon(p, id): Project` (rein, in `drawSite.ts`).
  - `renderProject(map, project: Project): void` in `projectLayers.ts` – GeoJSON-Quellen `ogm-site`, `ogm-existing`, Layer mit festen Farben je `ExistingKind` (Wasser blau, Wald/Bäume dunkelgrün, Hecke grün-gestrichelt, Gebäude grau, Weg ocker gestrichelt, öffentlicher Weg ocker durchgezogen breiter, Strom violett, Sperrfläche rot schraffiert, Gelände weiße Kontur + leichte Abdunklung außerhalb).

- [ ] **Step 1: Failing test**
```ts
test('add/update/remove site', () => {
  let p = newProject();
  p = addSitePolygon(p, square(0, 0, 0.01));
  expect(p.site).toHaveLength(1);
  const id = p.site[0].properties.id;
  p = updateSitePolygon(p, id, square(0, 0, 0.02));
  expect(p.site[0].geometry).toEqual(square(0, 0, 0.02));
  expect(removeSitePolygon(p, id).site).toHaveLength(0);
});
```
(`square(lng, lat, size)` als Test-Helfer in `src/test/geo.ts` anlegen – wird in Task 7 wiederverwendet.)
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** reine Funktionen implementieren (IDs per `crypto.randomUUID()`). **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** UI: Werkzeug „Gelände“ → Panel zeigt „Fläche hinzufügen“ (startet Polygon-Modus: Punkte tippen, Abschluss durch Tipp auf ersten Punkt oder Knopf „Fertig“) und Liste der Teilflächen mit Löschen. Bestehende Teilflächen im Werkzeug editierbar (Eckpunkte ziehen, Mittelpunkte einfügen). Jede Änderung über `store.set` → Undo funktioniert. `renderProject` per `store.subscribe`.
- [ ] **Step 6: Verify:** dev, Gerätemodus Touch 390 px und Desktop: zwei Teilflächen zeichnen, Eckpunkt ziehen, Rückgängig, eine löschen, neu laden → bleibt erhalten.
- [ ] **Step 7: Commit** `feat: site drawing tool`

---

### Task 5: OSM-Bestand laden

**Files:**
- Create: `src/osm/classify.ts`, `src/osm/overpass.ts`
- Modify: `src/ui/sitePanel.ts` (neu anlegen falls nicht vorhanden), `src/main.ts`, `src/i18n/de.ts`
- Test: `src/osm/classify.test.ts`, `src/osm/overpass.test.ts`

**Interfaces:**
- Consumes: `Project`, `ExistingFeature`, `ExistingKind`.
- Produces:
  - `classify(tags: Record<string, string>, geomType: GeoJSON.GeoJsonGeometryTypes): { kind: ExistingKind; public?: boolean; widthM?: number } | null`
  - `buildOverpassQuery(site: GeoJSON.Feature<GeoJSON.Polygon>[], marginM = 100): string` (bbox der vereinigten Fläche, um `marginM` gepuffert; `[out:json][timeout:60]`, `out geom`).
  - `siteAreaHa(site): number` (Bruttofläche, vereinigt) – in `src/site/check.ts` definiert, hier schon gebraucht → in diesem Task dort anlegen, Task 7 erweitert die Datei.
  - `MAX_LOAD_HA = 2000`.
  - `loadExisting(site, fetchFn = fetch): Promise<ExistingFeature[]>` wirft `OverpassError` mit `kind: 'rate_limited' | 'timeout' | 'network' | 'bad_response'` und deutscher `message`.
  - `mergeExisting(p: Project, osm: ExistingFeature[]): Project` – ersetzt alle `source: 'osm'`-Objekte, behält `source: 'user'` und von Nutzer geänderte Objekte (`tags['ogm:edited'] === 'yes'`), setzt `existingLoadedAt`.

**Klassifizierung (Spec §6.1; Designer-Entscheidung):**

| Tags | kind | Extra |
|---|---|---|
| `building=*` | building | |
| `natural=water`, `waterway=riverbank`, `landuse=reservoir\|basin` | water | |
| `waterway=ditch\|drain\|stream\|canal` (Linie) | ditch | |
| `highway=*` | path | `public = !(access ∈ {private, no})`; `widthM` = `width`-Tag, sonst 6 m für `primary\|secondary\|tertiary\|residential\|unclassified\|service`, sonst 3 m |
| `natural=tree` (Punkt) | tree | |
| `natural=tree_row` | tree_row | |
| `barrier=hedge` | hedge | |
| `natural=wood`, `landuse=forest`, `natural=scrub` | forest | |
| `natural=sand`, `golf=bunker` | sand | |
| `power=line\|minor_line` | power_line | |
| `power=tower\|pole` | power_mast | |
| sonst | `null` | |

- [ ] **Step 1: Failing tests**
```ts
test.each([
  [{ building: 'yes' }, 'Polygon', 'building'],
  [{ natural: 'tree' }, 'Point', 'tree'],
  [{ barrier: 'hedge' }, 'LineString', 'hedge'],
  [{ waterway: 'ditch' }, 'LineString', 'ditch'],
  [{ power: 'tower' }, 'Point', 'power_mast'],
  [{ amenity: 'bench' }, 'Point', null],
])('%o → %s', (tags, g, kind) => expect(classify(tags, g as any)?.kind ?? null).toBe(kind));
test('privater Weg nicht öffentlich', () => {
  expect(classify({ highway: 'track', access: 'private' }, 'LineString')).toMatchObject({ public: false, widthM: 3 });
  expect(classify({ highway: 'residential' }, 'LineString')).toMatchObject({ public: true, widthM: 6 });
});
// overpass.test.ts
test('Query mit 100 m Rand', () => {
  const q = buildOverpassQuery([feat(square(13.0, 52.0, 0.01))]);
  const [s, w, n, e] = q.match(/\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)/)!.slice(1).map(Number);
  expect(s).toBeLessThan(52.0 - 0.0008); expect(n).toBeGreaterThan(52.01 + 0.0008);
});
test('429 → rate_limited', async () => {
  const f = async () => new Response('', { status: 429 });
  await expect(loadExisting([feat(square(13, 52, 0.01))], f as any)).rejects.toMatchObject({ kind: 'rate_limited' });
});
test('mergeExisting behält Nutzerobjekte', () => {
  const p = { ...newProject(), existing: [userTree, osmHouseOld] };
  const m = mergeExisting(p, [osmHouseNew]);
  expect(m.existing.map(f => f.properties.id).sort()).toEqual([userTree.properties.id, osmHouseNew.properties.id].sort());
});
```
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** Implementieren; Overpass-Antwort mit `osmtogeojson` umwandeln, dann `classify`, nicht klassifizierte verwerfen; Timeout per `AbortController` 70 s → `timeout`. **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** UI im Gelände-Panel: Knopf „Bestand laden“ (aktiv sobald ≥ 1 Teilfläche). Bei `siteAreaHa > MAX_LOAD_HA` Bestätigungsdialog `t('confirmLargeLoad', { ha })`. Ladeanzeige; bei `OverpassError` Meldung + „Erneut versuchen“; Projekt bleibt unverändert. Erfolg → `mergeExisting` per `store.set`; Zähler je Kategorie anzeigen; Quellenangabe „© OpenStreetMap-Mitwirkende“ bleibt sichtbar.
- [ ] **Step 6: Verify:** Gelände an den Nuthewiesen Potsdam (≈ 13.10, 52.37) umranden, laden → Bäume, Wege, Gräben sichtbar; DevTools „Offline“ → Laden zeigt Netzwerkfehler, Gelände bleibt; neu laden offline (nach Service-Worker-Installation) → Projekt inkl. Bestand wird angezeigt (Basiskarte ggf. leer).
- [ ] **Step 7: Commit** `feat: load and classify OSM existing features`

---

### Task 6: Bestand korrigieren und Sperrflächen

**Files:**
- Create: `src/existing/edit.ts`, `src/existing/editTool.ts`
- Modify: `src/main.ts`, `src/map/projectLayers.ts` (Auswahl-Hervorhebung), `src/i18n/de.ts`
- Test: `src/existing/edit.test.ts`

**Interfaces:**
- Consumes: `DrawController`, `Store<Project>`, `ExistingFeature`.
- Produces (rein, `edit.ts`): `addExisting(p, geom: GeoJSON.Geometry, kind: ExistingKind): Project` (source `'user'`), `removeExisting(p, id): Project`, `setPublic(p, id, isPublic: boolean): Project`, `updateExistingGeometry(p, id, geom): Project`. Ändern eines OSM-Objekts setzt `tags['ogm:edited'] = 'yes'`. Gelöschte OSM-Objekte werden als `osmId` in `p.existing` mit `kind` unverändert, aber Property `deleted: true` gehalten, damit `mergeExisting` sie nicht zurückholt → `ExistingProps` um `deleted?: boolean` erweitern; `renderProject` blendet `deleted` aus; `mergeExisting` verwirft OSM-Objekte, deren `osmId` als gelöscht markiert ist.

- [ ] **Step 1: Failing tests**
```ts
test('setPublic markiert OSM-Weg als bearbeitet', () => {
  const p = setPublic(projWith(osmPath), osmPath.properties.id, false);
  expect(p.existing[0].properties).toMatchObject({ public: false, tags: expect.objectContaining({ 'ogm:edited': 'yes' }) });
});
test('gelöschtes OSM-Objekt kommt beim Neuladen nicht zurück', () => {
  const p = removeExisting(projWith(osmHouseOld), osmHouseOld.properties.id);
  const m = mergeExisting(p, [osmHouseOld]);
  expect(m.existing.filter(f => !f.properties.deleted)).toHaveLength(0);
});
test('Sperrfläche hinzufügen', () => {
  const p = addExisting(newProject(), square(0, 0, 0.001), 'blocked');
  expect(p.existing[0].properties).toMatchObject({ kind: 'blocked', source: 'user' });
});
```
- [ ] **Step 2:** FAIL. **Step 3:** implementieren (inkl. Anpassung `mergeExisting`). **Step 4:** PASS.
- [ ] **Step 5:** Werkzeug „Bestand“: Tippen wählt Objekt (Trefferradius 20 px für Touch) → Panel zeigt Art, Quelle, bei Wegen Schalter „öffentlich“, Knöpfe „Löschen“, „Form ändern“. Panel-Knöpfe „Hinzufügen“: Baum (Punkt), Baumgruppe/Wald, Hecke, Wasser, Graben, Sandkuhle, Gebäude, **Sperrfläche** – nutzen `DrawController`. Alles über Store → Undo.
- [ ] **Step 6: Verify:** Weg auf „nicht öffentlich“ schalten, OSM-Haus löschen, Sperrfläche zeichnen, Bestand neu laden → Änderungen bleiben; Undo nimmt jede Änderung einzeln zurück.
- [ ] **Step 7: Commit** `feat: edit existing features and blocked areas`

---

### Task 7: Flächen- und Formprüfung, Zielwahl

**Files:**
- Modify: `src/site/check.ts`, `src/ui/sitePanel.ts`, `src/ui/shell.ts` (Statuszeile), `src/i18n/de.ts`
- Test: `src/site/check.test.ts`

**Interfaces:**
- Consumes: `Project`, `Target`, `siteAreaHa`.
- Produces:
```ts
export const HA_PER_LOOP = { standard: 25, par3: 8 } as const;   // Spec §6.1
export const CORRIDOR = { standard: { lengthM: 350, widthM: 60 },  // Par 5 als Dogleg (Planer), C1
                          par3:     { lengthM: 230, widthM: 60 } }; // B3 Par 3 max
export interface SiteCheck { grossHa: number; netHa: number; forestHa: number;
  longestCorridorM: number; errors: string[] }
export type Light = 'green' | 'yellow' | 'red';
export function checkSite(p: Project): SiteCheck;
export function corridorLength(area: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>, widthM: number): number;
export function rateTarget(c: SiteCheck, t: Target): { light: Light; reasons: string[] };
```
Regeln (Designer-Entscheidung): `netHa` = Vereinigung `site` minus Vereinigung aus `building`, `water`, `blocked` (Polygone) und Wegen gepuffert um `widthM / 2` (nicht gelöscht); Wald zählt zur Nettofläche, `forestHa` = Schnitt Wald ∩ site. `rateTarget`: `need = HA_PER_LOOP[profile] × holes / 9`; grün `netHa ≥ need` **und** Korridor ok; gelb `netHa ≥ 0.8 × need` und Korridor ok; sonst rot. Korridor ok = `corridorLength(net, widthM) ≥ lengthM` (Profilwerte). `reasons` deutsch, mit Zahlen. Ungültige Geometrie → `errors` gefüllt, Werte 0, kein Throw.

`corridorLength`-Verfahren (frei, Vorschlag): Nettofläche um `-widthM/2` nach innen puffern; für Richtungen 0°…170° in 10°-Schritten parallele Linien im Abstand 20 m über die bbox legen, mit der Fläche schneiden, längstes Innenstück liefern.

- [ ] **Step 1: Failing tests** (Helfer `rect(lng, lat, widthM, heightM)` in `src/test/geo.ts`)
```ts
test('überlappende Teilflächen nicht doppelt', () => {
  const p = projWithSite([rect(13, 52, 500, 500), rect(13, 52, 500, 500)]);
  expect(checkSite(p).grossHa).toBeCloseTo(25, 0);
});
test('Gebäude und Weg mindern Netto, Wald nicht', () => {
  const c = checkSite(projWithSite([rect(13, 52, 1000, 500)], [building100x100, forest200x200, path1000mWidth6]));
  expect(c.grossHa).toBeCloseTo(50, 0);
  expect(c.netHa).toBeCloseTo(50 - 1 - 0.6, 0);
  expect(c.forestHa).toBeCloseTo(4, 0);
});
test('Korridor: langes Rechteck ja, Quadrat nein', () => {
  expect(corridorLength(rect(13, 52, 700, 120), 60)).toBeGreaterThan(350);
  expect(corridorLength(rect(13, 52, 250, 250), 60)).toBeLessThan(350);
});
test('Ampel 18 Loch', () => {
  const ok = { grossHa: 60, netHa: 55, forestHa: 0, longestCorridorM: 600, errors: [] };
  expect(rateTarget(ok, { holes: 18, profile: 'standard' }).light).toBe('green');
  expect(rateTarget({ ...ok, netHa: 42 }, { holes: 18, profile: 'standard' }).light).toBe('yellow');
  expect(rateTarget({ ...ok, longestCorridorM: 300 }, { holes: 18, profile: 'standard' }).light).toBe('red');
});
test('sich selbst schneidendes Polygon → errors, kein Throw', () => {
  expect(checkSite(projWithSite([bowtie])).errors.length).toBeGreaterThan(0);
});
```
- [ ] **Step 2:** FAIL. **Step 3:** implementieren (`longestCorridorM` in `checkSite` mit `CORRIDOR.standard.widthM` berechnen; `rateTarget` vergleicht mit Profillänge). **Step 4:** PASS.
- [ ] **Step 5:** `sitePanel.ts`: nach jeder Änderung an `site`/`existing` (debounced 300 ms) Werte anzeigen: Brutto, Netto, davon Wald, längster Korridor; Tabelle der Ziele 9/18/27/36 Standard + 9 Par-3 mit Ampel und Gründen; Auswahl setzt `target` per Store (auch bei Rot erlaubt; bei Rot Hinweistext „Fläche reicht laut Richtwert nicht – du kannst trotzdem planen“). Statuszeile: `t('statusHoles', { n: 0, target })` + Netto-ha.
- [ ] **Step 6: Verify:** Nuthewiesen-Gelände: Werte plausibel (Netto < Brutto), Ziel 18 wählen, neu laden → Ziel bleibt; schmalen Streifen zeichnen → Korridor-Grund erscheint.
- [ ] **Step 7: Commit + Push** `feat: site area and corridor check with target selection` → Actions-Lauf grün, Pages-Version testen (Handy: installieren, Gelände zeichnen).

---

## Nicht in diesem Plan (folgt in Plan 2/3)

Loch-, Mess-, Clubhaus-, Range-, Weg-Werkzeug; Regeltabelle und Live-Hinweise; Merkmale; Bewertung; Lupe beim Ziehen und Kartendrehung (gehören zum Griff-System des Loch-Werkzeugs); CORS-Proxy (nur falls in Task 2 nötig geworden).
