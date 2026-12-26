// The capture that the room mirrors. Its cameras are mirrored ones, and one broken pixel there makes the room black.

/** Captures the room as it is now, and says for each of the six sides how many pixels are broken, and how bright it is. */
export function roomMirror(page, night) {
  return page.evaluate(async (night) => {
    const world = window.officeWorld;
    const { reflections } = world.has;
    reflections.capture(night ? 1 : 0);
    const rows = [];
    for (let side = 0; side < 6; side++) {
      const { target } = reflections;
      const halves = await world.context.renderer.readRenderTargetPixelsAsync(target, 0, 0, target.width, target.height, 0, side);
      const stride = halves.length / target.height;
      const bad = [];
      let sum = 0;
      for (let y = 0; y < target.height; y++)
        for (let x = 0; x < target.width; x++) {
          const rgb = [0, 1, 2].map((c) => halves[y * stride + x * 4 + c]);
          // All bits of the exponent: infinite or not a number. The sign bit: light below zero.
          if (rgb.some((h) => ((h >> 10) & 31) === 31 || (h & 0x8000 && h & 0x7fff))) bad.push([x, y]);
          else sum += 2 ** (((rgb[1] >> 10) & 31) - 15) * (1 + (rgb[1] & 1023) / 1024);
        }
      const mean = sum / (target.width * target.height);
      rows.push({ side, bad: bad.length, first: bad[0], mean, broken: bad.length > 0 || !(mean > 0.001) });
    }
    return rows;
  }, night);
}
