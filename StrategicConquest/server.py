#!/usr/bin/env python3
"""
Local development server and live JS console watcher for Strategic Conquest.

Usage:
    python server.py [--port 8080] [--host 127.0.0.1] [--no-watch]

Features:
    - Serves stratcon-rf3.htm at '/' with explicit UTF-8 and JS ES module MIME types.
    - Disables browser caching so JS edits reload cleanly.
    - Injects a lightweight console/error watcher into stratcon-rf3.htm that forwards
      window.onerror, unhandledrejection, console.error, and console.warn to
      POST /__console so you can watch JS errors directly in this terminal.
    - Exposes GET /__console/log and DELETE /__console/log for automated test harnesses.
"""

import argparse
import datetime
import http.server
import json
import mimetypes
import os
import socketserver
import sys
import threading

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_ENTRY = "stratcon-rf3.htm"

# Ensure Windows registry quirks never serve .js / .mjs as text/plain
mimetypes.add_type("application/javascript; charset=utf-8", ".js")
mimetypes.add_type("application/javascript; charset=utf-8", ".mjs")
mimetypes.add_type("text/css; charset=utf-8", ".css")
mimetypes.add_type("image/png", ".png")

CONSOLE_WATCH_SNIPPET = """
<script data-sc-console-watcher>
(function () {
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


def make_handler(watch_console: bool):
    class StrategicConquestHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=ROOT_DIR, **kwargs)

        def end_headers(self):
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
            self.send_header("Pragma", "no-cache")
            super().end_headers()

        def guess_type(self, path):
            if path.endswith(".js") or path.endswith(".mjs"):
                return "application/javascript; charset=utf-8"
            if path.endswith(".htm") or path.endswith(".html"):
                return "text/html; charset=utf-8"
            return super().guess_type(path)

        def do_GET(self):
            clean_path = self.path.split("?", 1)[0]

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

            if clean_path in ("/", "/index.html"):
                clean_path = "/" + DEFAULT_ENTRY

            if watch_console and clean_path == "/" + DEFAULT_ENTRY:
                file_path = os.path.join(ROOT_DIR, DEFAULT_ENTRY)
                if os.path.isfile(file_path):
                    with open(file_path, "r", encoding="utf-8") as f:
                        html = f.read()
                    if "</head>" in html:
                        html = html.replace("</head>", CONSOLE_WATCH_SNIPPET + "\n</head>", 1)
                    else:
                        html = CONSOLE_WATCH_SNIPPET + "\n" + html
                    data = html.encode("utf-8")
                    self.send_response(200)
                    self.send_header("Content-Type", "text/html; charset=utf-8")
                    self.send_header("Content-Length", str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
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
                print(f"[BROWSER {lvl} {entry['receivedAt']}] {msg}", flush=True)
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
            # Keep terminal focused on browser JS errors & startup info unless verbose
            if args and str(args[1]).startswith(("4", "5")):
                sys.stderr.write(f"[HTTP] {self.address_string()} - {format % args}\n")

    return StrategicConquestHandler


def main():
    parser = argparse.ArgumentParser(description="Serve Strategic Conquest with live JS console error watching.")
    parser.add_argument("--host", default="127.0.0.1", help="Host interface to bind (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8080, help="Port to listen on (default: 8080)")
    parser.add_argument("--no-watch", action="store_true", help="Disable automatic browser console hook injection")
    args = parser.parse_args()

    handler = make_handler(watch_console=not args.no_watch)
    server = ThreadedHTTPServer((args.host, args.port), handler)
    url = f"http://{args.host}:{args.port}/"
    print(f"Strategic Conquest server running at {url}", flush=True)
    if not args.no_watch:
        print("JS console watcher active: browser errors/warnings will print here.", flush=True)
    print("Press Ctrl+C to stop.", flush=True)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server.", flush=True)
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
