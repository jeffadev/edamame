const MARKS_PATTERN = /\p{M}/gu
const UNSAFE_PATTERN = /[^a-z0-9]+/g
const EDGE_DASHES_PATTERN = /^-+|-+$/g
const SLUG_MAX = 24

/** A Linux-safe handle that nobody in `taken` has: "Zoë!" becomes "zoe". */
export function uniqueSlug(
  name: string,
  taken: ReadonlySet<string>,
  fallback = "pea",
) {
  const base =
    name
      .normalize("NFKD")
      .replace(MARKS_PATTERN, "")
      .toLowerCase()
      .replace(UNSAFE_PATTERN, "-")
      .slice(0, SLUG_MAX)
      .replace(EDGE_DASHES_PATTERN, "") || fallback
  let slug = base
  for (let suffix = 2; taken.has(slug); suffix++) {
    slug = `${base}-${String(suffix)}`
  }
  return slug
}
