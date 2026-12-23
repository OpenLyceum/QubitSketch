/**
 * circuit-presets.test.ts
 *
 * Checks the final state each example circuit is named for.
 */
import { describe, expect, it } from "vitest";
import { CIRCUIT_PRESETS } from "../src/circuit-screen/model/CircuitPresets.js";
import { isApplicableCircuit } from "../src/circuit-screen/model/ColumnRules.js";
import { circuitToQasm, countOmittedOperations } from "../src/circuit-screen/model/QasmSerializer.js";
import { computeBlochVectors, simulate } from "../src/circuit-screen/model/QuantumSimulator.js";
import { probs } from "./helpers.js";

const SAME = Math.cos(Math.PI / 8) ** 2 / 2;
const DIFFERENT = Math.sin(Math.PI / 8) ** 2 / 2;

/** Nonzero basis-state probabilities by index. */
const EXPECTED: Record<string, Record<number, number>> = {
  bell: { 0: 0.5, 3: 0.5 },
  ghz: { 0: 0.5, 7: 0.5 },
  chsh: { 0: SAME, 1: DIFFERENT, 2: DIFFERENT, 3: SAME },
  // q0 and q1 are left uniformly random; q2 has P(1) = sin²(30°) = 1/4.
  teleport: { 0: 3 / 16, 1: 3 / 16, 2: 3 / 16, 3: 3 / 16, 4: 1 / 16, 5: 1 / 16, 6: 1 / 16, 7: 1 / 16 },
  superdense: { 3: 1 },
  eraser: { 0: 0.5, 3: 0.5 },
  symmetry: { 0: 0.25, 1: 0.25, 2: 0.25, 3: 0.25 },
  grover: { 3: 1 },
  qft: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i, 1 / 8])),
  adder: { 5: 1 },
};

function preset(id: string) {
  return CIRCUIT_PRESETS.find((p) => p.id === id)!;
}

describe("example circuits", () => {
  it("has an expected state for every preset", () => {
    expect(new Set(CIRCUIT_PRESETS.map((p) => p.id))).toEqual(new Set(Object.keys(EXPECTED)));
  });

  it.each(CIRCUIT_PRESETS.map((p) => p.id))("%s ends in the expected state", (id) => {
    const { build, qubitCount } = preset(id);
    const circuit = build();
    expect(isApplicableCircuit(circuit)).toBe(true);
    const actual = probs(simulate(circuit, qubitCount));
    for (const [i, p] of actual.entries()) {
      expect(p, `state ${i}`).toBeCloseTo(EXPECTED[id]![i] ?? 0, 10);
    }
  });

  it("CHSH shows a correlation of cos 45°, beyond that of unrelated bits", () => {
    const { build, qubitCount } = preset("chsh");
    const [p00, p01, p10, p11] = probs(simulate(build(), qubitCount));
    expect(p00! + p11! - p01! - p10!).toBeCloseTo(Math.SQRT1_2, 10);
  });

  it("teleportation leaves q2 in the state prepared on q0", () => {
    const { build, qubitCount } = preset("teleport");
    const received = computeBlochVectors(simulate(build(), qubitCount), qubitCount)[2]!;
    expect(received.x).toBeCloseTo(Math.sin(Math.PI / 3), 10);
    expect(received.y).toBeCloseTo(0, 10);
    expect(received.z).toBeCloseTo(Math.cos(Math.PI / 3), 10);
  });

  it("symmetry breaking entangles the pair", () => {
    const { build, qubitCount } = preset("symmetry");
    for (const vector of computeBlochVectors(simulate(build(), qubitCount), qubitCount)) {
      expect(vector.magnitude).toBeCloseTo(0, 10);
    }
  });

  it("every preset exports to OpenQASM without omissions", () => {
    for (const { build, qubitCount } of CIRCUIT_PRESETS) {
      expect(countOmittedOperations(circuitToQasm(build(), qubitCount))).toBe(0);
    }
  });
});
