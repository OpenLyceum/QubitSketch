# AGENTS.md — QubitSketch

Sim-specific context for AI assistants. General SceneryStack guidance: [OpenLyceum/.github/AGENTS.md](https://github.com/OpenLyceum/.github/blob/main/AGENTS.md).

## Project

Drag-and-drop **quantum circuit builder** with live CPU statevector simulation (≤ 5 qubits). Pedagogical reimplementation of [Quirk](https://github.com/Strilanc/Quirk)'s core (local checkout: `../Baseline/Qubit/Quirk`) — superposition, entanglement, and unitary gates on a grid of qubit wires.

Physics for educators: `doc/model.md`. Architecture: `doc/implementation-notes.md`.

## Key files

| Area | Location |
|---|---|
| Screen | `src/circuit-screen/CircuitScreen.ts` |
| Model | `model/QubitSketchModel.ts`, `QuantumSimulator.ts` (pure engine), `GateType.ts`, `GateMatrices.ts`, `CircuitGrid.ts`, `ColumnRules.ts`, `CircuitSerializer.ts`, `CircuitUrlSync.ts`, `QasmSerializer.ts` (barrel over `QasmExport/Import/Mappings/Angle.ts`) |
| View | `view/CircuitScreenView.ts`, `CircuitCanvas.ts`, `GatePalettePanel.ts`, `BlochSpheresNode.ts`, `DisplayedStates.ts` (paging of the state lists), `CircuitDescriber.ts` (all screen-reader text), `CircuitNoticeNode.ts`, `CircuitScreenSummaryContent.ts` |
| Constants / colors | `src/QubitSketchConstants.ts`, `QubitSketchColors.ts`, `src/i18n/StringManager.ts` |

## Model

`QubitSketchModel implements TModel`. Circuit grid `circuit[qubit][step]` holds `CircuitCell` gate placements; `QuantumSimulator.simulate` recomputes derived state.

| Property | Type | Meaning |
|---|---|---|
| `qubitCountProperty` | `ReadOnlyProperty<number>` | 1–MAX_QUBITS wires |
| `selectedToolProperty` | `Property<SelectedTool>` | active palette tool (gate, control, eraser) |
| `circuitProperty` | `ReadOnlyProperty<CircuitCell[][]>` | 2-D grid; mutate via model methods only |
| `stateVectorProperty` | derived | complex amplitudes, length 2ⁿ |
| `probabilitiesProperty` | derived | \|αₖ\|² per basis state |
| `blochVectorsProperty` | derived | per-qubit reduced Bloch vector (length < 1 ⇒ entangled) |
| `inspectStepProperty` | `Property<number \| null>` | step-through inspect cursor (excluded from undo/URL) |
| `noticeProperty` | `ReadOnlyProperty<CircuitNotice \| null>` | why the last placement was refused, or an unreadable link; cleared by the next edit or tool change |
| `canUndoProperty` / `canRedoProperty` | derived | history availability |

### Simulation rules & numerics

- **Endianness:** qubit 0 = LSB; basis index `i` has bit `q` set iff `(i >> q) & 1`. Kets display big-endian `|q_{n-1}…q_0⟩`.
- Gates apply column-by-column; multiple controls in one column → Toffoli (CCX). **No controlled-SWAP (Fredkin).**
- **Legal column shapes live in `ColumnRules.ts`** (`isApplicableColumn`), checked by the placement guards, `CircuitSerializer.deserialize`, and the QASM packer. Guards scan **all** `MAX_QUBITS` rows, not just visible ones, so hiding a wire cannot smuggle in a column whose gates get dropped later. Change it in the same commit as `applyColumn`.
- **Measure** samples histogram from \|αₖ\|² but does **not** collapse mid-circuit state.
- CPU-only statevector (no WebGL sim); no density matrix.

## Accessibility

Follows the shared [OpenLyceum accessibility convention](https://github.com/OpenLyceum/Baton/blob/main/ACCESSIBILITY.md).
`CircuitScreenView` registers `CircuitScreenSummaryContent` (live current-details: qubit count, gates per step, resulting states)
via the `screenSummaryContent` super-option, and orders the PDOM through a wrapper `Node`. A11y
strings live under the top-level `a11y` key in each locale JSON, via `StringManager.getCircuitA11yStrings()`.

## Testing

| Path | Purpose |
|---|---|
| `vitest.config.ts` | `happy-dom` environment, `setupFiles`, `execArgv: ["--expose-gc"]` |
| `tests/setup.ts` | Canvas / AudioContext mocks + `init({ name: "…" })` before SceneryStack imports |
| `tests/**/*.test.ts` | Model/physics unit tests |
| `tests/memory-leak.test.ts` | WeakRef + `forceGC` dispose regression (fleet pattern) |

Actual specs:

- `tests/quantum-simulator.test.ts` — physics engine (gates, controls, SWAP, Bloch vectors, inspect prefix)
- `tests/serializers.test.ts` — URL + QASM round-trips, import column packing, malformed-input tolerance, angle-expression parsing (scientific notation, nested parens, garbage rejection)
- `tests/qubit-sketch-model.test.ts` — placement guards (column shapes), undo/redo history
- `tests/column-rules.test.ts` — the shared legality predicate + all three writers; includes a 4000-edit editor fuzz asserting the invariant holds over the whole grid after every reachable edit
- `tests/circuit-presets.test.ts` — final state of every example circuit
- `tests/circuit-url-sync.test.ts` — debounced URL saves, a throwing `replaceState`, unreadable links
- `tests/displayed-states.test.ts`, `tests/circuit-describer.test.ts` — state-list paging, screen-reader text
- `tests/browser/circuit-editing.spec.ts` — Playwright: QASM boxes by mouse and touch, keyboard editing, panel layout (`npx playwright test tests/browser`)
- `tests/display-utils.test.ts` — amplitude/phase formatting (consistent U+2212 minus, no negative zero)
- `tests/memory-leak.test.ts` (covers `GatePalettePanel.dispose()` — palette drag previews and tooltips link global color Properties; hover enter/exit cycles release each `MatrixTooltipNode` and its description Text)
- Shared grid/cell builders live in `tests/helpers.ts`

Run `npm test`. CI runs the suite when a `test` script is present.

## Development notes

- URL hash `#circuit=…` shares circuits; QASM dialog for export/import (teaching subset). Undo/redo (Ctrl+Z / Ctrl+Y); inspect mode scrubs columns without changing stored circuit.
- **Adding a gate:** key in `GateType.ts` → matrix in `GateMatrices.ts` → color in `QubitSketchColors.ts` → maps in `GateNode.ts` → `ALL_TOOLS` in `GatePalettePanel.ts` → locale JSON + `StringManager.getDescriptionStrings()`.
- **Three ways to edit a slot:** `activateCell` (click, tap, Enter: opens an existing rotation's angle, else places), `dropCell` (palette drop: never toggles), `placeCell` (the toggle itself). Only the eraser deletes a rotation.
- Rotation angles are never wrapped by 360°: that flips a sign a controlled rotation makes visible.
- Non-goals: arithmetic/QFT/Grover gates; time-animated gates; mid-circuit collapsing measurement; one target gate per column when controls present.

## Compliance carve-outs

None.
