# Testprotokoll · Kapitel 1 bis 5

## Zweisprachige Abschlussmissionen

Der automatisierte Katalogvergleich prüft die Texte auf vorhandene deutsche Fassungen, Schweizer Orthografie und übereinstimmende Platzhalter. Darunter sind die Aufgaben, Dialoge und Hinweise aller 44 Missionen, die SQL-Handbucheinträge, die Filmtexte, die alte Endabnahme und die Meldungen für Oberfläche, Tutorial, Rückmeldungen und Wortschatz. SQL-Beispiele, Datenbankwerte und Eigennamen werden in beiden Sprachen gemeinsam verwendet.

Der Chromium-Test in `tests/bilingual.spec.js` startet mit `de-CH`, wechselt im Menü, in den Einstellungen, im Film, im Rundgang, in den Abschlussmissionen und im Rezeptbuch die Sprache. Er reicht die Crewberichte in umgekehrter Reihenfolge ein, lädt den Spielstand nach dem ersten Bericht und später mit einer halbfertigen Schleusendichtung neu und prüft die Übergabe an die Startleitung. Die Bildschirmaufnahmen im README stammen aus diesem Durchlauf. Der Pages-Workflow wiederholt den Test am öffentlichen Einstiegspunkt. Die regulären Browserdurchläufe testen zusätzlich beide Kapitel auf Englisch, die gesperrte Release-Konfiguration und den Export/Import älterer Spielstände.

Zwei vollständige reguläre Durchläufe in `tests/expedition.spec.js` beginnen auf einem leeren Spielstand, einer auf Deutsch und einer auf Englisch. Beide erreichen über alle 21 Missionen die Startfreigabe und laden danach den abgeschlossenen Spielstand erneut. Die letzten zwei Systeme verwenden drei gemeinsam hergestellte Platinen. Der Integrationstest prüft zusätzlich falsche Mengenverhältnisse, ungenügenden Vorrat, die Qualitätsgrenze 30, das Verbot einer frühen Startfreigabe und den einmaligen Verbrauch der neuen Dichtung. Die Browserprüfungen laufen in Chromium auf Desktop- und simulierten Mobilgrössen.

## Durchgeführte Prüfungen

| Bereich | Durchführung | Beobachtung |
|---|---|---|
| Machbarkeit | Separater Browserprototyp, Erststart und Reload | Pyodide validierte die Zeilen in Python. PGlite meldete SQLSTATE 42601 nach absichtlich falschem SQL. Die Folgeabfrage war erfolgreich. Zwei zusammen gespeicherte Zähler blieben nach Reload konsistent. |
| Python-Modell | Acht unittest-Tests | Sperren, Importvalidierung, Reihenfolge, NULL, Typen, Dubletten und Inhaltsreferenzen bestanden. |
| SQL und Laufzeitgrenze | Node-Test mit echtem Pyodide und PGlite | Der gemeinsame Node-Testlauf für beide Kapitel bestand mit 22 gezählten Tests. Neun SQL-Missionen wurden jeweils mit neun Eingaben geprüft. |
| Spielbarkeit | Interaktiver Chromium-Durchlauf gegen den statisch ausgelieferten Produktionsbuild unter `/mission-mars/` | Bildfolge ohne Szeneüberschriften, Begrüssung, sieben Tutorialschritte, neun SQL-Aufgaben, drei Übertragungen und den Abschlussbildschirm mit vier Rollen erreicht. |
| Sicherung und Wiederaufnahme | Separater automatisierter Chromium-Durchlauf | Sechs bestätigte Crewmitglieder geprüft, Ton ausgeschaltet, JSON heruntergeladen, Fortschritt zurückgesetzt und dieselbe Datei importiert. Nach Reload erschienen dieselbe Crew und die gespeicherte Toneinstellung. |
| Wiederholung | Abgeschlossene Mission über Mission directory geöffnet | Der Editor öffnete die gewählte Leseaufgabe erneut, auch nach Reload und Continue. Ein ungültiger JSON-Import wurde abgewiesen; der vorhandene Spielstand blieb erhalten. |
| Darstellung | Chromium mit Desktop-, Tablet- und Smartphone-Viewport | Bei 390 und 768 CSS-Pixeln waren das Hauptmenü und der durchsuchbare Guide bedienbar. Bei 390 Pixeln blieb auch der SQL-Editor sichtbar. Die Seite hatte keinen horizontalen Überlauf. |
| Grafiken, Schriften und Ton | Lokale Bild- und Schriftdateien, Web Audio und SFX-Schalter geprüft | Titelgrafik sowie die sechs Crew-Sprites wurden geladen. Die Schriftdateien für Barlow, IBM Plex Mono und Press Start 2P waren verfügbar. Chromium startete die Oszillatoren für die Spielsignale. Bei ausgeschaltetem Ton blieb der nächste Klick stumm. |
| Build | `npm run build` | Vite erzeugte zwei statische HTML-Einstiege, lokale WASM-Dateien, Editor- und Worker-Bundles sowie die Assets. |
| Browserfehler und Pfade | Chromium-Tests gegen den gebauten Produktions-Unterpfad `/mission-mars/` | Die Tests beobachten fehlgeschlagene Anfragen, HTTP-Fehler, JavaScript- und Konsolenfehler und HTTP-Anfragen ausserhalb des Unterpfads. |

Die neun Prüfungen je SQL-Mission umfassen eine leere Eingabe, einen Syntaxfehler, einen Schreibversuch, eine falsche Spalte im Ergebnis, eine unbekannte Spalte, ein inhaltlich falsches Ergebnis, die Referenzlösung, eine gleichwertige Alternative und abweichende Formatierung. Zusätzliche Prüfungen decken fest codierte IDs, Mehrfachanweisungen, Funktionsaufrufe und den Zugriff auf andere Tabellen ab. Die erste Mission beginnt im SQL-Editor. Ein separater Browsertest prüft auf einem Smartphone-Viewport das Überspringen, Wiederholen und automatische Starten der Tour, auch nach einem vorherigen Spiel.

Der Browsertest verwendet die normale Editor-Tastenkombination, alle drei Hilfestufen, die heruntergeladene Datei und das Datei-Eingabefeld für den Import. Die akustische Qualität auf physischen Lautsprechern wurde nicht gemessen.

## Montagehalle und Startfreigabe

Der Integrationstest spielt alle zwölf Werftaufträge mit Pyodide und PGlite durch. Er prüft Grenzfälle für Wildcards und Qualitätswerte, gleichwertige Abfragen, fehlerhafte Schreibaufträge, Bestandsmangel, doppelte und verteilte Zutaten, Rollback eines fehlerhaften Stapels und die Sperre für den Einbau fehlender Systeme. Ein zweiter Aufbau vertauscht die Reihenfolge von Navigation und Lebenserhaltung.

Der Chromium-Test importiert eine abgeschlossene Crew der Version 3, öffnet die Montagehalle und reicht jeden Auftrag am SQL-Editor ein. Er stellt einen Spielstand mit teilweise gefüllter Werkbank aus IndexedDB und aus einer exportierten Datei wieder her, setzt den Missionscheckpoint zurück und erreicht nach der Schlussprüfung die Startfreigabe. Der Test prüft die gemeinsamen Tabellenkarten, die freiwilligen Hinweise, den grünen Erfolgsrahmen, beide Inventarbereiche und die Montageansicht bei 390 CSS-Pixeln. Der Durchlauf von Kapitel 1 startet weiterhin als neues Spiel und erreicht den Crew-Abschluss.

Ein zusätzlicher Kompatibilitätstest importierte einen echten Export aus der vorherigen Werft-Version. Aus einer bereits eingelegten Einheit Kupfer und zwei neuen Einheiten Lithium entstand eine Batterie. Nach dem Neuladen standen 29 Kupfer, 10 Lithium und genau eine Batterie im Inventar. Bei 320, 390 und 768 CSS-Pixeln liess sich das Rezeptbuch ohne horizontalen Überlauf öffnen.

[Tabellenübersicht](screenshots/tables-overview.webp) · [Lagerbestand](screenshots/inventory.webp) · [Werftkonsole](screenshots/engineering-console.webp) · [Rezeptbuch](screenshots/engineering-recipes.webp) · [Montage auf dem Handy](screenshots/engineering-mobile.webp) · [Startfreigabe](screenshots/engineering-launchpad.webp)

## Entwicklermodus

Der Playtest-Build läuft beim Browsertest auf einem zweiten lokalen Port. Alle 44 Missionen werden in wechselnder Reihenfolge direkt geöffnet und jeweils über den SQL-Editor abgeschlossen. Im letzten Bauauftrag sind die drei Systeme eingebaut. Die neu geprüfte Ersatzdichtung hat Qualität 15. Nickel liegt im Materiallager, Sarahs zwei Dichtungskits sind noch nicht erfasst. Der Test prüft auch die verbrauchten Rohstoffe.

Ein zweiter Durchlauf verwendet einen gespeicherten regulären Werftauftrag mit einer Einheit Kupfer auf der Werkbank. Zwei Tabs auf demselben Ursprung verwenden parallel ihre eigenen Datenbanken. Beide Intros, Neustart, Wechsel zwischen Kapiteln, Export, Import, Neuladen und Zurücksetzen erhalten die Trennung. Nach dem Ausschalten des Entwicklermodus entspricht der reguläre Export dem ursprünglichen Spielstand.

Beim Produktionsbuild prüft Playwright die ausgegebenen JavaScript-Dateien und öffnet ausdrücklich eine URL mit `?playtest=1`. Von einem neuen Spielstand aus ist genau die erste Mission wählbar. Erst nach ihrer Lösung wird die zweite Mission zugänglich. Der reguläre Spieldurchlauf prüft den späteren Übergang zur Montagehalle.

## Abheben

`tests/transit.test.mjs` führt die acht Berichte mit jeweils zwei Lösungen in PGlite aus. Es prüft die Tupel unabhängig vom SQL-Vergleich, einschliesslich der zweiten Datenmenge, einer zusätzlichen fehlerhaften Temperaturmessung und eines Anflugs ohne geeignetes Fenster. Für dieselben Python-Regeln in Pyodide werden die beiden älteren Inspektionen und die aktuelle Reparatur vollständig nachgespielt. Der Test simuliert auch eine fehlende Speicherbestätigung.

`tests/expedition.spec.js` spielt alle fünf Kapitel im regulären Build auf Englisch und Deutsch bis zur gespeicherten Kolonie. Die englische Route zeigt die acht Tafeln, die deutsche überspringt die Filme von Kapitel 3. Die Messung pro Bericht beginnt vor dem Tastenkürzel und endet mit dem sichtbaren Beleg. `tests/transit.spec.js` prüft unter anderem den Wechsel zwischen den beiden Probeberichten, Übungskopien, doppelte Eingaben, manipulierte Importe, einen neuen Browserkontext und das Zurückblättern nach Ankunft. Aufnahmen entstehen unter `test-results/` mit 360, 390 und 720 CSS-Pixeln sowie bei 200 % CSS-Zoom. Das sind simulierte Ansichten.

Für einen zusätzlichen Durchlauf in Firefox nach dem Build `npx playwright install firefox` und `npx playwright test tests/expedition.spec.js --browser=firefox` ausführen. Die reguläre Vorschau nutzt Port 4290, da Firefox Port 4190 blockiert. Der Entwicklermodus nutzt weiter Port 4191.

## Lernhilfe und Teilaufgaben

Der zweisprachige Durchlauf prüft die Tour des Flugdecks, die Lernhilfe unter dem Ziel, die sieben früheren Tabellen und die Musterlösungen für alle acht Berichte. Bei Mission 6 bleibt die erste Abfrage im Editor. Hinweise und Beispiel wechseln zu Schritt 2. Die Tests zur Crew und zur Montage prüfen die Fortschrittsanzeige auch bei umgekehrter Reihenfolge der Crewberichte und nach dem Neuladen.

In `tests/engineering.test.mjs` führt eine frische Crew für jeden Auftrag jeweils die nächste vorgeschlagene SQL-Anweisung in PGlite aus. Der Test beginnt zwei Aufträge mit einer teilweise belegten Werkbank bzw. einem bereits gefertigten Teil. Er kontrolliert, dass das Anzeigen der Lösung den Spielstand unverändert lässt und die Vorschläge bis zum erfolgreichen Drucktest führen.

## Wiederholen

```sh
npm ci
npm test
npm run build
npx playwright install chromium
npm run test:browser
node prototype/node-probe.mjs
```

Für einen bereits installierten Chromium-Browser kann `MARS_TEST_CHROMIUM` auf die ausführbare Datei zeigen. Die Testläufe verwenden temporäre Browserprofile. Für eine manuelle Prüfung unter `/mission-mars/` die Vorschau mit `npm run preview -- --base /mission-mars/` starten und die von Vite ausgegebene Adresse öffnen.

Die Playwright-Prüfungen laufen lokal und in GitHub Actions. Die Prüfung der öffentlichen Version erfolgt nach dem Deployment gemäss [Team und Veröffentlichung](TEAM-UND-PAGES.md). Durchläufe auf physischer Android- und iOS-Hardware, in Safari und in Firefox sind eigene Prüfungen. [Prototyp und Messbedingungen](../prototype/README.md)

### Landung und Kolonie

`surface.test.mjs` prüft die 16 Marsaufträge mit PGlite und Pyodide, einschliesslich leerer Ergebnisse, abgewiesener Schreibversuche, isolierter Wiederholungen, Chargenfertigung und der Migration laufender und abgeschlossener Spielstände. `expedition.spec.js` spielt auf Deutsch und Englisch vom ersten Crewauftrag bis zur Ernte und prüft Bilder, Hinweise, Musterlösungen, Tabellen und erneutes Laden. `transit.spec.js` prüft zusätzlich Importfehler, Neustart, Sprachwechsel und schmale Bildschirme.

Der Werkstatttest in `transit.spec.js` lädt eine teilweise gefüllte Ablage neu, testet eine gesperrte Änderung am Lager, leert die Ablage, importiert sie erneut und vervollständigt das Rezept. Nach erneutem Laden müssen drei Solarzellen und ein Ladegerät übrig sein.
