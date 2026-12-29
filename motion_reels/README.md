# Motion-Reels

Kurze Erklärvideos im Motion-Graphics-Stil (fliegende Schrift, 3D-Objekte, Bewegungsunschärfe), komplett per Code.

`supermarkt/` – „POV: Nur kurz Milch.“, Stilprobe der ersten 8 Sekunden (ohne Stimme, ohne Musik).

    cd supermarkt && npm install
    node render.js still 0,1.5,3 /tmp/bilder     # einzelne Testbilder
    node render.js video 10 /tmp/frames          # alle Bilder (10 = Unschärfe-Stufen)
    python3 sfx.py /tmp/sfx.wav                  # Soundeffekte
    ffmpeg -framerate 30 -i /tmp/frames/%04d.jpg -i /tmp/sfx.wav -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -shortest video.mp4

Texte, Zeiten und Preise stehen in `timeline.json`, die Szenen in `scene.js`.
