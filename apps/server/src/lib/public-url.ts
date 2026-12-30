import { lookup } from "node:dns/promises"
import { BlockList, isIP } from "node:net"

const LOCAL_NAME_PATTERN =
  /(^|\.)(localhost|local|internal|lan|home|ts\.net)\.?$/i

function createPrivateRanges() {
  const ranges = new BlockList()
  for (const [network, prefix] of [
    ["0.0.0.0", 8],
    ["10.0.0.0", 8],
    ["100.64.0.0", 10],
    ["127.0.0.0", 8],
    ["169.254.0.0", 16],
    ["172.16.0.0", 12],
    ["192.168.0.0", 16],
    ["224.0.0.0", 3],
  ] as const) {
    ranges.addSubnet(network, prefix, "ipv4")
  }
  for (const [network, prefix] of [
    ["::", 127],
    ["fc00::", 7],
    ["fe80::", 10],
    ["ff00::", 8],
  ] as const) {
    ranges.addSubnet(network, prefix, "ipv6")
  }
  return ranges
}

const PRIVATE_RANGES = createPrivateRanges()
const MAPPED_IPV4_PREFIX = "::ffff:"

export function isPrivateAddress(address: string) {
  if (address.toLowerCase().startsWith(MAPPED_IPV4_PREFIX)) {
    return true
  }
  const family = isIP(address)
  return (
    family === 0 ||
    PRIVATE_RANGES.check(address, family === 6 ? "ipv6" : "ipv4")
  )
}

/**
 * WebFetch runs on the host, so a pea could otherwise use it to look at
 * services on this machine or the home network.
 */
export async function isPublicUrl(url: string) {
  try {
    const { hostname, protocol } = new URL(url)
    const host = hostname.replace(/^\[|\]$/g, "")
    if (!/^https?:$/.test(protocol) || LOCAL_NAME_PATTERN.test(host)) {
      return false
    }
    const addresses = isIP(host)
      ? [{ address: host }]
      : await lookup(host, { all: true })
    return (
      addresses.length > 0 &&
      addresses.every(({ address }) => !isPrivateAddress(address))
    )
  } catch {
    return false
  }
}
