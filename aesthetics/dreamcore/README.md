# Dreamcore

**Fiction:** the soft kind. Places you nearly remember, always at the same pink hour.

Two pictures made for this page, taking after Mark's PhotoHop scenes and the pictures that
inspired those: *Dreamland*, an all-night fuel stop in a field of lupins under a gold cloud
tower, and a farmhouse at the end of a road above the clouds. Follow the path to go from one
to the other. The clouds drift and boil, flowers lean near the pointer, the stove is lit, and
pressing the sky gives a falling star.

- Each place is four sheets: `dm_<place>_{sky,back,front,land}`. `dm_<place>` is the still
  version, shown blurred while the sheets load. `sky.ts` is the one shader that stacks them.
- Cloud sheets tile sideways, so they can slide forever.
- Sources in `~/.cache/sb-models/dreamcore2/`: `scene_stop.py` / `scene_home.py` (Blender, land
  only, via `bl.sh`), `cloudkit.py` (cloud painter), `compose.py` (skies), `land.py` (halos),
  `put.sh` (into `raw/`).
- History: Dream Sky was dull; the version with eyes was the wrong, creepy kind; plain re-shots
  of the PhotoHop scenes weren't enough. Pink skies, clouds, warm lights, nostalgia.
