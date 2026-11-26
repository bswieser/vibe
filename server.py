#!/usr/bin/env python3
"""
Root local development server and live JS console watcher for the Vibe Game Hub
and all projects under this repository.

Usage:
    python server.py [--port 8080] [--host 127.0.0.1] [--entry vibe.htm] [--no-watch]

Features:
    - Serves vibe.htm at '/' by default (and resolves directory index.html / index.htm).
    - Explicit UTF-8 and ES module MIME types (.js / .mjs never served as text/plain).
    - Disables browser caching so edits reload cleanly.
    - Injects a lightweight console/error watcher into all served .htm/.html pages
      (including games loaded inside the hub iframe or opened in a new tab) forwarding
      window.onerror, unhandledrejection, console.error, and console.warn to POST /__console.
    - Exposes GET /__console/log and DELETE /__console/log for automated test harnesses.
"""

import argparse
import datetime
import http.server
import json
import mimetypes
import os
import posixpath
import socketserver
import sys
import threading
import urllib.parse

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))

mimetypes.add_type("application/javascript; charset=utf-8", ".js")
mimetypes.add_type("application/javascript; charset=utf-8", ".mjs")
mimetypes.add_type("text/css; charset=utf-8", ".css")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("image/png", ".png")
mimetypes.add_type("application/json; charset=utf-8", ".json")
mimetypes.add_type("application/wasm", ".wasm")

CONSOLE_WATCH_SNIPPET = """
<script data-vibe-console-watcher>
(function () {
    if (window.__vibeConsoleWatcherInstalled) return;
    window.__vibeConsoleWatcherInstalled = true;
    function send(level, args) {
        try {
            const payload = JSON.stringify({
                level: level,
                message: args.map(a => {
                    if (a instanceof Error) return a.stack || a.message;
                    if (typeof a === 'object' && a !== null) {
                        try { return JSON.stringify(a); } catch { return String(a); }
                    }
                    return String(a);
                }).join(' '),
                url: location.href,
                timestamp: new Date().toISOString()
            });
            navigator.sendBeacon ? navigator.sendBeacon('/__console', payload)
                : fetch('/__console', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(() => {});
        } catch (_) {}
    }
    ['error', 'warn'].forEach(level => {
        const orig = console[level].bind(console);
        console[level] = function (...args) {
            send(level, args);
            return orig(...args);
        };
    });
    window.addEventListener('error', function (ev) {
        const loc = ev.filename ? ` (${ev.filename}:${ev.lineno}:${ev.colno})` : '';
        send('exception', [(ev.error && ev.error.stack) || (ev.message + loc)]);
    });
    window.addEventListener('unhandledrejection', function (ev) {
        const reason = ev.reason;
        send('rejection', [(reason && reason.stack) || String(reason)]);
    });
})();
</script>
""".strip()

CONSOLE_LOG = []
CONSOLE_LOCK = threading.Lock()


class ThreadedHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def _safe_resolve_path(url_path: str) -> str | None:
    decoded = urllib.parse.unquote(url_path)
    norm = posixpath.normpath(decoded)
    parts = [p for p in norm.split("/") if p and p not in (".", "..")]
    full = os.path.abspath(os.path.join(ROOT_DIR, *parts))
    if full != ROOT_DIR and not full.startswith(ROOT_DIR + os.sep):
        return None
    return full


def make_handler(default_entry: str, watch_console: bool):
    class VibeHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=ROOT_DIR, **kwargs)

        def end_headers(self):
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
            self.send_header("Pragma", "no-cache")
            super().end_headers()

        def guess_type(self, path):
            lower = path.lower()
            if lower.endswith(".js") or lower.endswith(".mjs"):
                return "application/javascript; charset=utf-8"
            if lower.endswith(".htm") or lower.endswith(".html"):
                return "text/html; charset=utf-8"
            if lower.endswith(".css"):
                return "text/css; charset=utf-8"
            if lower.endswith(".svg"):
                return "image/svg+xml"
            return super().guess_type(path)

        def _serve_html_with_watcher(self, file_path: str):
            try:
                with open(file_path, "r", encoding="utf-8", errors="replace") as f:
                    html = f.read()
            except OSError:
                self.send_error(404, "File not found")
                return

            if watch_console and "data-vibe-console-watcher" not in html and "data-sc-console-watcher" not in html:
                idx = html.lower().find("</head>")
                if idx != -1:
                    html = html[:idx] + CONSOLE_WATCH_SNIPPET + "\n" + html[idx:]
                else:
                    html = CONSOLE_WATCH_SNIPPET + "\n" + html

            data = html.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            clean_path = self.path.split("?", 1)[0]

            if clean_path == "/__health":
                body = b'{"status":"ok"}'
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            if clean_path == "/__console/log":
                with CONSOLE_LOCK:
                    body = json.dumps(CONSOLE_LOG).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            if clean_path == "/favicon.ico":
                self.send_response(204)
                self.end_headers()
                return

            if clean_path in ("/", "/index.html", "/index.htm"):
                clean_path = "/" + default_entry.lstrip("/")

            resolved = _safe_resolve_path(clean_path)
            if resolved is None:
                self.send_error(403, "Forbidden")
                return

            if os.path.isdir(resolved):
                if not clean_path.endswith("/"):
                    self.send_response(301)
                    self.send_header("Location", clean_path + "/")
                    self.end_headers()
                    return
                for index_name in ("index.html", "index.htm"):
                    candidate = os.path.join(resolved, index_name)
                    if os.path.isfile(candidate):
                        self._serve_html_with_watcher(candidate)
                        return

            if os.path.isfile(resolved) and resolved.lower().endswith((".htm", ".html")):
                self._serve_html_with_watcher(resolved)
                return

            self.path = clean_path
            super().do_GET()

        def do_POST(self):
            clean_path = self.path.split("?", 1)[0]
            if clean_path == "/__console":
                length = int(self.headers.get("Content-Length", 0))
                raw = self.rfile.read(length) if length > 0 else b"{}"
                try:
                    entry = json.loads(raw.decode("utf-8"))
                except Exception:
                    entry = {"level": "error", "message": raw.decode("utf-8", errors="replace")}
                entry["receivedAt"] = datetime.datetime.now().strftime("%H:%M:%S")
                with CONSOLE_LOCK:
                    CONSOLE_LOG.append(entry)
                lvl = str(entry.get("level", "log")).upper()
                msg = entry.get("message", "")
                src = entry.get("url", "")
                print(f"[BROWSER {lvl} {entry['receivedAt']}] ({src}) {msg}", flush=True)
                self.send_response(204)
                self.end_headers()
                return
            self.send_response(404)
            self.end_headers()

        def do_DELETE(self):
            clean_path = self.path.split("?", 1)[0]
            if clean_path == "/__console/log":
                with CONSOLE_LOCK:
                    CONSOLE_LOG.clear()
                self.send_response(204)
                self.end_headers()
                return
            self.send_response(404)
            self.end_headers()

        def log_message(self, format, *args):
            if args and str(args[1]).startswith(("4", "5")):
                sys.stderr.write(f"[HTTP] {self.address_string()} - {format % args}\n")

    return VibeHandler


def main():
    parser = argparse.ArgumentParser(description="Serve Vibe Game Hub and all projects with live JS console watching.")
    parser.add_argument("--host", default="127.0.0.1", help="Host interface to bind (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8080, help="Port to listen on (default: 8080)")
    parser.add_argument("--entry", default="vibe.htm", help="Default entry file at '/' (default: vibe.htm)")
    parser.add_argument("--no-watch", action="store_true", help="Disable automatic browser console hook injection")
    args = parser.parse_args()

    handler = make_handler(default_entry=args.entry, watch_console=not args.no_watch)
    server = ThreadedHTTPServer((args.host, args.port), handler)
    url = f"http://{args.host}:{args.port}/"
    print(f"Vibe Hub server running at {url} (entry: {args.entry})", flush=True)
    if not args.no_watch:
        print("JS console watcher active for all .htm/.html pages.", flush=True)
    print("Press Ctrl+C to stop.", flush=True)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server.", flush=True)
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
