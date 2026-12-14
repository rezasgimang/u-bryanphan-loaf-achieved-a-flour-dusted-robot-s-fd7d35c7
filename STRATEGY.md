# Strategy — Loaf Achieved!

## The moment
The brief is a tiny robot that has clearly lost a fight with a bag of
flour and is proud of it anyway. So the picture is one frozen moment,
not a posed still life: the robot has JUST lifted its first sourdough
overhead in triumph and the loaf is already sliding — one end
drooping, crumbs falling, a puff of flour bursting off it mid-air,
steam still rising off the warm crust. One glowing amber eye squints
with pride, the other is wide, looking up at the loaf. The joke lands
in one glance: proud hero + doomed loaf.

## Composition
- Hero close-up, 3/4 view. Robot + loaf fill the frame; the loaf is
  the top third, the robot's face is the centre. Clean silhouettes,
  nothing else competing.
- The tilt and the sagging right end of the loaf are the vertical
  motion cues; the flour burst and falling crumbs are the action
  mid-flight; the steam is the freshness cue.
- Flour white is the bright accent against a dark, warm background:
  dusted apron, face, antenna, forearms, and the loaf's pale crown.
- Teal robot enamel is the one cool accent against warm browns,
  cream and golden crust; the single glowing amber eye is the colour
  focal point.
- Warm golden oven light from the right, dark blurred kitchen behind
  it (wooden shelf, orange bokeh). Moody-warm, not flat daylight.

## Craft (drawn entirely with code)
- No image assets, no network: `main.ts` rasterises shapes itself —
  scanline-filled polygons and bezier blobs, thick stroked paths,
  vertical gradients — at 2x supersampling, then downsamples for soft
  anti-aliased edges.
- Flour dust, motes and crumbs are seeded random marks, so every run
  draws the identical picture (deterministic RNG).
- The PNG is encoded by hand (IHDR/IDAT/IEND with CRC32 and zlib
  deflate): 1024x1024, well under the 1 MiB gate, written to
  `/output/entry.png` (or `$MAKEFUN_OUTPUT_DIR`).
- Four candidates were generated and picked by eye against the
  checklist (motion? flour puff? steam/gloss? hero close-up? moody
  warm light? readable at small size?). The winner: hands meeting the
  loaf's underside, antenna clear of the loaf, patchy flour crown.
