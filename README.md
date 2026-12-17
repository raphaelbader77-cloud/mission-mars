# Mission Mars

Mission Mars ist ein SQL-Adventure auf Englisch und Deutsch für den Informatikunterricht und ein Projekt von zwei Schülern eines Schweizer Gymnasiums. Im Jahr 2187 sind grosse Teile der Erde durch Umweltverschmutzung unbewohnbar geworden. Als Mission Systems Officer wählst du mit NOVA fünf weitere Personen aus 25 Bewerbungen für die erste dauerhafte Marskolonie von Project ARES aus. Kapitel 1 enthält eine interaktive Einführung und neun Aufgaben mit echten PostgreSQL-Abfragen. In Kapitel 2 baust du mit Alex Chen in zwölf weiteren Missionen das Raumschiff. In Kapitel 3 bringst du ARES in sieben Missionen bis in die Marsumlaufbahn. In den letzten 16 Missionen landest du auf dem Mars und sicherst die Versorgung der Kolonie.

## Sofort spielen

1. Die GitHub-Pages-Adresse des Projekts öffnen. [Mission Mars auf GitHub Pages](https://raphaelbader77-cloud.github.io/mission-mars/)
2. **New Game** wählen. Fünf illustrierte Szenen führen in Project ARES ein. Nach der Begrüssung zeigt NOVA die sieben Stationen der Konsole. Mit **Skip Intro** und **Skip Tutorial** erreichst du direkt die erste SQL-Aufgabe.
3. Für spätere Sitzungen dasselbe Browserprofil und dieselbe Adresse verwenden. **Continue** setzt den lokalen Flug fort.

Zum lokalen Spielen zuerst `npm ci` und `npm run build` im Projektordner ausführen. `python3 play.py` öffnet den fertigen Build unter `http://127.0.0.1:8084/`. Unter Windows lautet der Befehl `py -3 play.py`. Mit **Ctrl+C** endet der lokale Dateiserver. Die Browser-Laufzeit benötigt HTTPS oder localhost für Web Locks und den Zugriff auf den Spielstand.

## Sprache und Abschlussmissionen

Oben in der Konsole kannst du jederzeit zwischen **English** und **Deutsch** wechseln, auch während eines Rundgangs oder einer Übertragung. Beim ersten Besuch entscheidet die Browsersprache. Im SQL-Handbuch erklärt ein Wortschatz die englischen Datenbankwerte. Beide Sprachen verwenden dieselben Tabellen, Rezepte und Spielstände.

In **Die endgültige Crew** untersuchst du die verfügbaren Berufe und die Personen, die das Schiff vorbereiten können. Deine abschliessende Liste füllt die fünf freien Plätze. In **Ein unerwartetes Problem** fällt beim Drucktest die Luftschleuse aus. Du prüfst die Ersatzteile, erfasst Sarahs Lieferung und stellst eine passende Dichtung her. Erst wenn sie eingebaut ist und die Systeme geprüft sind, kann die sechsköpfige Crew starten.

| Ansicht | English | Deutsch |
|---|---|---|
| Hauptmenü | [Menü](docs/screenshots/menu-en.webp) | [Menü](docs/screenshots/menu-de.webp) |
| Endgültige Crew | [Crew](docs/screenshots/crew-final-en.webp) | [Crew](docs/screenshots/crew-final-de.webp) |
| Reparatur der Luftschleuse | [Luftschleuse](docs/screenshots/inspection-en.webp) | [Luftschleuse](docs/screenshots/inspection-de.webp) · [Mobil](docs/screenshots/inspection-mobile-de.webp) |
| Lagerhalle und Rezeptbuch | [24 Ausrüstungsteile](docs/screenshots/warehouse-items.webp) · [Rezepte](docs/screenshots/engineering-recipes.webp) | [Startfreigabe](docs/screenshots/verified-de.webp) |
| Druckalarm und Crew | [Warnung in der Montagehalle](docs/screenshots/pressure-alarm.webp) · [Bestätigte Crew](docs/screenshots/chapter-complete.webp) | [Luftschleuse auf dem Handy](docs/screenshots/inspection-mobile-de.webp) |

## Building the Future spielen

Nach der letzten Übertragung von Kapitel 1 öffnet **Enter Chapter 2** die Montagehalle. Eine bereits gespeicherte Crew kann direkt weiterfliegen. Die ersten fünf Missionen erkunden Lager und Inventar. Auf die letzte Lieferung folgen Bestandskorrektur und Ausschuss. In den Missionen 9–11 entstehen Batterie, Platinen, Rahmen und drei Bordsysteme. Mission 12 übergibt das geprüfte Schiff an die Startkontrolle.

**Inventory** öffnet den aktuellen Lagerbestand. Unter **Crafting Recipes** stehen die freigegebenen Rezepte mit Mengen und Fehlbeständen. Mit SQL stellst du Zutaten in die Tabelle `crafting`. Ein vollständiges Rezept löst die Herstellung aus. Multipliziere alle Zutaten mit derselben ganzen Zahl, um mehrere Teile in einem Auftrag herzustellen. In der Tabellenübersicht zeigen kleine Bilder die Mengen im Materiallager und die Qualität der Ausrüstung. **Restore mission checkpoint** stellt den Zustand am Missionsanfang wieder her. **Restart Chapter 2** bringt die ausgewählte Crew mit frischen Vorräten zurück in die Montagehalle.

Ein erfolgreicher Pull-Request-Build bietet das Archiv **mission-mars-playable-preview** beim Actions-Lauf zum Download an. Entpacken und `python3 play.py` ausführen. Für einen Probelauf ab der Montagehalle lässt sich im Vorschaufenster unter **Settings → Import Save** die mitgelieferte Datei `crew-ready.json` öffnen.

## Liftoff · Abheben

Nach der bestätigten Startfreigabe wählst du **Kapitel 3 starten**. Du ordnest die letzten Funkfenster der Erde, überprüfst die Ersatzverbindung und klärst, ob der Empfänger genug Energie hat und die Temperatur im sicheren Bereich bleibt. Für die Probe meldest du zuerst alle Messungen pro Fenster und grenzt dann deine Auswahl ein. Deine erste Abfrage steht dafür noch im Editor. Beim Mars erhältst du eine neue Messreihe für die Positionsprüfung.

- **Flugdeck** zeigt den aktuellen Bericht, die Flugroute und die bestätigten Bordsysteme. Frühere Berichte lassen sich aufklappen.
- **Tabellenübersicht** erklärt Felder, Einheiten und englische Datenbankwerte. Das **SQL-Handbuch** zeigt separate Beispiele für Sortierung, Zeilenbegrenzung, Aggregatfunktionen und Gruppenfilter.
- **Überspringen** schliesst die aktuelle Filmsequenz ab. Freie Missionssprünge gibt es ausschliesslich im Entwicklermodus. In der regulären Missionsauswahl kannst du abgeschlossene Flugaufträge separat üben.
- **Missionsstand wiederherstellen** führt zum ersten Bericht der aktiven Mission zurück. Ein Neustart von Kapitel 3 bewahrt Crew und Schiff. Die Ankunft schaltet die Landung frei.

## Der rote Planet und Ein neuer Anfang

Kapitel 4 hat acht Missionen. Mit `INNER JOIN`, `ON` und `AS` verbindest du die Karte mit den Messungen der Sonde. Mit `LEFT JOIN` und `IS NULL` suchst du fehlende Fracht. Du birgst Ersatzteile, baust ein Ladegerät für den Rover und wählst eine sichere Route. Vor Sonnenuntergang braucht die ganze Crew eine Unterkunft.

In den acht Missionen von Kapitel 5 organisierst du die Nachtwache und prüfst die Batteriereserve. Du fertigst zwei Rohrdichtungen, testest die Wasserkreisläufe und versorgst die Beete mit Licht. Nach der Schiffswahl entscheidest du anhand der Ernte, ob die nächste Crew starten kann. Der letzte Film zeigt, was zwanzig Jahre nach der Landung aus der Basis geworden ist.

Die Werkstatt auf dem Mars verwendet die Fertigungsablage und das Rezeptbuch aus Kapitel 2. Ihr eigener Bestand stammt aus den geborgenen Kisten und bleibt über den Kapitelwechsel erhalten. Du kannst Zutaten mit `INSERT` einzeln oder gemeinsam einfügen und mit `UPDATE` oder `DELETE` korrigieren. Der fertige Auftrag verbraucht die Zutaten automatisch. Eine Übung hat ihren eigenen Lagerbestand.

## Bedienung

| Funktion | Bedienung |
|---|---|
| SQL ausführen | **Run Query** oder **Ctrl+Enter** bzw. **⌘+Enter** |
| Leeren oder neu beginnen | **Clear** leert den Editor. **Reset Query** setzt zusätzlich Hinweise und Rückmeldung der Aufgabe zurück. |
| Filmszenen | **Next** und **Back** blättern durch die Einleitung. **Settings** bietet Wiederholungen der Einleitung, der Tour und bereits gesehener Übertragungen. Die Musiklautstärke ist separat regelbar. |
| Hinweise | NOVA gibt drei freiwillige Hinweise zum aktuellen Auftragsschritt. Nach dem dritten Hinweis kannst du auch in den Abschlussmissionen eine Musterlösung aufklappen. Die Abfrage schreibst und startest du selbst. Bei Bauaufträgen passt sich die Lösung an die vorhandenen Teile an. |
| Tabelle untersuchen | **Tables Overview** öffnet in allen fünf Kapiteln die freigeschalteten Tabellen. Unter **Earlier chapters** bleiben die Daten früherer Kapitel zum Nachschlagen erhalten. Eine Tabelle aufklappen für die Datensätze, **Column information** für Feldtypen und Schlüssel. |
| Themen nachschlagen | Die aufklappbare Lernhilfe unter dem Ziel erklärt die aktuelle Aufgabe an einem anderen Beispiel. **SQL Guide** oben öffnet das ganze Handbuch. |
| Aufgabe wiederholen | **Chapter Selection** bzw. **Mission directory**, danach eine abgeschlossene Aufgabe auswählen |
| Besatzung | Nach Mission 9 sind alle vier Rollen besetzt. Die Tabelle crew enthält jetzt die fünf gewählten Personen und den Spieler. |
| Sicherung | **Settings → Export Save** speichert JSON. **Import Save** prüft die Datei vor Übernahme. |
| Ton und Bewegung | Im Einstellungsfenster schaltbar. Die Systemeinstellung für reduzierte Bewegung hat Vorrang. |

## Entwickeln und testen

Voraussetzungen sind Git, Node.js 24 mit npm und Python 3.10 oder neuer. GitHub Actions verwendet Python 3.12 für die lokalen Domänentests. Die erste Installation braucht Internet. Die npm-Versionen der Projektabhängigkeiten sind im Lockfile fixiert.

```sh
git clone https://github.com/raphaelbader77-cloud/mission-mars.git
cd mission-mars
npm ci
npm run dev
```

Den von Vite ausgegebenen Link öffnen. Änderungen in `src/` und `content/` erscheinen in der Entwicklungsansicht. Der Start kopiert die benötigten Laufzeitdateien aus den installierten npm-Paketen nach `public/vendor/`.

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run preview
```

Auf Linux lassen sich fehlende Systembibliotheken mit `npx playwright install --with-deps chromium` installieren. Unter Windows mit dem Python-Launcher die Teile von `npm test` mit `py -3 -m unittest discover -s tests` und `node --test tests/queries.test.mjs` ausführen. Playwright prüft den Produktionsbuild unter `http://127.0.0.1:4290/mission-mars/` mit frischen Browserprofilen. Der Machbarkeitstest unter `prototype.html` verwendet eine eigene Testdatenbank. Für eine manuelle Vorschau mit demselben Unterpfad dient `npm run preview -- --base /mission-mars/`.

## Entwicklermodus zum Spieltesten

Mit `npm run dev:playtest` öffnet sich die Entwicklungsfassung. **DEV MODE** oben im Spiel öffnet die Auswahl für fünf Kapitel und alle 44 Missionen. Ein Missionsname lädt den Anfang dieses Auftrags. **Restart current mission** verwirft den aktuellen Versuch. Die fünf **Replay chapter … introduction**-Schaltflächen spielen das jeweilige Intro ab und kehren anschliessend zum vorherigen Bildschirm zurück. [Missionsauswahl auf dem Smartphone](docs/screenshots/developer-mission-picker.webp)

**Exit Developer Mode** wechselt zum regulären Spielstand. Die normale Spieladresse öffnet bei jedem Aufruf den Entwicklermodus. Testfortschritt, Datenbanksperre und Exporte sind getrennt. **Reset playtest save** leert nur den Testspielstand.

Für einen verteilbaren Testbuild `npm run build:playtest` und `python play.py --playtest` verwenden. Im heruntergeladenen PR-Artefakt **mission-mars-developer-playtest** genügt `python play.py`. Der reguläre Build (`npm run build`, Ordner `dist/`) enthält die Missionsauswahl für Entwickler und ihre Checkpoints nicht. Während der Entwicklung veröffentlicht GitHub Pages den getesteten Build aus `dist-playtest/`. Die freie Auswahl ist auf der öffentlichen Startseite standardmässig aktiv. Erst auf ausdrücklichen Wunsch zur finalen Veröffentlichung auf `dist/` umstellen und die Live-Prüfung auf regulären Fortschritt wechseln.

Für einen neuen Werftauftrag werden die früheren SQL-Operationen in einer Transaktion aus frischen Startbeständen wiederholt. In `src/js/playtest-checkpoints.js` steht der nachvollziehbare Herstellungsweg. Beim Erweitern des Spiels diesen Weg und den unabhängigen Durchlauf in `tests/playtest.spec.js` ergänzen.

## Verzeichnis und Zuständigkeiten

| Pfad | Inhalt |
|---|---|
| `src/python/game.py` | Spielaktionen, Freischaltungen, Crew-Auswahl und Zustandsansicht |
| `src/python/domain.py` | Chapter, Mission, Character, GameState, SolutionValidator |
| `src/python/bridge.py` | Python-Einstieg für asynchrone SQL-Anfragen und Spielbefehle |
| `src/js/runtime*.js` | Nachrichten zwischen Oberfläche und Worker, Start der WebAssembly-Laufzeiten |
| `src/js/database.js`, `query-policy.js` | PostgreSQL-Schema, Lesezugriff, SQL-Analyse und Speicherung |
| `src/js/editor.js`, `screens.js`, `panels.js`, `main.js` | SQL-Editor, Szenen, Dialogfenster und Eingaben |
| `content/` | Missionen, Lehrtexte, Kapitelplan und Astronautendaten. In `cinematics.json` stehen Bildreferenzen, Alternativtexte und Dialoge für Intro, Übertragungen und Finale. |
| `public/art/`, `tools/generate_art.py` | Originalgrafiken. Der optionale Generator erzeugt die ursprünglichen Landschaften und Figuren. |
| `public/licenses/`, `scripts/vendor.mjs` | Lizenzhinweise und Kopieren der WebAssembly-Laufzeitdateien aus npm-Paketen |
| `src/js/ui-kit.js` | Pixel-Icons, Tabellen und per Web Audio erzeugte Klangeffekte |
| `tests/`, `prototype/` | Automatisierte Tests, Machbarkeitsversuch und Messungen |
| `docs/`, `.github/workflows/pages.yml` | Architektur, Zusammenarbeit und Veröffentlichung |

## Wie SQL bewertet wird

Python erhält die sichtbare Abfrage, fordert über eine asynchrone JavaScript-Funktion zwei Ergebnispaare von PGlite an und vergleicht sie. Pro Datensatz laufen Kandidatenabfrage und Referenzabfrage. Der Vergleich berücksichtigt die ausgewählten Quellspalten, PostgreSQL-Typen, Werte und Häufigkeiten. Aliasse und eine andere Zeilenreihenfolge sind in Kapitel 1 zulässig. Die DISTINCT-Mission prüft zusätzlich das entsprechende Merkmal im Syntaxbaum. In der zweiten Datenmenge sind Kandidaten und Grenzfälle anders kombiniert.

Ein Beispiel aus Mission 6 zeigt den Unterschied zwischen einer passenden Person und einer passenden Regel. Ines Costa bringt neun Jahre als Ingenieurin mit und ist bereits anderweitig eingeteilt. Eine Abfrage ohne Verfügbarkeitsbedingung findet sie fälschlich. Das Spiel lässt die Abfrage laufen, zeigt das Ergebnis und erklärt die Abweichung.

## Missionen und Kapitel ergänzen

1. Für eine zusätzliche Mission in Kapitel 1 in `content/missions.json` eine Definition mit einer fortlaufenden ID anlegen. `guide` verweist auf einen Eintrag in `content/guide.json`, `speaker` auf einen registrierten Charakter und `scene` auf eine Grafik in `public/art/`.
2. Ziel, Dialog, Referenzabfrage, drei Hinweise und eine Erfolgsmeldung ergänzen. Bei reinen Leseaufgaben übernimmt `Mission` die bestehende Prüfung. `ordered` aktivieren, wenn die Reihenfolge ausdrücklich Teil der Aufgabe ist.
3. Für neue Lernziele einen Guide-Eintrag, eine alternative Lösung und einen bewusst falschen Grenzfall ergänzen. Die Tests für die neun SQL-Aufgaben dokumentieren die bisherige Reihenfolge.
4. Für ein weiteres Kapitel den Eintrag in `content/chapters.json` mit einem eigenen Missionssatz verknüpfen. Die Kapitelwahl in `src/js/panels.js`, den Worker in `src/js/runtime-worker.js` und die Kapitelzuordnung in `src/python/game.py` erweitern. Kapitel 1 hat heute einen gemeinsamen Missionssatz mit fortlaufenden IDs. Seine IDs, Freischaltungen und Crew-Zuordnung müssen für bestehende Spielstände stabil bleiben.
5. Für weitere Schreibmissionen die Transaktionsprüfung in `EngineeringSession` und die Python-Spielregeln erweitern. Wenn sich das Speicherformat ändert, die Versionsnummer erhöhen und den Import alter Spielstände mit einer Migration abdecken. In Python- und Browsertests Übergang zwischen Kapiteln, Wiederaufnahme und bestehende Kapitel-1-Spielstände prüfen. [Architektur und Erweiterung um Kapitel 2](docs/ARCHITEKTUR.md#fertigung-und-spielstand-in-kapitel-2)

## Technische Grundlage

| Baustein | Festgelegte Version |
|---|---|
| Pyodide / eingebettetes CPython | 314.0.8 / 3.14.2 |
| PGlite | 0.6.0 |
| CodeMirror | Version 6, SQL-Sprachpaket 6.10.0 |
| pgsql-ast-parser | 12.0.2 |
| Vite / Playwright Test | 8.4.0 / 1.65.1 |

Vite bündelt JavaScript, CSS und CodeMirror. Im Browser-Worker führt Pyodide die Python-Spielregeln aus. PGlite führt PostgreSQL-Abfragen aus und speichert den Fortschritt in IndexedDB. Der Hoster liefert ausschliesslich statische Dateien aus. Bilder, Schriften und beide WebAssembly-Laufzeiten kommen von derselben Website. Links zu W3Schools sind freiwillige Vertiefungen.

Spielstände sind pro Browserprofil, Website und Installationspfad getrennt. Der Export enthält Fortschritt, bestätigte Crew-IDs und Einstellungen sowie die Version des unveränderlichen Kapitel-1-Datensatzes. Die restliche Crew und der Lernverlauf sind daraus eindeutig rekonstruierbar. Mit dem Start von Kapitel 3 enthält Version 5 zusätzlich das Flugprotokoll. Ab der Landung enthält Version 6 zusätzlich die Berichte, Filmschritte und die Freigabe der Wasserkreisläufe. Beim Import werden die Befehle erneut ausgeführt und geprüft. Nicht gesendete SQL-Entwürfe bleiben innerhalb der geöffneten Seite erhalten.

## Veröffentlichung und Zusammenarbeit

Entwickelt auf einem Branch und öffnet einen Pull Request gegen `main`. Der Workflow **Mission Mars on GitHub Pages** prüft Pull Requests mit Python, Node.js und Chromium. Bei einem Push auf `main` veröffentlicht er während der Entwicklungsphase `dist-playtest/` nach erfolgreichen Prüfungen. Unter **Settings → Pages → Build and deployment → Source** muss dafür **GitHub Actions** ausgewählt sein. [Team und Veröffentlichung](docs/TEAM-UND-PAGES.md)

## Grenzen

Kapitel 1 unterstützt eine einzelne lesende SELECT-Abfrage mit Spalten, Vergleichen und Filtern. Komplexere PostgreSQL-Ausdrücke können ausserhalb dieser Lernsprache liegen. Zwei Testdatenmengen erkennen viele zufällige Treffer, sind aber kein mathematischer Beweis für beliebige SQL-Abfragen. Pro Spielstand kann ein Tab gleichzeitig schreiben. Löschen der Browserdaten entfernt die lokale Datenbank.

Die beiden WASM-Laufzeiten benötigen auf schwächeren Geräten Zeit und Speicher. [Tests](docs/TESTS.md) · [Prototyp und Messwerte](prototype/README.md)

Eigene Grafiken und Klänge, Paketlizenzen und Quellen sind in [Assets und Bibliotheken](docs/ASSETS.md) dokumentiert.

**Interface tour** im Missionsbildschirm startet NOVAs Rundgang erneut. In der Tabellenübersicht erklärt NOVA Zeilen und Spalten anhand echter Beispieldaten. Die erste gewertete Aufgabe ist eine eigene SELECT-Abfrage.
