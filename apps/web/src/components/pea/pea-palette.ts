export interface PeaPalette {
  body: string
  shade: string
  shine: string
  blush: string
  ink: string
  leaf: string
  leafDark: string
  accent: string
}

const GREEN_LEAF = "hsl(105 48% 48%)"
const GREEN_LEAF_DARK = "hsl(112 45% 34%)"
/** A green leaf on a green pea disappears, so those get a lighter one. */
const LIME_LEAF = "hsl(78 62% 62%)"
const LIME_LEAF_DARK = "hsl(88 48% 44%)"

/** Every colour in the drawing, from the pea's hue. */
export function peaPalette(hue: number): PeaPalette {
  const isGreen = hue > 75 && hue < 165
  return {
    body: `hsl(${String(hue)} 58% 66%)`,
    shade: `hsl(${String(hue)} 48% 54%)`,
    shine: `hsl(${String(hue)} 80% 84%)`,
    blush: `hsl(${String(hue > 320 || hue < 30 ? 350 : 8)} 82% 66%)`,
    ink: `hsl(${String(hue)} 40% 15%)`,
    leaf: isGreen ? LIME_LEAF : GREEN_LEAF,
    leafDark: isGreen ? LIME_LEAF_DARK : GREEN_LEAF_DARK,
    accent: `hsl(${String((hue + 150) % 360)} 68% 68%)`,
  }
}
