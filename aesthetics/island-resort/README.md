# Island Resort

**Fiction:** the holiday island from the end of the 2000s that you could fly round for no reason.

- `terrain.ts`: the height function, the twelve named places, paths and river. Everything
  that stands on the island asks `Ground.at()`.
- `build.ts`: land and sea shaders, plants, town, hotel, bridge, lighthouse, ruins, mills, plane.
- `Island.ts`: hours of the day, boats, airship, balloons, flight, camera.

Hold and point to fly, or WASD / arrows with Space or Shift for speed. Let go and it takes
itself on a tour. Sixty balloons (saved); popping the last one sets off fireworks and they
all come back. The round button switches midday and evening.

- The sea fades to the sky photograph sampled just above the horizon, not to a fog colour,
  so there is no seam. A new sky needs its `sun` position measured in the photograph.
- One shadow map covers the island and is redrawn only when the hour changes. The plane's
  own shadow is a soft disc.
- `window.isle.put(x, y, z, yaw)` in development jumps to a view.

An original island: no Nintendo names, layouts or models.
