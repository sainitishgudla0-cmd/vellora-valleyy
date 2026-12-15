import { describe, expect, it } from "vitest";
import { angleBin } from "../../src/components/home/particles";

describe("particle disc: angle bins", () => {
  it("an angle rounded past -pi by float32 storage still lands in the first bin (was bin -1: crash on swap)", () => {
    const theta = new Float32Array([-Math.PI])[0];
    expect(theta).toBeLessThan(-Math.PI);
    expect(angleBin(theta, 144)).toBe(0);
  });
  it("past +pi lands in the last bin, and the range maps evenly", () => {
    expect(angleBin(new Float32Array([Math.PI])[0], 144)).toBe(143);
    expect(angleBin(0, 144)).toBe(72);
    expect(angleBin(-Math.PI / 2, 4)).toBe(1);
  });
  it("never returns an index outside the bins, even for invalid input", () => {
    expect(angleBin(Number.NaN, 144)).toBe(0);
  });
});
