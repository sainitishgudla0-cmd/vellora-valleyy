type Point = [number, number];

/** SVG path through the points with horizontal tangents (each segment's control points sit at its horizontal middle). */
export function smoothPath(pts: Point[]): string {
  return pts.reduce((acc, [px, py], i) => {
    if (i === 0) return `M${px},${py}`;
    const [qx, qy] = pts[i - 1];
    const cx = (qx + px) / 2;
    return `${acc} C${cx},${qy} ${cx},${py} ${px},${py}`;
  }, "");
}

/** Height of `smoothPath` at a fractional point index, so a marker can sit exactly on the line between two points. */
export function curveY(pts: Point[], at: number): number {
  if (!pts.length) return 0;
  const i = Math.min(pts.length - 1, Math.max(0, Math.floor(at)));
  const u = at - i;
  if (u <= 0 || i === pts.length - 1) return pts[i][1];
  // x(t) = 1.5t - 1.5t^2 + t^3 for a unit segment: solve for t by bisection
  let lo = 0;
  let hi = 1;
  for (let n = 0; n < 20; n++) {
    const t = (lo + hi) / 2;
    if (1.5 * t - 1.5 * t * t + t * t * t < u) lo = t;
    else hi = t;
  }
  return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * (3 * lo * lo - 2 * lo * lo * lo);
}
