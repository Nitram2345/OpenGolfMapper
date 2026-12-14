# Plan 3 – Clubhaus-Regeln, verlegte Wege, Merkmale, Bewertung

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Anlagen (Clubhaus, Range) in die Regelprüfung einbinden, verlegte öffentliche Wege kennzeichnen, Merkmale je Bahn erkennen und den Platz am Ende bewerten.

**Architecture:** Alles bleibt rein funktional über dem `Project`-Modell: neue Regeldatei `clubRules.ts` hängt an `runChecks`, Merkmal-Erkennung als Detektor-Liste (`features/detect.ts`), Bewertung als reine Funktion (`score/score.ts`) über Projekt + Befunde + Merkmale. UI nach dem Muster des Hinweis-Werkzeugs (`ToolId`, rechtes Panel in Layout A, Dialog in Layout B).

**Tech Stack:** Vite 8, TypeScript strict, Vitest, MapLibre GL 6, kein UI-Framework.

**Spec:** `docs/superpowers/specs/2026-12-13-opengolfmapper-design.md` (§6.2 Weg-Werkzeug/Clubhaus/Range, §6.3, §6.4, §6.5). Regeln: `docs/regeln/2-planer-festlegungen.md`, `docs/regeln/3-golfplatzbau-faustregeln.md`.

## Global Constraints

- Alle Global Constraints aus Plan 1 und 2 gelten weiter: Deutsch über `t()`, Layout A ≥ 1024 px / B darunter, Touch ≥ 44 px, nur freie Dienste, keine Geheimnisse im Repo, kein innerHTML mit Projekt-/OSM-/Nutzerdaten, jede Projektänderung über `store.set` (Undo), Werkzeuge sticky.
- **Regeln blockieren nie**; jedes Ignorieren verlangt einen Grund. Nicht ignorierbar bleibt nur B3MAX.
- **Rot nur für harte Konflikte:** C6, B14, B3MAX, B8 > 180 m (× Wegfaktor) und neu **B5 > 100 m** (lockererer Wert von B5/B7). Alles andere gelb.
- Projektdatei bleibt `schema: 1`; neue Felder optional, `validateProject` verwirft ungültige.
- Neue Regeln nur mit Werten in `RULES` (änderbar im Regeln-Dialog, Feldlabels `ruleField_*`).
- Fehlt die nötige Anlage (kein Clubhaus / keine Range), wird die zugehörige Regel **still übersprungen** – kein Hinweis „Clubhaus fehlt“.

## Standardwerte

| Regel | Wert | Quelle |
|---|---|---|
| B5 | Clubhaus ↔ Range-Abschlag ↔ Tee 1: je ≤ 100 m (rot darüber) | B5 |
| B7 | Tee 1 ≤ 80 m vom Clubhaus und ≤ 80 m vom Range-Abschlag; Grün 18 ≤ 80 m vom Clubhaus | B7 |
| C8 | je 9er-Schleife k: erster Abschlag und letztes Grün ≤ 80 m vom Clubhaus (ersetzt B7 „Grün 9 / Tee 10“, gilt auch für 27/36) | C8 + B7 |
| B6/C7 | Spiellinie ↔ Range-Fläche ≥ 20 m; öffentlicher Weg ↔ Range-Fläche ≥ 40 m | B6, C7 |
| B15 | Radius 250 m um Clubhaus: C1-Bahnabstand 50 m statt 60 m | B15 |
| Range-Abschlag | Mittelpunkt der kurzen Rechteckseite (aus `orientedSizeM`-Rechteck) näher am Clubhaus | Designer |
| Abstand zu Clubhaus | zum Clubhaus-Polygonrand (0 innerhalb) | Designer |

## Review Focus

1. **Projekt ohne Clubhaus/Range** → keine neuen Hinweise, keine Fehler. *(Test Task 1)*
2. **Mehrere Clubhäuser/Ranges** → nächstes Clubhaus bzw. nächste Range zählt; keine Doppel-Hinweise. *(Test Task 1)*
3. **OSM-Weg verlegen und Undo** → Kennzeichnung „verlegt“ verschwindet mit Undo; Nutzer-Wege werden nie als verlegt markiert. *(Test Task 2)*
4. **Merkmal-Erkennung bei 36 Löchern × 2000 Objekten** bleibt < 300 ms. *(Test Task 3)*
5. **Bewertung leerer Projekte** (0 Löcher) → gültige Zahl 0, keine NaN in der Aufschlüsselung. *(Test Task 4)*

---

### Task 1: Clubhaus- und Range-Regeln

**Files:** Create `src/rules/clubRules.ts`, Test `src/rules/clubRules.test.ts`; Modify `src/rules/table.ts`, `src/rules/findings.ts` (`runChecks`), `src/rules/holeRules.ts` (C1 mit B15), `src/i18n/de.ts`.

**Interfaces:**
- Consumes: `Facility`, `FacilityKind` (`src/project/model.ts`), `orientedSizeM(ring)` (`src/rules/facilityRules.ts`), `teePoints`, `playLine` (`src/holes/geometry.ts`), `distToLineM`, `localFrame`, `distM` (`src/geo/metric.ts`), `Finding`, `findingKey`, `ruleValue`.
- Produces: `checkClub(p: Project): Finding[]`; `rangeTee(range: Facility, clubhouse?: Facility): LngLat` (exportiert, Task 3/4 nutzen es nicht, Tests schon); `distToPolygonM(pt: LngLat, ring: LngLat[]): number` in `src/geo/metric.ts` (0 innerhalb).

- [ ] **Step 1: Failing tests** (`clubRules.test.ts`, Fixtures: `clubAt(pt, sizeM)` Quadrat-Polygon, `rangeRect(center, bearing, 260, 70)`)
```ts
test('ohne Clubhaus/Range keine Club-Hinweise', () => expect(checkClub(projWithHoles([holeAt(T, 0, 4)]))).toEqual([]));
test('B7: Tee 1 90 m vom Clubhaus → gelb, 120 m → B5 rot', () => { /* Clubhaus 20×20 m, Tee 1 in 90/120 m vom Rand */ });
test('C8: 18 Löcher, Grün 9 150 m vom Clubhaus → Hinweis Schleife 1 Ende', () => {});
test('B6: Spiellinie 15 m an Range → Hinweis, 25 m → keiner', () => {});
test('C7: öffentlicher Weg 30 m an Range → Hinweis', () => {});
test('B15: Bahnen 55 m auseinander im 250-m-Radius → kein C1, außerhalb → C1', () => {});
test('zwei Clubhäuser: nächstes zählt, ein Hinweis', () => {});
test('rangeTee: Mitte der kurzen Seite zum Clubhaus hin', () => {});
```
- [ ] **Step 2:** Run `npx vitest run src/rules/clubRules.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Regelzeilen in `RULES`: `B5 {maxM:100}` (severity hard, ignorierbar), `B7 {maxM:80}` warn, `C8 {maxM:80}` warn, `B6 {minM:20}` warn, `C7 {pathM:40}` warn, `B15 {radiusM:250, minM:50}` warn (nur Wertträger; Hinweis bleibt C1). B5 meldet nur, wenn > 100 m (dann statt B7 für dasselbe Paar). Schlüssel: `findingKey('B7', [teeHoleId, clubhouseId])` usw.; `holeIds` echte Loch-IDs.
- [ ] **Step 4:** Run full `npx vitest run` → PASS; `npx tsc --noEmit`.
- [ ] **Step 5: Commit** `feat: clubhouse and range rules (B5, B6, B7, C7, C8, B15)`

### Task 2: Verlegte öffentliche Wege

**Files:** Modify `src/existing/edit.ts`, `src/project/model.ts` (`ExistingProps.relocated?: boolean`), `src/project/file.ts`, `src/map/projectLayers.ts`, `src/i18n/de.ts`; Test `src/existing/edit.test.ts`.

**Interfaces:**
- Consumes: `updateExistingGeometry(p, id, geometry)`.
- Produces: `updateExistingGeometry` setzt `relocated: true`, wenn `source === 'osm'` und `kind === 'path'`; `relocatedPaths(p: Project): { id: string; lengthM: number }[]` (nicht gelöscht, `relocated`) – Task 4 listet sie.

- [ ] **Step 1: Failing tests**
```ts
test('OSM-Weg bearbeiten → relocated', () => { /* updateExistingGeometry auf osm path → relocated true */ });
test('Nutzer-Weg bearbeiten → nicht relocated', () => {});
test('Undo nimmt relocated zurück', () => { /* createStore, set, undo */ });
test('relocatedPaths liefert Länge in m, ignoriert gelöschte', () => {});
```
- [ ] **Step 2–4:** FAIL → implementieren → PASS. Karte: verlegte Wege gestrichelt in eigener Farbe (Filter auf `relocated` im bestehenden Bestand-Layer). Bestand-Panel zeigt bei ausgewähltem verlegtem Weg „verlegt“.
- [ ] **Step 5: Commit** `feat: mark relocated public paths`

### Task 3: Merkmal-Erkennung und Anzeige

**Files:** Create `src/features/detect.ts`, Test `src/features/detect.test.ts`; Modify `src/holes/holeCard.ts`, `src/i18n/de.ts`.

**Interfaces:**
- Consumes: Hole-Geometrie (`playLine`, `greenPolygon`, `fairwayPolygon`, `landingZone`, `lengthM`), `ExistingFeature` (nicht `deleted`), `localFrame`.
- Produces:
```ts
export type FeatureId = 'clearing' | 'overWater' | 'greenWater' | 'doglegTrees' | 'overHedge' | 'sandBunker';
export interface Detector { id: FeatureId; labelKey: string; detect(h: Hole, ctx: DetectCtx): boolean }
export const DETECTORS: Detector[];                       // neue Merkmale = neuer Eintrag
export function detectFeatures(p: Project): Record<string, FeatureId[]>;   // holeId → Merkmale
```
- Erkennung (Schwellen als Konstanten mit `ponytail:`-Kommentar, nicht in `RULES`):
  - `clearing` (B11): Par 3 und ≥ 50 % eines 30-m-Rings um das Fairway liegen in Wald/Baumreihe.
  - `overWater`: Spiellinie quert Wasser außerhalb der letzten 20 m vor dem Grün.
  - `greenWater`: Wasser ≤ 15 m vom Grünrand.
  - `doglegTrees`: Knickwinkel ≥ 20° und Wald/Baum im Dreieck Abschlag–Knick–Grün.
  - `overHedge` (B12): Spiellinie quert Hecke.
  - `sandBunker` (C22): Sandfläche ≤ 40 m vom Grünrand oder in Landezone ± 20 m.
- Lochkarte: Merkmal-Chips „✨ <Name>“ (textContent). Ist ein Merkmal erkannt und das Loch noch keine Signatur, Hinweistext „Kandidat für Signatur-Loch“.

- [ ] **Step 1: Failing tests:** je Detektor ein Positiv- und ein Negativfall; `detectFeatures` ignoriert gelöschten Bestand; Performance 36 Löcher × 2000 Objekte < 300 ms (gleiche Fixtures wie Plan-2-Performancetest).
- [ ] **Step 2–4:** FAIL → implementieren → PASS (BBox-Vorfilter wie `holeRules`).
- [ ] **Step 5: Commit** `feat: per-hole feature detection`

### Task 4: Bewertung

**Files:** Create `src/score/score.ts`, `src/score/scoreUi.ts`, Test `src/score/score.test.ts`; Modify `src/ui/shell.ts` (`ToolId` + `'score'`, Icon 🏆, `toolScore`), `src/main.ts`, `src/i18n/de.ts`, `src/ui/sitePanel.ts` (Statuszeile + Signatur-Anzahl).

**Interfaces:**
- Consumes: `runChecks`, `splitFindings`, `detectFeatures`, `relocatedPaths`, `holeSummary`.
- Produces:
```ts
export interface ScorePart { key: 'signature' | 'nature' | 'findings' | 'round'; points: number; max: number; details: string[] }
export function computeScore(p: Project): { total: number; max: number; parts: ScorePart[]; relocated: { id: string; lengthM: number }[] };
```
- Formel (Designer-Entscheidung, Spec §9 erlaubt freie Gewichte):
  - **Signatur (max 40):** je Signatur-Loch **mit** erkanntem Merkmal 10 × Vielfaltsfaktor; gleiches Haupt-Merkmal zählt 1, ½, ¼ … (Haupt-Merkmal = erstes in `DETECTORS`-Reihenfolge). Gedeckelt bei 40.
  - **Natur (max 20):** Anteil Löcher mit ≥ 1 Merkmal oder Wald/Baum/Wasser ≤ 30 m vom Fairway × 20.
  - **Hinweise (max 25):** 25 − 5 je offener gelber − 10 je offener roter − 2 je ignorierter, min 0.
  - **Runde (max 15):** je 3 Punkte: C10 ohne Befund, keine B8-Befunde, keine C11-Befunde, B1 ohne Befund, B2 ohne Befund (B1/B2 nur bei Ziel 18, sonst LOOP-Befunde statt B1/B2).
  - Details-Zeilen als fertige deutsche Sätze (für die Liste).
- UI: Werkzeug „🏆 Bewertung“: Layout A rechtes Panel (Gesamt groß, Balken je Teil, Details, Liste verlegter Wege mit Länge), Layout B Dialog. Aktualisiert bei Store-Änderung (debounced 300 ms wie Hinweise).
- Statuszeile ergänzt „Signatur n“.

- [ ] **Step 1: Failing tests**
```ts
test('leeres Projekt → total 0, keine NaN', () => {});
test('zwei Signatur-Löcher gleiches Merkmal → 10 + 5', () => {});
test('Signatur ohne Merkmal zählt keine Signatur-Punkte', () => {});
test('offener roter Befund kostet 10, ignorierter 2', () => {});
test('verlegte Wege erscheinen in relocated', () => {});
```
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5: Verify (Browser, CDP):** Panel A zeigt Werte, Layout B Dialog, Wert ändert sich nach Ignorieren eines Hinweises.
- [ ] **Step 6: Commit + Push** `feat: course score` (Branch, nicht main).

---

## Nicht in diesem Plan

Par-3-Platz-Regelprofil (Längen fehlen – Planer fragen), Baukosten (V2), Teilen per Link, englische Oberfläche, Höhenprofil, Namen für Anlagen.
