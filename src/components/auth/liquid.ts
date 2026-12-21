/**
 * Shapes for the "liquid" cream panel on the sign-in / sign-up card.
 *
 * Every shape has the same path commands (two cubic segments down the right
 * edge, two back up the left edge), so the browser can morph between them.
 * Coordinates are in a 100 x 100 viewBox stretched over the card.
 */
type Edge = readonly [number, number, number, number, number, number, number];
type Shape = { left: Edge; right: Edge };

const FLAT_LEFT: Edge = [0, 0, 0, 0, 0, 0, 0];
const FLAT_RIGHT: Edge = [100, 100, 100, 100, 100, 100, 100];

export function toPath({ left: L, right: R }: Shape): string {
  return (
    `M${R[0]} 0 C${R[1]} 20 ${R[2]} 40 ${R[3]} 55 C${R[4]} 70 ${R[5]} 88 ${R[6]} 100 ` +
    `L${L[6]} 100 C${L[5]} 88 ${L[4]} 70 ${L[3]} 55 C${L[2]} 40 ${L[1]} 20 ${L[0]} 0 Z`
  );
}

/** Mirror a shape across the card's vertical centre line. */
function mirror({ left, right }: Shape): Shape {
  const flip = (e: Edge) => e.map((x) => 100 - x) as unknown as Edge;
  return { left: flip(right), right: flip(left) };
}

/** Panel on the left, wavy edge facing the form on the right. */
const REST: Shape = { left: FLAT_LEFT, right: [50, 61, 43, 54, 65, 49, 55] };
/** The panel stretches and its edge whips as it starts to move. */
const STRETCH: Shape = { left: [0, 6, 20, 7, 0, 12, 0], right: [66, 84, 42, 74, 94, 58, 78] };
/** It peels off the left wall and pours onto the right one. */
const POUR: Shape = { left: [34, 52, 22, 44, 64, 30, 50], right: FLAT_RIGHT };

export const PANEL = {
  /** Path when the panel rests on the left (sign-in form shows on the right). */
  left: toPath(REST),
  /** Path when the panel rests on the right (sign-up form shows on the left). */
  right: toPath(mirror(REST)),
  /** Keyframes for moving left -> right. */
  toRight: [REST, STRETCH, POUR, mirror(REST)].map(toPath),
  /** Keyframes for moving right -> left. */
  toLeft: [mirror(REST), mirror(STRETCH), mirror(POUR), REST].map(toPath),
};

export const LIQUID_DURATION = 1.15;
