"""What the browser's pages are asked: which box has the keyboard, and to keep
what a login put on them out of every picture.

Hiding is done by the page itself, so the text is never drawn: boxes show dots,
and the same text elsewhere on the page, such as "Signing in as ...", becomes a
bar. Only the address bar is out of a page's reach: that one is reported, for a
picture of the whole desktop to be painted over.
"""
import concurrent.futures
import contextlib
import json
import subprocess
import time
import urllib.parse

import devtools

# For a form to react to what was filled in.
FORM_SECONDS = 0.8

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

# Fills the form in front with the user's name and address. Goes by what the page
# tells browsers its boxes are for, else by what it calls them. Answers what it
# found a box for, and which needed boxes are still empty.
FILL = """
((site, values) => {
  if (document.visibilityState !== "visible" || !document.hasFocus() ||
      location.protocol !== "https:" || location.host !== site) {
    return null
  }
  %(cover)s
  const TOKENS = {
    "given-name": "firstName", "family-name": "lastName", "name": "fullName",
    "email": "email", "tel": "phone", "tel-national": "phone",
    "street-address": "street", "address-line1": "street",
    "address-line2": "street2", "postal-code": "postcode",
    "address-level2": "city", "address-level1": "region",
    "country": "country", "country-name": "country",
  }
  // In this order: "address line 2" is also an address.
  const NAMES = [
    ["email", /\\be.?mail/],
    ["phone", /phone|mobile|\\btel\\b/],
    ["firstName", /first.?name|given.?name|forename/],
    ["lastName", /last.?name|surname|family.?name/],
    ["postcode", /post.?code|postal|\\bzip/],
    ["street2", /address.{0,6}2|line.?2|apartment|\\bapt\\b|\\bflat\\b|\\bsuite\\b/],
    ["street", /address.{0,6}1|line.?1|street|^\\W*address\\W*$/],
    ["city", /\\bcity\\b|\\btown\\b|suburb|locality/],
    ["country", /country(?!.*code)/],
    ["region", /\\bstate\\b|province|\\bregion\\b|\\bcounty\\b/],
    ["fullName", /^\\W*(full|your)?.?name\\W*$/],
  ]
  const WORDS = {
    firstName: "first name", lastName: "last name", fullName: "full name",
    street2: "second line",
  }
  const KNOWN = ["city", "region", "country"]
  const NOT_FOR_TEXT = ["hidden", "password", "checkbox", "radio", "submit",
    "button", "file", "image", "range", "color", "date", "number", "search"]

  const roots = [document]
  const boxes = []
  for (const root of roots) {
    for (const each of root.querySelectorAll("*")) {
      if (each.shadowRoot) {
        roots.push(each.shadowRoot)
      }
      if (each.matches("input, select, textarea")) {
        boxes.push(each)
      }
    }
  }

  // A box people cannot see is a trap for robots, or for what they hand over.
  function isInSight(box) {
    const { left, right, top, bottom, width, height } = box.getBoundingClientRect()
    return box.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      width >= 20 && height >= 10 && right > 0 && left < innerWidth &&
      bottom + scrollY > 0 && !box.closest("[aria-hidden=true]")
  }
  const labelOf = (box) => (box.labels?.[0]?.innerText ||
    box.getAttribute("aria-label") || box.placeholder || box.name || "")
    .replace(/\\s+/g, " ").trim().slice(0, 60)

  function partOf(box) {
    const tokens = (box.getAttribute("autocomplete") ?? "").toLowerCase().split(/\\s+/)
    if (tokens.some((each) => /^cc-|password|one-time/.test(each))) {
      return null
    }
    const token = tokens.findLast((each) => each in TOKENS)
    if (token) {
      return TOKENS[token]
    }
    // "shippingFirstName" and "first_name" as words.
    const plain = (text) => (text ?? "").replace(/([a-z])([A-Z0-9])/g, "$1 $2")
      .replace(/[_\\-.[\\]]+/g, " ").toLowerCase().trim()
    if (box.type === "email") {
      return "email"
    }
    for (const text of [labelOf(box), box.name, box.id].map(plain)) {
      const found = text && NAMES.find(([, pattern]) => pattern.test(text))
      if (found) {
        return found[0]
      }
    }
    return box.type === "tel" && /phone|tel/.test(plain(box.name + " " + box.id))
      ? "phone" : null
  }

  const usable = boxes.filter((box) => !box.disabled && !box.readOnly &&
    !NOT_FOR_TEXT.includes(box.type) && isInSight(box))
  const forms = new Map()
  for (const box of usable) {
    const part = partOf(box)
    if (part) {
      const key = box.form ?? document
      forms.set(key, [...(forms.get(key) ?? []), { box, part }])
    }
  }
  // Only an email box is a newsletter or a sign-in, unless it is all there is
  // or the one that was clicked.
  let active = document.activeElement
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement
  }
  const all = [...forms.values()]
  const clicked = all.find((form) => form.some(({ box }) => box === active))
  const real = all.filter((form) => form.some(({ part }) => part !== "email"))
  const chosen = [...new Set([...(clicked ? [clicked] : []), ...real])]
  const matched = (chosen.length ? chosen : all.slice(0, 1)).flat()

  const set = (box, value) => {
    const type = { SELECT: HTMLSelectElement, TEXTAREA: HTMLTextAreaElement }[box.tagName]
      ?? HTMLInputElement
    Object.getOwnPropertyDescriptor(type.prototype, "value").set.call(box, value)
    for (const name of ["input", "change"]) {
      box.dispatchEvent(new Event(name, { bubbles: true }))
    }
    box.dispatchEvent(new FocusEvent("blur"))
    box.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
  }
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()
  const hasSecondLine = matched.some(({ part }) => part === "street2")
  const filled = new Set()

  for (const { box, part } of matched) {
    if (box.tagName === "SELECT") {
      const wanted = part === "country" ? values.countries : [values[part]]
      const option = wanted.filter(Boolean).flatMap((text) => [...box.options]
        .filter((each) => same(each.value, text) || same(each.text, text)))[0]
      if (option) {
        if (box.value !== option.value) {
          set(box, option.value)
        }
        filled.add(part)
      }
      continue
    }
    let value = values[part] ?? ""
    if (part === "street" && !hasSecondLine && values.street2) {
      value += (box.tagName === "TEXTAREA" ? "\\n" : ", ") + values.street2
    }
    if (!value) {
      continue
    }
    if (!KNOWN.includes(part)) {
      cover(box)
      if (getComputedStyle(box).webkitTextSecurity !== "disc") {
        continue
      }
    }
    if (box.value !== value) {
      set(box, value)
    }
    filled.add(part)
  }

  const isNeeded = (box) => box.required || box.ariaRequired === "true"
  const left = usable.filter((box) => isNeeded(box) && !box.value).map(labelOf)
  return JSON.stringify({
    filled: [...filled].map((part) => WORDS[part] ?? part),
    left: [...new Set(left)].filter(Boolean).slice(0, 12),
  })
})(%(site)s, %(values)s)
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


def frames_of(tab):
    """The DevTools of the page, and of each frame in it that another site
    serves: those are targets of their own. Close all but the first."""
    found, left = [tab], devtools.targets("iframe")
    inside = frame_ids(tab)
    is_new = True
    while is_new:
        is_new = False
        for target in [each for each in left if each.get("parentId") in inside]:
            left.remove(target)
            with contextlib.suppress(OSError):
                frame = devtools.Session(target["webSocketDebuggerUrl"])
                found.append(frame)
                inside |= {target["id"], *frame_ids(frame)}
                is_new = True
    return found


def frame_ids(tab):
    ids = set()

    def walk(tree):
        ids.add(tree["frame"]["id"])
        for child in tree.get("childFrames", []):
            walk(child)

    walk(tab.call("Page.getFrameTree")["frameTree"])
    return ids


@contextlib.contextmanager
def all_frames(tab):
    frames = frames_of(tab)
    try:
        yield frames
    finally:
        for frame in frames[1:]:
            frame.close()


def focused_box(tab, login=None):
    """The box with the keyboard, as {"url", "field", "covered"}, or None.

    With a login, {"site", "kind"}, the box is covered if that may go there.
    """
    script = FOCUSED % {"cover": COVER, "login": json.dumps(login)}
    return json.loads(tab.evaluate(script) or "null")


def card_box(tab, part, month, year):
    """Gets the box with the keyboard ready for a part of a card, or None.

    Looks in every frame of the page: shops leave the card to a payment
    company's.
    """
    script = CARD_BOX % {
        "cover": COVER,
        "part": json.dumps(part),
        "month": json.dumps(month),
        "year": json.dumps(year),
    }
    found = None
    with all_frames(tab) as frames:
        for frame in frames:
            with contextlib.suppress(OSError, ValueError):
                for context in [None, *frame.inner_frames()]:
                    answer = json.loads(frame.evaluate(script, context) or "null")
                    if answer and answer["field"] in ("text", "list"):
                        return answer
                    found = found or answer
    return found


def fill_form(tab, site, values):
    """Fills the form on the page, or answers None if it is not of this site.

    The country goes first: many forms then ask for other things.
    """
    def fill(some):
        return json.loads(tab.evaluate(FILL % {
            "cover": COVER,
            "site": json.dumps(site),
            "values": json.dumps(some),
        }) or "null")

    if not fill({"country": values["country"], "countries": values["countries"]}):
        return None
    time.sleep(FORM_SECONDS)
    fill(values)
    # Again: a form may have drawn itself anew meanwhile.
    time.sleep(FORM_SECONDS)
    return fill(values)


def says(tab, text):
    """Whether the page has the text on it, also in a frame."""
    script = SAYS % {"text": json.dumps(text)}
    return any(
        tab.evaluate(script, context) for context in [None, *tab.inner_frames()]
    )


def hide_in(frame, url, texts_by_site):
    """Hides them in one page or frame. Answers {"showing", "bar"}."""
    site = host_of(url)
    script = HIDE % {
        "cover": COVER,
        "site": json.dumps(site),
        "texts": json.dumps(texts_by_site.get(site, [])),
    }
    answer = json.loads(frame.evaluate(script))
    for context in frame.inner_frames():
        with contextlib.suppress(OSError, ValueError, TypeError):
            inner = json.loads(frame.evaluate(script, context))
            answer["showing"] += inner["showing"]
    return answer


def cannot_hide(site):
    return PageError(
        f"There is no picture: {site} is not answering, so the login "
        "entered there could not be hidden in it. Wait and look again, or "
        "open the address again."
    )


def hide_on(tab, texts_by_site):
    """Hides them on one page and in its frames. Answers how much showed."""
    url = tab.url()
    try:
        showing = hide_in(tab, url, texts_by_site)["showing"]
    except (OSError, ValueError, TypeError):
        if texts_by_site.get(host_of(url)):
            raise cannot_hide(host_of(url)) from None
        return 0
    with contextlib.suppress(OSError), all_frames(tab) as frames:
        for frame in frames[1:]:
            with contextlib.suppress(OSError, ValueError, TypeError):
                inner_url = frame.evaluate("location.href")
                showing += hide_in(frame, inner_url, texts_by_site)["showing"]
    return showing


def hide_logins(texts_by_site):
    """Hides them on every page, for a picture of the whole desktop.

    Answers how much was still showing, and the parts of the screen, as
    [x, y, width, height], that need painting over.
    """
    try:
        pages = devtools.targets("page", "iframe")
    except OSError:
        return 0, []

    def hide(page):
        url = page.get("url", "")
        try:
            with devtools.session(page["webSocketDebuggerUrl"]) as frame:
                return hide_in(frame, url, texts_by_site)
        except (OSError, ValueError, TypeError):
            if (
                not texts_by_site.get(host_of(url))
                or page["type"] == "iframe"
                or not may_be_in_front(page)
            ):
                return {"showing": 0, "bar": None}
            raise cannot_hide(host_of(url)) from None

    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        answers = list(pool.map(hide, pages))
    return (
        sum(each["showing"] for each in answers),
        [each["bar"] for each in answers if each["bar"]],
    )
