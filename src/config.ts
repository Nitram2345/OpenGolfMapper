// Zentrale Konfiguration aller Domain-Zahlen / central place for domain magic numbers.
// Plain consts, no loader. Rule values can be overridden per project in the Regeln dialog (RULE_DEFAULTS = defaults only).

/** Regel-Standardwerte (m, °, Par, Anzahl) / default values of every rule; keys = rule id. */
export const RULE_DEFAULTS: Record<string, Record<string, number>> = {
  B3: { p3Min: 130, p3Max: 230, p4Min: 280, p4Max: 430, p5Min: 450, p5Max: 560 },
  B3MAX: { p3MaxM: 235, p4MaxM: 435, p5MaxM: 575 },
  C1: { minM: 70, skipM: 60 },
  C2: { minM: 70 },
  C3: { minM: 50 },
  C4: { minM: 30 },
  C5: { minM: 25 },
  B14: { freeM: 30 },
  B4: { axisM: 25, mastM: 27 },
  PWRGREEN: { minM: 40 }, // Grün ↔ Hochleitung/Mast
  PWRLZ: { minM: 25 }, // Landezone ↔ Leitungsachse ("nicht unter der Leitung")
  BEND: { lastToGreenMaxM: 200, betweenMaxM: 220 },
  BENDANG: { maxDeg: 100 }, // Knickwinkel: darüber Hinweis
  BENDANGMAX: { maxDeg: 120 }, // darüber Fehler (rot)
  B12: { afterTeeM: 100, beforeGreenM: 30 },
  C17: { minM: 8 },
  C18: { extraM: 8, widthM: 2 },
  C19: { extraM: 2, crownM: 4 },
  C20: { minM: 2 },
  C21: { minM: 10 },
  B8: { warnM: 80, hardM: 180, pathFactor: 1.5 },
  RANGE: { minLengthM: 250, minWidthM: 80 },
  LOOP: { minM: 2900, maxM: 3100, parMin: 35, parMax: 37 },
  C10: { p3Min: 2, p3Max: 3, p4Min: 4, p4Max: 5, p5Min: 1, p5Max: 3 },
  C11: { maxRun: 3, angleDeg: 30 },
  B10: { per18: 6 },
  B1: { minM: 5800, maxM: 6200 },
  B2: { minPar: 71, maxPar: 72 },
  B5: { maxM: 100 },
  B7: { maxM: 80 },
  C8: { maxM: 80 },
  B6: { minM: 20 },
  C7: { pathM: 40 },
  B15: { radiusM: 250, minM: 50 },
};

/** Bahn-Geometrie / hole geometry (m) */
export const HOLE = {
  defaultLengthM: { 3: 170, 4: 360, 5: 500 } as Record<3 | 4 | 5, number>, // Standardlänge je Par
  maxBends: { 3: 0, 4: 1, 5: 2 } as Record<3 | 4 | 5, number>, // Knicke je Par (höchstens)
  bendAtM: 220, // Knick bei Par 4/5 nach so vielen m
  minLastSegmentM: 20, // letztes Segment mindestens (Grün nicht auf dem Knick)
  teeOffsetsM: { 3: [0, 10, 25], 4: [0, 25, 60], 5: [0, 25, 60] } as Record<3 | 4 | 5, number[]>, // Abschläge hinter dem Tee
  fairway: { widthM: 35, greenWidthM: 28, taperM: 60, minM: 20, maxM: 60, stepM: 5 }, // Breite je Loch einstellbar min–max
  green: { rx: 15, ry: 11, n: 32 }, // Grün-Ellipse (Halbachsen m, Eckpunkte)
  landingM: [180, 260] as [number, number], // Landezone von/bis ab Tee
};

/** Grün als Kreis in Regeln / green circle radius used by rules (m) */
export const HOLE_NUMBER_MAX = 36;
/** Tastatur: nach erster Ziffer 1–3 so lange auf eine zweite warten (ms) */
export const HOLE_DIGIT_WAIT_MS = 1000;
/** Bunker/Teich: Nierenform mit 7 Ecken; Halbachsen [rx, ry] m für klein/mittel/groß; dent = Anteil von ry, auf den der Punkt der flachen Seite nach innen rückt */
export const HAZARD = {
  corners: 7,
  size: { bunker: [[6, 4], [9, 6], [13, 8.5]], pond: [[14, 9], [24, 15], [38, 24]] } as Record<'bunker' | 'pond', [number, number][]>,
  dent: 0.3,
};
export const GREEN_R = 15;
/** Abtastschritt entlang Spiellinie / sampling step along play line (m) */
export const STEP_M = 10;
/** Höhenprofil beim Messen: höchstens so viele Messpunkte (lange Strecken bekommen größere Abstände) */
export const PROFILE_MAX_SAMPLES = 200;
/** Weg-Snap für B8: Weg gilt als verbunden, wenn Grün/Tee höchstens so weit entfernt (m) */
export const PATH_SNAP_M = 15;
/** Mindest-Vorfilter-Rand um Bahn-Boxen (m) / minimum prefilter margin around hole boxes */
export const PREFILTER_MIN_M = 100;

/** Merkmal-Erkennung / feature detection thresholds (m, °, Anteil) */
export const DETECT = {
  clearFrac: 0.5, // Anteil Baum-Treffer im Ring für "Schneise"
  clearRingM: 15, // Ring-Mitte neben Fairway-Rand
  halfFairwayM: 17.5, // halbe Fairway-Breite
  treeRowM: 5, // Baumreihe zählt bis so nah
  waterEndM: 20, // Wasser-Querung zählt nur vor den letzten m
  greenWaterM: 15, // Wasser am Grün
  doglegDeg: 20, // Mindestknick
  sandGreenM: 40, // Sand am Grün
  sandLandingM: 20, // Sand an Landezone
  prefilterM: 100, // Objekt-Vorfilter-Rand
  natureM: 30, // Natur nahe Fairway-Rand
};

/** Bewertung / score weights, penalties, caps */
export const SCORE = {
  max: { signature: 40, nature: 20, findings: 25, round: 15 } as const,
  sigPoints: 10, // je Signatur-Loch, wiederholtes Hauptmerkmal halbiert (diminishing factor)
  sigDecay: 2,
  penaltyYellow: 5, penaltyRed: 10, penaltyIgnored: 2,
  roundSlotPoints: 3,
};

/** Gelände-Check / site check */
export const SITE = {
  haPerLoop: { standard: 25, par3: 8 } as const, // Spec §6.1
  corridor: { standard: { lengthM: 350, widthM: 60 }, par3: { lengthM: 230, widthM: 60 } } as const,
  corridorScan: { stepM: 20, angleStepDeg: 10 }, // Abtastraster der Korridorsuche
  yellowRatio: 0.8, // Ampel gelb ab Anteil der Soll-Fläche
  defaultPathWidthM: 3,
};

/** Platzkategorie / course class */
export type CourseClass = 'intl' | 'champ' | 'leisure';
export const COURSE_CLASSES: CourseClass[] = ['intl', 'champ', 'leisure'];
/** Platzkategorie überschreibt RULE_DEFAULTS (intl = Defaults). C1 = Bahnabstand 70/55/40; C2–C5 im gleichen Verhältnis, auf 5 m gerundet. */
export const COURSE_CLASS_RULES: Record<CourseClass, Record<string, number>> = {
  intl: {},
  champ: { 'C1.minM': 55, 'C2.minM': 55, 'C3.minM': 40, 'C4.minM': 25, 'C5.minM': 20 },
  leisure: { 'C1.minM': 40, 'C2.minM': 40, 'C3.minM': 30, 'C4.minM': 15, 'C5.minM': 15 },
};
/** OSM-Laden / loading */
export const OSM = { maxLoadHa: 2000, bboxMarginM: 100 };
/** Höhenkacheln (Terrarium) für Hangschattierung und Höhenangaben. */
// Mapterhorn: Terrarium, 512 px, DE flächendeckend aus Landes-DGM1 (1 m, BW 0,25 m), sonst global 30 m. z16 ≈ 0,7 m/px; z17 nicht überall vorhanden.
// Feinste Stufe je Land verschieden (5-m-Regionen z14, 30-m-Rest z12): fehlende Kacheln werden aus der nächstgröberen bis minzoom hochgerechnet.
export const TERRAIN = { tiles: 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp', maxzoom: 16, minzoom: 12, tileSize: 512,
  attribution: '<a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">© Mapterhorn</a>' };
/** Ausweich-Quelle für Höhenwerte, wenn Mapterhorn nicht liefert (AWS Terrain Tiles, in DE ca. 30 m Raster). */
export const TERRAIN_FALLBACK = { tiles: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', maxzoom: 15, tileSize: 256 };
/** Offline-Speicher (Service Worker) für Höhenkacheln: höchstens so viele Kacheln, so viele Tage */
export const TERRAIN_CACHE = { maxEntries: 1500, maxAgeDays: 90 };

/** Verzögerung bis Prüfungen/Site-Check neu laufen (ms) */
export const DEBOUNCE_MS = 300;

/** Scorekarte / scorecard */
export const SCORECARD = {
  doglegWeight: 0.15, // Schwierigkeit: Gewicht der Summe der Knickwinkel (je 90°)
  teeOffLineM: 3, // Abschlag weiter als so weit von der Spiellinie → gestrichelte Linie zum Ziel
};

/** Phone: imagery button cycles these opacity steps (then off) */
export const IMAGERY_STEPS = [0.2, 0.4, 0.6, 0.8, 1];

/** Clubs */
export const CLUBS = { copySuffix: ' (Kopie)', maxNameLen: 80 };
