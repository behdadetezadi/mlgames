#!/usr/bin/env python3
"""Practical AI: a tiny local web server for the games.

    py -3 serve.py          (Windows)
    python3 serve.py        (macOS / Linux)
    python3 serve.py 8080   (another port)

Then open http://localhost:5180/ . The games are plain static files, so any web host works too
(GitHub Pages, Netlify, a university web space). This script only exists for playing locally:
it switches caching off and serves the right MIME types.
"""
import http.server
import mimetypes
import os
import socketserver
import sys

mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("text/javascript", ".js")


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # no caching at all, so edits show up on the next reload
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, fmt, *args):  # keep the terminal quiet
        pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5180
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    with Server(("127.0.0.1", port), Handler) as srv:
        print(f"Practical AI is running at http://localhost:{port}/   (Ctrl+C to stop)")
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")
