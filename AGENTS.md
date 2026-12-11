# Mission Mars

Mission Mars ist ein statisches SQL-Lernspiel für den Browser. Kapitel 1 umfasst die Orientierung und neun SQL-Missionen. Bei technischen Änderungen bleiben Gestaltung, englische Dialoge, Lernziele und Spielregeln erhalten, soweit die Aufgabe ihre Änderung nicht verlangt.

## Zuständigkeiten

- `content/` enthält Szenenreferenzen, Story, Lehrtexte, Aufgaben und Crew-Daten. Beim Bearbeiten die Referenzen auf Missions-IDs, Guide, Sprecher und Grafiken gemeinsam prüfen.
- `src/python/` ist für Spielregeln, Fortschritt, Bewertung und Spielstandformat zuständig. Pyodide führt den Python-Code im Worker aus.
- `src/js/database.js` und `src/js/query-policy.js` steuern den PostgreSQL-Zugriff über PGlite. Die Leseaufgaben prüfen Schüler- und Referenzabfragen auf zwei Datenmengen. Schreibaufgaben benötigen eine eigene transaktionale Strategie.
- `src/js/runtime*.js` verbindet die Oberfläche mit dem Worker und der lokalen IndexedDB. Bei Änderungen am Spielstandformat ältere Exporte und bestehende Spielstände berücksichtigen. Die Speicheridentität hängt vom Ursprung und dem Pfad der Startseite ab.
- `src/js/screens.js`, `src/js/panels.js`, `src/js/main.js` und `src/style.css` bilden die Oberfläche. Originalgrafiken und Lizenztexte liegen in `public/art/` und `public/licenses/`.

## Entwicklung und Veröffentlichung

- Mit Node.js 24 und `npm ci` arbeiten. Bei Änderungen der Abhängigkeiten auch `package-lock.json`, die Drittanbieter-Lizenzen und die kopierten Dateien in `scripts/vendor.mjs` prüfen.
- `npm run dev` startet Vite. `npm test` führt die Python- und SQL-Tests aus. Vor `npm run test:browser` den Produktionsbuild mit `npm run build` erstellen und Chromium mit `npx playwright install chromium` installieren.
- Assets relativ zum Eintrag auflösen. Der Produktionsbuild muss unter `/mission-mars/` laufen. Playwright prüft diesen Unterpfad und beobachtet Browserfehler sowie fehlgeschlagene Anfragen.
- Abhängigkeiten, Schriften und WebAssembly-Dateien lokal ausliefern. Der Betrieb erfolgt über GitHub Pages ohne eigenes Backend, Tracking oder kostenpflichtige Dienste.
- `dist/`, `public/vendor/`, `node_modules/` und Testausgaben sind generiert. Änderungen an Quellen vornehmen und den Build daraus erzeugen. Den Veröffentlichungsworkflow unter `.github/workflows/pages.yml` pflegen.

## Lernprinzipien

Reguläre Missionen verlangen eine selbst geschriebene SQL-Abfrage. Neue Befehle und Operatoren werden pro Thema in `content/guide.json` über `focus` gekennzeichnet. Der Editor behält sein normales Syntax-Highlighting. Reine Wiederholungen erhalten eine leere Fokusliste. Neue Bedienelemente werden erst bei ihrer ersten Verwendung erklärt. Spotlight-Touren sind kurz, überspringbar und erneut aufrufbar. Jede Mission führt nur so viel neue Syntax ein, wie ihr Lernziel erfordert.

Die Einführung vergibt keinen Missionsfortschritt. Beim Lesen von Spielständen der Version 1 zieht Python die ehemalige Orientierung einmalig von Position und Abschlusszahl ab (Mindestposition 1). Die Speicheradresse bleibt gleich. Kapitel-1-Exporte verwenden Version 3. Nach Eintritt in die Montagehalle enthält Version 4 zusätzlich das validierte Aktionsprotokoll. Kapitel-2-Inhalte stehen in `content/engineering.json`, Python-Regeln in `src/python/engineering.py` und die Transaktionsstrategie in `src/js/engineering-session.js`. Version 2 behält ihre Missionsnummern. Version 3 speichert zusätzlich die Position im Intro, die ausstehende Übertragung und die Musiklautstärke.

## Neue Kapitel

- Entwickle Spielertexte von Anfang an auf Englisch und in Schweizer Standarddeutsch mit «ss». Verwende die zentralen Ressourcen in `content/locales/`, den gemeinsamen SQL-Wortschatz und stabile Schlüssel. SQL, Spaltennamen und Datenbankwerte sind in allen Sprachen identisch. Schreibe Werte für deutschsprachige Spielende bei Bedarf als «Kupfer ('Copper')».
- Führe von einer erzählerischen Einführung über schrittweise Lern- und Übungsmissionen zur Abschlussmission und zur Schlusssequenz. Die Geschichte stellt das Problem. Die Lernhilfe erklärt das Werkzeug anhand eines anderen Beispiels. Die Spielenden entwickeln die Lösung.
- Richte die Missionszahl nach der Geschichte und dem Übungsbedarf aus. Wiederhole frühere Kenntnisse in neuen Situationen. Neue Syntax ist nur dort nötig, wo die Geschichte oder das Lernziel sie erfordert.
- Erweitere den letzten regulären Auftrag zu einer zusammenhängenden Abschlussmission. Die Geschichte bestimmt, welche bekannten SQL-Befehle nötig sind. Ein kurzes, neues Problem hat Vorrang vor einer Wiederholung des Lehrplans. Führe im Finale keine neue Syntax ein. Das letzte Kapitel des Spiels soll hauptsächlich eine kapitelübergreifende Herausforderung sein.
- Prüfe Ergebnisse und zulässige Zustandsänderungen. Akzeptiere gleichwertige Lösungen. Biete optionale, abgestufte Hinweise. Bewahre Reihenfolgefreiheit, wo die Handlung sie zulässt.
- Stimme Figuren, Bildsprache, Musik und Übergänge mit dem bisherigen Spiel ab. Kapitelabschlüsse müssen aus dem tatsächlichen Datenbankzustand folgen. Plane deterministische Testkontrollpunkte und sichere Rücksetzungen ein.
- Halte interne IDs und bestehende Spielstände kompatibel. Der Sprachwechsel verändert ausschliesslich die Darstellung. Fortschritt, SQL-Editor und Fertigungsablage bleiben erhalten. Ergänze Inhaltstests und prüfe die echten Browserabläufe in beiden Sprachen.
- Die veröffentlichte Entwicklungsversion nutzt weiterhin den Playtest-Build. Den regulären Build mit Missionssperren erst auf ausdrücklichen Wunsch als finale Version veröffentlichen.

## Abschlussberichte und Spielstände

Die Datenkennung `ares-25-v2` beschreibt 25 Bewerbungen und sechs Plätze. Die validierte Namens- und Berufsliste liefert die fünf Bewerber-IDs. In derselben Datenbanktransaktion werden die Crew und der Fortschritt gespeichert. Beim Laden alter Spielstände bleiben abgeschlossene Missionen erhalten. Eine bereits vollständige Crew erhält die fünf neuen, für diese Geschichte festgelegten Mitglieder. Teilberichte der alten Bewerberauswahl müssen mit den neuen Bedingungen erneut eingereicht werden. Der ursprüngliche lokale Spielstand wird bei der Umstellung gesichert.

Neue Bauprotokolle starten mit `["start","assembly-v2"]`. Spiele alte Buchungen zuerst gegen die damaligen Daten und Fertigungsregeln ab. Vor der Abschlussmission erweitert ein protokolliertes Upgrade die Lagerhalle. Bereits entsorgte Qualitätsstufen bleiben entfernt. Wer eine frühere Abschlussmission begonnen hat, kann sie mit ihren ursprünglichen Daten und Bedingungen beenden. Neue Übergänge mit `["next","airlock"]` werten beim Drucktest die Ersatzdichtung neu. Die neue Dichtung wird im selben Auftrag hergestellt und eingebaut. Materialverbrauch, Reparatur, Prüfstatus und Buchung werden zusammen bestätigt. Die Spracheinstellung ist vom Fortschritt unabhängig.
