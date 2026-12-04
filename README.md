# Haushaltsbuch

Monatliche Einnahmen und Ausgaben erfassen: eigene Kategorien (Symbol + Farbe), wiederkehrende Buchungen, Auswertung (Ringdiagramm, 6-Monats-Verlauf), Beleg-Scan sowie Import mehrerer Buchungen aus Bank-Screenshots und PDFs (Kontoauszüge, Rechnungen, Gehaltsabrechnungen, auch gescannt). Einnahmen und Ausgaben werden über Vorzeichen, Soll/Haben (S/H), Stichwörter und bei Screenshots über die Textfarbe (grün) unterschieden. Die Texterkennung (Tesseract) ist eingebaut und läuft offline auf dem Gerät. Alle Daten bleiben lokal auf dem Gerät.

## Als Android-App installieren (empfohlen)
1. Auf der Seite **Releases** → „Haushaltsbuch (neueste Version)" die Datei `Haushaltsbuch.apk` herunterladen.
2. Öffnen und installieren. Beim ersten Mal erlaubt Android die Installation aus dieser Quelle (Browser) nach Rückfrage.
3. Updates: neue APK herunterladen und darüber installieren. Die Daten bleiben erhalten. Bitte nicht zwischendurch deinstallieren, dabei werden die Daten gelöscht.

Die Daten liegen im geschützten App-Speicher. „Browserdaten löschen" betrifft sie nicht. Über „Backup erstellen" sicherst du sie als Datei (z. B. in Google Drive), die App erinnert dich alle 14 Tage.

## Als Web-App (PWA)
Die App liegt in `www/` und wird per GitHub Pages veröffentlicht. Lokal testen: `python3 -m http.server 8000 --directory www`.

## Budget, Rückblick und Einordnung
- **Budget (Töpfe):** Eine Einnahme lässt sich auf Kategorien aufteilen (Schieberegler, „Vorschlag aus deinen Ausgaben“, „Wie letztes Mal“, „Rest verteilen“). Ausgaben werden vom Topf der Kategorie abgezogen. Bei wiederkehrendem Gehalt gilt die Aufteilung automatisch jeden Monat.
- **Rückblick:** Vergleich jeder Kategorie mit dem Vormonat und dem Schnitt der letzten Monate, Hinweise in Klartext, Ranking der Kosten (Händler, Einzelposten, Kategorien; 1/3/12 Monate; nach Art gefiltert). Ein Hinweis erscheint in den letzten Tagen und am Anfang eines Monats.
- **Muss · Hebel · Gewohnheit:** Einmal pro Händler einordnen, gilt für alle gleichnamigen Buchungen (Regeln), Kategorien haben eine Standard-Art. Bei Gewohnheiten fragt die App, ob sie noch zum Ziel passen (passt / reduzieren / streichen) und zeigt den Fortschritt.
- Rechenlogik: `www/logic.js` (testbar ohne Oberfläche, `npm test`), Oberfläche: `www/features.js`.

## Aufbau
- `www/` – die Web-App (`index.html`, `features.js` Oberfläche für Budget/Rückblick, `logic.js` Rechenlogik; kein Build nötig), `www/vendor/tesseract/` – gebündelte Texterkennung, `www/vendor/pdfjs/` – PDF-Leser (pdf.js)
- `android/` – Capacitor-Projekt, das `www/` in eine native Android-App einpackt
- `.github/workflows/android.yml` – baut die APK und veröffentlicht sie im Release „latest"
- `.github/workflows/pages.yml` – veröffentlicht die Web-Version

## Hinweis zur Signatur
Der Schlüssel in `android/app/haushaltsbuch.jks` ist ein einfacher Schlüssel für die private Nutzung und absichtlich im Repo, damit jedes Update dieselbe Signatur hat. Für eine Veröffentlichung im Play Store müsste ein eigener, geheimer Schlüssel verwendet werden.
