"""Local desktop launcher. No Python packages, telemetry or external connections."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import webbrowser

class StaticGame(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      '.js':'text/javascript', '.wasm':'application/wasm',
                      '.task':'application/octet-stream', '.woff2':'font/woff2'}

    def log_message(self, fmt, *args):
        if len(args)<2 or str(args[1]) not in ('200', '304'):
            super().log_message(fmt, *args)

if __name__ == '__main__':
    os.chdir(Path(__file__).resolve().parent)
    try:
        server = ThreadingHTTPServer(('127.0.0.1', 8000), StaticGame)
    except OSError:
        server = ThreadingHTTPServer(('127.0.0.1', 0), StaticGame)
    with server:
        url = 'http://127.0.0.1:%d/' % server.server_port
        print('Shape Ninja  |  ' + url, flush=True)
        print('Keep this terminal open. Press Ctrl+C to stop.', flush=True)
        webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
