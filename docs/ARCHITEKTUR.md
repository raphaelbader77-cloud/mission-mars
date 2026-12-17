# Architektur und Unterrichtsdokumentation

## Vom Spielziel zum Modell

Die Frage «Wer kann mitfliegen?» lässt sich als Datenbankabfrage ausdrücken. Eine Person kann erfahren, aber bereits eingeteilt sein. Deshalb braucht man mehrere Bedingungen, bevor man einen Namen auf das Flugmanifest schreibt. Der Spielverlauf liefert zuerst kleine Teilfragen und kombiniert sie in der letzten Mission.

Die Anwendung besteht aus statischen Dateien. Der Browser lädt das Menü und initialisiert die beiden WebAssembly-Laufzeiten in einem Worker. CodeMirror lädt erst beim ersten SQL-Editor. Im Gegensatz zu QRLock braucht dieses Projekt keinen dauerhaft betriebenen Python-Webserver. Der Server liefert Dateien aus, der Computer des Spielers führt Python und PostgreSQL aus.

## Verantwortlichkeiten und OOP

| Objekt | Verantwortung | Beispiel |
|---|---|---|
| `Game` | Erlaubte Zustandsübergänge und Spielregeln | Eine abgeschlossene Mission lässt sich wiederholen, eine gesperrte noch nicht starten. |
| `Chapter` | Baut Missionsobjekte aus denselben JSON-Feldern auf und findet sie über die ID | Die neun SQL-Aufgaben verwenden dieselbe Bewertungslogik. |
| `Mission` | Holt über eine übergebene Funktion Ist- und Soll-Ergebnisse ein; gibt die Prüfung an den Validator weiter | Mission 4 fordert Ingenieure an. |
| `Character` | Hält Identität, Anzeigename und Rolle einer Person zusammen | Alex Chens Schlüssel verbindet Dialogporträt und Crew-Sprite. |
| `SolutionValidator` | Vergleicht strukturierte Ergebnisse und erzeugt Lernfeedback | Vertauschte Zeilen dürfen richtig sein, fehlende Dubletten können falsch sein. |
| `GameState` | Speichert typisierte Daten und prüft das versionierte Austauschformat | Ein negativer Missionsstand oder ein unbekannter Pilot wird zurückgewiesen. |
| `Database` (JavaScript) | Parametrisierte Schreibvorgänge des Spiels, echte PostgreSQL-Abfragen, Metadaten | Der Explorer liest Spalten und Typen aus dem Datenbankkatalog. |

**Komposition.** Ein Game besitzt ein Chapter und einen GameState. Ein Chapter enthält mehrere Mission-Instanzen, die unterschiedliche Aufgaben, Texte und Referenzabfragen tragen. Character-Objekte werden in mehreren Dialogen und am Kapitelende wiederverwendet.


## Weg einer Abfrage

1. Der Spieler tippt in CodeMirror und drückt **Run Query**.
2. Die Oberfläche schickt einen Befehl mit einer Anfrage-ID an den Worker. Der Worker verarbeitet Befehle nacheinander.
3. `bridge.py` dekodiert die JSON-Daten und ruft `Game.command("attempt", ...)` auf. Die aktuelle Mission bestimmt die Referenzabfrage.
4. Python wartet mit `await` auf die registrierte Funktion `flight_bridge.query`. JavaScript parst die Eingabe, begrenzt ihre Struktur und führt sie in einer lesenden PostgreSQL-Transaktion aus.
5. Beide Datenmengen liefern Spaltenmetadaten und geordnete Werte pro Zeile zurück. JSON erhält Text, Zahlen, Boolean und NULL als unterschiedliche Datentypen.
6. Python prüft das Ergebnis. Bei Erfolg aktualisiert Game den Fortschritt. Erst nach dem Speichern erhält die Oberfläche die Bestätigung und kann die Folgemission anbieten.

Die Referenzabfrage und die Schülerabfrage lesen denselben Datenstand. Die ausgeführte Eingabe stammt aus dem zuvor geprüften Syntaxbaum. Ohne eine echte Datenquelle, mit schreibenden Operationen oder bei mehreren Anweisungen lehnt die Konsole die Eingabe ab. Die erlaubte Ausdruckstiefe und Textlänge sind begrenzt. Die Lernsprache erlaubt weder Funktionsaufrufe noch kartesische Produkte. Zusätzlich verwendet die Verbindung ein Abfragelimit von 1,5 Sekunden und läuft im Hintergrundthread.

## Warum zwei Datenmengen?

Mission 5 verlangt mindestens acht Jahre Erfahrung. Wer die IDs der passenden Personen kennt, könnte auf der sichtbaren Tabelle dieselben Zeilen auswählen. Die zweite, separat benannte Tabelle hat denselben Aufbau, andere IDs sowie gezielte Grenzwerte. Eine korrekte Regel funktioniert auf beiden Tabellen.

Spalten müssen in der geforderten Reihenfolge erscheinen. Der Prüfer verfolgt die ursprünglichen Spalten, sodass eine umbenannte Ausgabe zulässig bleibt. Für jede Zeile entsteht eine typgetreue Darstellung. `Counter` vergleicht ihre Häufigkeit. Für eine Mission mit `ordered: true` vergleicht der Prüfer die Listen in ihrer ursprünglichen Reihenfolge. Die DISTINCT-Lektion verlangt das Schlüsselwort über ein Merkmal im Syntaxbaum.

## Daten und Speicher

`flight.applicants` enthält 25 Bewerbungen. `calibration.applicants` prüft dieselben SQL-Regeln an anderen Daten. Die zweite lesbare Tabelle `crew` beginnt mit dem Missionsoffizier. Nach der bestätigten Auswahl fügt das Spiel die fünf passenden Bewerber hinzu und speichert die Crew-IDs gemeinsam mit dem Fortschritt.

`public.game_save` enthält einen versionierten JSONB-Datensatz. PGlite sichert ihn und die Datenbank in IndexedDB. Der Worker meldet bleibenden Fortschritt erst nach erfolgreichem Schreiben. Bei einem Speicherfehler stellt er seinen vorherigen Python-Zustand wieder her. Web Locks verhindern zwei gleichzeitige Schreiber im selben Browserprofil. Fehlerhafte Imports lassen den vorherigen Spielstand intakt.

Der Export enthält alle veränderlichen Kapitel-1-Daten. Die Kennung `ares-25-v2` bezeichnet das aktuelle Personalverzeichnis. Beim Wechsel von `ares-13-v1` bleibt der ursprüngliche lokale Spielstand als Download in den Einstellungen verfügbar. Für einen Wechsel der Adresse, des Browserprofils oder des Geräts dient der Export als Transportformat.

## Fertigung und Spielstand in Kapitel 2

Die Montagehalle verwendet fünf PostgreSQL-Tabellen. `inventory` enthält verfügbare Einheiten, `warehouse` das geprüfte Altmaterial, `crafting` die editierbaren Eingabezeilen, `recipes` je eine Zeile pro Produkt und Zutat und `spacecraft` den Einbau- und Prüfstatus. Der SQL-Parser begrenzt den Zugriff auf die im Auftrag freigegebenen Tabellen und Operationen. Leseaufträge laufen gegen den echten Bestand und einen zweiten Bestand mit zusätzlichen Grenzfällen.

`EngineeringSession` führt jeden Auftrag in einer PGlite-Transaktion aus. Python vergleicht in `EngineeringChapter` den Vorher- und Nachher-Zustand. `RecipeBook` summiert doppelte Zutaten und erkennt Rezepte unabhängig von der Eingabereihenfolge. Die Mengen müssen dasselbe positive ganzzahlige Vielfache eines einzigen Rezepts bilden. In einer Transaktion bucht der Worker die Zutaten ab, schreibt die entsprechende Produktmenge gut und leert das Fach. Bei der letzten Reparatur verbraucht er die neue Dichtung und protokolliert die bestandene Druckprüfung in derselben Transaktion. `SpacecraftAssembly` prüft vor dem Einbau, ob eine tatsächlich hergestellte Einheit verfügbar ist, und verbraucht sie. Die Anzeige liest den bestätigten Tabellenzustand.

Spielstände der Versionen 1–3 verwenden weiter den bisherigen Import. Mit Beginn der Montagehalle speichert Version 4 zusätzlich ein Protokoll bestätigter Kapitelaktionen in derselben Transaktion wie die geänderten Tabellen. Beim Wiederherstellen spielt die Montagehalle dieses gegen frische Tabellen ab und prüft Herstellung und Einbau erneut. Ein Checkpoint setzt das Protokoll auf den Missionsanfang zurück. Fehler beim Import oder Schreiben führen zum Rollback. Die Ladezeit wächst mit der Anzahl gespeicherter Aktionen.

## Vorschlag für eine Klassendemonstration

Die erste Person zeigt eine gültige, aber unvollständige Abfrage in Mission 6. Die zweite Person zeigt Ines Costas Datensatz im Explorer und ergänzt die fehlende Bedingung. Danach lässt sich am Python-Code zeigen, wie dasselbe Missionsobjekt erneut bewertet wird und erst beim Erfolg den Spielstand verändert. Zum Schluss das Crew-Manifest zeigen, als JSON exportieren und den Fortschritt aus dem Export wiederherstellen.


Nach den Missionen 3, 6 und 9 speichert Python die ausstehende Übertragung zusammen mit dem Missionsfortschritt. **Continue** setzt die Einleitung oder die Übertragung an der gespeicherten Position fort. Das Bestätigen einer Übertragung öffnet die nächste Mission oder den Abschlussbericht. Beim Wiederholen einer Szene liest die Oberfläche den Film ohne Fortschrittsänderung.

Die Orientierung ist eine unabhängige UI-Tour in `src/js/tour.js`. Schritte verbinden jeweils ein Bedienelement mit einer Erklärung. Das Python-Modell erzeugt ausschliesslich SQL-Missionen.

## Abheben und Spielstand in Kapitel 3

Die Integration baut auf `25eeb5884ca80b196f6b50e66d35db1ef877037c` auf. Kapitel 3 behält die Crew des Spielstands und übernimmt die drei eingebauten und verifizierten Systeme. Für die moderne Reparatur prüft Python zusätzlich den Drucktest. Ältere Inspektionen werden nach ihren damaligen Regeln wiederholt. Erst der Abschluss der letzten Übertragung erlaubt den Start.

`transit-sql.js` prüft einen SELECT-Syntaxbaum und führt die serialisierte Abfrage in einer schreibgeschützten Transaktion mit festem Suchpfad aus. Nur freigegebene Protokolle sind lesbar. Die Tabellenstruktur und die Werte stammen aus `content/transit-data.json`. Zur Bewertung dienen die sichtbaren Daten, eine Kalibrierung und zwei spezielle Grenzfälle. Die Reihenfolge ist bei Mission 1, 2 und 7 Teil des Auftrags. Die übrigen Vergleiche erhalten die Häufigkeit jeder Zeile. Bei Zahlen bleiben die Dezimalstellen aus PostgreSQL bis zum Vergleich erhalten.

`transit.py` bestimmt anhand der geprüften Zeilen, welche Verbindung, Energiereserve und Temperaturspanne bestätigt sind. Der Worker speichert die nächste Sitzung und allfällige Änderungen an den Protokollen gemeinsam. Die Werte des Anflugs kommen beim Weitergehen nach dem zweiten Probebericht hinzu. Erst nach `syncToFs()` übernimmt der Worker den neuen Stand. Fehlt die Bestätigung, liest er den Datensatz erneut und sperrt weitere Versuche bis zum erneuten Laden.

Ein begonnener Flug verwendet Version 5 mit `transit.version = "transit-v1"`. Gespeichert werden Start, bis zu fünf Filmpositionen, acht erfolgreiche SQL-Berichte und sieben Übergänge. Jede Filmposition hält die höchste besuchte und die gerade angezeigte Tafel sowie die Bestätigung fest. Beim Zurückblättern bleibt ein bereits erreichter Orbit erhalten. Ein erneutes Abspielen verändert keine Ereignisse.

Für Importe und Übungen stehen getrennte Prüfschemata mit dem Archiv allein und mit der späteren Messreihe bereit. So lässt sich die Abfrage für die Probe auch nach der Ankunft auf dem damaligen Datenstand wiederholen. Die gelesenen Ergebnisse werden erst nach erfolgreicher Wiederherstellung der Montagehalle in der richtigen Reihenfolge angewandt. Die Schaltfläche zur Wiederherstellung verwendet alle Ereignisse bis unmittelbar vor dem ersten Bericht der Mission. Eine Übungskopie verwirft der Worker beim Verlassen. Nur der gesonderte Playtest-Build kann aus Referenzberichten einen späteren Kontrollpunkt aufbauen.

### Landung und Kolonie

Ab Kapitel 4 ergänzt Version 6 das bisherige Flugprotokoll um `surface.version = "surface-v2"`. Der Worker rekonstruiert zuerst Crew, Schiff und Orbit. Anschliessend spielt `SurfaceSession` bis zu 44 Ereignisse durch. Die Regeln in `surface.py` verwenden nur geprüfte Ergebnisse. Ein Film kann erst nach seinem Auslöser bestätigt werden. Der letzte Bericht braucht einen freigegebenen Kreislauf mit genügend Essen und Wasser für die tatsächliche Crew.

`surface-data.json` beschreibt 14 Berichtstabellen und drei Rezepte. Die Crew wird aus dem Spielstand eingefügt. Zum Vergleich dienen veränderte Messwerte und zusätzliche Grenzfälle ohne gültigen Kandidaten. Abfragen sehen nur die im aktuellen Kapitel freigegebenen Tabellen. Die Pumpensteuerung darf nur das Feld `loops.active` setzen. Eine fehlgeschlagene Prüfung rollt die Änderungen an allen Datenmengen zum selben Sicherungspunkt zurück. Die Übungsfunktion rekonstruiert dazu eigene Tabellen in getrennten Schemas.

Nach dem Bericht zur Bergung entstehen im aktiven Mars-Schema die Tabellen `inventory`, `recipes` und `crafting`. In den drei Fertigungsmissionen prüft `inspectSQL` die Befehle. Nur die Ablage ist beschreibbar. `RecipeBook.match` aus Kapitel 2 vergleicht die Zutaten mit den Rezepten und dem Vorrat. Materialverbrauch, Produkt, leere Ablage und Fortschritt werden gemeinsam gespeichert. Solange Zutaten fehlen, hält ein einzelnes `stage`-Ereignis die aktuelle Ablage fest. Eine leere Ablage entfernt das Ereignis.

Beim Laden von `surface-v1` werden bereits gelösten Berichten die neuen Voraussetzungen mit geprüften Referenzbefehlen vorangestellt. Offene Berichte beginnen mit der ersten fehlenden Voraussetzung. Alte Abschlüsse bleiben gültig. Über die Kapitelauswahl lassen sich die neuen Aufgaben und über die Einstellungen der längere Schlussfilm nachholen.
