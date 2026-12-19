import http.server
import json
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


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.split("?", 1)[0] == "/__local_info":
            payload = json.dumps({"lan_ip": get_lan_ip(), "port": PORT}).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


class ReusableThreadingHTTPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True


with ReusableThreadingHTTPServer(("0.0.0.0", PORT), NoCacheHandler) as httpd:
    print(f"Serving Bunny Arcade (no-cache) at:")
    print(f"  - May nay (PC)   : http://localhost:{PORT}")
    if LAN_IP:
        print(f"  - Dien thoai LAN : http://{LAN_IP}:{PORT}  (cung Wi-Fi)")
    else:
        print("  - Khong tim thay IP mang LAN (hay kiem tra ket noi Wi-Fi)")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
