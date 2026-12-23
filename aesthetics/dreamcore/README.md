# Dreamcore

**Fiction:** the soft kind. Places you nearly remember, always at the same pink hour.

Two pictures made for this page, taking after Mark's PhotoHop scenes and the pictures that
inspired those: *Dreamland*, an all-night fuel stop in a field of lupins under a gold cloud
tower, and a farmhouse at the end of a road above the clouds. Nearly everything answers.

- **Dreamland:** the machine throws out twelve treasures (drag them anywhere, they are kept;
  each does something; drop one on the machine to give it back), pumps blow bubbles, the shop
  is the radio, the phone box rings, the rainbow is a harp, the path leads to the house.
- **Farmhouse:** every window is a switch with its own note, knock at the door, shake the
  blossom, a train goes by about once a minute, press the cloud sea for a whale.
- **Both:** the star sign / the moon turns day to night (kept). Pressing the sky makes a cloud
  animal by day and a falling star by night.
- No goals, no score, no instructions: a wink of light is the only hint.
- Files: `index.tsx` (what can be pressed), `Treasures.tsx`, `sounds.ts`, `sky.ts` (shader).
- Each place is four sheets: `dm_<place>_{sky,back,front,land}`. `dm_<place>` is the still
  version, shown blurred while the sheets load. `sky.ts` is the one shader that stacks them.
- Cloud sheets tile sideways, so they can slide forever.
- Sources in `~/.cache/sb-models/dreamcore2/`: `scene_stop.py` / `scene_home.py` (Blender, land
  only, via `bl.sh`), `cloudkit.py` (cloud painter), `compose.py` (skies), `land.py` (halos),
  `put.sh` (into `raw/`). Also
  `trinkets.py`, `train.py`, `shapes.py` (cloud animals); a scene named `*_night` renders dark.
- History: Dream Sky was dull; the version with eyes was the wrong, creepy kind; plain re-shots
  of the PhotoHop scenes weren't enough. Pink skies, clouds, warm lights, nostalgia.
