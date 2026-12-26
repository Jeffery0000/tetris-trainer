# Local preview only: python serve.py
import http.server, os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
http.server.ThreadingHTTPServer.request_queue_size = 64 # the page asks for many files at once
http.server.ThreadingHTTPServer(('127.0.0.1', 8123), H).serve_forever()
