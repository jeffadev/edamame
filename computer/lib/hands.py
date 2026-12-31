"""Asks `browser-hands`, which has the browser, to do something."""
import json
import socket
import time

SOCKET = "/tmp/.browser-hands"
# It may just be starting.
CONNECT_SECONDS = 10


def ask(request):
    deadline = time.monotonic() + CONNECT_SECONDS
    while True:
        with socket.socket(socket.AF_UNIX) as connection:
            try:
                connection.connect(SOCKET)
            except OSError:
                if time.monotonic() > deadline:
                    return {"ok": False, "reason": "The browser is not ready. Try again in a minute."}
                time.sleep(0.3)
                continue
            connection.sendall(json.dumps(request).encode())
            connection.shutdown(socket.SHUT_WR)
            with connection.makefile("rb") as answer:
                return json.loads(answer.read() or b'{"ok": false}')
