"""Serve the bundled game on this computer. Run with Python 3."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import webbrowser

ROOT = Path(__file__).resolve().parent
PORT = 8084


def main():
    playtest = "--playtest" in sys.argv or (not (ROOT / "dist").exists() and (ROOT / "dist-playtest").exists())
    build = ROOT / ("dist-playtest" if playtest else "dist")
    if not (build / "index.html").is_file():
        sys.exit("Missing build. Run npm ci and " + ("npm run build:playtest" if playtest else "npm run build") + ".")
    handler = partial(SimpleHTTPRequestHandler, directory=str(build))
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    except OSError as error:
        sys.exit(f"Could not open port {PORT}. Close another local copy and retry. {error}")
    url = f"http://127.0.0.1:{PORT}/" + ("?playtest" if playtest else "")
    print(f"Mission Mars: {url}\nPress Ctrl+C to stop.", flush=True)
    webbrowser.open(url)
    with server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()

