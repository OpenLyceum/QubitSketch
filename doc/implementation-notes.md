# Implementation Notes - QubitSketch

Developer-facing notes on the architecture. The quantum mechanics is documented for educators in
[model.md](./model.md).

## Architecture Overview

QubitSketch is a single-screen SceneryStack sim with a CPU-only statevector engine (no WebGL). The
code separates into:

```
src/common/model/
  └─ GateType.ts               CircuitCell discriminated union, MAX_QUBITS, NUM_STEPS

src/circuit-screen/model/
  ├─ QuantumSimulator.ts       pure math: simulate(), applyControlledGate(), computeBlochVectors()
  ├─ GateMatrices.ts           2×2 unitaries, rotationMatrix(axis, θ)
  ├─ CircuitGrid.ts            Grid type, bounds-safe reads, immutable edit, column classifier
  ├─ ColumnRules.ts            shared "does the simulator apply this column in full?" predicate
  ├─ QubitSketchModel.ts       grid, undo/redo, inspect step, DerivedProperty outputs
  ├─ CircuitSerializer.ts      compact URL hash encoding (narrows decoded rows before parsing)
  ├─ CircuitUrlSync.ts         #circuit=… load/save on hash change
  ├─ QasmSerializer.ts         OpenQASM 2.0 teaching subset — barrel over:
  │    QasmExport.ts (circuit → QASM), QasmImport.ts (QASM → circuit, typed Map reverse maps),
  │    QasmMappings.ts (gate-name maps), QasmAngle.ts (angle format/parse)
  └─ CircuitPresets.ts         example circuits

src/circuit-screen/view/
  ├─ CircuitScreenView.ts      palette + canvas + simulation panel + QASM dialog
  ├─ CircuitCanvas.ts          grid, connectors, click/drag + keyboard-accessible slot buttons
  ├─ GatePalettePanel.ts       tool selection (pointer + Enter/Space), drag-to-place (dispose required)
  ├─ MatrixTooltipNode.ts      gate matrix tooltip on palette hover (disposes content subtree)
  ├─ SimulationPanel.ts        probabilities, amplitudes, Bloch, histogram
  ├─ BlochSpheresNode / BlochSphereNode / MeasurementHistogramNode
  ├─ InspectControlNode.ts     ◀ / ▶ / Live scrub of inspectStepProperty
  ├─ CircuitScreenSummaryContent.ts, QubitSketchKeyboardHelpContent.ts
  └─ QasmDialog.ts, GateInspectorNode.ts, ExampleCircuitsComboBox.ts

src/QubitSketchConstants.ts    layout margins, control sizes
src/QubitSketchColors.ts       ProfileColorProperty + gate colors
src/QubitSketchFonts.ts        shared typography
src/preferences/               qubit count default, query parameters (?qubits, #circuit)
```

Data flows Model → View through AXON `Property` objects; `QuantumSimulator` imports only `dot`
(`Complex`, `Vector3`) — no axon/scenery.

## Key design decisions

- **Derived simulation.** `stateVectorProperty`, `probabilitiesProperty`, and `blochVectorsProperty`
  are `DerivedProperty` instances recomputing from `circuitProperty`, `qubitCountProperty`, and
  `inspectStepProperty` — no manual invalidation.
- **Immutable grid updates.** Each edit replaces the affected row in `circuitProperty`; undo/redo
  stores cheap `{ circuit, qubitCount }` snapshots (max 100 entries). Slider drags on Rx/Ry/Rz coalesce
  via `pushHistory(coalesceKey)`.
- **Inspect is transient.** `inspectStepProperty` is excluded from undo/redo and URL hash; editing the
  circuit clears inspect back to live final state.
- **Column semantics in one place.** `applyColumn()` in `QuantumSimulator.ts` is the single authority
  for control/SWAP/single-qubit rules — keep tests and docs aligned with it.
- **One legality predicate, three writers.** `ColumnRules.ts` answers "does the simulator apply this
  column in full?", and every path that can write a grid checks it: the placement guards, the URL
  deserializer, and the QASM column packer. A grid that fails it would render gates that never act,
  so `deserialize`/`qasmToCircuit` reject rather than load one. When changing `applyColumn`'s
  supported shapes, change `isApplicableColumn` in the same commit.
- **Legality is grid-wide, not visible-only.** The guards scan all `MAX_QUBITS` rows even though the
  simulator only reads the visible ones. A cell parked on a hidden wire re-enters the simulation when
  the user grows the wire count, so a column that is legal only while part of it is hidden would then
  drop a gate. (Choosing `gate` vs `controlledTarget` is separate and *does* use the visible rows —
  it is cosmetic, since `CircuitCanvas` renders both identically.)
- **URL sharing & QASM import.** `CircuitUrlSync` serializes the grid to `#circuit=…`; `restoreCircuit()`
  loads at startup without pushing undo history, and `CircuitSerializer.ts` narrows decoded circuit rows
  before parsing. `QasmImport.ts` derives typed `Map` reverse lookup tables (`QASM_TO_GATE`,
  `QASM_CONTROL_TO_GATE`, `QASM_TO_AXIS`, `QASM_CONTROL_TO_AXIS`) from the forward maps in `QasmMappings.ts`,
  so the two directions stay in sync and prototype-property names (such as `constructor`) are rejected cleanly.

## Model / view design

- Placement rules live in `QubitSketchModel.placeCell()` (toggle same tool, max two SWAP endpoints,
  auto `controlledTarget` when column has a control).
- Gate colors/labels: `GATE_COLOR_MAP` / `GATE_LABEL_MAP` in `GateNode.ts` from `QubitSketchColors`.
- Phase display: `twilightColormap.ts` for amplitude phase; `MatrixTooltipNode` on palette hover.
- Circuit canvas uses a fixed virtual size (`QubitSketchConstants`); not model-view metres.
- **Accessibility & keyboard support:** every circuit slot in `CircuitCanvas.ts` is a PDOM `<button>` with a
  localized `PatternStringProperty` accessible name (`"Qubit {{qubit}}, step {{step}}"`) and a `click`
  handler so Enter/Space places the active tool; each tool in `GatePalettePanel.ts` also handles `click`
  (Enter/Space) to select it without starting a pointer drag. Controls (`InspectControlNode`,
  `MeasurementHistogramNode`, etc.) set explicit `accessibleName` properties; `CircuitScreenSummaryContent`
  provides the live screen summary and `QubitSketchKeyboardHelpContent` provides keyboard help.

## Disposal conventions

`GatePalettePanel` is the primary dynamic view: drag previews, hover tooltips, and
`selectedToolProperty` links. Each palette hover creates a `MatrixTooltipNode` and disposes it on exit;
`MatrixTooltipNode.dispose()` explicitly disposes its content subtree so description `Text` nodes do not
retain links to global localized string Properties. `GatePalettePanel.dispose()` unlinks listeners, disposes
drag listeners, and depth-first disposes children so global color Properties are not retained. Screen-lifetime
nodes (canvas, simulation panel) intentionally omit dispose today.

## Testing

Requires Node 26 (`engines.node` and `devEngines.runtime`). `npm test` runs Vitest (`--expose-gc`):

- `tests/quantum-simulator.test.ts` — physics engine (gates, controls, SWAP, Bloch vectors, inspect prefix)
- `tests/serializers.test.ts` — URL and QASM round-trips, column packing, malformed-input and prototype-key rejection, angle parsing
- `tests/qubit-sketch-model.test.ts` — placement guards and undo/redo history
- `tests/column-rules.test.ts` — shared legality predicate and 4000-edit editor fuzz
- `tests/display-utils.test.ts` — amplitude/phase formatting
- `tests/memory-leak.test.ts` and `tests/global-listener-leak.test.ts` — WeakRef/GC regression after `GatePalettePanel.dispose()` and repeated palette hover enter/exit cycles (`MatrixTooltipNode` content disposal)
- `tests/fuzz/fuzz.spec.ts` (`npm run test:fuzz`) — Playwright fuzz smoke
- `tests/soak/` (`npm run test:soak`) — headless and browser memory-leak soaks
- `tests/*.node-test.ts` (`npm run test:architecture`), `npm run check:architecture` (dependency-cruiser), and `npm run check:unused` (Knip)

## Multi-screen simulations

Single-screen sim. Upstream Quirk lives at `../Baseline/Qubit/Quirk` (OpenLyceum/Baseline), not part of the shipped
build.
