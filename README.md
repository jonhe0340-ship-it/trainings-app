# Training – Offline-Trainings-App fürs iPhone

Wochenplan, Abhaken, Streaks, Trainingsmodus, Läufe, Analyse und Körpergewicht.
Läuft komplett offline als Web-App vom Home-Bildschirm. Kein Login, kein Server, keine Tracker –
alle Daten bleiben in IndexedDB auf dem Gerät.

**App öffnen:** https://jonhe0340-ship-it.github.io/trainings-app/ (in Safari öffnen → Teilen → „Zum Home-Bildschirm“).
Jeder Push auf `main` testet, baut und veröffentlicht automatisch neu (GitHub Actions).

**Stand: Etappe 5 (alle Etappen umgesetzt)**

- Etappe 1: Gerüst, PWA, Datenbank mit Migrationen, Backup/Import, Wochenplan, Abhaken/Überspringen, Streaks.
- Etappe 2: Plan ändern („nur dieser Tag“ oder „dauerhaft“, frühere Wochen behalten ihren Plan),
  eigene Einheitstypen (Name, Farbe, Art), Trainingsvorlagen mit Übungen, Notizen und Sätzen
  (kg mit Komma, Wdh) – sortieren, duplizieren, löschen, mehrere pro Typ.
- Zwischenschritt „Alltag & Design“: Startseite mit Tagesring, Wochenstreifen, „Als Nächstes“ und
  „Tag geschafft“; „Rückgängig“ nach Abhaken/Überspringen/Übung löschen; Übungen direkt an der Einheit;
  Woche und Tage per Wischen blättern; Übungsnamen-Vorschläge und Volumen im Übungs-Editor;
  Streak-Kacheln mit Abstand zum Rekord; Farbakzente je Einheitstyp und dezente Animationen.
- Etappe 3: Trainingsmodus (Vollbild) mit Werten vom letzten Mal und Spalte „Vorher“, Sätze abhaken,
  kg/Wdh live ändern, Sätze/Übungen hinzufügen, Aufwärmsätze (zählen nicht in Volumen und 1RM);
  Pausen-Timer nach jedem Satz (rechnet mit Zeitstempeln, Signalton per Web Audio), Bildschirm wach
  halten (Wake Lock), laufendes Training übersteht Neustart; Zusammenfassung mit Dauer, Volumen und
  neuen Rekorden, Einheit wird automatisch abgehakt; Notiz mit Schlaf und Energie 1–5;
  Verlauf mit Bearbeiten und Löschen; Je Training genau eine Übungsliste.
- Etappe 4: Analyse pro Übung (Max-Gewicht, 1RM nach Epley, Volumen, beste Wdh; Zeitraum 4 Wochen bis
  Alles; Punkte antippbar), persönliche Rekorde mit Datum, Wochenvolumen und Trainings pro Woche,
  Hinweise (zweimal ≥ 10 Wdh → Gewicht erhöhen; dreimal gleicher bester Satz → Stagnation),
  Körpergewichtsübungen nach Wiederholungen. Läufe eintragen (Distanz, Zeit, Pace, Intervalle),
  Lauf hakt die Einheit ab, Pace-Verlauf und Wochenkilometer. Körpergewicht mit Verlauf.
  Diagramme selbst in SVG gezeichnet (keine Bibliothek).
- Etappe 5: Monatskalender (erledigt/übersprungen/geplant als farbige Punkte, Tag antippen),
  Wochenrückblick (Quote, Skip-Gründe, Volumen, Trainingszeit, schwerster Satz), Erfolge in vier
  Kategorien (Einheiten, Streak „Alles erledigt“, Trainings, Gesamtvolumen) mit Datum der Erreichung –
  alles aus den Daten berechnet, nichts zusätzlich gespeichert. Feinschliff an Diagrammen und Kontrasten.
- Trainingsmodus: *Mit Wochenplan*, *Ohne Plan* (Einheiten frei eintragen, nichts gilt als verpasst) oder
  *Ohne Plan, mit Wochenzielen* (Standard 4× Kraft, 3× Cardio; eigene Ziele nach Art oder Einheiten).
  Ein Wechsel gilt ab heute, frühere Tage bleiben unverändert.
- Eine Streak für alle Modi: Trainingstage in Folge (mind. eine Einheit abgehakt). Bis zu 3 Tage Pause frieren
  sie nur ein, der 4. Tag ohne Training beendet sie. Krank/Verletzt zählt nicht als Pause.
- Streak „Aktive Wochen“: Wochen in Folge mit mindestens einer Kraft- und einer Cardio-Einheit.
- Laufendes Training ist gesperrt (nur kg, Wdh, Haken). *Bearbeiten* fragt „Nur heute“ oder „Für immer“;
  „Für immer“ übernimmt Übungen, Sätze und Aufwärmsätze beim Tippen auf *Fertig* in die gespeicherten Übungen des Trainings.
- Rekorde (*Mehr → Rekorde*): bester Satz je Übung (Gewicht vor Wiederholungen), schnellste 5 km, längster Lauf;
  Hinweis beim Abhaken eines Rekordsatzes und beim Eintragen eines Rekordlaufs.
- Krank / Verletzt (*Heute* und Tagesansicht): ganzer Tag; mit Plan werden offene Einheiten übersprungen; Streak eingefroren.
- Tagesnotiz (*Heute* und Tagesansicht): Schlaf, Stimmung 1–5, Energie 1–5, Notiz.
- Befinden (*Analyse → Befinden*): Überblick, Erkenntnisse, Verlauf, Vergleiche (Training, Tag danach, Art, Rekordtage),
  Leistung je Schlaf-/Energie-/Stimmungsstufe, 19 Zusammenhänge (r), Wochentage, Gründe fürs Überspringen.

## Bedienung (Kurzfassung)

| Was | Wo |
|---|---|
| Einheit abhaken / überspringen | *Heute* oder *Woche → Tag*; versehentlich? unten *Rückgängig* tippen |
| Wochen / Tage blättern | nach links oder rechts wischen; im Tag oben ‹ › |
| Training starten | auf *Heute* an der Kraft-Einheit *Training starten* → starten (oder *Leer starten*) |
| Satz abhaken / Pause | Kreis rechts antippen → Pause läuft unten; −15 / +15 / *Fertig* |
| Aufwärmsatz | Satznummer antippen → „A“ |
| Pausenzeit | im Training unten, solange keine Pause läuft, oder *Mehr → Pausen-Timer* |
| Training beenden | oben *Beenden* → Zusammenfassung; Einheit ist dann abgehakt |
| Früheres Training ändern / löschen | Tab *Training → Verlauf* → Training → *Bearbeiten* |
| Lauf eintragen | an der Lauf-Einheit *Lauf eintragen* (auch nachträglich im Tag); Zeit als 28:30 oder 28,30 |
| Auswertung einer Übung | *Analyse → Übungen* → Übung; Diagrammpunkt antippen zeigt Datum und Wert |
| Läufe auswerten | *Analyse → Läufe* (Zeitraum, Laufart, Wochenkilometer, Pace-Verlauf) |
| Körpergewicht | *Analyse → Gewicht*; ein Wert pro Tag, neuer Wert ersetzt den alten (mit *Rückgängig*) |
| Monatskalender | *Woche → Monat*; Tag antippen zum Nachtragen, wischen zum Blättern |
| Wochenrückblick | *Woche → Rückblick*; laufende Woche zählt nur bereits fällige Einheiten („bisher“) |
| Monatsrückblick | *Woche → Rückblick → Monat*; gleicher Inhalt wie die Woche, für den ganzen Monat, blätterbar |
| Jahres-Heatmap | *Woche → Jahr*; jeder Tag ein Kästchen, je mehr erledigte Einheiten desto dunkler; Monat antippen öffnet den Kalender |
| Tages-Checkliste | oben auf *Heute*: „Eintragen, wie es dir geht“ und „Trainieren“; antippen springt hin, erledigt wandert abgehakt nach unten. Befinden-Wert 1–100 (Stimmung 40 %, Energie 35 %, Schlaf 25 %; 8–10 h perfekt, weniger zählt stärker ab als mehr) als zwei Kreisdiagramme für heute und gestern |
| Erfolge | *Analyse → Erfolge* |
| Ohne Plan trainieren, Wochenziele | *Mehr → Trainingsmodus*; Einheiten dann unter *Heute → Einheit hinzufügen* |
| Übungen einer Einheit (andere Tage) | im Tag den Namen unter der Einheit antippen |
| Nach oben springen | aktiven Tab unten nochmals antippen |
| Einen Tag anders planen | *Plan ändern* unter den Einheiten → „Nur dieser Tag“ oder „Dauerhaft“ |
| Wochentag dauerhaft ändern | *Mehr → Wochenplan* → Tag antippen (gilt ab heute) |
| Eigene Einheitstypen | *Mehr → Einheitstypen* (benutzte Typen werden archiviert statt gelöscht) |
| Trainings | Tab *Training*: Training antippen = Übungen bearbeiten; *Neues Training* legt ein weiteres an; speichert automatisch |

## Technik

| Teil | Wahl |
|---|---|
| Oberfläche | Preact + TypeScript (strict), eigener kleiner Hash-Router |
| Build | Vite, vite-plugin-pwa (Workbox, alles vorab gecacht) |
| Speicher | IndexedDB über `idb`, versioniertes Schema mit Migrationen |
| Diagramme | selbst in SVG gezeichnet (`src/ui/charts.tsx`), keine Bibliothek |
| Tests | Vitest (+ fake-indexeddb), Playwright (WebKit im iPhone-Format 390×844) |

Laufzeit-Abhängigkeiten: nur `preact` und `idb`. Keine Webfonts, keine CDNs, keine externen Aufrufe.

## Ordner

```
src/
  domain/    reine Logik ohne UI/DB (Datum, Plan, Streaks, …) – mit Unit-Tests
  db/        Schema, Migrationen, Öffnen/Reconnect, Backup, Sicherheitskopien
  screens/   heute/, woche/, mehr/, shared/
  ui/        Bausteine, Icons, Blatt (Modal)
  hooks/     useQuery, useToday
  styles/    tokens.css (Farben), base.css
e2e/         Playwright-Tests
scripts/     make-icons.mjs (erzeugt die PNG-Icons)
```

## Lokal entwickeln

Voraussetzung: Node.js 20.19 oder neuer.

```powershell
npm install
npm run dev          # Entwicklungsserver, http://localhost:5173
npm test             # Unit-Tests
npx playwright install webkit chromium   # einmalig, Testbrowser
npm run e2e          # Browser-Tests (baut vorher)
```

Screenshots aller Ansichten (hell und dunkel) nach `e2e/screenshots/`:

```powershell
$env:SCREENSHOTS = '1'; npx playwright test screenshots
```

## Veröffentlichen auf GitHub Pages

1. **Repository anlegen** auf github.com, z. B. `trainings-app`. Bei einem kostenlosen Konto muss es
   **öffentlich** sein, damit GitHub Pages funktioniert. Öffentlich ist nur der Code – deine
   Trainingsdaten liegen ausschließlich auf deinem iPhone.
2. **Code hochladen** (im Projektordner):
   ```powershell
   git remote add origin https://github.com/DEIN-NAME/trainings-app.git
   git push -u origin main
   ```
3. **Pages einschalten:** im Repository *Settings → Pages → Build and deployment → Source:
   „GitHub Actions“* wählen.
4. Der Workflow **„Tests und Veröffentlichung“** startet bei jedem Push auf `main` (Reiter *Actions*).
   Er führt die Unit-Tests aus, baut die App und veröffentlicht sie. Beim ersten Mal ggf. unter
   *Actions* auf „Run workflow“ tippen.
5. Nach 1–2 Minuten ist die App erreichbar unter
   `https://DEIN-NAME.github.io/trainings-app/`
   (heißt das Repository `DEIN-NAME.github.io`, dann direkt unter `https://DEIN-NAME.github.io/`).

Der Unterpfad wird im Workflow automatisch aus dem Repository-Namen gesetzt (`BASE_PATH`).

## Auf dem iPhone installieren

1. Die Adresse aus Schritt 5 in **Safari** öffnen (nicht in Chrome o. Ä. – nur Safari kann
   Web-Apps zum Home-Bildschirm hinzufügen).
2. Unten auf **Teilen** (Quadrat mit Pfeil) tippen.
3. **„Zum Home-Bildschirm“** wählen, Name „Training“ bestätigen, **Hinzufügen**.
4. Die App ab jetzt **immer über das Icon** auf dem Home-Bildschirm öffnen. Nur so gilt sie als
   eigene App mit eigenem, dauerhaftem Speicher. (Daten, die in Safari selbst eingegeben werden,
   sind getrennt davon und können von Safari nach einigen Wochen ohne Nutzung gelöscht werden.)
5. Einmal online öffnen – danach funktioniert sie auch im Flugmodus.

**Updates:** Nach einem neuen Push erscheint in der App unten „Neue Version verfügbar – Neu laden“.
Die App aktualisiert sich nie ungefragt.

## Datensicherheit

- **Speicher:** IndexedDB, beim Start wird `navigator.storage.persist()` angefragt. Der Status steht
  unter *Mehr → Daten & Backup*.
- **Fehler:** Jeder Speicherfehler erscheint als roter Hinweis und bleibt, bis er weggetippt wird.
  Schreibvorgänge warten, bis die Daten wirklich auf dem Gerät liegen. Trennt Safari die
  Datenbankverbindung, öffnet die App sie neu und versucht den Schreibvorgang noch einmal.
- **Backup:** *Mehr → Daten & Backup → Backup teilen / sichern* → „In Dateien sichern“
  (z. B. iCloud Drive). Nach 14 Tagen ohne Backup erinnert die Startseite.
- **Wiederherstellen:** *Backup importieren …* → Vorschau → *Jetzt einspielen*. Vorher wird der
  aktuelle Stand automatisch als Sicherheitskopie abgelegt.
- **Migrationen:** Vor jedem Datenbank-Update wird eine vollständige Sicherheitskopie in einer
  zweiten, getrennten Datenbank gespeichert. Schlägt ein Update fehl, bleiben die alten Daten
  unverändert. Die letzten 5 Sicherheitskopien lassen sich teilen oder wiederherstellen.

## Streak-Regeln

- **Alles erledigt:** Ein Tag zählt, wenn alle geplanten Einheiten erledigt sind.
- **Mindestens eine:** Ein Tag zählt, wenn mindestens eine Einheit erledigt ist.
- **Je Einheitstyp:** jede geplante Einheit dieses Typs in Folge.
- Ruhetage zählen nie und unterbrechen nichts. Krank/Verletzt unterbrechen nicht (zählen aber auch
  nicht). „An anderem Tag gemacht“ zählt nirgends – als wäre die Einheit nicht geplant gewesen.
- Geplante vergangene Tage ohne Eintrag gelten als verpasst und lassen sich nachtragen.
- Der heutige Tag unterbricht erst, wenn das Ergebnis feststeht.
- Gezählt wird ab dem Startdatum (Standard: erster App-Start; änderbar unter *Mehr → Streaks*).
