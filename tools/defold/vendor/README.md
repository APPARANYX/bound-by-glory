# Vendored for the game's native painter (braid_ext.cpp, canvas_ext.cpp)

- `canvas_ity.hpp`: canvas_ity by Andrew Kensler, ISC licence (in the file). Changed for BRAID where marked
  "BRAID" or "Braid patch": sRGB blending as browsers do, bilinear sampling from box-filtered halvings for
  pictures drawn (none for patterns and canvases, as Skia at imageSmoothingQuality 'low'), shared pattern
  pixels, the even-odd fill rule and CanvasPattern.setTransform.
- `stb_image.h`: stb_image v2.34 by Sean Barrett, public domain or MIT (in the file), unchanged; PNG only.
- `DejaVuSansMono-Bold.ttf`: DejaVu Sans Mono Bold (DejaVu fonts 2.37, Bitstream Vera and public domain
  changes; `DejaVu-LICENSE.txt`), unchanged. The HUD's one line: a bold monospace with the Lab's ♥ and ◉.
- `smaa/`: SMAA's area and search tables (Jimenez et al., MIT licence in `smaa/LICENSE.txt`), as three.js r180
  ships them, saved as RGBA PNGs. fx/smaa\_\*.fp are ported from three.js's SMAAShader (MIT).
