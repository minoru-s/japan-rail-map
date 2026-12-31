#!/bin/sh
# Run manually only when a remote has not yet been created.
set -eu
cd "$(dirname "$0")/.."
owner="${1:?Pass your own GitHub username as the sole argument}"
test "$(gh api --hostname github.com user --jq .login)" = "$owner" || { echo "Different GitHub account. Stopping." >&2; exit 1; }
test -z "$(git remote)" || { echo "A remote already exists. Stopping." >&2; exit 1; }
git rev-parse --verify refs/heads/main >/dev/null
test -z "$(git status --porcelain)" || { echo "Please review local changes before creating a remote." >&2; exit 1; }
repo="$owner/japan-rail-map"
# Creating a new repository fails closed if the name is already taken.
GH_HOST=github.com gh repo create "$repo" --private
test "$(gh api --hostname github.com "repos/$repo" --jq .visibility)" = private || { echo "Private visibility could not be verified. No push." >&2; exit 1; }
git remote add origin "https://github.com/$repo.git"
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push -u origin refs/heads/main:refs/heads/main
test "$(gh api --hostname github.com "repos/$repo/commits/main" --jq .sha)" = "$(git rev-parse main)"
echo "Verified main on https://github.com/$repo"
