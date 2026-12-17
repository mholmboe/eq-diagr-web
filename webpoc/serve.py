"""Serve webpoc/web on http://127.0.0.1:8765 for development.

Like "python3 -m http.server", but the browser is told to check every file
again (Cache-Control: no-cache), so a changed page or script is used at once,
and it can ask for a part of a file (Range), as GitHub Pages allows.
Usage: python3 webpoc/serve.py [port]
"""
import functools, http.server, os, re, sys

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Accept-Ranges", "bytes")
        super().end_headers()

    def do_GET(self):
        """A part of a file when the browser asks for one (Range), which a
        movie needs: Safari plays none without it, and no browser can jump
        to a part it has not loaded yet."""
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", "").strip())
        path = self.translate_path(self.path)
        if not m or not any(m.groups()) or not os.path.isfile(path):
            return super().do_GET()
        size = os.path.getsize(path)
        a, b = m.groups()
        first = int(a) if a else max(size - int(b), 0)
        last = min(int(b), size - 1) if a and b else size - 1
        if first > last:
            self.send_response(416)
            self.send_header("Content-Range", "bytes */%d" % size)
            self.send_header("Content-Length", "0")
            return self.end_headers()
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Content-Range", "bytes %d-%d/%d" % (first, last, size))
        self.send_header("Content-Length", str(last - first + 1))
        self.end_headers()
        try:
            with open(path, "rb") as fh:
                fh.seek(first)
                left = last - first + 1
                while left > 0:
                    part = fh.read(min(left, 1 << 16))
                    if not part:
                        break
                    self.wfile.write(part)
                    left -= len(part)
        except (BrokenPipeError, ConnectionResetError):
            pass    # the browser stopped reading, as it does when the movie is moved

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
web = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")
http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=web)).serve_forever()
