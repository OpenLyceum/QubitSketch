/**
 * qubit-sketch-model.test.ts
 *
 * Behavior tests for QubitSketchModel: tool placement rules (including the
 * column-shape guards that refuse placements the simulator would silently
 * ignore), undo/redo history, and hidden-row handling.
 */
import { describe, expect, it } from "vitest";
import { QubitSketchModel } from "../src/circuit-screen/model/QubitSketchModel.js";
import type { CircuitCell, SelectedTool } from "../src/common/model/GateType.js";

/** Places with the given tool at (qubit, step). */
function place(model: QubitSketchModel, tool: SelectedTool, qubit: number, step: number): void {
  model.selectedToolProperty.value = tool;
  model.placeCell(qubit, step);
}

function cellAt(model: QubitSketchModel, qubit: number, step: number): CircuitCell {
  return model.circuitProperty.value[qubit]![step]!;
}

describe("placement", () => {
  it("places gates, controls, swaps, and rotations; same tool toggles a cell off", () => {
    const model = new QubitSketchModel();
    place(model, "H", 0, 0);
    expect(cellAt(model, 0, 0)).toEqual({ kind: "gate", gate: "H" });
    place(model, "H", 0, 0);
    expect(cellAt(model, 0, 0).kind).toBe("empty");

    place(model, "control", 1, 0);
    expect(cellAt(model, 1, 0).kind).toBe("control");
    place(model, "Rx", 0, 0);
    expect(cellAt(model, 0, 0)).toEqual({ kind: "paramGate", axis: "X", theta: Math.PI / 2 });
  });

  it("tags a gate placed in a controlled column as controlledTarget", () => {
    const model = new QubitSketchModel();
    place(model, "control", 0, 0);
    place(model, "X", 1, 0);
    expect(cellAt(model, 1, 0)).toEqual({ kind: "controlledTarget", gate: "X" });
  });

  it("refuses a second gate in a controlled column (the simulator would ignore it)", () => {
    const model = new QubitSketchModel();
    place(model, "control", 0, 0);
    place(model, "X", 1, 0);
    place(model, "H", 2, 0);
    expect(cellAt(model, 2, 0).kind).toBe("empty");
    // Replacing the existing target in place is still allowed.
    place(model, "H", 1, 0);
    expect(cellAt(model, 1, 0)).toEqual({ kind: "controlledTarget", gate: "H" });
  });

  it("refuses a control in a column that already has two gates", () => {
    const model = new QubitSketchModel();
    place(model, "H", 0, 0);
    place(model, "X", 1, 0);
    place(model, "control", 2, 0);
    expect(cellAt(model, 2, 0).kind).toBe("empty");
    // With a single gate, adding a control is fine (that gate becomes the target).
    const model2 = new QubitSketchModel();
    place(model2, "H", 0, 0);
    place(model2, "control", 1, 0);
    expect(cellAt(model2, 1, 0).kind).toBe("control");
  });

  it("keeps swap columns exclusive: no gates or controls alongside a swap", () => {
    const model = new QubitSketchModel();
    place(model, "swap", 0, 0);
    place(model, "H", 1, 0);
    expect(cellAt(model, 1, 0).kind).toBe("empty");
    place(model, "control", 1, 0);
    expect(cellAt(model, 1, 0).kind).toBe("empty");
    place(model, "swap", 1, 0);
    expect(cellAt(model, 1, 0).kind).toBe("swap");
    // Third endpoint refused (at most one pair per column).
    place(model, "swap", 2, 0);
    expect(cellAt(model, 2, 0).kind).toBe("empty");
    // And no swap may join a column that already holds a gate.
    place(model, "H", 0, 1);
    place(model, "swap", 1, 1);
    expect(cellAt(model, 1, 1).kind).toBe("empty");
  });

  it("ignores controls on hidden rows when tagging new gates", () => {
    const model = new QubitSketchModel();
    model.setQubitCount(5);
    place(model, "control", 4, 0);
    model.setQubitCount(3); // row 4 (and its control) is now hidden
    place(model, "X", 0, 0);
    // The simulator ignores hidden rows, so the placed gate must be a plain gate.
    expect(cellAt(model, 0, 0)).toEqual({ kind: "gate", gate: "X" });
  });
});

describe("undo/redo history", () => {
  it("records placements and restores them in order", () => {
    const model = new QubitSketchModel();
    place(model, "H", 0, 0);
    place(model, "X", 1, 1);
    expect(model.canUndoProperty.value).toBe(true);

    model.undo();
    expect(cellAt(model, 1, 1).kind).toBe("empty");
    expect(cellAt(model, 0, 0).kind).toBe("gate");
    model.undo();
    expect(cellAt(model, 0, 0).kind).toBe("empty");
    expect(model.canUndoProperty.value).toBe(false);

    model.redo();
    model.redo();
    expect(cellAt(model, 1, 1)).toEqual({ kind: "gate", gate: "X" });
    expect(model.canRedoProperty.value).toBe(false);
  });

  it("does not record history for a click that changes nothing", () => {
    const model = new QubitSketchModel();
    place(model, "eraser", 0, 0); // erasing an empty cell is a no-op
    expect(model.canUndoProperty.value).toBe(false);
  });

  it("coalesces a theta drag on one cell into a single undo step", () => {
    const model = new QubitSketchModel();
    place(model, "Rx", 0, 0);
    model.setCellTheta(0, 0, 1.0);
    model.setCellTheta(0, 0, 1.1);
    model.setCellTheta(0, 0, 1.2);
    model.undo(); // one undo restores the freshly placed default angle
    expect(cellAt(model, 0, 0)).toEqual({ kind: "paramGate", axis: "X", theta: Math.PI / 2 });
  });

  it("does not record history for a theta write with an unchanged value", () => {
    const model = new QubitSketchModel();
    place(model, "Rx", 0, 0);
    model.undo();
    expect(model.canUndoProperty.value).toBe(false);
    place(model, "Rx", 0, 0);
    model.setCellTheta(0, 0, Math.PI / 2); // same angle — must not push an entry
    model.undo();
    expect(cellAt(model, 0, 0).kind).toBe("empty");
  });
});

describe("editing during inspection", () => {
  it("shows the live state after an angle edit", () => {
    const model = new QubitSketchModel();
    place(model, "Rx", 0, 0);
    model.setInspectStep(0);
    model.setCellTheta(0, 0, Math.PI);
    expect(model.inspectStepProperty.value).toBeNull();
    expect(model.probabilitiesProperty.value[1]).toBeCloseTo(1);
  });

  it("shows restored states after undo and redo", () => {
    const model = new QubitSketchModel();
    place(model, "X", 0, 0);
    place(model, "H", 0, 1);
    model.setInspectStep(0);
    model.undo();
    expect(model.inspectStepProperty.value).toBeNull();
    expect(model.probabilitiesProperty.value[1]).toBeCloseTo(1);
    model.setInspectStep(0);
    model.redo();
    expect(model.inspectStepProperty.value).toBeNull();
    expect(model.probabilitiesProperty.value[1]).toBeCloseTo(0.5);
  });
});

describe("activating and dropping on an occupied slot", () => {
  const rx = (theta: number): CircuitCell => ({ kind: "paramGate", axis: "X", theta });

  it("activating a rotation opens its angle whatever the tool; only the eraser deletes it", () => {
    const model = new QubitSketchModel();
    place(model, "Rx", 0, 0);
    model.setCellTheta(0, 0, 1);
    for (const tool of ["Rx", "H", "control"] as const) {
      model.selectedCellProperty.value = null;
      model.selectedToolProperty.value = tool;
      model.activateCell(0, 0);
      expect(cellAt(model, 0, 0)).toEqual(rx(1));
      expect(model.selectedCellProperty.value).toEqual({ qubit: 0, step: 0 });
    }
    model.selectedToolProperty.value = "eraser";
    model.activateCell(0, 0);
    expect(cellAt(model, 0, 0).kind).toBe("empty");
  });

  it("dropping a tool on its own gate leaves it alone; another gate replaces it", () => {
    const model = new QubitSketchModel();
    model.dropCell(0, 0);
    model.dropCell(0, 0);
    expect(cellAt(model, 0, 0)).toEqual({ kind: "gate", gate: "H" });

    place(model, "Rx", 1, 0);
    model.setCellTheta(1, 0, 1);
    model.dropCell(1, 0);
    expect(cellAt(model, 1, 0)).toEqual(rx(1));

    model.selectedToolProperty.value = "X";
    model.dropCell(0, 0);
    expect(cellAt(model, 0, 0)).toEqual({ kind: "gate", gate: "X" });
  });

  it("undoes two separate drags of one angle separately", () => {
    const model = new QubitSketchModel();
    place(model, "Rx", 0, 0);
    model.setCellTheta(0, 0, 1);
    model.setCellTheta(0, 0, 1.1);
    model.endThetaEdit();
    model.setCellTheta(0, 0, 2);
    model.undo();
    expect(cellAt(model, 0, 0)).toEqual(rx(1.1));
    model.undo();
    expect(cellAt(model, 0, 0)).toEqual(rx(Math.PI / 2));
  });
});

describe("refusal notices", () => {
  it("explains a refused control or gate and clears at the next tool change", () => {
    const model = new QubitSketchModel();
    place(model, "H", 0, 0);
    place(model, "H", 1, 0);
    expect(model.noticeProperty.value).toBeNull();
    place(model, "control", 2, 0);
    expect(model.noticeProperty.value).toEqual({ kind: "controlledColumn", onHiddenWire: false });
    model.selectedToolProperty.value = "X";
    expect(model.noticeProperty.value).toBeNull();
  });

  it("explains a refusal that involves a swap", () => {
    const model = new QubitSketchModel();
    place(model, "swap", 0, 0);
    place(model, "H", 1, 0);
    expect(model.noticeProperty.value).toEqual({ kind: "swapColumn", onHiddenWire: false });
  });

  it("says when the conflict is on a hidden wire", () => {
    const model = new QubitSketchModel();
    place(model, "H", 2, 0);
    model.setQubitCount(2);
    place(model, "H", 1, 0);
    place(model, "control", 0, 0);
    expect(model.noticeProperty.value).toEqual({ kind: "controlledColumn", onHiddenWire: true });
  });

  it("notifies again when the same placement is refused twice, and clears on an edit", () => {
    const model = new QubitSketchModel();
    place(model, "swap", 0, 0);
    model.selectedToolProperty.value = "H";
    let count = 0;
    model.noticeProperty.lazyLink(() => count++);
    model.placeCell(1, 0);
    model.placeCell(1, 0);
    expect(count).toBe(2);
    model.placeCell(1, 1);
    expect(model.noticeProperty.value).toBeNull();
  });
});
