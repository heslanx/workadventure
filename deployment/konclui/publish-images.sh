#!/usr/bin/env bash
set -euo pipefail

# Build and push linux/amd64 Konclui native engine images (play, back, map-storage) to GHCR.
# Usage: ./deployment/konclui/publish-images.sh [registry-namespace] [tag]

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
NAMESPACE="${1:-ghcr.io/heslanx}"
SHA="${2:-konclui-$(git -C "$ROOT" rev-parse --short=9 HEAD)}"
PLATFORM="${PLATFORM:-linux/amd64}"

SENTRY_FLAGS=(
  --secret id=SENTRY_RELEASE,src=/dev/null
  --secret id=SENTRY_URL,src=/dev/null
  --secret id=SENTRY_AUTH_TOKEN,src=/dev/null
  --secret id=SENTRY_ORG,src=/dev/null
  --secret id=SENTRY_PROJECT,src=/dev/null
  --secret id=SENTRY_ENVIRONMENT,src=/dev/null
)

cd "$ROOT"

echo "Building play base (${PLATFORM})..."
docker buildx build --platform "$PLATFORM" --load -f play/Dockerfile "${SENTRY_FLAGS[@]}" -t "workadventure-play:base-${SHA}" .

echo "Overlaying Konclui resources into ${NAMESPACE}/workadventure-play:${SHA}..."
docker buildx build --platform "$PLATFORM" --load -f deployment/konclui/Dockerfile.play --build-arg "BASE_PLAY_IMAGE=workadventure-play:base-${SHA}" -t "${NAMESPACE}/workadventure-play:${SHA}" .

echo "Building ${NAMESPACE}/workadventure-back:${SHA} (${PLATFORM})..."
docker buildx build --platform "$PLATFORM" --load -f back/Dockerfile -t "${NAMESPACE}/workadventure-back:${SHA}" .

echo "Building ${NAMESPACE}/workadventure-map-storage:${SHA} (${PLATFORM})..."
docker buildx build --platform "$PLATFORM" --load -f map-storage/Dockerfile -t "${NAMESPACE}/workadventure-map-storage:${SHA}" .

for service in play back map-storage; do
  echo "Pushing ${NAMESPACE}/workadventure-${service}:${SHA}..."
  docker push "${NAMESPACE}/workadventure-${service}:${SHA}"
done

docker image rm "workadventure-play:base-${SHA}" >/dev/null 2>&1 || true
