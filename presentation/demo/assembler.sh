#!/bin/sh
# Assemble la démo 9:16 : carte d'ouverture, écrans filmés, carte de fin.
# Prérequis : npm run build:demo, Chrome système, ffmpeg.
set -e
ICI=$(cd "$(dirname "$0")" && pwd); T=/tmp/olimp-demo-montage
rm -rf $T && mkdir -p $T
[ -n "$SANS_FILMER" ] || python3 "$ICI/filmer.py" /tmp/olimp-demo
python3 - "$ICI" "$T" <<'PY'
import sys
from playwright.sync_api import sync_playwright
ici, t = sys.argv[1:]
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
    p = b.new_page(viewport={"width": 540, "height": 960}, device_scale_factor=2)
    for c in ("intro", "fin"):
        p.goto(f"file://{ici}/cartes.html#{c}"); p.reload(); p.wait_for_timeout(400)
        p.screenshot(path=f"{t}/{c}.png")
    b.close()
PY
N=$(ls /tmp/olimp-demo/*.jpg | wc -l); FIN=$(python3 -c "print(round($N/30-0.4,2))")
E="-c:v libx264 -crf 18 -preset veryfast -pix_fmt yuv420p -r 30"
ffmpeg -y -loglevel error -framerate 30 -i $T/intro.png -vf "format=yuv420p,loop=-1:1,trim=duration=2.6,fade=in:st=0:d=0.3,fade=out:st=2.25:d=0.35:color=0xefebe3" $E $T/a.tmp.mp4 && mv $T/a.tmp.mp4 $T/a.mp4
ffmpeg -y -loglevel error -framerate 30 -i /tmp/olimp-demo/%05d.jpg -vf "fade=in:st=0:d=0.3:color=0xefebe3,fade=out:st=$FIN:d=0.4:color=0xefebe3" $E $T/b.tmp.mp4 && mv $T/b.tmp.mp4 $T/b.mp4
ffmpeg -y -loglevel error -framerate 30 -i $T/fin.png -vf "format=yuv420p,loop=-1:1,trim=duration=3.6,fade=in:st=0:d=0.35:color=0xefebe3" $E $T/c.tmp.mp4 && mv $T/c.tmp.mp4 $T/c.mp4
# Ouverture et conclusion KOZUKA (rendues par docs/video/cartes-demos du dépôt kozuka).
printf "file '%s'\n" "$ICI/carte-toiture.mp4" $T/b.mp4 $T/c.mp4 "$ICI/carte-fin.mp4" > $T/liste.txt
ffmpeg -y -loglevel error -f concat -safe 0 -i $T/liste.txt -c copy -movflags +faststart $T/demo.tmp.mp4
mv $T/demo.tmp.mp4 "$ICI/olimp-atelier-demo.mp4"
echo "Vidéo : $ICI/olimp-atelier-demo.mp4"
