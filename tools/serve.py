"""Local dev server for the game that disables browser caching, so code edits show up on reload.
Usage: python3 coda/tools/serve.py [port]   (serves the coda/ folder)"""
import http.server
import os
import sys


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Expires", "0")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8643
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    handler = lambda *a, **k: NoCache(*a, directory=root, **k)
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as httpd:
        print(f"Serving {os.path.abspath(root)} at http://localhost:{port}")
        httpd.serve_forever()
