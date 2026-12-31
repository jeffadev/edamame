"""One page of the browser, used the way a hand and an eye would.

Everything goes to the page itself, not to the mouse and keyboard of the
desktop, so many can be used at once, and none has to be in front.
"""
import base64
import contextlib
import json
import os
import time
import zlib

import devtools
import keys

FRAME_SECONDS = 0.2
CALM_FRAMES = 2
# Less than this part of the rows changing is a caret or a spinner, not a page
# loading.
CALM_PART = 1 / 20
PICTURE_SECONDS = 10
ANSWER_SECONDS = 15
KEY_SECONDS = 0.008
WHEEL_PIXELS = 100
SWAPPING = "Not attached to an active page"
SWAP_SECONDS = 3
WHEEL = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}
BUTTONS = {"left": 1, "right": 2, "middle": 4}

# Whether a click there opens a list, which is drawn by the desktop.
IS_LIST = """
((x, y) => {
  let root = document
  let found = document.elementFromPoint(x, y)
  while (found) {
    let inner = null
    if (found.shadowRoot) {
      inner = found.shadowRoot.elementFromPoint(x, y)
    } else if (found.tagName === "IFRAME" && found.contentDocument) {
      const box = found.getBoundingClientRect()
      x -= box.x + found.clientLeft
      y -= box.y + found.clientTop
      inner = found.contentDocument.elementFromPoint(x, y)
    }
    if (!inner || inner === found) {
      break
    }
    found = inner
  }
  return found?.tagName === "SELECT" && !found.disabled &&
    !found.multiple && found.size <= 1
})(%s, %s)
"""

# The browser's own menu would open on the desktop, over whatever is there. A
# menu the page makes itself is left alone.
NO_MENU = """
addEventListener("contextmenu", (event) => event.preventDefault(), { once: true })
"""


# A small window of its own would open on the screen, and take the keyboard from
# the user for a moment. Without its size it opens as a tab, in the pea's window.
NO_SMALL_WINDOWS = """
window.open = new Proxy(window.open, {
  apply: (open, self, [address, name, features]) => {
    const kept = String(features ?? "").match(/noopener|noreferrer/g)
    return Reflect.apply(open, self, [address, name, ...(kept ? [kept.join()] : [])])
  },
})
"""


class DialogOpen(Exception):
    """The page waits for an answer to a small dialog, and does nothing else."""


class TabError(Exception):
    """Says why in words for a pea."""


def changed_part(before, after):
    """How much of the picture is different, by its rows."""
    if before == after:
        return 0
    if before is None or before[:33] != after[:33]:
        return 1
    width = int.from_bytes(after[16:20], "big")
    colours = 4 if after[25] == 6 else 3
    row = 1 + width * colours
    old, new = pixels(before), pixels(after)
    starts = range(0, len(new), row)
    different = sum(old[at:at + row] != new[at:at + row] for at in starts)
    return different / max(1, len(starts))


def pixels(png):
    """The rows of a PNG, each still written as its difference from others."""
    at, parts = 8, []
    while at < len(png):
        length = int.from_bytes(png[at:at + 4], "big")
        if png[at + 4:at + 8] == b"IDAT":
            parts.append(png[at + 8:at + 8 + length])
        at += length + 12
    return zlib.decompress(b"".join(parts))


class Tab:
    def __init__(self, target_id):
        self.id = target_id
        self.dialog = None
        self.answer = None
        self.chooser = None
        self.dragged = None
        self.has_list = False
        # The number of the script that keeps small windows away, while it is on.
        self.guard = None
        self.session = devtools.Session(
            devtools.socket_of(target_id), self._on_event
        )
        self.session.call("Page.enable")
        # The page goes on as if it were in front with the keyboard in it. For
        # as long as this is open: letting go in between closes its menus.
        self.session.call("Emulation.setFocusEmulationEnabled", enabled=True)

    def _on_event(self, method, params):
        if method == "Page.javascriptDialogOpening":
            self.dialog, self.answer = params, None
        elif method == "Page.javascriptDialogClosed":
            self.dialog = None
        elif method == "Page.fileChooserOpened":
            self.chooser = params
        elif method == "Input.dragIntercepted":
            self.dragged = params["data"]
        elif method == "Page.frameNavigated" and "parentId" not in params["frame"]:
            self.chooser, self.has_list = None, False

    def keep_windows_in(self, is_on):
        """Only while the user is at the keyboard: pages can tell."""
        if is_on and self.guard is None:
            self.guard = self.session.call(
                "Page.addScriptToEvaluateOnNewDocument",
                source=NO_SMALL_WINDOWS, runImmediately=True,
            )["identifier"]
        elif not is_on and self.guard is not None:
            self.session.call(
                "Page.removeScriptToEvaluateOnNewDocument", identifier=self.guard
            )
            self.guard = None

    @property
    def is_open(self):
        return self.session.is_open

    def close(self):
        self.session.close()

    # The three below are what `pages` needs of a page.

    def call(self, method, seconds=ANSWER_SECONDS, **params):
        """Waits for the answer, but not for one that a dialog holds up."""
        if self.dialog and method != "Page.handleJavaScriptDialog":
            raise DialogOpen
        deadline = time.monotonic() + SWAP_SECONDS
        while True:
            try:
                return self._answer(self.session.send(method, **params), seconds)
            except OSError as error:
                # Said for a moment while one page makes way for the next.
                if SWAPPING not in str(error) or time.monotonic() > deadline:
                    raise
            time.sleep(0.05)

    def _answer(self, answer, seconds=ANSWER_SECONDS):
        deadline = time.monotonic() + seconds
        while True:
            try:
                return self.session.wait(answer, 0.1)
            except TimeoutError:
                if self.dialog:
                    raise DialogOpen from None
                if time.monotonic() > deadline:
                    raise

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
        return devtools.Session.inner_frames(self)

    def url(self):
        return self._entry()["url"]

    def title(self):
        return self._entry()["title"]

    def _entry(self):
        """The browser knows this without the page, also during a dialog."""
        deadline = time.monotonic() + SWAP_SECONDS
        while True:
            try:
                history = self.session.call("Page.getNavigationHistory")
                return history["entries"][history["currentIndex"]]
            except OSError as error:
                if SWAPPING not in str(error) or time.monotonic() > deadline:
                    raise
            time.sleep(0.05)

    # Looking.

    def capture(self):
        shot = self.call(
            "Page.captureScreenshot", PICTURE_SECONDS,
            format="png", optimizeForSpeed=True,
        )
        return base64.b64decode(shot["data"])

    def settle(self, seconds):
        """Waits until the page has stopped changing."""
        deadline = time.monotonic() + seconds
        frame, calm = None, 0
        while calm < CALM_FRAMES and time.monotonic() < deadline:
            following = self.capture()
            is_calm = changed_part(frame, following) < CALM_PART
            calm = calm + 1 if is_calm and self.is_loaded() else 0
            frame = following
            time.sleep(FRAME_SECONDS)

    def is_loaded(self):
        return self.evaluate("document.readyState") != "loading"

    # Hands.

    def click(self, x, y, button="left", times=1):
        self.has_list = False
        self.require(x, y)
        opens_list = button == "left" and self.evaluate(IS_LIST % (x, y))
        if button == "right":
            self.evaluate(NO_MENU)
        self.mouse("mouseMoved", x, y)
        time.sleep(0.05)
        for count in range(1, times + 1):
            self.mouse("mousePressed", x, y, button, clickCount=count)
            self.mouse("mouseReleased", x, y, button, clickCount=count)
            if count < times:
                time.sleep(0.08)
        self.has_list = bool(opens_list)

    def mouse(self, what, x, y, button="none", **more):
        held = BUTTONS.get(button, 0) if what != "mouseReleased" else 0
        self.call(
            "Input.dispatchMouseEvent",
            type=what, x=x, y=y, button=button, buttons=held,
            force=0.5 if held else 0, **more,
        )

    def require(self, x, y):
        width, height = json.loads(
            self.evaluate("JSON.stringify([innerWidth, innerHeight])")
        )
        if not (0 <= x < width and 0 <= y < height):
            raise TabError(
                f"({round(x)}, {round(y)}) is off the page, which is "
                f"{width}x{height} in the picture"
            )

    def scroll(self, x, y, direction, amount):
        self.require(x, y)
        right, down = WHEEL[direction]
        self.mouse("mouseMoved", x, y)
        for _ in range(amount):
            self.mouse(
                "mouseWheel", x, y,
                deltaX=right * WHEEL_PIXELS, deltaY=down * WHEEL_PIXELS,
            )

    def drag(self, x1, y1, x2, y2):
        self.require(x1, y1)
        self.require(x2, y2)
        self.dragged = None
        # Else the desktop takes it over, with the mouse that others use.
        self.call("Input.setInterceptDrags", enabled=True)
        try:
            self.mouse("mouseMoved", x1, y1)
            self.mouse("mousePressed", x1, y1, "left", clickCount=1)
            for part in (0.1, 0.4, 0.7, 1):
                time.sleep(0.05)
                x, y = x1 + (x2 - x1) * part, y1 + (y2 - y1) * part
                if not self.dragged:
                    self.mouse("mouseMoved", x, y, "left")
            time.sleep(0.1)
            if self.dragged:
                for what in ("dragEnter", "dragOver", "drop"):
                    self.call(
                        "Input.dispatchDragEvent",
                        type=what, x=x2, y=y2, data=self.dragged,
                    )
            self.mouse("mouseReleased", x2, y2, "left", clickCount=1)
        finally:
            with contextlib.suppress(OSError, DialogOpen):
                self.call("Input.setInterceptDrags", enabled=False)

    def type(self, text):
        """Key by key, as sites expect. What no key makes goes in as it is."""
        last = None
        for character in text.replace("\r\n", "\n"):
            if self.dialog:
                raise DialogOpen
            if character in keys.CHARACTERS:
                for event in keys.events_of(*keys.typed(character)):
                    last = self.session.send("Input.dispatchKeyEvent", **event)
            else:
                last = self.session.send("Input.insertText", text=character)
            time.sleep(KEY_SECONDS)
        if last:
            self._answer(last, ANSWER_SECONDS)

    def press(self, modifiers, name):
        if name in ("enter", "escape", "tab"):
            self.has_list = False
        for event in keys.events_of(modifiers, name):
            self.call("Input.dispatchKeyEvent", **event)

    # What waits for an answer.

    def answer_dialog(self, is_yes):
        text = {} if self.answer is None else {"promptText": self.answer}
        self.call(
            "Page.handleJavaScriptDialog", accept=is_yes, **(text if is_yes else {})
        )
        deadline = time.monotonic() + 2
        while self.dialog and time.monotonic() < deadline:
            time.sleep(0.02)

    def choose_files(self, text):
        paths = [line.strip() for line in text.splitlines() if line.strip()]
        missing = [path for path in paths if not os.path.isfile(path)]
        if missing or not paths:
            raise TabError(
                f"There is no file {missing[0]}: type its full path"
                if missing else "Type the full path of the file"
            )
        if len(paths) > 1 and self.chooser.get("mode") != "selectMultiple":
            raise TabError("The page takes one file here")
        node = self.chooser.get("backendNodeId")
        if node is None:
            self.chooser = None
            raise TabError("The page asks for a file in a way that does not work here")
        self.call("DOM.setFileInputFiles", files=paths, backendNodeId=node)
        self.chooser = None

    def catch_choosers(self, is_on):
        """Only while a pea acts: the user gets the real one."""
        with contextlib.suppress(OSError, DialogOpen):
            self.call("Page.setInterceptFileChooserDialog", enabled=is_on)

    # Getting around.

    def go(self, url):
        self.chooser, self.has_list = None, False
        problem = self.call("Page.navigate", 30, url=url).get("errorText")
        # A download ends the navigation, and is not a problem.
        if problem and problem != "net::ERR_ABORTED":
            raise TabError(f"The page did not open: {problem}")

    def step(self, by):
        history = self.call("Page.getNavigationHistory")
        at = history["currentIndex"] + by
        if not 0 <= at < len(history["entries"]):
            raise TabError("There is no page to go to that way")
        entry = history["entries"][at]["id"]
        self.call("Page.navigateToHistoryEntry", entryId=entry)

    def reload(self, is_fresh=False):
        self.call("Page.reload", ignoreCache=is_fresh)
