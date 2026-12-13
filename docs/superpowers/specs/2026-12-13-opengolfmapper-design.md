# OpenGolfMapper – Design

Stand: 2026-12-13 · Status: freigegeben

## 1. Absicht

OpenGolfMapper ist ein **Planungsspiel**: Man markiert ein beliebiges reales Gelände auf einer freien Karte, prüft grob, ob es für 9, 18 oder mehr Löcher reicht, und plant dann **von Hand** einen Golfplatz – werkzeugorientiert, intuitiv, auf jedem Gerät.

**Warum so:** Ein Versuch, Plätze automatisch erzeugen zu lassen (Nuthewiesen bei Potsdam, `route-search.js`), lieferte schematische, unbefriedigende Ergebnisse. Darum: **Mensch plant, Maschine misst, prüft und schlägt vor.** Keine automatische Platzsuche.

**Spielziel:** Ein Platz mit mehreren **Signatur-Löchern** (besondere Bahnen, die vorhandene Natur nutzen), verbunden durch **Füll-Löcher**, die die Runde schließen. Am Ende steht eine **Bewertung**.

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**
- Jedes beliebige Gelände weltweit (Daten aus OSM).
- Intuitive, werkzeugorientierte Bedienung; Loch ziehen, Par umklicken, verschieben, Dogleg biegen.
- Vorhandene Bäume, Hecken, Wasser, Gräben, Sandkuhlen erhalten und als Gestaltungselemente nutzen (C22).
- Regeln als Live-Hinweise; jede Regel darf nach Anzeige der Meldung ignoriert werden.
- Voller Funktionsumfang auf Desktop **und** Handy.

**Nicht-Ziele (erste Version)**
- Automatische Platzerzeugung oder Routensuche.
- Baukosten (geplant für Version 2, siehe §9).
- Teilen per Link / Server / Benutzerkonten / Mehrspieler.
- Offline-Vorhalten von Luftbildkacheln.
- Ingenieursgenauigkeit (Erdmassen, Entwässerungsplanung).

**Anti-Ziele** (wäre ein Fehlschlag, selbst wenn es technisch funktioniert)
- Das Tool bevormundet: Regeln blockieren statt hinweisen.
- Bedienung wie ein GIS-Fachprogramm (Menüs, Layerdialoge, Koordinateneingabe).
- Auf dem Handy nur „Anschauen“ möglich.
- Ergebnisse wirken schematisch, weil das Tool zu viel vorgibt.

## 3. Rahmenbedingungen

- Nur **kostenlose, öffentliche** Kartendienste und Daten.
- Nutzungsbedingungen der Dienste einhalten (Quellenangaben; keine osm.org-Kacheln für App-Verkehr; kein Massen-Download von Luftbildern).
- Statisches Hosting ohne eigenen Server (z. B. GitHub Pages). Einzige Ausnahme, falls nötig: kleiner CORS-Proxy (z. B. Cloudflare Worker) für einzelne Behörden-WMS.
- Regelwerte aus `docs/regeln/2-planer-festlegungen.md` (B…) und `docs/regeln/3-golfplatzbau-faustregeln.md` (C…) sind die **Standardwerte**.

## 4. Ansätze (entschieden)

| Ansatz | Bewertung | Entscheidung |
|---|---|---|
| **A) Eigene Web-App (PWA)** mit MapLibre | volle Kontrolle über Bedienung, läuft überall, gratis hostbar; Werkzeuge selbst bauen | **gewählt** |
| B) QGIS-Plugin | Daten/Messen fertig, aber Fachprogramm, schwere Installation – widerspricht „intuitiv/Spiel“ | verworfen |
| Browser-Erweiterung | hängt an fremder Kartenseite, bricht bei deren Änderungen, Google-AGB verbieten es | verworfen |
| Desktop-App (Electron/Tauri) | kein Vorteil gegenüber PWA; später als Hülle möglich | verworfen |

Kartenbibliothek: **MapLibre GL JS** statt Leaflet – eingebaute Kartendrehung (aktive Bahn senkrecht stellen), Geländeschattierung/3D aus Höhendaten, flüssig bei vielen live geprüften Formen. Leaflet wäre einfacher, stößt aber genau dort an Grenzen.

## 5. Technik (entschieden)

- **PWA** (installierbar, App-Shell offline), Build mit **Vite**, Sprache **TypeScript**.
- **Hosting:** GitHub Pages aus öffentlichem Repo `Nitram2345/OpenGolfMapper`, Deployment per GitHub Actions (Pages-Source „GitHub Actions“). Vite `base: '/OpenGolfMapper/'`, PWA-Manifest `start_url`/`scope` passend. URL: `https://nitram2345.github.io/OpenGolfMapper/`.
- **MapLibre GL JS** für Karte und Darstellung.
- **Hintergrundkarte:** OpenFreeMap (OSM-Vektorkacheln, ohne Schlüssel).
- **Luftbild:** umschaltbar. **Esri World Imagery** nur mit **eigenem Schlüssel des Nutzers** (in den Einstellungen eintragbar, lokal gespeichert; Esri verlangt Konto/Key, Gratis-Kontingent). Ohne Schlüssel: Kartenansicht plus frei zugängliche WMS/WMTS-Quellen (z. B. Landesvermessungen DE wie LGB Brandenburg DOP, basemap.de). Weitere Quellen ergänzbar.
- **Höhe:** AWS Terrain Tiles (Terrarium, weltweit ~30 m) für Schattierung; Landes-DGM optional ergänzbar.
- **Bestand:** OSM über **Overpass-API**.
- **Geometrie/Abstände:** Turf.js.
- **Speichern:** automatisch lokal (IndexedDB), zusätzlich Export/Import als Datei (GeoJSON-basiertes Projektformat). Geladener OSM-Bestand wird im Projekt mitgespeichert → angefangener Platz offline weiter bearbeitbar (ohne Luftbild).
- **Sprache:** Oberfläche Deutsch, Texte zentral abgelegt (Englisch später leicht ergänzbar).

## 6. Ablauf und Funktionen

### 6.1 Gelände markieren und prüfen
1. **Umranden:** Werkzeug „Gelände“, Eckpunkte tippen. Mehrere getrennte Teilflächen erlaubt.
2. **Bestand laden:** innerhalb der Fläche **plus 100 m Rand** (damit Häuser/Straßen direkt nebenan für C3–C5 zählen; *Designer-Entscheidung*) aus OSM: Gebäude, Gewässer, Gräben, Wege/Straßen, öffentliche Wege, Einzelbäume, Baumgruppen/Wald, Hecken, Sandflächen, Stromleitungen/Masten.
3. **Bestand korrigieren:** Werkzeug „Bestand“ – Objekte ergänzen, löschen, ändern; **Sperrflächen** markieren.
   - Werkzeug „Anlagen“ (geplant, getrennt vom Bestand): WC, Wetterschutzhaus, Clubhaus, Parkplatz, Driving-Range, Putting-/Chipping-Green, Golfweg; Regeln für Anlagen außer RANGE folgen in Plan 3 (Nutzerentscheidung 2026-12-13).
   - Range-Hinweis: Driving-Range kleiner als 250 × 80 m (kleinstes umschließendes Rechteck) → gelber Hinweis (Nutzerentscheidung 2026-12-13).
4. **Prüfung** (Ampel):
   - Fläche brutto und netto (ohne Gebäude, Gewässer und die Wegeflächen selbst – **ohne** C3-Puffer, der wird je Bahn geprüft); Wald zählt zur Nettofläche, wird aber gesondert ausgewiesen.
   - Richtwerte (Standard, änderbar): 9 Loch ≥ 25 ha, 18 Loch ≥ 50 ha, 27 Loch ≥ 75 ha; Par-3-Platz 9 Loch ≥ 8 ha.
   - Formprüfung: Gibt es Korridore, in die ein Par 5 passt? Da ein Par 5 auch als Dogleg gespielt werden darf, genügt ein gerader Korridor von **350 × 60 m** (Planer-Vorgabe).
5. **Öffentliche Wege:** Standard: alle OSM-Straßen/-Wege gelten als öffentlich, außer `access=private/no`; je Weg umschaltbar. *(Designer-Entscheidung)*
6. **Ziel wählen:** 9 / 18 / 27 … Löcher. Bei Rot Hinweis, ignorierbar. Gewählte Lochzahl = Spielziel und Bewertungsgrundlage.

### 6.2 Planung – Werkzeuge
Werkzeuge: Karte bewegen · Gelände · Loch · Clubhaus · Range · Bestand · Messen.

**Loch-Werkzeug**
- Tippen = hinterer Abschlag, Ziehen = Richtung. Ein **Par 3** in Standardlänge schwebt halbtransparent als Schema (Fairwayband, Abschlag, Grün-Ellipse) mit; Länge live.
- **Par 3/4/5** per Tipp umschalten → Bahn wächst auf typische Länge (B3); bei Par 4/5 entsteht ein Knickpunkt an der Landezone (C15).
- **Griffe:** Abschlag, Grün, Knickpunkte verschieben; Knickpunkt ziehen = Dogleg; weitere Knickpunkte möglich.
- Bahnelemente nach Standardwerten: Fairwaybreite 35 m / am Grün 28 m (C13), drei Abschläge (C14), Grün-Ellipse 15 × 11 m (C16), Landezone 180–260 m (C15).
- Löcher sind nummeriert; Reihenfolge änderbar. Name vergeben und Signatur-Status setzen.

**Weg-Werkzeug:** Öffentliche Wege dürfen **verlegt und verschoben** werden (Geometrie bearbeiten). Verlegte Wege werden im Projekt gekennzeichnet und in der Bewertung aufgelistet (Grundlage für Baukosten in V2).

**Clubhaus / Range:** setzen, drehen; Range als Rechteck ≈ 70 × 260 m (B6). Prüfung B5–B7, C7, C8 (zwei 9-Loch-Schleifen, Grün 9 / Tee 10 / Tee 1 / Grün 18 am Clubhaus).

### 6.3 Regeln und Hinweise
- Alle Regeln (B…, C…) liegen in **einer datengetriebenen Regeltabelle** (Kennung, Text, Wert(e), Begründung, Notiz z. B. „mit Netzbetreiber klären“). Werte in den Einstellungen änderbar; Standard = Regeldateien.
- **Andere Lochzahlen:** Rundenregeln gelten **je 9-Loch-Schleife**: Länge ≈ 2.900–3.100 m, **Par 35–37**, Par-Mix (C10) halbiert, jede Schleife beginnt und endet am Clubhaus (27 Loch = drei Schleifen). B1/B2 bleiben Gesamt-Hinweise bei 18 Loch. **Par-3-Platz** erhält ein eigenes Regelprofil (eigene Längen statt B3). *(Par-Spanne vom Planer, Rest Designer-Entscheidung)*
- **Öffentliche Wege queren (B14):** Spiellinie darf einen öffentlichen Weg **nur direkt am Abschlag** queren – Standard: innerhalb der ersten 30 m vor dem hinteren Abschlag *(30 m = Designer-Entscheidung, in Regeltabelle änderbar)*. Sonst roter Konflikt (ignorierbar wie alle Regeln).
- **Widersprüche zwischen Regeln** (B5 100 m vs. B7 80 m; B8 vs. C9): strengerer Wert = gelber Hinweis, lockererer Wert = Grenze für Rot. *(Designer-Entscheidung)*
- Live-Prüfung bei jeder Änderung. **Gelbes „!“** an der Problemstelle; **rot** nur für harte Konflikte (z. B. kreuzende Bahnen C6, Weg queren B14).
- Tipp auf „!“: Regel, Ist-Wert, Soll-Wert, Begründung. Aktion **„Ignorieren“** – die Bahn bleibt, der Hinweis wandert in die Liste „bewusst ignoriert“.
- **Höchstlängen (B3MAX): 235 / 435 / 575 m für Par 3/4/5 sind hart und nicht ignorierbar** *(Nutzerentscheidung 2026-12-13)*. Jedes Ignorieren verlangt einen Grund (Auswahl + Text), der in der Liste „bewusst ignoriert“ steht.
- **Hinweisliste** gesamt (offen / ignoriert), Ignorieren rückgängig machbar.
- Regeln, die nur für die alte Suche galten („nur Suche“), werden als normale Hinweise geprüft; Vereinfachungen der Suche (feste Landezone) entfallen, wo die Geometrie es erlaubt.

### 6.4 Merkmale und Signatur-Löcher
- Das Tool **erkennt Merkmale** je Bahn automatisch. Startumfang: Lichtungs-Par-3 (B11), Spiel über Wasser, Grün am Wasser, Dogleg um Baumgruppe, Spiel über Hecke (B12), bestehende Sandkuhle als Bunker (C22).
- Merkmale werden an der Bahn angezeigt (Vorschlag „✨“). Der Spieler entscheidet, ob eine Bahn Signatur-Loch wird, und benennt sie (B10: ≥ 6 benannte Löcher).
- **B10** zählt jedes vom Spieler benannte und als Signatur markierte Loch – auch ohne erkanntes Merkmal (Planerregel, keine Wertung).
- **Signatur-Punkte** nur für Signatur-Löcher mit vom Tool erkanntem Merkmal.
- **Natur-Punkte** für jede Bahn, die Bestand einbindet – auch Füll-Löcher.
- Merkmal-Erkennung erweiterbar angelegt (neue Merkmale ohne Umbau ergänzbar).

### 6.5 Bewertung (Version 1)
Am Ende (und laufend einsehbar):
- Signatur-Löcher: Anzahl und **Vielfalt** (gleichartige Merkmale zählen abnehmend).
- Eingebundene Natur: genutzte bestehende Elemente.
- Hinweise: offene und ignorierte Regeln (ignorierte mindern die Wertung).
- Runde: Par-Mix (C10), Wege Grün→Abschlag (B8/C9; gemessen bis zum nächsten der drei Abschläge, mit vorhandenem Weg Grenzwerte ×1,5 – Nutzerentscheidung 2026-12-13), Abwechslung (C11: Richtungswechsel, keine zwei Par 3 hintereinander, Längenvariation), Zielwerte Länge/Par (B1/B2).
- Ergebnis als Gesamtwert plus Aufschlüsselung je Kriterium.

## 7. Bedienung und Layout

- **Responsiv:** Breite ≥ ~1024 px → **Layout A** (Werkzeugleiste links, Info-Spalte rechts: Loch-Details, Merkmale, Hinweise, Platz-Status). Schmaler → **Layout B** (Karte vollflächig, Werkzeugleiste unten schwebend, Loch-Karte schwebt am aktiven Loch, Hinweise als Zähler-Badge mit aufklappbarer Liste, Statuszeile oben).
- **Touch-first:** große Griffe, Lupe beim Ziehen, Rückgängig/Wiederholen gut erreichbar; ein Finger = Griff ziehen, zwei Finger = Karte bewegen/drehen. Maus funktioniert identisch.
- Kartendrehung: aktive Bahn auf Wunsch senkrecht ausrichten.
- Statuszeile: Löcher x/Ziel, Par, Gesamtlänge, Signatur-Anzahl, Hinweise.

## 8. Vom Planer festgelegt (Zusammenfassung)

Jedes Gelände · Mensch plant, keine Auto-Suche · Regeln ignorierbar, Liste der ignorierten bleibt · Signatur-Löcher + Füll-Löcher + Bewertung · Web-App/PWA · MapLibre + OSM · Layout A/B responsiv · alles auch am Handy · Mischmodell Merkmale (Tool erkennt, Spieler entscheidet; B10 zählt benannte Löcher, Signatur-Punkte nur mit erkanntem Merkmal, Natur-Punkte für alle Bahnen) · Baukosten erst Version 2 · Geländeprüfung und Richtwerte wie §6.1 · Esri nur mit eigenem Nutzer-Schlüssel · Par je 9er-Schleife 35–37 · öffentliche Wege verlegbar, Queren nur direkt am Abschlag.

## 9. Dem Builder überlassen

- Projektstruktur, Zustandsverwaltung, ob ein UI-Framework genutzt wird.
- Konkrete Erkennungsalgorithmen für Merkmale (Schwellenwerte, z. B. was „Lichtung“ heißt).
- Genaue Punkteformel der Bewertung (Gewichte), solange sie die Kriterien aus §6.5 abbildet und aufgeschlüsselt angezeigt wird.
- Formprüfung (§6.1) – Verfahren frei, Ergebnis als Ampel.
- Visuelle Gestaltung im Detail, Icons, Farben (Rot nur für harte Konflikte).
- Testumfang und -werkzeuge.

## 10. Später (nicht Version 1)

- Baukosten als Bewertungskriterium (Annahmen zu Erdbewegung, Grün-Bau, Rodung, Wasser nötig).
- Teilen per Link / Server.
- Weitere Merkmale, englische Oberfläche, Höhenprofil je Bahn.
