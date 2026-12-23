# Dream Sky

**Fiction:** above the weather, at night, with the moon up.

One WebGL2 picture (`Sky.ts`, `glsl.ts`). Every element is a photograph (cloud deck, high
cloud, full moon, three amethysts) and one shader lights them all from the moon.

- Move the pointer: iridescence is left in the cloud. It is a small advected dye field, and
  the colour depends on cloud thickness, so it follows the billows.
- Drag the moon: light, halo and crystal shading follow it. Position is saved.
- Press a crystal: it rings, and a wave of colour crosses the sky.

Gotcha: a crystal's box ends exactly at its topmost point, so mip levels bleed a hairline
along the top edge. `gem()` fades the last 2.5% for that reason.
