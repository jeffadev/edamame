/** Drawn stand-ins for the real screenshots, one per moment. */

const FILMS = ["The Long Allotment", "Frost Warning", "Two Tins of Beans"]
const TIMES = ["17:10", "19:40", "21:55"]
const SEATS_PER_ROW = 14
const ROWS = ["C", "D", "E", "F", "G"]
const CINEMA = "Regal Pea"
const PICKED = ["F1", "F2"]

function text(
  x: number,
  y: number,
  size: number,
  words: string,
  fill = "#2b2b2b",
) {
  return `<text x="${String(x)}" y="${String(y)}" font-size="${String(size)}" fill="${fill}">${words}</text>`
}

function box(x: number, y: number, w: number, h: number, fill: string, r = 8) {
  return `<rect x="${String(x)}" y="${String(y)}" width="${String(w)}" height="${String(h)}" rx="${String(r)}" fill="${fill}"/>`
}

function desktop(address: string, site: string, page: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 1280 800" font-family="sans-serif">${box(0, 0, 1280, 800, "#35506b", 0)}${box(60, 40, 1160, 700, "#ffffff", 12)}${box(60, 40, 1160, 64, "#e4e6ea", 12)}${box(180, 54, 760, 36, "#ffffff", 18)}<g fill="#9aa0a8"><circle cx="90" cy="72" r="8"/><circle cx="116" cy="72" r="8"/><circle cx="142" cy="72" r="8"/></g>${text(204, 78, 17, address, "#555")}${text(110, 170, 34, site, "#8c2f39")}${page}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export function signInPicture() {
  const field = (y: number, label: string, value = "") =>
    text(480, y, 17, label, "#555") +
    box(480, y + 12, 320, 46, "#eceef1") +
    text(496, y + 42, 19, value)
  return desktop(
    "codeshed.example/login",
    "Codeshed",
    text(480, 260, 30, "Sign in to Codeshed") +
      field(315, "Username", "sam") +
      field(405, "Password") +
      box(480, 500, 320, 50, "#8c2f39") +
      text(610, 532, 19, "Sign in", "#fff"),
  )
}

export function filmsPicture() {
  const cards = FILMS.map((film, index) => {
    const x = 110 + index * 360
    return (
      box(x, 210, 330, 380, ["#33415c", "#5c677d", "#7d8597"][index] ?? "") +
      text(x, 630, 24, film) +
      text(x, 662, 18, "Tonight", "#777")
    )
  })
  return desktop("regalpea.example", CINEMA, cards.join(""))
}

export function timesPicture() {
  const times = TIMES.map((time, index) => {
    const x = 480 + index * 170
    const isPicked = index === 1
    return (
      box(x, 340, 150, 60, isPicked ? "#8c2f39" : "#eceef1") +
      text(x + 42, 379, 25, time, isPicked ? "#fff" : "#2b2b2b")
    )
  })
  const poster = box(110, 210, 330, 470, "#5c677d")
  const heading = text(480, 250, 36, "Frost Warning")
  const about = text(480, 295, 20, "Tonight, screen 2 · 1 h 48 min", "#777")
  return desktop(
    "regalpea.example/frost-warning",
    CINEMA,
    poster + heading + about + times.join(""),
  )
}

export function seatsPicture() {
  const seats = ROWS.flatMap((row, rowIndex) =>
    Array.from({ length: SEATS_PER_ROW }, (_, index) => {
      const isPicked = PICKED.includes(`${row}${String(index + 1)}`)
      const fill = isPicked ? "#8c2f39" : "#cfd4da"
      return box(170 + index * 50, 290 + rowIndex * 60, 38, 38, fill)
    }),
  )
  const letters = ROWS.map((row, index) =>
    text(120, 317 + index * 60, 22, row, "#777"),
  )
  const basket =
    box(910, 210, 270, 300, "#f4f5f7") +
    text(935, 255, 24, "Your seats") +
    text(935, 300, 20, "Row F, 1 and 2") +
    text(935, 332, 20, "Frost Warning, 19:40") +
    text(935, 385, 20, "Held for 10 minutes", "#8c2f39") +
    box(935, 425, 220, 54, "#8c2f39") +
    text(1022, 459, 21, "Pay", "#fff")
  return desktop(
    "regalpea.example/frost-warning/seats",
    CINEMA,
    box(170, 215, 688, 26, "#e4e6ea", 13) +
      seats.join("") +
      letters.join("") +
      basket,
  )
}
