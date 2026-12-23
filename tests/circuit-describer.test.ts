/**
 * circuit-describer.test.ts
 *
 * The text a screen reader gets for the circuit and its result.
 */
import { describe, expect, it } from "vitest";
import { QubitSketchModel } from "../src/circuit-screen/model/QubitSketchModel.js";
import { CircuitDescriber } from "../src/circuit-screen/view/CircuitDescriber.js";
import type { CircuitCell } from "../src/common/model/GateType.js";
import { ANTI, CTRL, grid, H, SWAP, TARGET_X } from "./helpers.js";

const describer = new CircuitDescriber();

function modelWith(cells: Record<string, CircuitCell>, qubitCount: number): QubitSketchModel {
  const model = new QubitSketchModel();
  model.loadCircuit(grid(cells), qubitCount);
  return model;
}

describe("CircuitDescriber", () => {
  it("names a slot by its position and content", () => {
    const circuit = grid({ "0,0": H, "1,0": { kind: "paramGate", axis: "X", theta: Math.PI / 8 }, "2,1": CTRL });
    expect(describer.slot(circuit, 0, 0)).toBe("Qubit 0, step 1: Hadamard gate");
    expect(describer.slot(circuit, 1, 0)).toBe("Qubit 1, step 1: Rx rotation of 22.5 degrees");
    expect(describer.slot(circuit, 2, 1)).toBe("Qubit 2, step 2: control");
    expect(describer.slot(circuit, 2, 2)).toBe("Qubit 2, step 3: empty");
  });

  it("describes the gates and the resulting states", () => {
    expect(describer.currentDetails(modelWith({ "0,0": H, "0,1": CTRL, "1,1": TARGET_X }, 2))).toBe(
      "The circuit has 2 qubits. Step 1: Hadamard gate on qubit 0. " +
        "Step 2: X gate on qubit 1 if qubit 0 is 1. Final state: |00⟩ 50%, |11⟩ 50%.",
    );
    expect(describer.currentDetails(modelWith({ "0,0": ANTI, "1,0": TARGET_X, "0,1": SWAP, "1,1": SWAP }, 2))).toBe(
      "The circuit has 2 qubits. Step 1: X gate on qubit 1 if qubit 0 is 0. " +
        "Step 2: swap of qubits 0 and 1. Final state: |01⟩ 100%.",
    );
  });

  it("uses the singular for one qubit and says when nothing is placed", () => {
    expect(describer.currentDetails(modelWith({}, 1))).toBe(
      "The circuit has 1 qubit. No gates are placed. Final state: |0⟩ 100%.",
    );
  });

  it("limits the summary of a large superposition and names the inspected step", () => {
    const model = modelWith({ "0,0": H, "1,0": H, "2,0": H, "3,0": H }, 4);
    expect(describer.state(model)).toMatch(/\|0111⟩ 6\.[23]%, 8 more\.$/);
    expect(describer.state(model, 16)).not.toContain("more");
    model.setInspectStep(0);
    expect(describer.state(model)).toBe("State after step 0 of 1: |0000⟩ 100%.");
  });

  it("names the gate and position of an edit", () => {
    const rx = (theta: number): CircuitCell => ({ kind: "paramGate", axis: "X", theta });
    const empty = grid({});
    expect(describer.edit(grid({ "1,3": H }), empty)).toBe("Placed Hadamard gate on qubit 1, step 4.");
    expect(describer.edit(empty, grid({ "1,3": H }))).toBe("Cleared qubit 1, step 4.");
    expect(describer.edit(grid({ "0,0": rx(Math.PI) }), grid({ "0,0": rx(1) }))).toBe(
      "Qubit 0, step 1 is now Rx rotation of 180 degrees.",
    );
    expect(describer.edit(grid({ "0,0": H, "1,0": H }), empty)).toBe("Circuit updated.");
  });

  it("gives the amplitudes and Bloch vectors as text", () => {
    const model = modelWith({ "0,0": H }, 1);
    expect(describer.amplitudes(model.stateVectorProperty.value)).toBe(
      "|0⟩ amplitude 0.71+0.00i, magnitude 0.71, phase 0°; |1⟩ amplitude 0.71+0.00i, magnitude 0.71, phase 0°",
    );
    expect(describer.blochVectors(model.blochVectorsProperty.value)).toBe(
      "Qubit 0: x 1.00, y 0.00, z 0.00, length 1.00",
    );
  });
});
