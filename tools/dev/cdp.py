#!/usr/bin/env python3
"""Development only: talks to Spotify's page over its debug port (the DevTools protocol) to check the theme.

    python3 tools/dev/cdp.py eval '<js>'     prints the result as JSON
    python3 tools/dev/cdp.py shot out.png    saves a screenshot of Spotify's page
    python3 tools/dev/cdp.py reload          reloads Spotify's page (after `spicetify refresh -n`)
    python3 tools/dev/cdp.py size W H wait 2 shot narrow.png    actions chain, over one connection: `size W H` lays
                                             the page out as if the window were W x H, for as long as the connection lasts;
                                             `move X Y` moves the mouse, `click`/`rclick X Y` click; `key NAME TIMES MODIFIERS` presses a key (4 = cmd);
                                             `clip X Y W H out.png` saves part of the page (CSS px)

Spotify only opens the port when it's started with --remote-debugging-port=9229 (Spicetify's spotify_launch_flags).
The final build step turns it off again. Standard library only.
"""
import base64
import json
import os
import socket
import struct
import sys
import time
import urllib.request

PORT = int(os.environ.get("NATEAY_CDP_PORT", "9229"))


def page_socket_url():
    with urllib.request.urlopen("http://127.0.0.1:%d/json" % PORT, timeout=5) as r:
        targets = json.load(r)
    pages = [t for t in targets if t.get("type") == "page"]
    for t in pages:
        if "xpui" in t.get("url", ""):
            return t["webSocketDebuggerUrl"]
    if pages:
        return pages[0]["webSocketDebuggerUrl"]
    raise SystemExit("no Spotify page on port %d" % PORT)


class WebSocket:
    """Just enough of a WebSocket client for the DevTools protocol: text frames, client masking, long payloads."""

    def __init__(self, url):
        hostport, path = url.split("://", 1)[1].split("/", 1)
        host, port = hostport.rsplit(":", 1)
        self.sock = socket.create_connection((host, int(port)), timeout=60)
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall(("GET /%s HTTP/1.1\r\nHost: %s\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                           "Sec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n" % (path, hostport, key)).encode())
        head = b""
        while b"\r\n\r\n" not in head:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise SystemExit("the debug port closed the connection")
            head += chunk
        if b" 101 " not in head.split(b"\r\n", 1)[0]:
            raise SystemExit("WebSocket refused: %s" % head.split(b"\r\n", 1)[0].decode(errors="replace"))
        self.buf = head.split(b"\r\n\r\n", 1)[1]

    def _read(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(1 << 16)
            if not chunk:
                raise EOFError
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def send(self, text):
        data, mask = text.encode(), os.urandom(4)
        n = len(data)
        head = bytes([0x81]) + (bytes([0x80 | n]) if n < 126 else
                                bytes([0x80 | 126]) + struct.pack(">H", n) if n < 65536 else
                                bytes([0x80 | 127]) + struct.pack(">Q", n))
        self.sock.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def recv(self):
        message = b""
        while True:
            b1, b2 = self._read(2)
            n = b2 & 0x7F
            if n == 126:
                n = struct.unpack(">H", self._read(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", self._read(8))[0]
            mask = self._read(4) if b2 & 0x80 else None
            payload = self._read(n)
            if mask:
                payload = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
            if b1 & 0x0F == 8:
                raise EOFError
            message += payload
            if b1 & 0x80:
                return message.decode()


def call(ws, method, params=None, _ids=[0]):
    _ids[0] += 1
    ws.send(json.dumps({"id": _ids[0], "method": method, "params": params or {}}))
    while True:
        reply = json.loads(ws.recv())
        if reply.get("id") == _ids[0]:
            if "error" in reply:
                raise SystemExit("%s failed: %s" % (method, reply["error"]))
            return reply.get("result", {})


def main(argv):
    """Runs the actions in order over one connection (emulated sizes only last as long as the connection)."""
    args = argv[1:]
    if not args or args[0] not in ("eval", "shot", "clip", "reload", "size", "wait", "move", "key", "click", "rclick"):
        raise SystemExit(__doc__)
    ws = WebSocket(page_socket_url())
    status = 0
    while args:
        action = args.pop(0)
        if action == "eval":
            result = call(ws, "Runtime.evaluate", {"expression": args.pop(0), "returnByValue": True, "awaitPromise": True,
                                                   "userGesture": True})
            if "exceptionDetails" in result:
                print(json.dumps(result["exceptionDetails"].get("exception", result["exceptionDetails"]), indent=1))
                status = 1
            else:
                print(json.dumps(result["result"].get("value")))
        elif action == "shot":
            path = args.pop(0)
            with open(path, "wb") as f:
                f.write(base64.b64decode(call(ws, "Page.captureScreenshot", {"format": "png"})["data"]))
            print("saved " + path)
        elif action == "clip":
            x, y, w, h = (float(args.pop(0)) for _ in range(4))
            path = args.pop(0)
            # Spotify zooms its page (to about 0.69), and a clip is measured in the window's points.
            zoom = call(ws, "Runtime.evaluate", {"expression": "outerWidth ? outerWidth / innerWidth : "
                        "(parseFloat(getComputedStyle(document.querySelector('.Root')).getPropertyValue('--zoom-level')) || 100) / 100", "returnByValue": True})["result"]["value"]
            box = {"x": x * zoom, "y": y * zoom, "width": w * zoom, "height": h * zoom, "scale": 1 / zoom}
            with open(path, "wb") as f:
                f.write(base64.b64decode(call(ws, "Page.captureScreenshot", {"format": "png", "clip": box})["data"]))
            print("saved " + path)
        elif action == "size":
            width = args.pop(0)
            if width == "clear":
                call(ws, "Emulation.clearDeviceMetricsOverride")
            else:
                call(ws, "Emulation.setDeviceMetricsOverride",
                     {"width": int(width), "height": int(args.pop(0)), "deviceScaleFactor": 0, "mobile": False})
            print("size " + width)
        elif action == "move":
            x, y = float(args.pop(0)), float(args.pop(0))
            call(ws, "Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y})
            print("moved")
        elif action in ("click", "rclick"):
            x, y = float(args.pop(0)), float(args.pop(0))
            button = "left" if action == "click" else "right"
            for kind in ("mousePressed", "mouseReleased"):
                call(ws, "Input.dispatchMouseEvent", {"type": kind, "x": x, "y": y, "button": button, "clickCount": 1})
            print(action)
        elif action == "key":
            name, times, mods = args.pop(0), int(args.pop(0)), int(args.pop(0))
            codes = {"ArrowRight": 39, "ArrowLeft": 37, "Escape": 27, "Slash": 191}
            key = {"Slash": "/"}.get(name, name)
            for _ in range(times):
                for kind in ("keyDown", "keyUp"):
                    call(ws, "Input.dispatchKeyEvent", {"type": kind, "key": key, "code": name,
                                                        "windowsVirtualKeyCode": codes.get(name, 0), "modifiers": mods})
            print("key %s x%d" % (name, times))
        elif action == "wait":
            time.sleep(float(args.pop(0)))
        elif action == "reload":
            call(ws, "Page.reload", {"ignoreCache": True})
            print("reloaded")
        else:
            raise SystemExit("unknown action: " + action)
    return status


if __name__ == "__main__":
    sys.exit(main(sys.argv))
