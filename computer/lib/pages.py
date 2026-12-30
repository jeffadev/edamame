"""The browser's pages, over its DevTools port: which box has the keyboard,
and keeping what a login put on a page out of every picture of it.

Shared by `login-field` and `screen`. Hiding is done by the page itself, so
the text is never drawn: boxes show dots, and the same text elsewhere on the
page, such as "Signing in as ...", becomes a bar. Only the address bar is out
of a page's reach: that one is reported, for the picture to be painted over.
"""
import base64
import concurrent.futures
import contextlib
import json
import os
import socket
import struct
import subprocess
import urllib.parse
import urllib.request

DEVTOOLS = "http://127.0.0.1:9222"
TIMEOUT_SECONDS = 5

# Shared by the scripts below. A style set this way beats the page's own.
COVER = """
  const PROPERTY = "-webkit-text-security"
  const isCovered = (box) => box.style.getPropertyValue(PROPERTY) === "disc"
  const cover = (box) => box.style.setProperty(PROPERTY, "disc", "important")
  const isSingle = (box) => box.maxLength === 1
"""

# Which box of the page in front has the keyboard. With a login, {site, kind},
# also covers that box if the login may go there, and says so only if the page
# really draws it covered.
FOCUSED = """
((login) => {
  if (document.visibilityState !== "visible" || !document.hasFocus()) {
    return null
  }
  %(cover)s
  let box = document.activeElement
  while (box && box.shadowRoot && box.shadowRoot.activeElement) {
    box = box.shadowRoot.activeElement
  }
  const tag = box ? box.tagName.toLowerCase() : ""
  const type = (box && box.type ? String(box.type) : "").toLowerCase()
  const typed = ["text", "email", "tel", "url", "number", "search", ""]
  let field = "none"
  if (tag === "input" && type === "password") {
    field = "password"
  } else if (tag === "input" && typed.includes(type)) {
    field = "text"
  } else if (tag === "textarea") {
    field = "area"
  } else if (tag === "iframe") {
    field = "frame"
  }
  let covered = false
  const fitting = {
    text: ["text", "password", "area"],
    code: ["text", "password"],
    password: ["password"],
  }
  if (login && location.protocol === "https:" &&
      location.host === login.site && fitting[login.kind].includes(field)) {
    // A code can be spread over boxes of one character each.
    const singles = isSingle(box)
      ? [...box.getRootNode().querySelectorAll("input")].filter(isSingle)
      : []
    const boxes = [box, ...singles]
    boxes.forEach(cover)
    covered = boxes.every(
      (each) => getComputedStyle(each).webkitTextSecurity === "disc",
    )
  }
  return JSON.stringify({ url: location.href, field, covered })
})(%(login)s)
"""

# The box with the keyboard in one frame, for one part of a payment card. Covers
# it, and its siblings when the part is spread over short boxes. A list to pick
# from, as many forms have for the month, gets the option set.
CARD_BOX = """
((part, month, year) => {
  if (!document.hasFocus() || !isSecureContext) {
    return null
  }
  %(cover)s
  let box = document.activeElement
  while (box && box.shadowRoot && box.shadowRoot.activeElement) {
    box = box.shadowRoot.activeElement
  }
  const tag = box ? box.tagName.toLowerCase() : ""
  if (tag === "select") {
    const wanted = { month, year }[part]
    const same = (text) => /^\\d+$/.test(text.trim()) &&
      (Number(text) === wanted || (part === "year" && Number(text) === wanted %% 100))
    const option = [...box.options].find((each) => same(each.value)) ??
      [...box.options].find((each) => same(each.text))
    if (!wanted || !option) {
      return JSON.stringify({ field: "list", chosen: false })
    }
    cover(box)
    const { set } = Object.getOwnPropertyDescriptor(
      HTMLSelectElement.prototype, "value")
    set.call(box, option.value)
    for (const name of ["input", "change"]) {
      box.dispatchEvent(new Event(name, { bubbles: true }))
    }
    return JSON.stringify({ field: "list", chosen: true })
  }
  const typed = ["text", "tel", "number", "password", "search", ""]
  if (tag !== "input" || !typed.includes(box.type)) {
    return JSON.stringify({ field: tag === "iframe" ? "frame" : "none" })
  }
  const short = box.maxLength > 0 && box.maxLength <= 4
  const boxes = short
    ? [...box.getRootNode().querySelectorAll("input")].filter(
        (each) => each.maxLength === box.maxLength)
    : [box]
  boxes.forEach(cover)
  return JSON.stringify({
    field: "text",
    covered: [box, ...boxes].every(
      (each) => getComputedStyle(each).webkitTextSecurity === "disc"),
    length: box.maxLength,
    hint: box.placeholder ?? "",
  })
})(%(part)s, %(month)s, %(year)s)
"""

# Whether the page in front says this somewhere, spaces aside.
SAYS = """
((text) => {
  const bare = (each) => each.replace(/\\s/g, "")
  const isDigit = (each) => /\\d/.test(each ?? "")
  const page = bare(document.body?.innerText ?? "")
  const wanted = bare(text)
  // 23.90 is not on a page that says 123.90.
  for (let at = page.indexOf(wanted); at !== -1;
    at = page.indexOf(wanted, at + 1)) {
    if (!(isDigit(page[at - 1]) && isDigit(wanted[0])) &&
        !(isDigit(page[at + wanted.length]) && isDigit(wanted.at(-1)))) {
      return true
    }
  }
  return false
})(%(text)s)
"""

# Hides what a picture must not show. Answers how much of it was in sight until
# now, as "showing": a picture taken before is only good if that is nothing. And
# where the top of the window is, as "bar", if the address there shows any.
HIDE = """
(async (site, given) => {
  %(cover)s
  const NAME = "edamame-hidden"
  const PRIVATE = ["username", "current-password", "new-password",
    "one-time-code", "cc-number", "cc-csc", "cc-exp", "cc-exp-month",
    "cc-exp-year"]
  const isSite = location.protocol === "https:" && location.host === site
  const texts = isSite ? given.map((text) => text.toLowerCase()) : []
  const holds = (text) => {
    const lower = String(text ?? "").toLowerCase()
    return texts.some((each) => lower.includes(each))
  }
  let fresh = 0

  // The tab shows it, also when the page itself is not in front.
  if (holds(document.title)) {
    document.title = texts.reduce((title, text) => {
      const at = title.toLowerCase().split(text)
      return at.length > 1 ? at.join("...") : title
    }, document.title)
    fresh += 1
  }
  if (document.visibilityState !== "visible") {
    return JSON.stringify({ showing: fresh, bar: null })
  }

  function hideBoxes(root) {
    for (const box of root.querySelectorAll("input, textarea, select")) {
      const hints = (box.getAttribute("autocomplete") ?? "").toLowerCase()
      const chosen = box.selectedOptions?.[0]?.text
      const isPrivate = box.type === "password" || isSingle(box) ||
        hints.split(/\\s+/).some((hint) => PRIVATE.includes(hint)) ||
        holds(box.value) || holds(chosen)
      if (isPrivate && !isCovered(box)) {
        cover(box)
        fresh += box.type !== "password" && box.value ? 1 : 0
      }
    }
  }

  function rangesIn(root) {
    const ranges = []
    const page = root.ownerDocument ?? root
    const walker = page.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode
      const lower = node.data.toLowerCase()
      // Lower case can be longer than the original, in a few scripts.
      const isExact = lower.length === node.data.length
      for (const text of texts) {
        let at = lower.indexOf(text)
        while (at !== -1) {
          const range = node.ownerDocument.createRange()
          range.setStart(node, isExact ? at : 0)
          range.setEnd(node, isExact ? at + text.length : node.data.length)
          ranges.push(range)
          at = lower.indexOf(text, at + text.length)
        }
      }
    }
    return ranges
  }

  function addStyle(root, view) {
    const isOurs = (sheet) => sheet.cssRules[0]?.selectorText?.includes(NAME)
    if (root.adoptedStyleSheets.some(isOurs)) {
      return
    }
    const sheet = new view.CSSStyleSheet()
    sheet.replaceSync(`::highlight(${NAME}) {
      color: transparent; -webkit-text-fill-color: transparent;
      text-shadow: none; background-color: #777;
    }`)
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]
    fresh += 1
  }

  function hideIn(page) {
    const view = page.defaultView
    const roots = [page]
    const ranges = []
    for (const root of roots) {
      hideBoxes(root)
      const found = texts.length ? rangesIn(root) : []
      if (found.length) {
        addStyle(root, view)
        ranges.push(...found)
      }
      for (const element of root.querySelectorAll("*")) {
        if (element.shadowRoot) {
          roots.push(element.shadowRoot)
        }
        if (element.tagName === "IFRAME" || element.tagName === "FRAME") {
          // Null when it belongs to another site.
          const inner = element.contentDocument
          if (inner?.defaultView) {
            hideIn(inner)
          }
        }
      }
    }
    const spot = (range) => [range.startOffset, range.endOffset].join()
    const before = new Map()
    for (const range of view.CSS.highlights.get(NAME) ?? []) {
      const spots = before.get(range.startContainer) ?? []
      before.set(range.startContainer, [...spots, spot(range)])
    }
    const added = ranges.filter(
      (range) => !before.get(range.startContainer)?.includes(spot(range)),
    )
    if (added.length || before.size) {
      const highlight = new view.Highlight(...ranges)
      highlight.priority = 2 ** 30
      view.CSS.highlights.set(NAME, highlight)
    }
    fresh += added.length
  }

  hideIn(document)
  if (fresh) {
    // Until it has been drawn.
    const frame = () => new Promise((done) => requestAnimationFrame(done))
    const late = new Promise((done) => setTimeout(done, 400))
    await Promise.race([frame().then(frame), late])
  }
  let address = location.href
  try {
    address += decodeURIComponent(address)
  } catch {
    // Not encoded in a way that would show the text.
  }
  const top = outerHeight - Math.floor(innerHeight * devicePixelRatio)
  const bar = window === top && holds(address) ? [screenX, screenY, outerWidth, top] : null
  return JSON.stringify({ showing: fresh, bar })
})(%(site)s, %(texts)s)
"""


class PageError(Exception):
    """Says why in words for a pea, and never quotes what was to be hidden."""


def read_exactly(stream, count):
    data = stream.read(count)
    if len(data) != count:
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


def send_frame(connection, text):
    payload = text.encode()
    mask = os.urandom(4)
    masked = bytes(byte ^ mask[i % 4] for i, byte in enumerate(payload))
    if len(payload) < 126:
        header = struct.pack(">BB", 0x81, 0x80 | len(payload))
    elif len(payload) < 65536:
        header = struct.pack(">BBH", 0x81, 0x80 | 126, len(payload))
    else:
        header = struct.pack(">BBQ", 0x81, 0x80 | 127, len(payload))
    connection.sendall(header + mask + masked)


class Session:
    """The DevTools of one target, over its socket."""

    def __init__(self, connection, stream):
        self.connection, self.stream, self.last = connection, stream, 0

    def call(self, method, **params):
        self.last += 1
        send_frame(
            self.connection,
            json.dumps({"id": self.last, "method": method, "params": params}),
        )
        while True:
            opcode, payload = read_frame(self.stream)
            if opcode == 0x8:
                raise OSError("The browser hung up")
            if opcode == 0x1:
                message = json.loads(payload)
                if message.get("id") == self.last:
                    if "error" in message:
                        raise OSError("The page did not do it")
                    return message.get("result", {})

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

        In a world of our own. Runtime.enable would list the page's own ones,
        but sites can notice that, and turn away what they take for a bot.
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


@contextlib.contextmanager
def session(socket_url):
    url = urllib.parse.urlparse(socket_url)
    with socket.create_connection(
        (url.hostname, url.port), timeout=TIMEOUT_SECONDS
    ) as connection:
        key = base64.b64encode(os.urandom(16)).decode()
        connection.sendall(
            (
                f"GET {url.path} HTTP/1.1\r\nHost: {url.netloc}\r\n"
                "Upgrade: websocket\r\nConnection: Upgrade\r\n"
                f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n"
            ).encode()
        )
        stream = connection.makefile("rb")
        if b" 101 " not in stream.readline():
            raise OSError("The browser refused the connection")
        while stream.readline() not in (b"\r\n", b""):
            pass
        yield Session(connection, stream)


def evaluate(socket_url, expression):
    with session(socket_url) as page:
        return page.evaluate(expression)


def open_pages(types=("page",)):
    """The tabs, as DevTools lists them. None when no browser is open.

    Frames of another site are listed on their own, as type "iframe".
    """
    try:
        with urllib.request.urlopen(
            f"{DEVTOOLS}/json", timeout=TIMEOUT_SECONDS
        ) as response:
            targets = json.load(response)
    except (OSError, ValueError):
        return None
    return [
        target
        for target in targets
        if target.get("type") in types and "webSocketDebuggerUrl" in target
    ]


def host_of(url):
    """The site of an https page, else None."""
    parsed = urllib.parse.urlparse(url)
    return parsed.netloc.lower() if parsed.scheme == "https" else None


def window_names():
    """What the taskbar calls the browser's windows, also those put away."""
    names = subprocess.run(
        ["xdotool", "search", "--class", "chromium", "getwindowname", "%@"],
        capture_output=True, text=True, timeout=20, check=False,
    ).stdout.splitlines()
    return [" ".join(name.split()) for name in names]


def may_be_in_front(page):
    """False for a tab that is surely behind another: those can be asleep."""
    title = " ".join(page.get("title", "").split())[:40]
    return not title or any(name.startswith(title) for name in window_names())


def names_show(texts_by_site):
    """Whether the taskbar shows any: it lags behind the page's own title."""
    texts = [text.lower() for each in texts_by_site.values() for text in each]
    names = [name.lower() for name in window_names()] if texts else []
    return any(text in name for text in texts for name in names)


def focused_page(login=None):
    """The page with the keyboard, as {"url", "field", "covered"}, or None.

    With a login, {"site", "kind"}, the box is covered if that may go there.
    """
    pages = open_pages()
    if pages is None:
        raise PageError("The browser is not open")
    script = FOCUSED % {"cover": COVER, "login": json.dumps(login)}
    for page in pages:
        try:
            found = evaluate(page["webSocketDebuggerUrl"], script)
        except (OSError, ValueError):
            continue
        if found:
            return json.loads(found)
    return None


def card_box(part, month, year):
    """Gets the box with the keyboard ready for a part of a card, or None.

    Looks in every frame: shops leave the card to a payment company's.
    """
    script = CARD_BOX % {
        "cover": COVER,
        "part": json.dumps(part),
        "month": json.dumps(month),
        "year": json.dumps(year),
    }
    found = None
    for target in open_pages(("page", "iframe")) or []:
        try:
            with session(target["webSocketDebuggerUrl"]) as frames:
                for context in [None, *frames.inner_frames()]:
                    answer = json.loads(frames.evaluate(script, context) or "null")
                    if answer and answer["field"] in ("text", "list"):
                        return answer
                    found = found or answer
        except (OSError, ValueError):
            continue
    return found


def page_says(site, text):
    """Whether the page in front of this site has the text on it."""
    script = SAYS % {"text": json.dumps(text)}
    for page in open_pages() or []:
        if host_of(page.get("url", "")) != site or not may_be_in_front(page):
            continue
        with contextlib.suppress(OSError, ValueError):
            with session(page["webSocketDebuggerUrl"]) as frames:
                for context in [None, *frames.inner_frames()]:
                    if frames.evaluate(script, context):
                        return True
    return False


def hide_logins(texts_by_site):
    """Hides them on every page.

    Answers how much was still showing, and the parts of the screen, as
    [x, y, width, height], that need painting over.
    """
    pages = open_pages(("page", "iframe"))
    if not pages:
        return 0, []

    def hide(page):
        site = host_of(page.get("url", ""))
        texts = texts_by_site.get(site, [])
        script = HIDE % {
            "cover": COVER,
            "site": json.dumps(site),
            "texts": json.dumps(texts),
        }
        try:
            with session(page["webSocketDebuggerUrl"]) as frames:
                answer = json.loads(frames.evaluate(script))
                for context in frames.inner_frames():
                    with contextlib.suppress(OSError, ValueError, TypeError):
                        inner = json.loads(frames.evaluate(script, context))
                        answer["showing"] += inner["showing"]
                return answer
        except (OSError, ValueError, TypeError):
            if (
                not texts
                or page["type"] == "iframe"
                or not may_be_in_front(page)
            ):
                return {"showing": 0, "bar": None}
            raise PageError(
                f"There is no picture: {site} is not answering, so the login "
                "entered there could not be hidden in it. If a small dialog is "
                "open, press Enter or Escape. Otherwise wait and look again."
            ) from None

    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        answers = list(pool.map(hide, pages))
    return (
        sum(each["showing"] for each in answers),
        [each["bar"] for each in answers if each["bar"]],
    )
