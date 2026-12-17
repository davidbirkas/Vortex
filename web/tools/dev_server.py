"""Local server for VORTEX Studio that tells the browser not to cache, so a
plain reload always picks up edited files.
    python3 web/tools/dev_server.py [port]      (serves web/studio)"""
import functools, http.server, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1] / "studio"


class NoCache(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        # the page itself also clears anything cached earlier (e.g. by python -m http.server)
        if self.path.split("?")[0].split("#")[0] in ("/", "/index.html"):
            self.send_header("Clear-Site-Data", '"cache"')
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(NoCache, directory=str(ROOT))).serve_forever()
