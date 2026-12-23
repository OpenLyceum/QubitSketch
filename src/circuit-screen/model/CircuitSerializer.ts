/**
 * CircuitSerializer.ts
 *
 * Encodes a circuit grid + qubit count to a compact JSON string and back, for
 * shareable URLs. Each cell becomes a short tagged token:
 *   "."         empty
 *   "g<KEY>"    gate            (e.g. "gH", "gSdg")
 *   "t<KEY>"    controlled target
 *   "c"         control (•)
 *   "a"         anti-control (◦)
 *   "s"         swap endpoint (✕)
 *   "p<AXIS><θ>" parametrized rotation (e.g. "pX1.5708")
 *
 * `deserialize` is deliberately tolerant: any malformed input yields null rather
 * than throwing, so a bad URL just falls back to an empty circuit. "Malformed"
 * includes an unknown cell token, cells outside the grid, and a payload whose columns are not shapes the simulator applies in full —
 * see the note on {@link deserialize}.
 */

import { roundSymmetric } from "scenerystack/dot";
import type { CircuitCell, GateType, RotationAxis } from "../../common/model/GateType.js";
import {
  EMPTY_CELL,
  GateType as GateTypeValues,
  MAX_QUBITS,
  MIN_QUBITS,
  NUM_STEPS,
} from "../../common/model/GateType.js";
import { isApplicableCircuit } from "./ColumnRules.js";

const FORMAT_VERSION = 1;
const GATE_KEYS = new Set<string>(Object.values(GateTypeValues));

function cellToken(cell: CircuitCell): string {
  switch (cell.kind) {
    case "empty":
      return ".";
    case "gate":
      return `g${cell.gate}`;
    case "controlledTarget":
      return `t${cell.gate}`;
    case "control":
      return "c";
    case "antiControl":
      return "a";
    case "swap":
      return "s";
    case "paramGate":
      return `p${cell.axis}${cell.theta}`;
  }
}

function parseToken(token: string): CircuitCell | null {
  if (token === "" || token === ".") {
    return EMPTY_CELL;
  }
  const tag = token[0];
  const rest = token.slice(1);
  if (tag === "g" || tag === "t") {
    if (!GATE_KEYS.has(rest)) {
      return null;
    }
    const gate = rest as GateType;
    return tag === "g" ? { kind: "gate", gate } : { kind: "controlledTarget", gate };
  }
  if (tag === "c") {
    return { kind: "control" };
  }
  if (tag === "a") {
    return { kind: "antiControl" };
  }
  if (tag === "s") {
    return { kind: "swap" };
  }
  if (tag === "p") {
    const axis = rest[0];
    if (axis !== "X" && axis !== "Y" && axis !== "Z") {
      return null;
    }
    const angle = rest.slice(1).trim();
    const theta = Number(angle);
    if (angle === "" || !Number.isFinite(theta)) {
      return null;
    }
    return { kind: "paramGate", axis: axis as RotationAxis, theta };
  }
  return null;
}

/** Encodes the full circuit grid and qubit count to a compact JSON string. */
export function serialize(circuit: ReadonlyArray<readonly CircuitCell[]>, qubitCount: number): string {
  const rows = circuit.map((row) => row.map(cellToken).join(","));
  return JSON.stringify({ v: FORMAT_VERSION, q: qubitCount, c: rows });
}

/**
 * Parses a string produced by {@link serialize}; returns null on any malformed input.
 *
 * Unlike the interactive editor, a `#circuit=` hash is arbitrary text — it can be hand-edited,
 * truncated, or produced by an older build. So the parsed grid is checked against the same
 * column rules the placement guards enforce, and a grid the simulator would only apply in part
 * is rejected outright rather than loaded. Loading it would render gates that never act, which
 * is worse than falling back to an empty circuit.
 */
export function deserialize(text: string): { circuit: CircuitCell[][]; qubitCount: number } | null {
  let obj: unknown;
  try {
    obj = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof obj !== "object" || obj === null) {
    return null;
  }
  const record = obj as { v?: unknown; q?: unknown; c?: unknown };
  if (record.v !== FORMAT_VERSION || !Array.isArray(record.c)) {
    return null;
  }
  const rows: readonly unknown[] = record.c;
  if (rows.length > MAX_QUBITS) {
    return null;
  }

  const rawCount = typeof record.q === "number" ? record.q : 1;
  const qubitCount = Math.max(MIN_QUBITS, Math.min(MAX_QUBITS, roundSymmetric(rawCount)));

  const circuit: CircuitCell[][] = [];
  for (let q = 0; q < MAX_QUBITS; q++) {
    const encodedRow = rows[q];
    const rowStr = typeof encodedRow === "string" ? encodedRow : "";
    const tokens = rowStr === "" ? [] : rowStr.split(",");
    if (tokens.length > NUM_STEPS) {
      return null;
    }
    const row: CircuitCell[] = [];
    for (let s = 0; s < NUM_STEPS; s++) {
      const cell = parseToken(tokens[s] ?? ".");
      if (cell === null) {
        // Dropping an unknown gate would silently load a different circuit.
        return null;
      }
      row.push(cell);
    }
    circuit.push(row);
  }

  if (!isApplicableCircuit(circuit)) {
    return null;
  }

  return { circuit, qubitCount };
}
