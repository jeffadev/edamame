"""The browser the peas share: one for all, so a sign-in counts for everyone,
with a window for each pea, so they do not wait for each other.

Which pages are whose follows from the windows: a page that opens in a pea's
window, or from one of its pages, is that pea's too.
"""
import base64
import contextlib
import json
import os
import subprocess
import threading
import time
import urllib.parse
import uuid

import devtools
import fields
import keys
import pages
import windows
from tab import DialogOpen, Tab, TabError

STATE_FILE = "/tmp/.browser-peas.json"
START_SECONDS = 25
SETTLE_SECONDS = 3.0
OPEN_SETTLE_SECONDS = 8.0
PICTURE_TRIES = 5
# Each has pages of its own in memory, which the machine has little of.
MAX_PEAS = 4
URL_CHARS = 150
QUERY_CHARS = 60
TITLE_CHARS = 80
DIALOG_CHARS = 300
MAX_TABS_NAMED = 9

NOTHING_OPEN = "No page is open. Open one with screen_open."
INSTEAD = {
    "l": "There is no address bar here: use screen_open with the address",
    "k": "There is no address bar here: use screen_open with the address",
    "f": "Finding on the page does not work here: scroll, or use browser_read",
}


def clipped(text, length):
    text = " ".join(text.split())
    return text if len(text) <= length else f"{text[:length]}..."


class Browser:
    def __init__(self):
        self.lock = threading.RLock()
        self.pea_locks = {}
        self.control = None
        self.run = None
        self.tabs = {}
        # Of each pea: the ids of its pages, the one in use last.
        self.owned = {}
        self.used_at = {}
        self.window_of = {}
        # The number each window has on the desktop, and the workspace it is on.
        self.desktop_window = {}
        self.workspace = {}
        # When each page turned up, for the order of the tabs.
        self.turn_of = {}
        # Whose window the user is looking at.
        self.shown = None

    # The browser itself.

    def connect(self):
        """OSError when no browser is open."""
        with self.lock:
            if self.control and self.control.is_open:
                return
            address = devtools.ask("version")["webSocketDebuggerUrl"]
            self.control = devtools.Session(address, self._on_event)
            self.control.call("Target.setDiscoverTargets", discover=True)
            for tab in self.tabs.values():
                tab.close()
            self.tabs, self.window_of = {}, {}
            self.desktop_window, self.workspace = {}, {}
            self.run = address
            self.owned = self._remembered()

    def new_window(self):
        """Answers with its page, which is blank."""
        with contextlib.suppress(OSError):
            self.connect()
            # The only thing the desktop and the browser both tell about a window
            # is its title, so this is how to find which is which.
            return self.control.call(
                "Target.createTarget", 15,
                url=f"about:blank#{uuid.uuid4().hex}", newWindow=True, background=True,
            )["targetId"]
        subprocess.Popen(
            ["chromium", "about:blank"], cwd="/shared",
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL, start_new_session=True,
        )
        deadline = time.monotonic() + START_SECONDS
        while time.monotonic() < deadline:
            time.sleep(0.2)
            with contextlib.suppress(OSError):
                self.connect()
                for target_id, info in self._listed().items():
                    if info["url"] == "about:blank":
                        return target_id
        raise TabError("The browser did not open")

    def _remembered(self):
        """After a restart of this program, not of the browser."""
        with contextlib.suppress(OSError, ValueError, KeyError):
            with open(STATE_FILE) as file:
                state = json.load(file)
            if state["run"] == self.run:
                return state["owned"]
        return {}

    def _remember(self):
        with contextlib.suppress(OSError):
            with open(f"{STATE_FILE}.new", "w") as file:
                json.dump({"run": self.run, "owned": self.owned}, file)
            os.replace(f"{STATE_FILE}.new", STATE_FILE)

    def _on_event(self, method, params):
        info = params.get("targetInfo", {})
        if method == "Target.targetCreated" and info.get("type") == "page":
            # A window a page opens is on the screen until it is known whose it is.
            for delay in (0.02, 0.15, 0.5, 1.5):
                timer = threading.Timer(delay, self._find_new)
                timer.daemon = True
                timer.start()

    def _find_new(self):
        with contextlib.suppress(OSError):
            self.refresh()

    # Whose page is which.

    def _listed(self):
        targets = self.control.call("Target.getTargets")["targetInfos"]
        return {each["targetId"]: each for each in targets if each["type"] == "page"}

    def _window(self, target_id):
        if target_id not in self.window_of:
            try:
                found = self.control.call(
                    "Browser.getWindowForTarget", targetId=target_id
                )["windowId"]
            except OSError:
                # Loads out of sight, for its pictures.
                return None
            self.window_of[target_id] = found
        return self.window_of[target_id]

    def refresh(self):
        """Forgets pages that are gone, and finds whose the new ones are."""
        with self.lock:
            listed = self._listed()
            for pea, ids in list(self.owned.items()):
                self.owned[pea] = [each for each in ids if each in listed]
                if not self.owned[pea]:
                    del self.owned[pea]
            for gone in set(self.tabs) - set(listed):
                self.tabs.pop(gone).close()
            for gone in set(self.window_of) - set(listed):
                del self.window_of[gone]
            for gone in set(self.desktop_window) - set(self.window_of.values()):
                del self.desktop_window[gone]
                self.workspace.pop(gone, None)

            owner = {each: pea for pea, ids in self.owned.items() for each in ids}
            windows = {self._window(each): pea for each, pea in owner.items()}
            for target_id, info in listed.items():
                self.turn_of.setdefault(target_id, len(self.turn_of))
                if target_id in owner:
                    continue
                pea = owner.get(info.get("openerId"))
                if pea is None:
                    window = self._window(target_id)
                    pea = windows.get(window) if window is not None else None
                if pea is not None:
                    self.owned[pea].append(target_id)
                    self._bring_forward(pea)
            self._place_windows()
            self._remember()

    def _bring_forward(self, pea):
        """The page in use, in its window: there is no picture of one behind
        another. And that window on the screen, if the user is watching it."""
        target_id = self.owned[pea][-1]
        if pea != self.shown:
            # Out of sight first, or this puts it in front of what the user sees.
            self._place_windows()
            with contextlib.suppress(OSError):
                self.control.call("Target.activateTarget", targetId=target_id)
            return
        with windows.keyboard():
            with contextlib.suppress(OSError):
                self.control.call("Target.activateTarget", targetId=target_id)
            self._place_windows()
            found = self.desktop_window.get(self._window(target_id))
            if found:
                windows.activate(found)

    def _place_windows(self):
        """Only those of the pea the user is watching are on the screen."""
        for pea, ids in list(self.owned.items()):
            wanted = windows.ON_SCREEN if pea == self.shown else windows.OUT_OF_SIGHT
            for target_id in ids:
                window = self._window(target_id)
                if window is None or self.workspace.get(window) == wanted:
                    continue
                found = self._find_on_desktop(window, target_id)
                if found:
                    windows.move(found, wanted)
                    self.workspace[window] = wanted

    def _find_on_desktop(self, window, target_id):
        if window in self.desktop_window:
            return self.desktop_window[window]
        known = set(self.desktop_window.values())
        found = {
            number: title for number, title in windows.listed("chromium").items()
            if number not in known
        }
        info = self._listed().get(target_id, {})
        name = " ".join((info.get("title") or info.get("url") or "").split())
        fitting = [
            number for number, title in found.items()
            if name and " ".join(title.split()).startswith(name)
        ]
        # A page that is still loading has no title yet, but then it is the only
        # window that is new.
        if not fitting and len(found) == 1:
            fitting = list(found)
        if len(fitting) != 1:
            return None
        self.desktop_window[window] = fitting[0]
        return fitting[0]

    def current(self, pea):
        """The page the pea is on, or None."""
        try:
            self.connect()
            self.refresh()
        except OSError:
            return None
        with self.lock:
            ids = self.owned.get(pea)
            if not ids:
                return None
            tab = self.tabs.get(ids[-1])
            if not tab or not tab.is_open:
                tab = self.tabs[ids[-1]] = Tab(ids[-1])
            tab.keep_windows_in(self.shown not in (None, pea))
            return tab

    def require(self, pea):
        tab = self.current(pea)
        if tab is None:
            raise TabError(NOTHING_OPEN)
        return tab

    def switch(self, pea, target_id):
        with self.lock:
            ids = self.owned[pea]
            ids.remove(target_id)
            ids.append(target_id)
            self._bring_forward(pea)
            self._remember()

    def close_tab(self, pea):
        with self.lock:
            ids = self.owned.get(pea, [])
            if not ids:
                return
            self.control.call("Target.closeTarget", targetId=ids[-1])
            deadline = time.monotonic() + 2
            while ids[-1] in self._listed() and time.monotonic() < deadline:
                time.sleep(0.05)
            self.refresh()
            if self.owned.get(pea):
                self._bring_forward(pea)

    def close_pea(self, pea):
        with self.lock:
            for target_id in self.owned.pop(pea, []):
                with contextlib.suppress(OSError):
                    self.control.call("Target.closeTarget", targetId=target_id)
            self._remember()

    def make_room(self, pea, active):
        """There are only so many windows. Those of peas that are not at work go
        first, the longest unused before the others."""
        others = [each for each in self.owned if each != pea]
        if len(others) < MAX_PEAS:
            return
        idle = [each for each in others if each not in active and each != self.shown]
        idle.sort(key=lambda each: self.used_at.get(each, 0))
        needed = len(others) - MAX_PEAS + 1
        if len(idle) < needed:
            raise TabError(
                f"{len(others)} others have the browser open right now, which is "
                "all it can take. Try again in a few minutes. computer_exec and "
                "browser_read work meanwhile."
            )
        for each in idle[:needed]:
            self.close_pea(each)

    def open_window(self, pea, url, active):
        with self.lock:
            with contextlib.suppress(OSError):
                self.connect()
                self.refresh()
            self.make_room(pea, active)
            target_id = self.new_window()
            self.owned.setdefault(pea, []).append(target_id)
            deadline = time.monotonic() + 3
            window = self._window(target_id)
            while not self._find_on_desktop(window, target_id):
                if time.monotonic() > deadline:
                    break
                time.sleep(0.03)
            self._bring_forward(pea)
            self._remember()
        tab = self.require(pea)
        if url:
            tab.go(url)
            with contextlib.suppress(OSError):
                # Going back does not lead to the blank page.
                tab.call("Page.resetNavigationHistory")

    # What a pea does.

    def act(self, pea, action):
        """Does it, waits until the page is calm, and answers with a picture."""
        self.used_at[pea] = time.monotonic()
        hide = action.get("hide") or {}
        do = action["do"]
        if do == "open":
            self.open(pea, action)
        else:
            tab = self.require(pea)
            if do != "look":
                tab.catch_choosers(True)
                try:
                    with contextlib.suppress(DialogOpen):
                        self.HANDS[do](self, pea, tab, action)
                    self.calm(pea, SETTLE_SECONDS)
                finally:
                    tab.catch_choosers(False)
                return self.answer(pea, hide)
        self.calm(pea, OPEN_SETTLE_SECONDS if do == "open" else 0)
        return self.answer(pea, hide)

    def calm(self, pea, seconds):
        tab = self.current(pea)
        if tab and seconds:
            with contextlib.suppress(OSError, DialogOpen):
                tab.settle(seconds)

    def open(self, pea, action):
        url = action.get("target")
        tab = self.current(pea)
        if tab is None or action.get("new_tab"):
            with contextlib.suppress(DialogOpen):
                self.open_window(pea, url, action.get("active", []))
            return
        if not url:
            return
        try:
            tab.go(url)
        except DialogOpen:
            return
        except TimeoutError:
            # A page that hangs takes no address: start over in a new one.
            with contextlib.suppress(OSError, DialogOpen):
                tab.evaluate("1")
                return
            self.close_tab(pea)
            self.open_window(pea, url, action.get("active", []))

    def hands_on(self, pea):
        """A click takes the keyboard to the window, if that is on the screen:
        not while another pea types in a terminal."""
        return windows.keyboard() if pea == self.shown else contextlib.nullcontext()

    def click(self, pea, tab, action):
        if tab.dialog:
            raise TabError(
                "A small dialog is open on the page: press Enter to accept it "
                "or Escape to dismiss it"
            )
        with self.hands_on(pea):
            tab.click(
                action["x"], action["y"], action.get("button", "left"),
                2 if action.get("double") else 1,
            )

    def type(self, pea, tab, action):
        if tab.dialog:
            tab.answer = action["text"].rstrip("\n")
            if action["text"].endswith("\n"):
                tab.answer_dialog(True)
        elif tab.chooser:
            tab.choose_files(action["text"])
        else:
            tab.type(action["text"])

    def press(self, pea, tab, action):
        chords = [keys.parse(each) for each in action["keys"].split()]
        for chord, asked in zip(chords, action["keys"].split()):
            if chord is None:
                raise TabError(f"There is no key {asked}")
        for modifiers, name in chords:
            self.press_one(pea, self.require(pea), modifiers, name)
            time.sleep(0.04)

    def press_one(self, pea, tab, modifiers, name):
        if tab.dialog:
            if name not in ("enter", "escape", "space"):
                raise TabError(
                    "A small dialog is open on the page: press Enter to accept "
                    "it or Escape to dismiss it"
                )
            tab.answer_dialog(name != "escape")
            return
        if tab.chooser and name == "escape":
            tab.chooser = None
            return
        ctrl = modifiers & ~keys.SHIFT == keys.CTRL
        shift = bool(modifiers & keys.SHIFT)
        if name == "f5" or (ctrl and name == "r"):
            tab.reload(shift or ctrl and name == "f5")
        elif modifiers == keys.ALT and name in ("left", "right"):
            tab.step(-1 if name == "left" else 1)
        elif ctrl and name == "t":
            self.open_window(pea, None, [])
        elif ctrl and name in ("w", "f4"):
            self.close_tab(pea)
        elif ctrl and name in ("tab", "pageup", "pagedown"):
            is_back = name == "pageup" or (name == "tab" and shift)
            self.next_tab(pea, is_back)
        elif ctrl and name in "123456789":
            ids = self.in_order(pea)
            at = len(ids) if name == "9" else int(name)
            if at > len(ids):
                raise TabError(f"There is no tab {at}")
            self.switch(pea, ids[at - 1])
        elif modifiers == keys.CTRL and name in INSTEAD:
            raise TabError(INSTEAD[name])
        else:
            tab.press(modifiers, name)

    def in_order(self, pea):
        """As they were opened."""
        ids = self.owned.get(pea, [])
        return sorted(ids, key=lambda each: self.turn_of.get(each, len(self.turn_of)))

    def next_tab(self, pea, is_back):
        with self.lock:
            ids = self.in_order(pea)
            at = ids.index(self.owned[pea][-1])
            self.switch(pea, ids[(at + (-1 if is_back else 1)) % len(ids)])

    def scroll(self, pea, tab, action):
        tab.scroll(action["x"], action["y"], action["direction"], action["amount"])

    def drag(self, pea, tab, action):
        with self.hands_on(pea):
            tab.drag(
                action["from_x"], action["from_y"], action["to_x"], action["to_y"]
            )

    HANDS = {
        "click": click, "type": type, "key": press, "scroll": scroll, "drag": drag,
    }

    # What a pea gets to see.

    def answer(self, pea, hide):
        try:
            return self.look(pea, hide)
        except TimeoutError:
            raise
        except OSError:
            # It closed itself meanwhile, as windows for signing in do.
            return self.look(pea, hide)

    def look(self, pea, hide):
        tab = self.current(pea)
        if tab is None:
            return {"picture": None, "note": "The page has closed. No page is open now."}
        picture = None
        with contextlib.suppress(DialogOpen):
            picture = self.picture(tab, hide)
        return {
            "picture": picture and base64.b64encode(picture).decode(),
            "note": self.note(pea, tab, hide),
        }

    def picture(self, tab, hide):
        """Without what logins put on the page."""
        picture = None
        for _ in range(PICTURE_TRIES):
            showing = pages.hide_on(tab, hide)
            if picture and not showing:
                return picture
            try:
                picture = tab.capture()
            except TimeoutError:
                raise TabError(
                    "There is no picture: the page is not answering. Wait and "
                    "look again, or open the address again."
                ) from None
        raise TabError(
            "There is no picture: the page keeps changing. Look again in a moment."
        )

    def note(self, pea, tab, hide):
        """What the picture does not show: it is of the page alone."""
        texts = [text.lower() for each in hide.values() for text in each]

        def private(text, length):
            lower = text.lower()
            for each in texts:
                while each and each in lower:
                    at = lower.index(each)
                    text = f"{text[:at]}...{text[at + len(each):]}"
                    lower = text.lower()
            return clipped(text, length)

        def address(url):
            parsed = urllib.parse.urlparse(url)
            plain = f"{url} {urllib.parse.unquote_plus(url)}".lower()
            if any(each in plain for each in texts):
                return f"{parsed.scheme}://{parsed.netloc}/..."
            # What is long after the question mark is of no use to a pea, and can
            # be a key to something.
            bare = urllib.parse.urlunparse(parsed._replace(query="", fragment=""))
            has_more = len(url) - len(bare) > QUERY_CHARS
            return clipped(f"{bare}?..." if has_more else url, URL_CHARS)

        lines = []
        with contextlib.suppress(OSError):
            title = private(tab.title(), TITLE_CHARS)
            lines.append(f"Page: {title or 'no title'} ({address(tab.url())})")
        with self.lock:
            ids, listed = self.in_order(pea), self._listed()
            if len(ids) > 1:
                names = [
                    f"{at}. {private(listed[each]['title'], 40)}"
                    + (" (this one)" if each == tab.id else "")
                    for at, each in enumerate(ids[:MAX_TABS_NAMED], 1)
                    if each in listed
                ]
                lines.append(f"Your tabs, ctrl and the number goes there: {'; '.join(names)}")
        if tab.dialog:
            said = private(tab.dialog.get("message", ""), DIALOG_CHARS)
            can_type = tab.dialog.get("type") == "prompt"
            lines.append(
                f'There is no picture while the page shows a small dialog: "{said}". '
                "Press Enter to accept it or Escape to dismiss it."
                + (" screen_type fills in its answer first." if can_type else "")
            )
        elif tab.chooser:
            lines.append(
                "The page asks for a file: give its full path to screen_type, "
                "or press Escape."
            )
        elif tab.has_list:
            lines.append(
                "A list is open. The mouse does not work in it: type the start "
                "of the option you want, or press Up or Down, then Enter."
            )
        return "\n".join(lines)

    def show(self, pea):
        """Puts the pea's window in front for the user, and keeps it there."""
        with contextlib.suppress(OSError):
            self.connect()
            with self.lock:
                self.shown = pea
                self.refresh()
                for each, ids in self.owned.items():
                    for tab in filter(None, map(self.tabs.get, ids)):
                        with contextlib.suppress(OSError):
                            tab.keep_windows_in(pea not in (None, each))
                if self.owned.get(pea):
                    self._bring_forward(pea)
            return
        self.shown = pea

    def handle(self, request):
        """One request, from `screen` or `login-field`."""
        pea, do = request.get("pea"), request["do"]
        if do == "show":
            self.show(pea)
            return {}
        with self.lock:
            pea_lock = self.pea_locks.setdefault(pea, threading.Lock())
        with pea_lock:
            if do == "close":
                self.close_pea(pea)
                return {}
            if request.get("to") == "field":
                tab = self.current(pea)
                if tab is None:
                    raise TabError(NOTHING_OPEN)
                return fields.handle(tab, request)
            return self.act(pea, request)
