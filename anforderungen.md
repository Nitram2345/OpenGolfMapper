# OpenGolfMapper – Anforderungen

Lebendes Dokument: beschreibt den **aktuellen** Stand der App. Bei jeder Änderung an Regeln, Werkzeugen, Bedienung oder Bewertung wird es im selben Commit mitgepflegt.

- Ursprüngliches Design: `docs/superpowers/specs/2026-12-13-opengolfmapper-design.md`
- Regel-Herleitung: `docs/regeln/`
- Zahlenwerte: Quelle der Wahrheit ist `src/config.ts`. Die Tabellen hier sind ein Abbild davon.

Stand: 2026-12-31 (Clubs in der Werkzeugleiste, Menü aufgelöst)

---

## 1. Kernkonzept

Planungsspiel für Golfplätze auf freien Karten. Man markiert ein Gelände, prüft, ob es reicht, und plant die Löcher von Hand: zuerst die Signatur-Löcher, dazwischen die Füll-Löcher. Regeln geben Hinweise; man darf sie mit Begründung ignorieren („ist ja nur ein Planungsspiel“). Am Ende steht eine Bewertung.

- **Plattform:** PWA (Browser, Handy), installierbar, offline nutzbar (Karten brauchen Netz; Höhenkacheln werden nach dem ersten Laden bis zu 1.500 Stück / 90 Tage im Gerät gespeichert, angesehene Gebiete haben Höhen und Schummerung also auch offline oder bei Ausfall der Quelle).
- **Technik:** Vite + TypeScript strict, kein UI-Framework; MapLibre GL, Terra Draw, Turf, idb-keyval, Vitest.
- **Karten:** OpenFreeMap (Basiskarte), Mapterhorn-Höhenkacheln (Hangschattierung und Höhen; in DE aus den Landes-Geländemodellen DGM1, 1 m Raster, BW 0,25 m; Kachelstufe z16 ≈ 0,7 m/Pixel; Höhen zwischen den 4 nächsten Rasterpunkten bilinear gemittelt; international je Land die beste vorhandene Auflösung: wo Mapterhorn keine z16-Kachel hat (z. B. 5-m-Regionen bis z14, 30-m-Rest bis z12), wird sie aus der nächstgröberen Stufe hochgerechnet – für Höhenwerte und Schummerung; liefert Mapterhorn nicht, kommen Höhenwerte aus AWS Terrain Tiles, ca. 30 m Raster, ohne Schummerung), optional Luftbild (Esri; Schlüssel nur im Browser des Nutzers, nie im Repo), OpenStreetMap/Overpass für Bestand.
- **Hosting:** GitHub Pages. Push auf `main` → GitHub Actions testet, baut und veröffentlicht `dist/` in Branch `gh-pages`.
- **Sprache:** Deutsch. Mehrsprachigkeit ist geplant (dann auch Zahlenformat).

## 2. Clubs (Projekte)

- Mehrere Clubs, Verwaltung über „Clubs“ in der Werkzeugleiste (öffnet den Club-Dialog). Ein Club kann mehrere Teilflächen auf der Karte haben.
- Speicherung im Browser (IndexedDB, ein Schlüssel je Club), automatisch. Zuletzt geöffneter Club wird beim Start geladen.
- **Teilen:** Club als Datei (Teilen-Dialog des Geräts, sonst Download). **Import:** gleiche ID → ersetzen oder Kopie; unlesbares oder neueres Format → immer Kopie. Importierte Dateien werden geprüft (ungültige Einträge verworfen).
- Rückgängig/Wiederholen für alle Änderungen; ein Zieh-Vorgang = ein Schritt.

## 3. Bedienung und Layout

- **Werkzeuge bleiben aktiv**, bis ein anderes gewählt wird.
- **Layout A (≥ 1024 px):** Leiste links, Panel rechts (300 px), Statuszeile oben.
- **Layout B (Handy):** Karte vollflächig, Leiste als Pille unten, Panel als aufklappbare Karte; Hinweise, Bewertung und Scorekarte als Dialog.
- **Werkzeugleiste (Reihenfolge):** Karte · Clubs (Dialog) · Gelände · Loch · Bestand + Anlagen · Messen · Hinweise · Bewertung · Scorekarte; unten Zurück, Wiederholen, Einstellungen. Kein eigenes Menü mehr: Umbenennen unter Clubs, Regeln im Gelände-Panel.
- **Knopf-Arten:** primär (grün gefüllt, Hauptaktion), sekundär (Rahmen), gefährlich (rot, 🗑). Gewählte Zustände (Par, Kategorie, Ziel) grün gefüllt.
- **Hilfetexte** stecken hinter einem grünen ⓘ.
- **Karte schieben:** mittlere Maustaste in jedem Werkzeug; im Loch-Werkzeug zusätzlich Leertaste + Ziehen; am Handy zwei Finger.
- **Live-Anzeige** oben im Panel beim Ziehen: Loch → Länge und Höhe Weiß→Grün; Fläche/Linie zeichnen → aktuelle Strecke und Höhe. + = bergauf.
- **Luftbild:** 🛰-Knopf. Layout A: an/aus + Deckkraft-Regler; Layout B: Stufen Aus → 20 → 40 → 60 → 80 → 100 %.
- **Einstellungen** (Luftbild-Quelle, Overpass-Server): im Karte-Panel (A) bzw. als Dialog (B).
- Statuszeile: Löcher/Ziel · Par · km · Signatur-Löcher · Nettofläche.

## 4. Werkzeuge

### 4.1 Gelände
- Teilflächen umranden (mehrere möglich); Polygon schließt nur über „Fertig“ oder Tippen auf den Startpunkt.
- „Bestand laden“ holt Gebäude, Wasser, Gräben, Wege, Bäume, Hecken, Wald, Sand, Stromleitungen aus OSM (Rückfrage bei sehr großer Fläche).
- Anzeige Brutto-/Netto-Fläche, Wald, längster Korridor.
- **Platzkategorie** (siehe 5.2) mit ⓘ.
- **Ziel:** 9/18/27/36 Loch oder 9 Loch Par 3, je mit Ampel (Fläche, Korridor).
- „Fertig → Löcher planen“ wechselt zum Loch-Werkzeug.

### 4.2 Loch
- Auf die Karte tippen und in Spielrichtung ziehen → neues Loch (Par 3, 170 m), kleinste freie Nummer.
- Griffe: Abschlag Weiß, Gelb, Rot, Knicke, Grün. Abschläge einzeln verschiebbar; bei Versatz gestrichelte Linien zur Landezone.
- **Lochkarte** (ausgewähltes Loch):
  1. Kopf: „Loch n · Par p · Länge m“
  2. Längen je Abschlag, Höhen ü. NN (Abschläge, Landezone ab Par 4, Grün), Höhendifferenz je Abschlag zum Grün (+ = bergauf), erkannte Merkmale ✨
     Höhenprofil entlang der Spiellinie (Knicke gestrichelt, Landezone gelb) und „Spielt sich wie ≈ … m“ = Länge + Höhenunterschied Weiß→Grün (1 m Höhe ≈ 1 m Länge)
  3. Par 3/4/5 mit Flugbahn-Grafik (Par 4 ein Hüpfer, Par 5 zwei)
  4. Lochnummer (Feld, ↑, ↓), Name, ✨ Signatur-Loch
  5. Knick +, Knick –, (Abschläge zurücksetzen), Ausrichten
  6. Fairway-Breite − / + (20–60 m, 5er-Schritte, Standard 35 m) · 🛡 Zonen aller Löcher
  7. Bunker + / Teich + · Größe S/M/L · Liste der Hindernisse (✕ entfernt)
  8. 🗑 Löschen
  9. Offene Hinweise dieses Lochs (Klick zoomt hin)
- **Knicke:** Par 3 keiner, Par 4 höchstens 1, Par 5 höchstens 2. „Knick +“ hebt das Par automatisch (3→4→5), Abschlag und Grün bleiben. Par-Knöpfe mit zu wenig erlaubten Knicken sind gesperrt.
- **Par-Wechsel:** unverändertes Loch bekommt die Standardform (Par 4: 360 m, Knick bei 220 m; Par 5: 500 m, Knicke bei 220/440 m). Bearbeitete Löcher behalten ihre Form.
- **Sicherheitszonen** (Regel-Korridor): Spiellinie ± halber C1-Abstand (rot), Landezone + C2 (orange); folgen der Platzkategorie. Ausgewähltes Loch immer, alle Löcher per Schalter (bleibt über Werkzeuge hinweg an). Überlappen zwei rote Korridore, ist C1 unterschritten.
- **Bunker/Teiche:** „Bunker +“/„Teich +“, dann auf die Karte tippen → fertige Nierenform mit 7 Ecken (Oval, der Punkt der flachen Seite nach innen versetzt; die Delle zeigt zur Spiellinie). Größe S/M/L vorher wählen. Ecken einzeln ziehbar, Fläche ziehen verschiebt das ganze Hindernis. Gehören zum Loch; zählen für die Merkmale (Sandbunker, Wasser) wie Bestand, lösen aber keine Bestands-Abstandsregeln (C20) aus.
- **Lochnummer:** freie Nummer wird übernommen, belegte getauscht; Löschen nummeriert nicht um. Höchstens 36.
- Klick auf ein Hinweis-Ausrufezeichen auf der Karte hebt den Hinweis in der Liste hervor.
- **Tastenkürzel** (ausgewähltes Loch, nicht beim Tippen in einem Feld): ↑/↓ Nummer kleiner/größer · Ziffern setzen die Nummer (nach 1–3 wartet die App 1 s auf eine zweite Ziffer, höchstens 36) · + / − Knick hinzufügen/entfernen (+ hebt das Par) · Entf löscht (mit Rückfrage) · Buchstaben springen in den Namen, Enter/Esc zurück · ←/→ voriges/nächstes Loch · Esc Auswahl aufheben.
- **Überall:** Strg+Z rückgängig, Strg+Y bzw. Strg+Umschalt+Z wiederholen (in Textfeldern gilt deren eigenes Rückgängig).

### 4.3 Bestand + Anlagen
- Ein Werkzeug, zwei Gruppen. Jeder Knopf zeigt die Form: ● Punkt setzen · 〰 Linie zeichnen · ⬠ Fläche umranden.
- **Bestand:** Baum ●, Baumgruppe/Wald ⬠, Hecke 〰, Wasser ⬠, Graben 〰, Sandkuhle ⬠, Gebäude ⬠, Sperrfläche ⬠, Hochleitung 〰, Hochmast ●.
- **Anlagen:** WC ●, Wetterschutzhaus ●, Clubhaus ⬠, Parkplatz ⬠, Driving-Range ⬠, Putting-Green ⬠, Chipping-Green ⬠, Weg 〰.
- Objekt antippen → Form bearbeiten, löschen; Wege: „öffentlich“ umschaltbar.

### 4.4 Messen
Punkte antippen, Teilstrecken und Gesamtlänge; letzten Punkt zurücknehmen, neu beginnen.
- **Höhen:** auf der Karte je Punkt „… m ü. NN“, je Teilstrecke „Länge · ±Höhe m“ (+ = bergauf in Messrichtung). Rechts: Höhe Start → Ende, Anstieg, Abstieg (entlang des Profils, nicht nur zwischen den gesetzten Punkten) und Höhenprofil der ganzen Strecke (alle 10 m, höchstens 200 Messpunkte; gesetzte Punkte gestrichelt).

### 4.5 Hinweise
- Layout A: Liste rechts (bleibt offen beim Anklicken), Layout B: Dialog; Zähler-Badge.
- Hinweis anklicken → Details (Begründung), Ausrufezeichen auf der Karte hervorgehoben, Knopf „Loch aktivieren“ öffnet das Loch im Loch-Werkzeug.
- **Ignorieren** nur mit Grund (Vorgabe wählen oder eintippen); ignorierte Hinweise separat, wieder prüfbar. B3MAX ist nicht ignorierbar.
- Rot = Fehler (`hard`), gelb = Hinweis.

### 4.6 Bewertung und Scorekarte
- **Bewertung** (max. 100): Signatur 40, Natur 20, Hinweise 25, Runde 15. Je Signatur-Loch 10 Punkte, wiederholtes Hauptmerkmal halbiert; Abzug je offenem Hinweis gelb 5 / rot 10, ignoriert 2.
- **Scorekarte:** Loch, Name, Par, Längen Weiß/Gelb/Rot, Hcp; Summen Out/In/Gesamt. Hcp aus Länge/Standardlänge + 0,15 · (Summe Knickwinkel / 90); vordere Neun ungerade, hintere gerade, schwerstes Loch = 1.

## 5. Regeln

Alle Werte sind pro Club im Regeln-Dialog änderbar (Gelände-Panel, Knopf unter der Platzkategorie). Reihenfolge: **eigener Wert > Platzkategorie > Standard**.

### 5.1 Regel-Tabelle (Standard = Internationale Meisterschaft)

| ID | Prüft | Standard | Art |
|---|---|---|---|
| B3 | Bahnlänge zum Par | Par 3 130–230, Par 4 280–430, Par 5 450–560 m | Hinweis |
| B3MAX | Höchstlänge | Par 3 235, Par 4 435, Par 5 575 m | Fehler, nicht ignorierbar |
| BEND | Knick-Abstände | letzter Knick → Grün ≤ 200 m, Knick → Knick ≤ 220 m | Hinweis |
| BENDCOUNT | Knick-Anzahl | Par 3: 0, Par 4: 1, Par 5: 2 | Hinweis |
| BENDANG / BENDANGMAX | Knickwinkel | > 100° Hinweis, > 120° Fehler | Hinweis / Fehler |
| C1 | parallele Bahnen | 70 m (erste und letzte 60 m der Bahn ausgenommen) | Hinweis |
| C2 | Landezone → Nachbarbahn | 70 m | Hinweis |
| C3 | Landezone/Grün → Weg/Gebäude | 50 m | Hinweis |
| C4 | Spiellinie → Gebäude | 30 m | Hinweis |
| C5 | Abschlag → Gebäude | 25 m | Hinweis |
| C6 | Spiellinien kreuzen sich | – | Fehler |
| B14 | öffentlicher Weg gequert | nur in den ersten 30 m nach hinterem Abschlag | Fehler |
| B4 | Stromleitung (Fairway darf unter der Leitung laufen) | Abschlag 25 m zur Leitung, Spiellinie 27 m zum Mast | Hinweis |
| PWRGREEN | Grün ↔ Hochleitung/Mast | ≥ 40 m | Hinweis |
| PWRLZ | Landezone nicht unter Hochleitung | ≥ 25 m zur Leitungsachse | Hinweis |
| B12 | Hecke gequert | ≥ 100 m nach Abschlag, ≥ 30 m vor Grün | Hinweis |
| C17–C21 | Abschlag/Grün zu Wald, Hecke, Einzelbaum, Sand, Graben | 8 / Breite+8 / Krone+2 / 2 / 10 m | Hinweis |
| SITE | Abschlag, Grün, Spiellinie im Gelände, nicht in Sperrfläche | – | Hinweis |
| B8 | Weg Grün → nächster Abschlag (kürzester von Weiß/Gelb/Rot; Weg ×1,5) | > 80 m auffällig, > 180 m rot | Hinweis / Fehler |
| RANGE | Driving-Range-Größe | ≥ 250 × 80 m | Hinweis |
| LOOP | 9er-Schleife | 2.900–3.100 m, Par 35–37 (Meldung nennt nur den verletzten Teil) | Hinweis |
| C10 | Par-Mix je 9 | Par 3: 2–3, Par 4: 4–5, Par 5: 1–3 | Hinweis |
| C11 | Abwechslung | keine zwei Par 3 hintereinander, ≤ 3 Bahnen in ähnlicher Richtung (±30°) | Hinweis |
| B10 | Signatur-Löcher | 6 je 18 Loch (anteilig) | Hinweis |
| B1 / B2 | 18-Loch-Runde | 5.800–6.200 m / Par 71–72 | Hinweis |
| B5 | Clubhaus, Range-Abschlag, Tee 1 | ≤ 100 m | Fehler |
| B7 | Tee 1 nahe Clubhaus und Range | ≤ 80 m | Hinweis |
| C8 | Start/Ende jeder Schleife nahe Clubhaus | ≤ 80 m | Hinweis |
| B6 | Spiellinie → Range | ≥ 20 m | Hinweis |
| C7 | öffentlicher Weg → Range | ≥ 40 m | Hinweis |
| B15 | Clubhaus-Zone | im Umkreis 250 m gilt 50 m statt C1 | Hinweis |

### 5.2 Platzkategorie

Gewählt im Gelände-Panel; überschreibt die Sicherheitsabstände (Werte in m):

| Regel | Internationale Meisterschaft (Standard) | Meisterschaftsplatz | Freizeitplatz |
|---|---|---|---|
| C1 Bahnabstand | 70 | 55 | 40 |
| C2 Landezone → Nachbarbahn | 70 | 55 | 40 |
| C3 Landezone/Grün → Weg/Gebäude | 50 | 40 | 30 |
| C4 Spiellinie → Gebäude | 30 | 25 | 15 |
| C5 Abschlag → Gebäude | 25 | 20 | 15 |

C2–C5 im Verhältnis von C1 skaliert, auf 5 m gerundet.

## 6. Merkmale (Signatur-Kandidaten)

Automatisch erkannt und als ✨ in der Lochkarte angezeigt: Waldlichtung, Spiel über Wasser, Wasser am Grün, Dogleg um Bäume, Spiel über Hecke, Sandbunker. Erkannte Merkmale machen ein Loch zum Kandidaten für ein Signatur-Loch.

## 7. Offen / später

- Mehrsprachigkeit (inkl. deutsches Zahlenformat, km ab 1.000 m)
- Clubhaus-Zone (B15) mit Platzkategorie abstimmen
- Par-3-Regelprofil (Lochlängen fehlen noch)
- Namen für Anlagen
- Live-Anzeige beim Verschieben einzelner Eckpunkte
- Regeln für geplante Bunker/Teiche (z. B. Abstand zu fremden Abschlägen)
- Baukosten (V2), Teilen per Link (bewusst weggelassen)
