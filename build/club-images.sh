#!/bin/bash
# Photos for the Starter Club pages (c1, c2, c3, c4).
# Downloads the Dec 11, 2026 Higgsfield renders, keeps the full-size PNGs with the other
# Higgsfield outputs, and writes web-size JPEGs (1200px and 640px) into src/images/ and images/.
# Run from anywhere:  bash build/club-images.sh      (macOS: uses curl and sips, nothing to install)
set -euo pipefail
cd "$(dirname "$0")/.."

BASE="https://d8j0ntlcm91z4.cloudfront.net/user_39x3qW98AI1ub9n4THJ3pPWQa6z"
RAW="../higgsfield-batch/outputs/kk-club-bridge-2026-12-11"
command -v sips >/dev/null || { echo "sips not found. Run this on the Mac."; exit 1; }
mkdir -p "$RAW" src/images images

get() {
  local name="$1" file="$2"
  [ -s "$RAW/$name.png" ] || curl -fsSL --retry 2 -o "$RAW/$name.png" "$BASE/$file.png"
  sips -s format jpeg -s formatOptions 82 -Z 1200 "$RAW/$name.png" --out "src/images/club-$name.jpg" >/dev/null
  sips -s format jpeg -s formatOptions 80 -Z 640  "$RAW/$name.png" --out "src/images/club-$name-640.jpg" >/dev/null
  cp "src/images/club-$name.jpg" "src/images/club-$name-640.jpg" images/
  echo "ok  $name"
}

get unbox      hf_20261211_161839_cdd76ef9-a1c1-40cf-8959-3fa07e69f5aa
get jar-loaf   hf_20261211_155639_9c38d9cf-68d8-4831-8156-bb71a2c6e485
get dead-jar   hf_20261211_155637_cb12d4f6-3fd6-4ef2-9a6f-dfa1dd3d226a
get discard    hf_20261211_155646_aeb9cea6-5dd3-4d93-9fa5-60e34174e3a1
get flat-loaf  hf_20261211_155635_6d29b04d-f036-4240-8595-7b2dda228fbd
get alive      hf_20261211_155647_c0efae52-dded-45ea-9511-a0644ae24ccb
get bubbles    hf_20261211_155638_def6e534-284e-459e-b840-c6a3a1e944db
get feed       hf_20261211_155633_8dc3ac99-62cd-4a31-b901-aed4f2ed0744
get dough      hf_20261211_155715_cfb07910-762d-4fd3-9555-9bfeb6c8fba3
get crumb      hf_20261211_155637_8f5c8e43-7cab-4b0a-8110-3960c8a36b42
get doorstep   hf_20261211_162648_53deadfe-95d5-49b6-a00d-2254dba7781a
get table      hf_20261211_155717_aa7464ae-2a59-4de3-b41e-a6b459eabfc4
get flour      hf_20261211_155717_59cfa33c-5c93-4a9a-93e6-252fac825507
get gifts      hf_20261211_155710_8f9fde0a-76a0-42e0-a181-a98d2a737acc
get chocolate  hf_20261211_155712_9d98aaaf-71d3-41df-a94a-2ffee01d9550
# c3 "what's in your bread" and c4 "myths" (added Dec 11)
get store-loaf  hf_20261211_171609_62a20aeb-6bd4-4634-b089-12a4fddfc317
get two-slices  hf_20261211_171609_bf2c0057-8eb6-4327-aa06-2f2c8e3c0495
get three-bowls hf_20261211_171610_260d4a6b-ffe6-44d0-818b-08811cb4cd4c
get toast       hf_20261211_171611_4f93f1fa-f73e-49ee-9744-056f1a47bdcc
get gear        hf_20261211_171608_700a6b4d-d54b-41bf-a6f2-52a4a1e4682b
get simple-kit  hf_20261211_171611_6780036e-d0c1-457b-970d-a76319785937
get tear-loaf   hf_20261211_171612_a16ec15e-6000-4544-8b05-074fef2195eb

# Every photo the three pages point at must now exist.
missing=0
for f in $(grep -oh '/images/club-[a-z0-9-]*\.jpg' c1/index.html c2/index.html c3/index.html c4/index.html | sort -u); do
  [ -s ".$f" ] || { echo "MISSING $f"; missing=1; }
done
[ "$missing" = 0 ] || { echo "Stopped: some photos are missing. Nothing was pushed."; exit 1; }
echo "All club photos are in place."
