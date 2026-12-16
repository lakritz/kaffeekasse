# Kaffeekasse

Web-App für Ausgaben, Einnahmen und den eigenen Kaffee. Kein Build, keine Abhängigkeiten.

## Am Mac starten

    npm start

Danach im Browser öffnen:

- http://localhost:8123/ für die echte, anfangs leere App
- http://localhost:8123/?demo für Beispieldaten (getrennter Speicher)

Tests der Rechenlogik: `npm test`

## Veröffentlichen

Adresse: https://lakritz.github.io/kaffeekasse/

Änderungen committen, dann:

    npm run deploy

Das testet, lädt den Code nach `main` hoch und den Ordner `app/` nach `gh-pages`, woraus GitHub Pages die Seite baut.

## Aufbau

- `app/` ist die komplette App. Nur dieser Ordner wird später veröffentlicht.
- `app/logic.js` rechnet, `app/app.js` zeigt an, `app/store.js` speichert auf dem Gerät.
- `app/sw.js` macht die App offline nutzbar. **Nach jeder Änderung dort `VERSION` erhöhen**, sonst behält das iPhone die alte Fassung.

## Daten

Einträge liegen nur im Browser des jeweiligen Geräts. Mac und iPhone gleichen sich nicht ab.
Übertragen geht über „Mehr“ → „Sicherung speichern“ und „Sicherung einspielen“.
