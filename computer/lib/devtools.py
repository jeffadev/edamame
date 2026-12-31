"""Talking to the browser over its DevTools port, which only listens inside
this machine.

Runtime.enable is never used: sites can notice that, and turn away what they
take for a bot.
"""
import base64
import contextlib
import json
import os
import queue
import socket
import struct
import threading
import urllib.parse
import urllib.request

ADDRESS = "http://127.0.0.1:9222"
TIMEOUT_SECONDS = 5


def read_exactly(stream, count):
    data = stream.read(count)
    if len(data) < count:
        raise OSError("The browser hung up")
    return data


def read_frame(stream):
    first, second = read_exactly(stream, 2)
    length = second & 0x7F
    if length == 126:
        (length,) = struct.unpack(">H", read_exactly(stream, 2))
    elif length == 127:
        (length,) = struct.unpack(">Q", read_exactly(stream, 8))
    return first & 0x0F, read_exactly(stream, length)


def frame_of(text):
    data, mask = text.encode(), os.urandom(4)
    if len(data) < 126:
        header = struct.pack(">BB", 0x81, 0x80 | len(data))
    elif len(data) < 65536:
        header = struct.pack(">BBH", 0x81, 0xFE, len(data))
    else:
        header = struct.pack(">BBQ", 0x81, 0xFF, len(data))
    repeated = (mask * (len(data) // 4 + 1))[: len(data)]
    masked = int.from_bytes(data, "big") ^ int.from_bytes(repeated, "big")
    return header + mask + masked.to_bytes(len(data), "big")


class Session:
    """The DevTools of one target, for as long as it is open.

    Safe to use from several threads. `on_event` gets (method, params), on the
    thread that reads, so it must not call anything here and wait for it.
    """

    def __init__(self, socket_url, on_event=None):
        url = urllib.parse.urlparse(socket_url)
        self.on_event = on_event
        self.is_open = True
        self.last = 0
        self.waiting = {}
        self.lock = threading.Lock()
        self.connection = socket.create_connection(
            (url.hostname, url.port), timeout=TIMEOUT_SECONDS
        )
        try:
            key = base64.b64encode(os.urandom(16)).decode()
            self.connection.sendall(
                (
                    f"GET {url.path} HTTP/1.1\r\nHost: {url.netloc}\r\n"
                    "Upgrade: websocket\r\nConnection: Upgrade\r\n"
                    f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n"
                ).encode()
            )
            self.stream = self.connection.makefile("rb")
            if b" 101 " not in self.stream.readline():
                raise OSError("The browser refused the connection")
            while self.stream.readline() not in (b"\r\n", b""):
                pass
        except OSError:
            self.connection.close()
            raise
        self.connection.settimeout(None)
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self):
        with contextlib.suppress(OSError, ValueError):
            while True:
                opcode, payload = read_frame(self.stream)
                if opcode == 0x8:
                    break
                if opcode != 0x1:
                    continue
                message = json.loads(payload)
                if "id" in message:
                    with self.lock:
                        answer = self.waiting.pop(message["id"], None)
                    if answer:
                        answer.put(message)
                elif self.on_event:
                    self.on_event(message["method"], message.get("params", {}))
        with self.lock:
            self.is_open = False
            left, self.waiting = self.waiting, {}
        for answer in left.values():
            answer.put(None)

    def send(self, method, **params):
        """Asks without waiting. The answer comes in the queue it returns."""
        answer = queue.SimpleQueue()
        with self.lock:
            if not self.is_open:
                raise OSError("The browser hung up")
            self.last += 1
            self.waiting[self.last] = answer
            request = {"id": self.last, "method": method, "params": params}
            self.connection.sendall(frame_of(json.dumps(request)))
        return answer

    def wait(self, answer, seconds=TIMEOUT_SECONDS):
        try:
            message = answer.get(timeout=seconds)
        except queue.Empty:
            raise TimeoutError("The page is not answering") from None
        if message is None:
            raise OSError("The browser hung up")
        if "error" in message:
            raise OSError(message["error"].get("message", "It did not do that"))
        return message.get("result", {})

    def call(self, method, seconds=TIMEOUT_SECONDS, **params):
        return self.wait(self.send(method, **params), seconds)

    def evaluate(self, expression, context=None):
        result = self.call(
            "Runtime.evaluate",
            expression=expression,
            returnByValue=True,
            awaitPromise=True,
            **({} if context is None else {"contextId": context}),
        )
        if "exceptionDetails" in result:
            raise OSError("The page did not run it")
        return result.get("result", {}).get("value")

    def inner_frames(self):
        """A place to run scripts in each frame inside this one.

        In a world of our own: listing the page's own ones takes Runtime.enable.
        """
        def walk(tree):
            for child in tree.get("childFrames", []):
                yield child["frame"]["id"]
                yield from walk(child)

        for frame in walk(self.call("Page.getFrameTree")["frameTree"]):
            with contextlib.suppress(OSError):
                yield self.call(
                    "Page.createIsolatedWorld", frameId=frame, worldName="edamame"
                )["executionContextId"]

    def close(self):
        with contextlib.suppress(OSError):
            self.connection.shutdown(socket.SHUT_RDWR)
        self.connection.close()


@contextlib.contextmanager
def session(socket_url):
    opened = Session(socket_url)
    try:
        yield opened
    finally:
        opened.close()


def ask(path):
    """One of the port's own pages. OSError when no browser is open."""
    try:
        with urllib.request.urlopen(
            f"{ADDRESS}/json/{path}", timeout=TIMEOUT_SECONDS
        ) as response:
            return json.load(response)
    except ValueError as error:
        raise OSError("The browser is not open") from error


def targets(*types):
    """What is open. Frames of another site are listed on their own, as type
    "iframe" with the frame around them as "parentId"."""
    return [
        target
        for target in ask("list")
        if target.get("type") in types and "webSocketDebuggerUrl" in target
    ]


def socket_of(target_id):
    return f"ws{ADDRESS.removeprefix('http')}/devtools/page/{target_id}"
