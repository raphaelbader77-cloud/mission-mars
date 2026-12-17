# Grafiken, Ton und Bibliotheken

Die Weltraumszene, das Space Center, der Kontrollraum, die Kolonievorschau, sieben Porträts und sechs Figuren-Sprites wurden eigens für Mission Mars erzeugt. `tools/generate_art.py` erzeugt die Kolonievorschau, Porträts und Figuren. Die handverlesenen ARES-Szenen bleiben dabei erhalten. Zum Ausführen aus dem Projektordner Python, Pillow und NumPy installieren. Die fertigen PNGs liegen in `public/art`; zum Spielen werden die Zeichenbibliotheken nicht benötigt. Die drei vorgegebenen Bilder dienten als Stilreferenz und werden nicht mit dem Spiel ausgeliefert.

Die acht Pixel-Art-Illustrationen für die Handlung wurden mit Bildgenerierung eigens für dieses Kapitel erstellt. Die Spielgrafiken liegen mit 512 × 288 Pixeln als lokale PNG-Dateien in `public/art/film-*.png`. Sie zeigen die Erde, das Industriegebiet, die verlassene Stadt, Mars, die ARES-Zentrale, die Habitatplanung, die Notfallmeldung und den Hangar. Erzähltexte und Bildbeschreibungen liegen in `content/cinematics.json`. Der Renderer zeigt das vollständige Bild im Seitenverhältnis 16:9.

Für Kapitel 2 entstanden acht weitere eigens generierte Illustrationen. Die WebP-Dateien in `public/art/engineering/` messen 512 × 288 Pixel. Ein gezeichneter Spritebogen enthält 16 Material- und Systemicons. Auftrag und Einbauzustand bestimmen, welche Werftansicht und welche aktiven Anschlüsse erscheinen.

Für Kapitel 3 wurden sechs neue Pixel-Art-Szenen mit OpenAI-Bildgenerierung für Mission Mars erstellt. Als Vorlage für Rumpf, Fenster und Triebwerke diente das eigene Bild `engineering/sunrise.webp`. Die Dateien unter `public/art/transit/` zeigen Start, Erdorbit, Abflug, Überfahrt, Marsanflug und Signalerfassung. Die Bilder wurden für 512 × 288 Pixel aufbereitet und als WebP gespeichert. Die Instrumentenansicht verwendet eine eigens gezeichnete Seitenansicht mit 128 × 64 Pixeln. Zusammen belegen die sieben Dateien 357 868 Bytes. Es kamen keine neuen Fremdgrafiken oder Lizenzpakete hinzu.

Die erste und letzte Filmtafel verwenden die bestehenden Bilder der Startfreigabe und des Hauptmenüs. Das stilisierte Menüschiff weicht in Form und Farbe vom langen Rumpf der Startszene ab. Die Bildfolge, Alternativtexte und Sprecher stehen in `content/transit.json`, die Übersetzungen in `content/locales/transit.json`. Der Film lädt höchstens eine weitere Tafel der laufenden Sequenz vor.

Die Filmmusik in `src/js/cinematic.js` spielt eine Folge von vier Akkorden mit drei Oszillatoren. Ihre Lautstärke lässt sich bis auf null regeln. Beim Verlassen der Szene endet die Wiedergabe.

Die kurzen Klangeffekte entstehen im Browser mit einfachen Wellenformen. Der vollständige Synthesecode steht in `src/js/ui-kit.js`. Es gibt keine aufgenommenen Samples und keine Musikdateien.

| Bestandteil | Herkunft und Lizenzhinweis |
|---|---|
| Barlow, IBM Plex Mono, Press Start 2P | Lokal gebündelte Fontsource-Pakete, SIL Open Font License 1.1. Originalhinweise unter `public/licenses/@fontsource_*.txt`. |
| CodeMirror und Lezer | npm-Pakete unter MIT, Texte mit Copyrightangaben in `public/licenses/`. |
| PGlite | @electric-sql/pglite, Apache-2.0. Enthält PostgreSQL. |
| Pyodide | Pyodide, MPL-2.0. Eingebettetes CPython und Standardbibliothek werden unter den zugehörigen Python-Lizenzen ausgeliefert. |
| pgsql-ast-parser | npm-Paket zur Analyse der Schülerabfrage, MIT. |
| Vite und Playwright | Entwicklungs- und Testwerkzeuge, Paketversionen in `package-lock.json`. |
| Lerninhalte | Eigenständig formulierte Missionsdialoge, Aufgaben, Beispiele und Hilfen. Die W3Schools-Verweise öffnen freiwillige Zusatzlektüre. |

Quellen und weitere Lizenzinformationen: [Pyodide](https://github.com/pyodide/pyodide), [CPython](https://github.com/python/cpython), [PGlite](https://github.com/electric-sql/pglite), [PostgreSQL](https://www.postgresql.org/about/licence/), [CodeMirror](https://codemirror.net/), [pgsql-ast-parser](https://github.com/oguimbal/pgsql-ast-parser), [Fontsource](https://fontsource.org/) und [W3Schools SQL](https://www.w3schools.com/sql/).


## Marsoberfläche

Die zehn Bilder unter `public/art/surface/` wurden für Mission Mars mit OpenAI-Bildgenerierung erstellt und als WebP mit 512 × 288 Pixeln exportiert. Die Motive zeigen das Tal, den Abstieg, die ersten Schritte, die Werkstatt, die Basis bei Nacht, den Keimling, den Morgen, den Start der nächsten Schiffe, die Flotte und die Stadt.

Das silberne ARES-Schiff aus der Montagehalle ist die gemeinsame Vorlage für die Ansicht im Menü, den Anflug, die Landung und die späteren Schiffe derselben Bauart. Die Szenen vor dem Bau zeigen den leeren Startplatz und die Planung. Die Grafiken wurden mit den eigenen Referenzen `engineering/power.webp`, `transit/liftoff.webp` und `transit/earth-departure.webp` vereinheitlicht. Der Schlussfilm führt über das ARES-Zentrum aus Kapitel 1 zurück ins Tal. Die lokale Musik greift das Thema des Intros mit zusätzlichen Stimmen auf.
