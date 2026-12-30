import type { Find } from "@edamame/shared/thread"

const SHOP = "https://turnip-outfitters.example"

/** A pair of trousers, drawn: how wide they are and in which colour. */
function trousers(colour: string, backdrop: string, width: number) {
  const left = 200 - width
  const right = 200 + width
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><path fill="${backdrop}" d="M0 0h400v500H0z"/><path fill="${colour}" d="M140 70h120l${String(right - 260)} 370h-${String(width - 14)}L200 200l-14 240h-${String(width - 14)}z"/><path fill="#0003" d="M140 70h120l3 22H137z"/><path stroke="#0004" stroke-width="3" fill="none" d="M200 92v108M155 96l${String(left - 130)} 330M245 96l${String(right - 270)} 330"/></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export const TROUSER_FINDS: Find[] = [
  {
    title: "Brushed wide trousers",
    url: `${SHOP}/brushed-wide`,
    price: "£24.90",
    note: "Elastic waist. Dark grey, S to XL left",
    imageUrl: trousers("#4a4f55", "#e9e6e1", 105),
  },
  {
    title: "Straight work trousers",
    url: `${SHOP}/work-straight`,
    price: "£35",
    note: "Stiff and hard to kill",
    imageUrl: trousers("#a98558", "#dfe4e2", 80),
  },
  {
    title: "Pleated trousers, the ones with the very deep pockets",
    url: `${SHOP}/pleated`,
    price: "£42.50",
    note: null,
    imageUrl: trousers("#2f3a4f", "#ece4da", 95),
  },
  {
    title: "Fleece joggers",
    url: `${SHOP}/fleece-joggers`,
    price: "£17.90",
    note: "Half price until tomorrow",
    imageUrl: null,
  },
  {
    title: "Corduroy, extra wide",
    url: `${SHOP}/cord-wide`,
    price: "£39",
    note: "Only M left in green",
    imageUrl: trousers("#5d6b3c", "#e6e2ea", 118),
  },
]
