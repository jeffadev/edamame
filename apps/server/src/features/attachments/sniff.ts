/** Image types that are safe to show inline and that the model can see. */
const SIGNATURES: { mime: string; offset: number; bytes: number[] }[] = [
  { mime: "image/png", offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47] },
  { mime: "image/jpeg", offset: 0, bytes: [0xff, 0xd8, 0xff] },
  { mime: "image/gif", offset: 0, bytes: [0x47, 0x49, 0x46, 0x38] },
  { mime: "image/webp", offset: 8, bytes: [0x57, 0x45, 0x42, 0x50] },
]

/** Trusts the bytes, never the claimed type: SVG or HTML is not an image. */
export function sniffImage(data: Uint8Array) {
  return (
    SIGNATURES.find(({ offset, bytes }) =>
      bytes.every((byte, index) => data[offset + index] === byte),
    )?.mime ?? null
  )
}
