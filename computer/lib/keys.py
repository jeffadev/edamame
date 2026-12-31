"""Keys by the names peas use, as the browser wants to hear about them."""

ALT, CTRL, META, SHIFT = 1, 2, 4, 8
MODIFIERS = {
    "alt": ALT, "option": ALT,
    "ctrl": CTRL, "control": CTRL, "cmd": CTRL, "command": CTRL,
    "super": META, "meta": META, "win": META,
    "shift": SHIFT,
}
MODIFIER_KEYS = {
    ALT: ("Alt", "AltLeft", 18), CTRL: ("Control", "ControlLeft", 17),
    META: ("Meta", "MetaLeft", 91), SHIFT: ("Shift", "ShiftLeft", 16),
}
# name: (key, code, number, text)
NAMED = {
    "enter": ("Enter", "Enter", 13, "\r"),
    "tab": ("Tab", "Tab", 9, ""),
    "escape": ("Escape", "Escape", 27, ""),
    "space": (" ", "Space", 32, " "),
    "backspace": ("Backspace", "Backspace", 8, ""),
    "delete": ("Delete", "Delete", 46, ""),
    "insert": ("Insert", "Insert", 45, ""),
    "home": ("Home", "Home", 36, ""),
    "end": ("End", "End", 35, ""),
    "pageup": ("PageUp", "PageUp", 33, ""),
    "pagedown": ("PageDown", "PageDown", 34, ""),
    "up": ("ArrowUp", "ArrowUp", 38, ""),
    "down": ("ArrowDown", "ArrowDown", 40, ""),
    "left": ("ArrowLeft", "ArrowLeft", 37, ""),
    "right": ("ArrowRight", "ArrowRight", 39, ""),
}
OTHER_NAMES = {
    "return": "enter", "esc": "escape", "del": "delete",
    "page_up": "pageup", "pgup": "pageup", "prior": "pageup",
    "page_down": "pagedown", "pgdn": "pagedown", "next": "pagedown",
    "arrowup": "up", "arrowdown": "down", "arrowleft": "left",
    "arrowright": "right", "plus": "+", "minus": "-", "equal": "=",
    "slash": "/", "period": ".", "comma": ",",
}
# The keys of an American keyboard: plain, with shift, code, number.
SIGNS = [
    ("1", "!", "Digit1", 49), ("2", "@", "Digit2", 50),
    ("3", "#", "Digit3", 51), ("4", "$", "Digit4", 52),
    ("5", "%", "Digit5", 53), ("6", "^", "Digit6", 54),
    ("7", "&", "Digit7", 55), ("8", "*", "Digit8", 56),
    ("9", "(", "Digit9", 57), ("0", ")", "Digit0", 48),
    ("-", "_", "Minus", 189), ("=", "+", "Equal", 187),
    ("[", "{", "BracketLeft", 219), ("]", "}", "BracketRight", 221),
    ("\\", "|", "Backslash", 220), (";", ":", "Semicolon", 186),
    ("'", '"', "Quote", 222), (",", "<", "Comma", 188),
    (".", ">", "Period", 190), ("/", "?", "Slash", 191),
    ("`", "~", "Backquote", 192),
]
LETTERS = "abcdefghijklmnopqrstuvwxyz"

# character: (key, code, number, text, is with shift)
CHARACTERS = {
    " ": (*NAMED["space"], False),
    "\n": (*NAMED["enter"], False),
    "\t": (*NAMED["tab"], False),
}
for letter in LETTERS:
    upper = letter.upper()
    CHARACTERS[letter] = (letter, f"Key{upper}", ord(upper), letter, False)
    CHARACTERS[upper] = (upper, f"Key{upper}", ord(upper), upper, True)
for plain, shifted, code, number in SIGNS:
    CHARACTERS[plain] = (plain, code, number, plain, False)
    CHARACTERS[shifted] = (shifted, code, number, shifted, True)


def typed(character):
    """How a hand makes it, as (modifiers, name): a capital takes shift."""
    _, code, _, _, is_shifted = CHARACTERS[character]
    if not is_shifted:
        return 0, character
    return SHIFT, next(
        plain for plain, each in CHARACTERS.items()
        if each[1] == code and not each[4]
    )


def parse(chord):
    """"ctrl+shift+a" as (modifiers, name). The name is "" for only modifiers,
    a word of NAMED, "f1" to "f12", or one character. None if there is no such key."""
    # "ctrl++" is ctrl and the plus.
    parts = chord[:-1].rstrip("+").split("+") + ["+"] if (
        chord.endswith("+") and len(chord) > 1) else chord.split("+") if (
        chord != "+") else ["+"]
    modifiers, name = 0, ""
    for part in parts:
        lower = part.lower()
        if lower in MODIFIERS:
            modifiers |= MODIFIERS[lower]
            continue
        if name or not part:
            return None
        lower = OTHER_NAMES.get(lower, lower)
        is_function_key = lower[:1] == "f" and lower[1:] in map(str, range(1, 13))
        if lower in NAMED or is_function_key:
            name = lower
        elif lower in CHARACTERS:
            # A capital in a chord means the key, not shift: Ctrl+L is ctrl+l.
            name = lower if modifiers else OTHER_NAMES.get(part.lower(), part)
        else:
            return None
    return modifiers, name


def events_of(modifiers, name):
    """The DevTools events of pressing it and letting go."""
    held = [bit for bit in (CTRL, ALT, SHIFT, META) if modifiers & bit]
    text = ""
    if not name:
        pressed = None
    elif name in NAMED or name in " \n\t":
        key, code, number, text = NAMED[name] if name in NAMED else CHARACTERS[name][:4]
        pressed = (key, code, number)
    elif name[:1] == "f" and len(name) > 1:
        pressed = (name.upper(), name.upper(), 111 + int(name[1:]))
    else:
        key, code, number, text, is_shifted = CHARACTERS[name]
        if modifiers & SHIFT and not is_shifted:
            key = text = next(
                each[0] for each in CHARACTERS.values()
                if each[1] == code and (each[4] or code == "Space")
            )
        elif is_shifted:
            modifiers |= SHIFT
        pressed = (key, code, number)
    if modifiers & (CTRL | ALT | META):
        text = ""

    events, down = [], 0
    for bit in held:
        down |= bit
        key, code, number = MODIFIER_KEYS[bit]
        events.append(dict(
            type="rawKeyDown", key=key, code=code,
            windowsVirtualKeyCode=number, location=1, modifiers=down))
    if pressed:
        key, code, number = pressed
        same = dict(key=key, code=code, windowsVirtualKeyCode=number, modifiers=modifiers)
        events.append(
            {"type": "keyDown", "text": text, **same} if text
            else {"type": "rawKeyDown", **same})
        events.append({"type": "keyUp", **same})
    for bit in reversed(held):
        down &= ~bit
        key, code, number = MODIFIER_KEYS[bit]
        events.append(dict(
            type="keyUp", key=key, code=code,
            windowsVirtualKeyCode=number, location=1, modifiers=down))
    return events
