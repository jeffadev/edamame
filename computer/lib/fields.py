"""Types a saved login, card or address value into the box of a pea's page that
has the keyboard.

A value only goes into a page that is served over https from the site it
belongs to, a password only into a password box, and a code only into a box of
one line. Whatever the box, it shows dots from before the first key is
pressed. A card goes into the page of the site it was allowed for, also into a
payment company's frame in that page. A refusal never quotes the value.
"""
import pages
from tab import TabError


def where(tab, login=None):
    box = pages.focused_box(tab, login)
    if box is None:
        raise TabError("No page has the keyboard: click into the box on the page first")
    site = pages.host_of(box["url"])
    if not site:
        raise TabError("Logins are only filled in on https pages")
    return site, box["field"], box["covered"]


def type_value(tab, request):
    kind = request["kind"]
    site, field, covered = where(tab, {"site": request["site"], "kind": kind})
    if site != request["site"]:
        raise TabError(f"That login belongs to {request['site']}, and this is {site}")
    if field == "frame":
        raise TabError("The box is inside an embedded frame, which cannot be checked")
    if field == "none":
        raise TabError("No box has the keyboard: click into it first")
    if kind == "password" and field != "password":
        raise TabError("A password only goes into a password box: click into it first")
    if kind == "code" and field == "area":
        raise TabError("A code does not go into a box of several lines")
    if not covered:
        raise TabError("This box cannot be kept from showing what is typed in it")
    tab.type(request["text"])
    return {}


def written(part, month, year, box):
    """The expiry date, the way this box wants it."""
    if part == "month":
        return f"{month:02}"
    has_long_year = "yyyy" in box["hint"].lower() or "jjjj" in box["hint"].lower()
    if part == "year":
        is_long = box["length"] == 4 or has_long_year
        return str(year) if is_long else f"{year % 100:02}"
    if box["length"] == 4:
        return f"{month:02}{year % 100:02}"
    return f"{month:02}/{year if has_long_year else f'{year % 100:02}'}"


def type_card(tab, request):
    site, _, _ = where(tab)
    if site != request["site"]:
        raise TabError(f"The card is allowed for {request['site']}, and this is {site}")
    part, month, year = request["part"], request.get("month"), request.get("year")
    box = pages.card_box(tab, part, month, year)
    if box is None or box["field"] in ("none", "frame"):
        raise TabError("No box has the keyboard: click into it first")
    if box["field"] == "list":
        if not box["chosen"]:
            raise TabError("That is a list without this in it: pick month or year")
        return {}
    if not box["covered"]:
        raise TabError("This box cannot be kept from showing what is typed in it")
    is_date = part in ("expiry", "month", "year")
    tab.type(written(part, month, year, box) if is_date else request["text"])
    return {}


def fill(tab, request):
    site, _, _ = where(tab)
    if site != request["site"]:
        raise TabError(f"This is {site} now, not {request['site']}: look at the screen")
    found = pages.fill_form(tab, site, request["values"])
    if found is None:
        raise TabError("The form went away: look at the screen")
    return found


def says(tab, request):
    is_there = pages.host_of(tab.url()) == request["site"]
    return {"says": is_there and pages.says(tab, request["text"])}


def find(tab, request):
    site, field, _ = where(tab)
    return {"site": site, "field": "text" if field == "area" else field}


ACTIONS = {
    "where": find, "type": type_value, "card": type_card, "fill": fill, "says": says,
}


def handle(tab, request):
    if tab.dialog:
        raise TabError(
            "A small dialog is open on the page: press Enter to accept it or "
            "Escape to dismiss it"
        )
    return ACTIONS[request["do"]](tab, request)
