#!/bin/sh
# Latest ball-by-ball files and player register from Cricsheet (updated there every day).
set -e
D=${1:-/home/claude/data}
mkdir -p "$D"
for z in tests odis t20s ipl bbl psl cpl sat mlc ntb ilt; do
  curl -fsSL --retry 3 -m 600 -o "$D/$z.zip.new" "https://cricsheet.org/downloads/${z}_json.zip"
  mv "$D/$z.zip.new" "$D/$z.zip"
done
curl -fsSL --retry 3 -m 300 -o "$D/people.csv.new" "https://cricsheet.org/register/people.csv" && mv "$D/people.csv.new" "$D/people.csv"
# batting hand and bowling style for new players; yesterday's copy is fine if this fails
curl -fsSL --retry 2 -m 120 -o "$D/meta.rda.new" "https://raw.githubusercontent.com/robjhyndman/cricketdata/master/data/player_meta.rda" && mv "$D/meta.rda.new" "$D/meta.rda" || true
