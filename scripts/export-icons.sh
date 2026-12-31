#!/bin/sh
# Optional: requires ImageMagick 7. These PNGs are committed for dependency-free builds.
set -eu
cd "$(dirname "$0")/.."
export_png() {
  magick "$1.png" -filter Lanczos -resize "${2}x${2}" -strip -define png:color-type=2 "$3.png"
}
export_png icon-1024 512 icon-512
export_png icon-1024 192 icon-192
export_png icon-1024-dark 192 icon-192-dark
export_png icon-1024 180 apple-touch-icon
export_png icon-1024 32 favicon
export_png icon-1024-dark 32 favicon-dark
# Keep the previous icon.svg URL usable for bookmarks and repository viewers.
{
  printf '%s' '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><image width="192" height="192" href="data:image/png;base64,'
  base64 < icon-192.png | tr -d '\n'
  printf '%s\n' '"/></svg>'
} > icon.svg
