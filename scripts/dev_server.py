import http.server
import json
import os
import re
import socket
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080


def get_lan_ip():
    """Return the machine's local network IPv4 address (for phone QR scanning)."""
    for target in (("8.8.8.8", 80), ("192.168.1.1", 80), ("10.0.0.1", 80)):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.connect(target)
                ip = s.getsockname()[0]
                if ip and not ip.startswith("127."):
                    return ip
        except OSError:
            continue
    try:
        ip = socket.gethostbyname(socket.gethostname())
        if ip and not ip.startswith("127."):
            return ip
    except OSError:
        pass
    return ""


LAN_IP = get_lan_ip()
RANGE_RE = re.compile(r"bytes=(\d*)-(\d*)")


class RangeNoCacheHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".mp4": "video/mp4",
        ".webm": "video/webm",
        ".m4v": "video/mp4",
        ".webp": "image/webp",
    }

    def do_GET(self):
        if self.path.split("?", 1)[0] == "/__local_info":
            payload = json.dumps({"lan_ip": get_lan_ip(), "port": PORT}).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return

        if "Range" in self.headers:
            self._serve_range(head_only=False)
            return
        super().do_GET()

    def do_HEAD(self):
        if "Range" in self.headers:
            self._serve_range(head_only=True)
            return
        super().do_HEAD()

    def _serve_range(self, head_only=False):
        path = self.translate_path(self.path)
        if not os.path.isfile(path):
            self.send_error(404, "File not found")
            return

        file_size = os.path.getsize(path)
        range_header = self.headers.get("Range", "")
        m = RANGE_RE.match(range_header.strip())
        if not m:
            self.send_error(416, "Invalid Range header")
            return

        start_str, end_str = m.groups()
        if start_str == "" and end_str == "":
            self.send_error(416, "Empty Range")
            return

        if start_str == "":
            length = int(end_str)
            start = max(0, file_size - length)
            end = file_size - 1
        else:
            start = int(start_str)
            end = int(end_str) if end_str else file_size - 1

        if start >= file_size or end < start:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{file_size}")
            self.end_headers()
            return

        end = min(end, file_size - 1)
        chunk_len = end - start + 1

        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
        self.send_header("Content-Length", str(chunk_len))
        self.end_headers()

        if head_only:
            return

        try:
            with open(path, "rb") as f:
                f.seek(start)
                remaining = chunk_len
                while remaining > 0:
                    buf = f.read(min(65536, remaining))
                    if not buf:
                        break
                    self.wfile.write(buf)
                    remaining -= len(buf)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def end_headers(self):
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


class ReusableThreadingHTTPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    with ReusableThreadingHTTPServer(("0.0.0.0", PORT), RangeNoCacheHandler) as httpd:
        print(f"Serving Bunny Arcade (no-cache + Range video streaming) at:")
        print(f"  - May nay (PC)   : http://localhost:{PORT}")
        if LAN_IP:
            print(f"  - Dien thoai LAN : http://{LAN_IP}:{PORT}  (cung Wi-Fi)")
        else:
            print("  - Khong tim thay IP mang LAN (hay kiem tra ket noi Wi-Fi)")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
