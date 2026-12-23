/**
 * CircuitDescriber.ts
 *
 * Turns the circuit and the state it produces into localized sentences for assistive technology:
 * slot names, the screen summary's current details, the text equivalents of the readout panels,
 * and the announcement made after an edit.
 *
 * The methods read the current string values, so a caller that derives a Property from them must
 * also depend on {@link CircuitDescriber.stringProperties} to follow a locale change.
 */
import type { TReadOnlyProperty } from "scenerystack/axon";
import type { Complex, Vector3 } from "scenerystack/dot";
import { roundSymmetric, toFixed } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import type { CircuitCell } from "../../common/model/GateType.js";
import { cellsEqual, MAX_QUBITS, NUM_STEPS } from "../../common/model/GateType.js";
import { StringManager } from "../../i18n/StringManager.js";
import type { Grid } from "../model/CircuitGrid.js";
import { cellAt, classifyColumn, columnHasControl } from "../model/CircuitGrid.js";
import type { QubitSketchModel } from "../model/QubitSketchModel.js";
import { formatComplex, formatDegrees, formatPhase, formatSigned, ketLabel, rankStates } from "./displayUtils.js";

/** Below this probability a basis state is left out of the descriptions. */
const NEGLIGIBLE_PROBABILITY = 1e-6;
/** How many basis states a summary sentence names before it says how many more there are. */
const MAX_SUMMARY_STATES = 8;

export class CircuitDescriber {
  private readonly a11y = StringManager.getInstance().getCircuitA11yStrings();
  private readonly qubitCountStrings = StringManager.getInstance().getQubitSelectorStrings();

  /** Every string the descriptions are built from. */
  public readonly stringProperties: readonly TReadOnlyProperty<string>[] = [
    ...Object.values(this.a11y.cells),
    ...Object.values(this.a11y.descriptions),
    this.a11y.currentDetailsStringProperty,
    this.a11y.controls.slotStringProperty,
    this.qubitCountStrings.qubitCountSingularPatternStringProperty,
    this.qubitCountStrings.qubitCountPluralPatternStringProperty,
  ];

  /** What a slot holds, e.g. "Hadamard gate" or "Rx rotation of 45 degrees". */
  public cell(cell: CircuitCell): string {
    const cells = this.a11y.cells;
    switch (cell.kind) {
      case "empty":
        return cells.emptyStringProperty.value;
      case "control":
        return cells.controlStringProperty.value;
      case "antiControl":
        return cells.antiControlStringProperty.value;
      case "swap":
        return cells.swapStringProperty.value;
      case "paramGate":
        return StringUtils.fillIn(cells.rotationPatternStringProperty.value, {
          axis: cell.axis.toLowerCase(),
          degrees: formatDegrees(cell.theta),
        });
      case "gate":
      case "controlledTarget":
        return cells[`${cell.gate}StringProperty`].value;
    }
  }

  /** The accessible name of one slot: its position and content. */
  public slot(circuit: Grid, qubit: number, step: number): string {
    return StringUtils.fillIn(this.a11y.controls.slotStringProperty.value, {
      qubit,
      step: step + 1,
      content: this.cell(cellAt(circuit, qubit, step)),
    });
  }

  /** The number of wires, every occupied column, and the resulting state. */
  public currentDetails(model: QubitSketchModel): string {
    return [
      this.size(model.qubitCountProperty.value),
      this.columns(model.circuitProperty.value, model.qubitCountProperty.value),
      this.state(model),
    ].join(" ");
  }

  /** Basis states with nonzero probability, most likely first, e.g. "Final state: |00⟩ 50%, |11⟩ 50%." */
  public state(model: QubitSketchModel, maxStates = MAX_SUMMARY_STATES): string {
    const d = this.a11y.descriptions;
    const probabilities = model.probabilitiesProperty.value;
    const n = roundSymmetric(Math.log2(probabilities.length));
    const present = rankStates(probabilities).filter((i) => (probabilities[i] ?? 0) > NEGLIGIBLE_PROBABILITY);
    const parts = present.slice(0, maxStates).map((i) =>
      StringUtils.fillIn(d.probabilityPatternStringProperty.value, {
        state: ketLabel(i, n),
        percent: formatPercent(probabilities[i] ?? 0),
      }),
    );
    if (present.length > maxStates) {
      parts.push(
        StringUtils.fillIn(d.moreStatesPatternStringProperty.value, {
          count: present.length - maxStates,
        }),
      );
    }
    const states = parts.join(", ");
    const step = model.inspectStepProperty.value;
    return step === null
      ? StringUtils.fillIn(d.finalStatePatternStringProperty.value, { states })
      : StringUtils.fillIn(d.inspectedStatePatternStringProperty.value, {
          step,
          depth: model.circuitDepthProperty.value,
          states,
        });
  }

  /** Every nonzero amplitude, in basis order. */
  public amplitudes(state: readonly Complex[]): string {
    const n = roundSymmetric(Math.log2(state.length));
    return state
      .map((amplitude, i) => ({ amplitude, i }))
      .filter(({ amplitude }) => amplitude.magnitudeSquared > NEGLIGIBLE_PROBABILITY)
      .map(({ amplitude, i }) =>
        StringUtils.fillIn(this.a11y.descriptions.amplitudePatternStringProperty.value, {
          state: ketLabel(i, n),
          amplitude: formatComplex(amplitude),
          magnitude: toFixed(amplitude.magnitude, 2),
          phase: formatPhase(amplitude),
        }),
      )
      .join("; ");
  }

  /** Every qubit's Bloch vector. */
  public blochVectors(vectors: readonly Vector3[]): string {
    return vectors
      .map((vector, qubit) =>
        StringUtils.fillIn(this.a11y.descriptions.blochVectorPatternStringProperty.value, {
          qubit,
          x: formatSigned(vector.x, 2),
          y: formatSigned(vector.y, 2),
          z: formatSigned(vector.z, 2),
          length: toFixed(vector.magnitude, 2),
        }),
      )
      .join("; ");
  }

  /** Every recorded outcome and its count. */
  public shots(shots: readonly number[]): string {
    const n = roundSymmetric(Math.log2(shots.length));
    return shots
      .map((count, i) => ({ count, i }))
      .filter(({ count }) => count > 0)
      .map(({ count, i }) =>
        StringUtils.fillIn(this.a11y.descriptions.shotsPatternStringProperty.value, { state: ketLabel(i, n), count }),
      )
      .join(", ");
  }

  /** What changed between two grids: the one edited slot, or just that the circuit changed. */
  public edit(circuit: Grid, previous: Grid): string {
    const responses = this.a11y.responses;
    const changed: Array<{ qubit: number; step: number }> = [];
    for (let qubit = 0; qubit < MAX_QUBITS; qubit++) {
      for (let step = 0; step < NUM_STEPS; step++) {
        if (!cellsEqual(cellAt(circuit, qubit, step), cellAt(previous, qubit, step))) {
          changed.push({ qubit, step });
        }
      }
    }
    const [only] = changed;
    if (only === undefined || changed.length > 1) {
      return responses.circuitUpdatedStringProperty.value;
    }
    const cell = cellAt(circuit, only.qubit, only.step);
    const old = cellAt(previous, only.qubit, only.step);
    const pattern =
      cell.kind === "empty"
        ? responses.cellClearedPatternStringProperty
        : cell.kind === "paramGate" && old.kind === "paramGate" && cell.axis === old.axis
          ? responses.angleChangedPatternStringProperty
          : responses.gatePlacedPatternStringProperty;
    // "Cleared" has no {{gate}}, and fillIn rejects a value the pattern does not use.
    return StringUtils.fillIn(pattern.value, {
      qubit: only.qubit,
      step: only.step + 1,
      ...(cell.kind !== "empty" && { gate: this.cell(cell) }),
    });
  }

  /** "The circuit has 3 qubits." */
  public size(count: number): string {
    const pattern =
      count === 1
        ? this.qubitCountStrings.qubitCountSingularPatternStringProperty
        : this.qubitCountStrings.qubitCountPluralPatternStringProperty;
    return StringUtils.fillIn(this.a11y.currentDetailsStringProperty.value, {
      qubits: StringUtils.fillIn(pattern.value, { count }),
    });
  }

  /** One sentence per occupied column. */
  private columns(circuit: Grid, n: number): string {
    const d = this.a11y.descriptions;
    const sentences: string[] = [];
    for (let step = 0; step < NUM_STEPS; step++) {
      const operations = this.column(circuit, n, step);
      if (operations !== "") {
        sentences.push(StringUtils.fillIn(d.stepPatternStringProperty.value, { step: step + 1, operations }));
      }
    }
    return sentences.length === 0 ? d.noGatesStringProperty.value : sentences.join(" ");
  }

  /** The operations in one column, or "" if it is empty. */
  private column(circuit: Grid, n: number, step: number): string {
    const d = this.a11y.descriptions;
    const shape = classifyColumn(circuit, step, n);
    const [target] = shape.gateWires;
    const [first, second] = shape.swapWires;

    if (columnHasControl(shape) && target !== undefined) {
      const conditions = [
        ...shape.onControls.map((qubit) => StringUtils.fillIn(d.onControlPatternStringProperty.value, { qubit })),
        ...shape.offControls.map((qubit) => StringUtils.fillIn(d.offControlPatternStringProperty.value, { qubit })),
      ];
      return StringUtils.fillIn(d.controlledPatternStringProperty.value, {
        gate: this.cell(cellAt(circuit, target, step)),
        qubit: target,
        controls: conditions.join(", "),
      });
    }
    if (first !== undefined && second !== undefined) {
      return StringUtils.fillIn(d.swapPatternStringProperty.value, { first, second });
    }
    // Independent gates, or marks still waiting for a target or a partner.
    return [...shape.gateWires, ...shape.onControls, ...shape.offControls, ...shape.swapWires]
      .map((qubit) =>
        StringUtils.fillIn(d.operationPatternStringProperty.value, {
          gate: this.cell(cellAt(circuit, qubit, step)),
          qubit,
        }),
      )
      .join(", ");
  }
}

/** A probability as a percentage with at most one decimal, e.g. "50" or "42.7". */
function formatPercent(probability: number): string {
  return toFixed(probability * 100, 1).replace(/\.0$/, "");
}
