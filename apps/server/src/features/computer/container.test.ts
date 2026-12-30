import { describe, expect, it } from "bun:test"

import { parseSizes } from "./container"

describe("parseSizes", () => {
  it("reads podman and docker units", () => {
    expect(parseSizes("100.8MB / 1.074GB")).toEqual([100_800_000, 1.074e9])
    expect(parseSizes("1.5MiB / 1GiB")).toEqual([1_572_864, 1_073_741_824])
    expect(parseSizes("0B / 0B")).toEqual([0, 0])
    expect(parseSizes("--")).toEqual([])
  })
})
