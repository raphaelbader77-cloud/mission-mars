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
