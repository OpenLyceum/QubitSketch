/**
 * QasmMappings.ts
 *
 * The single source of truth mapping QubitSketch gates to their OpenQASM 2.0 names,
 * shared by the exporter (forward) and importer (reverse lookups derived from these).
 */
import type { GateType, RotationAxis } from "../../common/model/GateType.js";

/** GateType key → single-qubit qasm gate name. */
export const GATE_TO_QASM: Record<GateType, string> = {
  H: "h",
  X: "x",
  Y: "y",
  Z: "z",
  S: "s",
  T: "t",
  Sdg: "sdg",
  Tdg: "tdg",
  Vx: "sx",
};

/** Rotation axis → (uncontrolled, controlled) qasm gate names. */
export const ROT_TO_QASM: Record<RotationAxis, { single: string; controlled: string }> = {
  X: { single: "rx", controlled: "crx" },
  Y: { single: "ry", controlled: "cry" },
  Z: { single: "rz", controlled: "crz" },
};

/**
 * The phase each diagonal gate adds to |1⟩, for those whose controlled form qelib1 writes as
 * `cu1(angle)`. `expression` is the exact text exported for it.
 */
export const CONTROLLED_PHASE_QASM: Partial<Record<GateType, { angle: number; expression: string }>> = {
  S: { angle: Math.PI / 2, expression: "pi/2" },
  T: { angle: Math.PI / 4, expression: "pi/4" },
  Sdg: { angle: -Math.PI / 2, expression: "-pi/2" },
  Tdg: { angle: -Math.PI / 4, expression: "-pi/4" },
};

/** Single-control forms of fixed gates that exist in qelib1. */
export const SINGLE_CONTROL_QASM: Partial<Record<GateType, string>> = {
  X: "cx",
  Y: "cy",
  Z: "cz",
  H: "ch",
};
