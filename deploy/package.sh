#!/usr/bin/env bash
# Makes the files of a release in dist/, for people who do not want to build
# edamame themselves:
#
#   edamame.tar.gz   the server, the built web app and the scripts. The same for
#                    every platform.
#   install.sh       installs that, or updates to it
#   SHA256SUMS       what install.sh checks the archive against
#
#   bash deploy/package.sh [version]   the version defaults to what git says
#
# The dependencies are not in the archive: install.sh gets them from npm, held to
# bun.lock. The Claude Agent SDK's license does not let us pass it on.
#
# .github/workflows/release.yml runs this for every tag that starts with v.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
version="${1:-$(git describe --tags --always --dirty)}"
staging="$(mktemp -d)"
trap 'rm -rf -- "${staging:?}"' EXIT
app="$staging/edamame"

bun install --frozen-lockfile
bun run --cwd apps/web build

mkdir -p "$app/apps/web" "$app/docs"
# bun.lock names every workspace, so apps/web's package.json has to be there.
cp package.json bun.lock LICENSE "$app/"
cp docs/INSTALL.md "$app/docs/"
cp apps/web/package.json "$app/apps/web/"
cp -R apps/web/dist "$app/apps/web/"
rsync -a --exclude node_modules --exclude '*.test.ts' --exclude '/server/src/test' \
  --exclude '/server/scripts' --exclude '.env*' --exclude '*.db*' \
  apps/server "$app/apps/"
rsync -a --exclude node_modules packages computer deploy "$app/"
echo "$version" >"$app/VERSION"

# The Bun this was built with, which install.sh fetches: platform, address, hash.
bun -e '
  const packages = {
    "linux-arm64": "bun-linux-aarch64",
    "linux-x64": "bun-linux-x64-baseline",
    "darwin-arm64": "bun-darwin-aarch64",
  }
  for (const [platform, name] of Object.entries(packages)) {
    const url = `https://registry.npmjs.org/@oven/${name}/${Bun.version}`
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${url}: ${response.status}`)
    const { dist } = await response.json()
    const hash = Buffer.from(dist.integrity.replace("sha512-", ""), "base64")
    console.log(platform, Bun.version, dist.tarball, hash.toString("hex"))
  }
' >"$app/BUN"

rm -rf dist
mkdir dist
tar -C "$staging" -czf dist/edamame.tar.gz edamame
cp deploy/install.sh dist/
cd dist
if command -v sha256sum >/dev/null; then
  sha256sum edamame.tar.gz >SHA256SUMS
else
  shasum -a 256 edamame.tar.gz >SHA256SUMS
fi
echo "Release $version is in dist/:"
ls -lh
