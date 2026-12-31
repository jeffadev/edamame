"""The windows of the desktop, and who has its one keyboard.

There are two workspaces. The first is the one on the screen. The second is never
shown: the browser windows of peas the user is not watching are there. A click
by a pea makes its window ask for the keyboard, and one that is there does not
get it. Else what the user types would end up in the page of some other pea.
"""
import contextlib
import ctypes
import fcntl
import subprocess
import time

ON_SCREEN, OUT_OF_SIGHT = 0, 1
KEYBOARD_LOCK = "/tmp/.keyboard"
FOCUS_SECONDS = 2
CLIENT_MESSAGE = 33
# SubstructureNotify and SubstructureRedirect: how window managers are asked.
TO_THE_MANAGER = 1 << 19 | 1 << 20
FROM_THE_USER = 2


class ClientMessage(ctypes.Structure):
    _fields_ = [
        ("type", ctypes.c_int), ("serial", ctypes.c_ulong),
        ("send_event", ctypes.c_int), ("display", ctypes.c_void_p),
        ("window", ctypes.c_ulong), ("message_type", ctypes.c_ulong),
        ("format", ctypes.c_int), ("data", ctypes.c_long * 5),
        # The library reads as much as its largest event takes.
        ("rest", ctypes.c_long * 24),
    ]


def run(*command):
    return subprocess.run(
        command, capture_output=True, text=True, timeout=20, check=False
    ).stdout


def listed(window_class):
    """The windows on both workspaces, as {number: title}."""
    found = {}
    for line in run("wmctrl", "-l", "-x").splitlines():
        parts = line.split(None, 4)
        if len(parts) > 3 and window_class in parts[2].lower():
            found[int(parts[0], 16)] = parts[4] if len(parts) > 4 else ""
    return found


def move(window, workspace):
    run("wmctrl", "-i", "-r", hex(window), "-t", str(workspace))


def activate(window):
    """In front, with the keyboard. With the time, as the user's own clicks have:
    the manager takes requests without one for a window that pushes in."""
    x11 = ctypes.CDLL("libX11.so.6")
    x11.XOpenDisplay.restype = ctypes.c_void_p
    x11.XInternAtom.restype = x11.XDefaultRootWindow.restype = ctypes.c_ulong
    x11.XInternAtom.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]
    x11.XDefaultRootWindow.argtypes = [ctypes.c_void_p]
    x11.XSendEvent.argtypes = [
        ctypes.c_void_p, ctypes.c_ulong, ctypes.c_int, ctypes.c_long,
        ctypes.POINTER(ClientMessage),
    ]
    x11.XCloseDisplay.argtypes = [ctypes.c_void_p]
    display = x11.XOpenDisplay(None)
    if not display:
        return False
    try:
        event = ClientMessage(type=CLIENT_MESSAGE, window=window, format=32)
        event.message_type = x11.XInternAtom(display, b"_NET_ACTIVE_WINDOW", 0)
        # The display's clock is the one of the machine, in milliseconds.
        event.data[0] = FROM_THE_USER
        event.data[1] = int(time.monotonic() * 1000) & 0xFFFFFFFF
        root = x11.XDefaultRootWindow(display)
        x11.XSendEvent(display, root, 0, TO_THE_MANAGER, ctypes.byref(event))
    finally:
        # Also sends what is still waiting to be sent.
        x11.XCloseDisplay(display)
    deadline = time.monotonic() + FOCUS_SECONDS
    while time.monotonic() < deadline:
        if run("xdotool", "getactivewindow").strip() == str(window):
            return True
        time.sleep(0.03)
    return False


@contextlib.contextmanager
def keyboard():
    """Held by whoever uses the desktop's keyboard or moves it to a window."""
    with open(KEYBOARD_LOCK, "w") as file:
        fcntl.flock(file, fcntl.LOCK_EX)
        yield
