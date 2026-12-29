#!/usr/bin/env bash
# Builds StudioLab and publishes the static bundle to the gh-pages branch.
# Usage: ./scripts/deploy-pages.sh
# One-time repo setup: Settings → Pages → Source: Deploy from a branch → gh-pages / (root).
set -euo pipefail

cd "$(dirname "$0")/.."

npm run build
touch dist/.nojekyll

tmp="$(mktemp -d "${TMPDIR:-/tmp}/studiolab-gh-pages.XXXXXX")"
cleanup() {
  git worktree remove --force "$tmp" >/dev/null 2>&1 || rm -rf "$tmp"
}
trap cleanup EXIT

git fetch origin gh-pages >/dev/null 2>&1 || true
if git rev-parse --verify --quiet origin/gh-pages >/dev/null; then
  git worktree add --detach "$tmp" origin/gh-pages >/dev/null
else
  git worktree add -b gh-pages "$tmp" >/dev/null
fi

# Replace the worktree contents with the fresh production build (keep .git file).
find "$tmp" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -R dist/. "$tmp/"

cd "$tmp"
git add -A
if git diff --cached --quiet; then
  echo "No changes to deploy."
else
  git -c user.name="StudioLab Deploy" -c user.email="studiolab-deploy@users.noreply.github.com" \
    commit -m "Deploy StudioLab demo $(date -u +%Y-%m-%dT%H:%M:%SZ)" >/dev/null
  git push origin HEAD:gh-pages
  echo "Deployed to the gh-pages branch."
fi
