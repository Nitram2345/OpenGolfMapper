# Plan 2 – Löcher und Regeln – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Löcher werkzeugorientiert ziehen, umklicken (Par 3/4/5), verschieben, zum Dogleg biegen – mit Live-Regelprüfung, Hinweis-Markern, ignorierbaren Meldungen, Hinweisliste, Lupe, Kartendrehung, Messwerkzeug und änderbaren Regelwerten.

**Architecture:** Löcher sind schlanke Daten im `Project` (Abschlag, Knickpunkte, Grün, Par); alle Formen (Fairway, Abschläge, Grün-Ellipse, Landezone) werden rein funktional daraus berechnet. Ein eigenes, kleines Griff-System auf MapLibre-Ebene (kein Terra Draw) bewegt Abschlag/Knicke/Grün. Regeln sind eine datengetriebene Tabelle; reine Prüffunktionen erzeugen `Finding`s mit stabilem Schlüssel; ignorierte Schlüssel liegen im Projekt (undo-fähig).

**Tech Stack:** wie Plan 1 (Vite, TS strict, MapLibre 6, Turf 7 Einzelpakete, Vitest). Neue Turf-Pakete nach Bedarf (`@turf/line-intersect`, `@turf/point-to-line-distance`, `@turf/boolean-point-in-polygon` …).

**Spec:** `docs/superpowers/specs/2026-12-13-opengolfmapper-design.md` (§6.2 Loch-Werkzeug, §6.3 Regeln, §7 Bedienung) · Regeln: `docs/regeln/`

**Plan-Reihe:** 1 Fundament+Gelände (fertig) · **2 Löcher+Regeln (dieser)** · 3 Clubhaus, Range, Wege-Werkzeug, Merkmale, Bewertung.

## Global Constraints

- Alle Global Constraints aus Plan 1 gelten weiter (Deutsch über `t()`, Layout A ≥ 1024 px / B darunter, Touch ≥ 44 px, nur freie Dienste, keine Geheimnisse im Repo).
- **Werkzeuge sind „sticky“:** Ein gewähltes Werkzeug wirkt bei jedem Tipp, bis ein anderes gewählt oder „Werkzeug beenden“ gedrückt wird (Nutzervorgabe).
- **Regeln blockieren nie.** Jede Meldung ist ignorierbar; ignorierte bleiben in der Liste „bewusst ignoriert“ und sind wieder aktivierbar.
- **Rot nur für harte Konflikte:** C6 (kreuzende Spiellinien), B14 (öffentlichen Weg queren außerhalb der ersten 30 m nach dem hinteren Abschlag). Alles andere gelb.
- Strengerer von zwei widersprüchlichen Werten = gelb, lockererer = Grenze für Rot (B8 80 m gelb / 180 m rot; C9 100 m gelb).
- Projektdatei bleibt `schema: 1`; neue Felder sind **optional**, fehlende = Standard. `validateProject` prüft neue Felder und verwirft ungültige Einträge (wie bei `site`/`existing`).
- Jede Projektänderung über `store.set` (Undo); Ziehen eines Griffs = **ein** Undo-Schritt (Commit beim Loslassen, Vorschau ohne Historie via `{ history: false }`).
- Kein innerHTML mit Projekt-/OSM-/Nutzerdaten (Lochnamen!) – `textContent` oder Escaping.

## Standardwerte (aus Regeldateien + Designer-Entscheidungen)

| Schlüssel | Wert | Quelle |
|---|---|---|
| `defaultLengthM` | Par 3: 170 · Par 4: 360 · Par 5: 500 | B3-Mitte (Designer) |
| `parRangeM` | Par 3: 130–230 · Par 4: 280–430 · Par 5: 450–560 | B3 |
| `bendAtM` | 220 (neuer Knick bei Par 4/5) | C15-Mitte (Designer) |
| `fairwayWidthM` / `fairwayGreenWidthM` | 35 / 28 | C13 |
| `teeOffsetsM` | Par 3: [0, 10, 25] · Par 4/5: [0, 25, 60] | C14 |
| `greenRadiiM` | rx 15, ry 11 | C16 |
| `landingZoneM` | 180–260 ab hinterem Abschlag | C15 |
| C1 | Bahnabstand 60 m (Mittellinien), erste/letzte 60 m jeder Bahn ausgenommen | C1 (Clubhaus-Zone 50 m → Plan 3) |
| C2 | Landezone ↔ Nachbarbahn ≥ 70 m | C2 |
| C3 | Landezone und Grün ↔ öffentl. Weg / Gebäude ≥ 50 m | C3 |
| C4 | Spiellinie ↔ Gebäude ≥ 30 m | C4 |
| C5 | Abschlag ↔ Gebäude ≥ 25 m | C5 |
| C6 | Spiellinien kreuzen sich nicht (hart) | C6 |
| B14 | Spiellinie quert öffentl. Weg nur in den ersten 30 m nach hinterem Abschlag (hart) | B14 + Planer |
| B4 | Grün/Abschlag ↔ Stromleitungsachse ≥ 25 m; Spiellinie ↔ Mast ≥ 27 m; Notiz „mit Netzbetreiber klären“ | B4 |
| B12 | Hecke queren nur ≥ 100 m nach Abschlag und ≥ 30 m vor Grün | B12 |
| C17 | Abschlag/Grün ↔ Wald/Baumreihe ≥ 8 m | C17 |
| C18 | Abschlag/Grün ↔ Hecke ≥ halbe Breite + 8 m (Breite Standard 2 m) | C18 |
| C19 | Abschlag/Grün ↔ Einzelbaum ≥ Kronenradius + 2 m (Kronenradius Standard 4 m) | C19 |
| C20 | Abschlag/Grün ↔ Sand ≥ 2 m | C20 |
| C21 | Abschlag/Grün ↔ Graben ≥ 10 m | C21 |
| SITE | Abschlag, Grün und Spiellinie innerhalb des Geländes, nicht in Sperrfläche | Designer |
| B8/C9 | Weg Grün n → Abschlag n+1: > 80 m gelb, > 180 m rot | B8/C9 |
| LOOP | je 9er-Schleife: Länge 2.900–3.100 m, Par 35–37 | Spec §6.3 |
| C10 | Par-Mix je 9er: 2–3 Par 3 · 4–5 Par 4 · 1–3 Par 5 (Hälfte von C10, gerundet) | C10 (Designer) |
| C11 | keine zwei Par 3 hintereinander; höchstens 3 Bahnen nacheinander in ähnlicher Richtung (±30°) | C11 (Designer) |
| B10 | ≥ 6 benannte Signatur-Löcher (bei 18 Loch; anteilig je Ziel) | B10 |

„Spiellinie“ = Linie hinterer Abschlag → Knicke → Grünmitte.

## Review Focus

1. **Sehr viele Bestandsobjekte** (2.000 OSM-Features) → Live-Prüfung bleibt flüssig: Prüfung debounced 300 ms, Bestand einmal je Änderung in lokale Meter umgerechnet, Bounding-Box-Vorfilter. *(Test Task 5: 36 Löcher × 2.000 Objekte < 500 ms)*
2. **Griff ziehen am Handy** mit Finger über dem Punkt → Lupe zeigt den Punkt; Karte verschiebt sich dabei nicht; zwei Finger bewegen weiterhin die Karte. *(manuelle Prüfung Task 4, Punkt in Liste)*
3. **Undo während/nach Ziehen** → genau ein Schritt pro Zieh-Vorgang, keine Zwischenstände in der Historie. *(Test Task 3)*
4. **Alte Projektdatei ohne `holes`** und Datei mit kaputtem Loch → lädt, kaputtes Loch verworfen. *(Test Task 1)*
5. **Ignorierte Meldung, deren Ursache verschwindet und wiederkommt** → Schlüssel stabil (Regel + beteiligte IDs), bleibt ignoriert; verwaiste Schlüssel stören nicht. *(Test Task 7)*

---

## Dateistruktur

```
src/geo/metric.ts            lokale Meter-Projektion (aus check.ts extrahiert) + Distanz-Helfer
src/holes/model.ts           Hole-Typ, HOLE_DEFAULTS, neue Löcher, setPar, Knick +/- (rein)
src/holes/geometry.ts        Spiellinie, Länge, Fairway, Abschläge, Grün, Landezone (rein)
src/holes/holeLayers.ts      MapLibre-Layer für Löcher + Griffe
src/holes/holeCard.ts        Loch-Karte (Par, Name, Signatur, Reihenfolge, Löschen, Ausrichten)
src/holes/holeTool.ts        Loch-Werkzeug: Setzen, Griffe ziehen, Auswahl
src/ui/magnifier.ts          Lupe beim Ziehen
src/rules/table.ts           Regeltabelle (Werte, Text, Schwere, Notiz) + Overrides
src/rules/holeRules.ts       Prüfungen je Loch/Lochpaar/Bestand (rein)
src/rules/roundRules.ts      Prüfungen der Runde (rein)
src/rules/findings.ts        Finding-Typ, runChecks, ignorieren (rein)
src/rules/findingsUi.ts      Marker-Layer, Hinweis-Karte, Liste/Badge
src/rules/rulesSettings.ts   Regelwerte bearbeiten (Einstellungsdialog-Abschnitt)
src/measure/measureTool.ts   Messwerkzeug
```
Geändert: `src/project/model.ts`, `src/project/file.ts`, `src/ui/shell.ts` (ToolId, Badge), `src/main.ts`, `src/ui/sitePanel.ts` (Statuszeile), `src/i18n/de.ts`, `src/site/check.ts` (nutzt `geo/metric.ts`).

---

### Task 1: Lochmodell, Geometrie, Projektfelder

**Files:** Create `src/geo/metric.ts`, `src/holes/model.ts`, `src/holes/geometry.ts`; Modify `src/project/model.ts`, `src/project/file.ts`, `src/site/check.ts`; Test `src/holes/geometry.test.ts`, `src/holes/model.test.ts`, `src/project/file.test.ts`

**Interfaces – Produces:**
```ts
// geo/metric.ts
export type LngLat = [number, number];
export function localFrame(origin: LngLat): { toM(p: LngLat): [number, number]; toLngLat(m: [number, number]): LngLat };
export function distM(a: LngLat, b: LngLat): number;
export function bearingDeg(a: LngLat, b: LngLat): number;           // 0 = Nord, im Uhrzeigersinn
export function destination(a: LngLat, bearing: number, m: number): LngLat;
// holes/model.ts
export type Par = 3 | 4 | 5;
export interface Hole { id: string; number: number; par: Par; tee: LngLat; bends: LngLat[]; green: LngLat;
  name?: string; signature?: boolean }
export const HOLE_DEFAULTS: { defaultLengthM: Record<Par, number>; bendAtM: number };
export function newHole(p: Project, tee: LngLat, bearing: number): Hole;          // Par 3, Standardlänge, number = max+1
export function setPar(h: Hole, par: Par): Hole;   // Richtung Abschlag→erster Knick (bzw. Grün) bleibt; Gesamtlänge = defaultLength; Par 3 ohne Knicke; Par 4/5 genau ein Knick bei bendAtM, falls keiner vorhanden, sonst Knicke behalten und nur Grün auf Restlänge setzen
export function addBend(h: Hole): Hole;            // Mittelpunkt des längsten Segments
export function removeBend(h: Hole, index: number): Hole;
export function moveHoleNumber(holes: Hole[], id: string, dir: -1 | 1): Hole[];   // tauscht number mit Nachbar
export function deleteHole(holes: Hole[], id: string): Hole[];                      // nummeriert lückenlos neu
// holes/geometry.ts
export function playLine(h: Hole): GeoJSON.LineString;
export function lengthM(h: Hole): number;
export function teePoints(h: Hole): LngLat[];      // [hinten, standard, vorne] entlang der Spiellinie (teeOffsetsM)
export function greenPolygon(h: Hole): GeoJSON.Polygon;   // Ellipse rx 15 / ry 11, lange Achse entlang letztem Segment, 32 Stützpunkte
export function fairwayPolygon(h: Hole): GeoJSON.Polygon; // Puffer um Spiellinie, Breite 35 m → 28 m auf den letzten 60 m
export function landingZone(h: Hole): GeoJSON.LineString | null; // Teilstück 180–260 m; null wenn Bahn < 180 m
export function pointAtM(h: Hole, m: number): LngLat;
```
`Project` erhält `holes?: Hole[]`, `ignored?: string[]`, `ruleOverrides?: Record<string, number>`. `check.ts` nutzt `localFrame` statt eigener Umrechnung (gleiches Ergebnis, bestehende Tests grün).

- [ ] **Step 1: Failing tests**
```ts
// geometry.test.ts
const tee: LngLat = [13.1, 52.37];
test('neues Loch: Par 3, 170 m, Richtung Ost', () => {
  const h = newHole(newProject(), tee, 90);
  expect(h.par).toBe(3); expect(lengthM(h)).toBeCloseTo(170, 0);
  expect(bearingDeg(h.tee, h.green)).toBeCloseTo(90, 0); expect(h.number).toBe(1);
});
test('setPar 4 → 360 m mit Knick bei 220 m, Par 3 → ohne Knick', () => {
  const h4 = setPar(newHole(newProject(), tee, 0), 4);
  expect(lengthM(h4)).toBeCloseTo(360, 0); expect(h4.bends).toHaveLength(1);
  expect(distM(h4.tee, h4.bends[0])).toBeCloseTo(220, 0);
  expect(setPar(h4, 3).bends).toHaveLength(0);
});
test('Dogleg: Länge folgt den Knicken', () => {
  const h = { ...setPar(newHole(newProject(), tee, 0), 4) };
  h.bends = [destination(h.tee, 0, 200)]; h.green = destination(h.bends[0], 90, 150);
  expect(lengthM(h)).toBeCloseTo(350, 0);
});
test('Abschläge Par 4: 0/25/60 m entlang der Linie', () => {
  const pts = teePoints(setPar(newHole(newProject(), tee, 0), 4));
  expect(distM(pts[0], pts[1])).toBeCloseTo(25, 0); expect(distM(pts[0], pts[2])).toBeCloseTo(60, 0);
});
test('Landezone 180–260 m, kurze Bahn ohne', () => {
  const lz = landingZone(setPar(newHole(newProject(), tee, 0), 4))!;
  expect(distM(tee, lz.coordinates[0] as LngLat)).toBeCloseTo(180, 0);
  expect(landingZone(newHole(newProject(), tee, 0))).toBeNull();
});
test('Fairway ungefähr 35 m breit', () => {
  const h = setPar(newHole(newProject(), tee, 0), 4);
  const areaM2 = area(fairwayPolygon(h));
  expect(areaM2).toBeGreaterThan(360 * 28); expect(areaM2).toBeLessThan(360 * 40);
});
// model.test.ts
test('deleteHole nummeriert neu, moveHoleNumber tauscht', () => {
  let p = newProject(); const a = newHole(p, tee, 0); p = { ...p, holes: [a] };
  const b = newHole(p, tee, 90); const hs = [a, b];
  expect(moveHoleNumber(hs, b.id, -1).find(h => h.id === b.id)!.number).toBe(1);
  expect(deleteHole(hs, a.id)[0].number).toBe(1);
});
// file.test.ts (ergänzen)
test('alte Datei ohne holes lädt; kaputtes Loch wird verworfen', () => {
  const p = newProject();
  expect(parseProjectFile(JSON.stringify(p)).holes ?? []).toEqual([]);
  const bad = { ...p, holes: [{ id: 'x' }, validHoleFixture] };
  expect(parseProjectFile(JSON.stringify(bad)).holes).toHaveLength(1);
});
```
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implementieren (`validateProject`: Loch gültig = UUID-id, number Ganzzahl ≥ 1, par ∈ {3,4,5}, tee/green endliche Koordinaten, bends Array davon, name String ≤ 60 Zeichen optional; `ignored` String-Array; `ruleOverrides` Zahlenwerte). **Step 4:** `npm test` → PASS (alle alten Tests grün).
- [ ] **Step 5: Commit** `feat: hole model, geometry and optional project fields`

---

### Task 2: Löcher darstellen, Loch-Karte, Statuszeile

**Files:** Create `src/holes/holeLayers.ts`, `src/holes/holeCard.ts`; Modify `src/map/projectLayers.ts` (ruft `renderHoles`), `src/ui/sitePanel.ts` (Statuszeile), `src/i18n/de.ts`; Test `src/holes/holeCard.test.ts`

**Interfaces – Produces:**
- `renderHoles(map, holes: Hole[], opts: { selectedId: string | null; previewId?: string | null }): void` – Quellen/Layer `ogm-holes-fairway` (Füllung grün, 0.45; Vorschau 0.25), `ogm-holes-green` (hellgrün, Kontur dunkel), `ogm-holes-tees` (weiße Kreise, 3 je Loch), `ogm-holes-line` (gestrichelt), `ogm-holes-lz` (Landezone, gelb gestrichelt, nur ausgewähltes Loch), `ogm-holes-label` (Symbol „7 · P4“ am Abschlag; Text über `text-field` aus Properties, keine HTML-Einfügung), `ogm-holes-handles` (Kreise r 9 px mit weißem Rand, nur ausgewähltes Loch: Abschlag, Knicke, Grün; Property `role: 'tee'|'bend'|'green'`, `index`). Alle Loch-Layer **über** Bestand-Layern.
- `holeSummary(holes: Hole[]): { count: number; par: number; lengthM: number }` (rein, in `holeCard.ts`).
- `createHoleCard(el: HTMLElement, store: Store<Project>, map: maplibregl.Map, getSelected: () => string | null, onDeleted: () => void): { render(): void }` – zeigt: „Loch {n}“, Länge m, Par-Knöpfe 3/4/5 (aktiv markiert, `setPar`), Name (Input, max 60), Schalter „Signatur-Loch“, Knöpfe „Knick +“, „Knick –“ (letzten entfernen), „Nummer ↑/↓“, „Ausrichten“ (`map.easeTo({ bearing: bearingDeg(tee, green) })` – Bahn zeigt nach oben), „Löschen“ (mit `confirm`). Jede Änderung via `store.set`.
- Statuszeile (Layout A/B): `t('statusHolesPar', { n, target, par, km })` → „Löcher 7/18 · Par 27 · 2,4 km · Netto 52 ha“.

- [ ] **Step 1: Failing test**
```ts
test('holeSummary', () => {
  const p = newProject(); const a = newHole(p, [13.1, 52.37], 0); const b = setPar(newHole({ ...p, holes: [a] }, [13.11, 52.37], 0), 4);
  expect(holeSummary([a, b])).toEqual({ count: 2, par: 7, lengthM: expect.closeTo(530, 0) });
});
```
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5: Verify (Browser):** Testloch per DevTools-Konsole nicht nötig – Darstellung wird in Task 3 sichtbar; hier `npm run build` grün.
- [ ] **Step 6: Commit** `feat: render holes, hole card and status summary`

---

### Task 3: Loch-Werkzeug – Setzen und Griffe ziehen

**Files:** Create `src/holes/holeTool.ts`; Modify `src/ui/shell.ts` (`ToolId` + `'hole'`, Icon ⛳, `toolHole`), `src/main.ts`, `src/i18n/de.ts`; Test `src/holes/holeTool.test.ts`

**Interfaces:**
- Consumes: `newHole`, `setPar`, `renderHoles`, `createHoleCard`, `Store` (`set(fn, { history: false })`).
- Produces: `createHoleTool(store, shell, map): { enter(): void; exit(): void; selected(): string | null }`; rein: `applyDrag(h: Hole, role: 'tee'|'bend'|'green', index: number, to: LngLat): Hole`; `commitDrag(store: Store<Project>, before: Project, after: Project): void` (setzt ohne Historie auf `before` zurück, schreibt dann `after` mit Historie).

**Verhalten (sticky):**
- Werkzeug aktiv → `map.dragPan.disable()` und `map.doubleClickZoom.disable()` (beim Verlassen wieder an). Zwei-Finger-Gesten (Zoom/Drehen/Verschieben) bleiben.
- **Tipp auf freie Fläche + Ziehen:** Abschlag = Startpunkt; Richtung = Ziehrichtung; während des Ziehens schwebt Par 3 in Standardlänge als Vorschau (`previewId`), Länge im Panel live; Loslassen legt das Loch an (ein `store.set`). Tipp ohne Ziehen (< 8 px) → Richtung = aktuelle Kartenrichtung „nach oben“ (`map.getBearing()`). Neues Loch wird ausgewählt; Werkzeug bleibt aktiv – nächster Tipp auf freie Fläche setzt das nächste Loch.
- **Tipp auf ein Loch** (Fairway/Grün/Abschlag, Trefferradius 20 px) → auswählen, Loch-Karte im Panel.
- **Griff ziehen** (Abschlag/Knick/Grün des ausgewählten Lochs): Vorschau via `store.set(..., { history: false })` je Bewegung, beim Loslassen Zustand vor dem Ziehen wiederherstellen und Endzustand mit **einem** `store.set` (mit Historie) schreiben.
- Panel ohne Auswahl: Hinweis „Auf die Karte tippen und in Spielrichtung ziehen“ + „Werkzeug beenden“.

- [ ] **Step 1: Failing tests**
```ts
test('applyDrag green verschiebt nur Grün', () => {
  const h = setPar(newHole(newProject(), [13.1, 52.37], 0), 4);
  const g = applyDrag(h, 'green', 0, [13.105, 52.373]);
  expect(g.green).toEqual([13.105, 52.373]); expect(g.tee).toEqual(h.tee); expect(g.bends).toEqual(h.bends);
});
test('applyDrag bend index', () => {
  const h = addBend(setPar(newHole(newProject(), [13.1, 52.37], 0), 5));
  expect(applyDrag(h, 'bend', 1, [1, 2]).bends[1]).toEqual([1, 2]);
});
test('Ziehen = ein Undo-Schritt', () => {
  const s = createStore({ ...newProject(), holes: [setPar(newHole(newProject(), [13.1, 52.37], 0), 4)] });
  const before = s.get();
  for (const x of [13.101, 13.102, 13.103]) s.set(p => ({ ...p, holes: [applyDrag(p.holes![0], 'green', 0, [x, 52.373])] }), { history: false });
  s.replaceKeepHistory?.(before); // falls vorhanden – sonst: Store-Helfer `commitDrag(before, after)` in holeTool.ts testen
  s.set(p => ({ ...before, holes: [applyDrag(before.holes![0], 'green', 0, [13.103, 52.373])] }));
  s.undo(); expect(s.get()).toEqual(before);
});
```
(Hinweis an Implementierer: Wenn `Store` keine Möglichkeit bietet, ohne Historie auf `before` zurückzusetzen, ergänze `set(fn, { history: false })`-basiert eine kleine Funktion `commitDrag(store, before, after)` in `holeTool.ts` und teste diese statt `replaceKeepHistory`.)
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5: Verify (Browser, Implementierer mit CDP-Klicks oder manuell):** Loch ziehen → Par 3 erscheint; zweites Loch direkt danach; Grün ziehen; Rückgängig nimmt das ganze Ziehen zurück; Karte verschiebt sich beim Ziehen nicht.
- [ ] **Step 6: Commit** `feat: sticky hole tool with draggable handles`

---

### Task 4: Lupe, Knicke, Kartendrehung

**Files:** Create `src/ui/magnifier.ts`; Modify `src/holes/holeTool.ts`, `src/holes/holeCard.ts`, `src/map/createMap.ts` (falls `preserveDrawingBuffer` nötig); Test – (UI; manuelle/CDP-Prüfung)

**Interfaces – Produces:** `createMagnifier(map: maplibregl.Map): { show(point: { x: number; y: number }): void; hide(): void }` – runde Lupe Ø 120 px, Faktor 2, **60 px über** dem Finger (bei Rand oben: darunter), Fadenkreuz in der Mitte; Bild per `drawImage` aus `map.getCanvas()` im `render`-Event. Nur bei Touch-Zeigern (`pointerType === 'touch'`) und nur während Griff-Ziehen oder Lochsetzen.

- [ ] **Step 1:** Lupe implementieren; falls die Leinwand leer kopiert wird: `canvasContextAttributes: { preserveDrawingBuffer: true }` in `createMap` setzen (Kommentar mit Grund).
- [ ] **Step 2:** Loch-Karte „Knick +“/„Knick –“ verdrahten (`addBend`/`removeBend`), Griffe aktualisieren.
- [ ] **Step 3:** „Ausrichten“ prüfen: Bahn zeigt danach nach oben (Abschlag unten).
- [ ] **Step 4: Verify:** DevTools-Gerätemodus mit Touch: Griff ziehen → Lupe sichtbar, folgt dem Finger, verschwindet beim Loslassen; Desktop-Maus → keine Lupe. Dogleg: Par 4 → Knick seitlich ziehen → Fairway knickt.
- [ ] **Step 5: Commit** `feat: magnifier, bend editing and align-to-hole rotation`

---

### Task 5: Regeltabelle und Loch-Prüfungen

**Files:** Create `src/rules/table.ts`, `src/rules/findings.ts`, `src/rules/holeRules.ts`; Test `src/rules/holeRules.test.ts`

**Interfaces – Produces:**
```ts
// table.ts
export interface RuleDef { id: string; titleKey: string; values: Record<string, number>; severity: 'warn' | 'hard';
  reasonKey: string; noteKey?: string }
export const RULES: RuleDef[];                                  // alle Zeilen der Standardwert-Tabelle oben
export function ruleValue(p: Project, ruleId: string, key: string): number;   // ruleOverrides[`${ruleId}.${key}`] ?? Standard
// findings.ts
export interface Finding { key: string; ruleId: string; severity: 'warn' | 'hard'; at: LngLat; holeIds: string[];
  messageKey: string; vars: Record<string, string | number> }   // vars u. a. ist, soll
export function findingKey(ruleId: string, ids: string[]): string;  // `${ruleId}:${ids.sort().join('+')}` (stabil, unabhängig von Zahlen)
export function runChecks(p: Project): Finding[];                   // holeRules + roundRules (Task 6)
// holeRules.ts
export function checkHoles(p: Project): Finding[];
```
Regeln gemäß Tabelle: B3, C1, C2, C3, C4, C5, C6 (hart), B14 (hart), B4, B12, C17–C21, SITE. Einzelregeln je Bestandsobjekt erzeugen höchstens **ein** Finding je (Regel, Loch, Objekt); `at` = Ort des geringsten Abstands. Gelöschte Bestandsobjekte (`deleted`) ignorieren. Abstände in lokalen Metern (`localFrame` mit Ursprung = erster Abschlag), Bestand je Lauf einmal umrechnen, BBox-Vorfilter (Objekt weiter als 100 m von Loch-BBox → überspringen).

- [ ] **Step 1: Failing tests** (Fixtures in `src/test/holes.ts`: `holeAt(tee, bearing, par)`, Gebäude/Weg/Baum-Fixtures)
```ts
test('B3: Par 4 mit 250 m → Hinweis mit ist/soll', () => {
  const f = checkHoles(projWithHoles([withLength(holeAt(T, 0, 4), 250)])).find(x => x.ruleId === 'B3')!;
  expect(f.severity).toBe('warn'); expect(f.vars).toMatchObject({ ist: 250, soll: '280–430' });
});
test('C6: kreuzende Spiellinien → hart', () => {
  const a = holeAt(T, 0, 4), b = holeAt(destination(T, 135, 150), 270, 4);  // kreuzt a
  expect(checkHoles(projWithHoles([a, b])).some(x => x.ruleId === 'C6' && x.severity === 'hard')).toBe(true);
});
test('C1: parallele Bahnen 40 m auseinander → Hinweis, 70 m → keiner', () => {
  const a = holeAt(T, 0, 4);
  expect(checkHoles(projWithHoles([a, holeAt(destination(T, 90, 40), 0, 4)])).some(x => x.ruleId === 'C1')).toBe(true);
  expect(checkHoles(projWithHoles([a, holeAt(destination(T, 90, 70), 0, 4)])).some(x => x.ruleId === 'C1')).toBe(false);
});
test('B14: öffentlicher Weg 20 m vor Abschlag erlaubt, bei 150 m hart', () => {
  const h = holeAt(T, 0, 4);
  expect(checkHoles(projWith([h], [publicPathAcross(h, 20)])).some(x => x.ruleId === 'B14')).toBe(false);
  expect(checkHoles(projWith([h], [publicPathAcross(h, 150)])).find(x => x.ruleId === 'B14')?.severity).toBe('hard');
});
test('C19: Grün 4 m neben Einzelbaum → Hinweis', () => {
  const h = holeAt(T, 0, 3);
  expect(checkHoles(projWith([h], [treeAt(destination(h.green, 90, 15 + 4))])).some(x => x.ruleId === 'C19')).toBe(true);
});
test('B12: Hecke 50 m nach Abschlag → Hinweis, 150 m → keiner', () => { /* analog mit hedgeAcross(h, m) */ });
test('gelöschter Bestand zählt nicht', () => { /* building deleted:true direkt neben Abschlag → kein C5 */ });
test('Override ändert Grenze', () => {
  const p = { ...projWithHoles([holeAt(T, 0, 4), holeAt(destination(T, 90, 55), 0, 4)]), ruleOverrides: { 'C1.minM': 50 } };
  expect(checkHoles(p).some(x => x.ruleId === 'C1')).toBe(false);
});
test('Performance: 36 Löcher × 2000 Objekte < 500 ms', () => { /* generierte Fixtures, performance.now() */ });
```
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5: Commit** `feat: rule table and per-hole checks`

---

### Task 6: Rundenprüfungen

**Files:** Create `src/rules/roundRules.ts`; Modify `src/rules/findings.ts` (`runChecks` vereinigt); Test `src/rules/roundRules.test.ts`

**Interfaces – Produces:** `checkRound(p: Project): Finding[]` – Regeln B8/C9 (Weg Grün n → Abschlag n+1, Luftlinie), LOOP (je 9er-Schleife nach Nummern 1–9, 10–18, …; nur vollständige Schleifen), C10 (je vollständige Schleife), C11, B10 (`ceil(6 × holes/18)` benannte Signatur-Löcher, nur wenn Ziel gesetzt und alle Löcher gesetzt), B1/B2 nur bei Ziel 18 und 18 Löchern. `at` = betroffenes Grün bzw. Abschlag Loch 1 bei Gesamtregeln.

- [ ] **Step 1: Failing tests**
```ts
test('B8: 120 m Weg → gelb, 200 m → rot', () => { /* zwei Löcher, Abschlag 2 in 120 / 200 m Abstand zu Grün 1 */ });
test('C11: zwei Par 3 hintereinander → Hinweis', () => { /* Loch 1 und 2 Par 3 */ });
test('LOOP: 9 Löcher Par 33 → Hinweis mit ist 33, soll 35–37', () => {});
test('unvollständige Schleife → keine LOOP/C10-Meldung', () => {});
test('B10: Ziel 18, 18 Löcher, 4 Signatur → Hinweis', () => {});
```
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5: Commit** `feat: round checks (walks, loops, par mix, variety, signature count)`

---

### Task 7: Hinweise anzeigen und ignorieren

**Files:** Create `src/rules/findingsUi.ts`; Modify `src/rules/findings.ts` (ignore-Funktionen), `src/ui/shell.ts` (Badge), `src/main.ts`, `src/i18n/de.ts` (Texte aller Regeln: Titel, Meldung mit `{ist}`/`{soll}`, Begründung, Notiz); Test `src/rules/findings.test.ts`

**Interfaces – Produces:**
- rein: `ignoreFinding(p, key): Project`, `unignoreFinding(p, key): Project`, `splitFindings(fs: Finding[], ignored: string[]): { open: Finding[]; ignored: Finding[] }`.
- `Shell.setFindings(open: number, hard: number, ignored: number, onOpen: () => void): void` – Badge „⚠ n“ (rot, wenn `hard > 0`) in der Statuszeile beider Layouts; Klick → Liste.
- `createFindingsUi(map, store, shell): void` – läuft bei jeder Store-Änderung (debounced 300 ms) `runChecks`; Layer `ogm-findings` (Kreis gelb/rot mit „!“, nur offene); Tipp auf Marker → Hinweis-Karte (Dialog): Regel-Titel, Meldung, Begründung, ggf. Notiz, Knöpfe „Ignorieren“ / „Schließen“; Liste (Dialog): Abschnitte „Offen“ und „Bewusst ignoriert“, Tipp auf Eintrag zoomt zur Stelle, bei ignorierten Knopf „Wieder prüfen“. Alle Texte per `textContent`.

- [ ] **Step 1: Failing tests**
```ts
test('ignorieren ist undo-fähig und stabil', () => {
  const s = createStore(projWithHoles([holeAt(T, 0, 4), holeAt(destination(T, 90, 40), 0, 4)]));
  const f = runChecks(s.get()).find(x => x.ruleId === 'C1')!;
  s.set(p => ignoreFinding(p, f.key));
  expect(splitFindings(runChecks(s.get()), s.get().ignored ?? []).ignored.map(x => x.key)).toContain(f.key);
  s.set(p => ({ ...p, holes: p.holes!.map(h => ({ ...h, green: destination(h.green, 0, 5) })) })); // Ursache bleibt
  expect(splitFindings(runChecks(s.get()), s.get().ignored!).open.some(x => x.key === f.key)).toBe(false);
  s.undo(); s.undo(); expect(s.get().ignored ?? []).not.toContain(f.key);
});
```
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5: Verify (Browser):** zwei Löcher zu eng → gelbe Marker; kreuzen → rot, Badge rot; Ignorieren → Marker weg, Liste zeigt „Bewusst ignoriert“; „Wieder prüfen“ holt ihn zurück; Undo funktioniert.
- [ ] **Step 6: Commit** `feat: findings markers, card, list and ignore`

---

### Task 8: Regelwerte bearbeiten

**Files:** Create `src/rules/rulesSettings.ts`; Modify `src/ui/settings.ts` (Abschnitt „Regeln“ bzw. eigener Dialog aus dem Menü), `src/i18n/de.ts`; Test `src/rules/table.test.ts`

**Interfaces – Produces:** `setRuleOverride(p: Project, ruleKey: string, value: number | null): Project` (null = Standard wiederherstellen; nur endliche Zahlen ≥ 0); Dialog „Regeln“ (im Menü): Tabelle je Regel: Kennung, Titel, Wertfelder (Zahl, Einheit), Standard daneben, „Zurücksetzen“; Notiz (z. B. B4 „mit Netzbetreiber klären“). Werte gelten **pro Projekt** (`ruleOverrides`) – Begründung: jedes Gelände/jeder Auftraggeber anders.

- [ ] **Step 1: Failing test**
```ts
test('Override setzen/zurücksetzen, ungültig ignoriert', () => {
  let p = setRuleOverride(newProject(), 'C1.minM', 50); expect(ruleValue(p, 'C1', 'minM')).toBe(50);
  p = setRuleOverride(p, 'C1.minM', -3); expect(ruleValue(p, 'C1', 'minM')).toBe(50);
  p = setRuleOverride(p, 'C1.minM', null); expect(ruleValue(p, 'C1', 'minM')).toBe(60);
});
```
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5: Commit** `feat: per-project rule value editing`

---

### Task 9: Messwerkzeug

**Files:** Create `src/measure/measureTool.ts`; Modify `src/ui/shell.ts` (`ToolId` + `'measure'`, Icon 📏, `toolMeasure`), `src/main.ts`, `src/i18n/de.ts`; Test `src/measure/measureTool.test.ts`

**Interfaces – Produces:** rein `measureLabels(pts: LngLat[]): { segmentsM: number[]; totalM: number }`; `createMeasureTool(map, shell): { enter(); exit() }` – sticky: jeder Tipp fügt Punkt hinzu; Linie + Beschriftung je Segment (m) und Summe im Panel; Knöpfe „Neu“ (leeren), „Letzten Punkt entfernen“, „Werkzeug beenden“. Nicht im Projekt gespeichert (keine Undo-Einträge).

- [ ] **Step 1: Failing test**
```ts
test('measureLabels', () => {
  const a: LngLat = [13.1, 52.37], b = destination(a, 0, 100), c = destination(b, 90, 50);
  const r = measureLabels([a, b, c]);
  expect(r.segmentsM.map(Math.round)).toEqual([100, 50]); expect(Math.round(r.totalM)).toBe(150);
});
```
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5: Commit + Push** `feat: measure tool` → `git push` (Branch, nicht main).

---

## Nicht in diesem Plan (Plan 3)

Clubhaus/Range-Werkzeuge und deren Regeln (B5–B7, C7, C8, B15-Zone 50 m), Weg-verlegen-Werkzeug, Merkmal-Erkennung, Signatur-Punkte, Bewertung, Baukosten (V2).
