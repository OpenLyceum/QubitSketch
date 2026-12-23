# QubitSketch — Implementation Notes

See the [model](model.md) for gate conventions and how to read the Bloch vectors.

## Architecture

`CircuitScreen` constructs `QubitSketchModel` and attaches URL synchronization.
`CircuitScreenView` connects the palette and `CircuitCanvas` to the model, and
`SimulationPanel` consumes its derived state. Grid dimensions and the `CircuitCell`
union live in `src/common/model/GateType.ts`. Simulation and editing live in
`src/circuit-screen/model/`.

`stateVectorProperty` calls `simulate` in `QuantumSimulator.ts` with the immutable
grid, visible row count and inspect prefix. At this size recomputing from the zero
ket is cheap. Each gate updates pairs of amplitudes in place in a fresh vector.
The target bit selects partners, and a mask and required value test both polarities
of control. `GateMatrices.ts` supplies the matrices. Probabilities and Bloch vectors
derive from the result. `MeasurementHistogramNode` owns shot counts and clears them
on each probability update, including a change of prefix.

## Key design decisions

- **Two row counts matter.** Simulation, inspect depth and the cosmetic choice of
  `gate` versus `controlledTarget` use visible rows. Placement checks all rows.
  Otherwise revealing a hidden control could leave a second gate visible but inert.
- **Column legality must match execution.** Keep `isApplicableColumn` in `ColumnRules.ts`
  aligned with `applyColumn`. Editing, URL decoding and QASM packing use the shared
  rules. Controls can wait for a target and a SWAP can wait for its second endpoint.
  The simulator would use only the first target in an invalid controlled column.
  Calls to `loadCircuit` and `restoreCircuit` must supply an already valid grid.
- **Undo stores inputs.** A cell edit replaces its row. The past stack holds up to
  100 grid and wire-count snapshots. Consecutive angle changes on the same cell
  share a history key until `endThetaEdit` marks the end of a slider drag. Inspect is transient and clears on edits and history replay.
  A refused placement leaves both inspect and history alone and sets `noticeProperty`.
- **State lists show eight rows.** `DisplayedStates.ts` pages larger registers by
  probability, so the most likely states come first. All three lists share the page.

## Sharing and interchange

`?qubits=4` sets a starting preference. A valid `#circuit=` hash restores the grid
and wire count at startup without adding history. Later external hash changes use
`loadCircuit` so they can be undone. `CircuitUrlSync.ts` writes with `replaceState`
to avoid a hash-change loop and removes the hash for an empty grid. It waits for a
250 ms pause in editing and catches errors, because Safari limits the call rate. A hash
that cannot be read stays in the address bar until the first edit and raises a notice. Reset clears
the circuit and history and uses the preference for the wire count.

`CircuitSerializer.ts` preserves hidden rows. OpenQASM export covers visible rows
only. `QasmExport.ts` wraps supported open controls in X gates and emits a comment
for unsupported combinations, which the dialog counts. Controlled S, T, S† and T† use `cu1`. `QasmImport.ts` rejects repeated, out-of-range or
undeclared operands. It ignores barriers and measurements,
packs independent operations together and reserves whole columns for controlled
operations and swaps. Expansion can exceed the eight-column limit. Use the hash
to preserve the layout. Keep name mappings in `QasmMappings.ts` and expression
parsing in `QasmAngle.ts`.

## Accessibility

Palette tools and slots are buttons. Enter or Space first selects a tool and then
places it at the named wire and step, or opens the angle of a rotation already there.
Each slot is named by its content. `CircuitDescriber.ts` builds the text for slots, the
screen summary, the readouts and edit announcements. Measure announces the sampled outcome.
Ctrl or Command with Z undoes an edit, with Y or Shift+Z redoes it.
Text fields keep their own undo, and an open dialog suspends the shortcuts.
`CircuitScreenView` registers the shortcut cleanup with its disposal emitter.
The screen keeps URL sync for its lifetime. Short-lived callers of `attachUrlSync`
must retain its cleanup function because the window listener captures the model.

## Testing

- `tests/quantum-simulator.test.ts` checks gate action, controls, SWAP, prefix states
  and Bloch vectors. `tests/qubit-sketch-model.test.ts` checks editing and history.
- `tests/column-rules.test.ts` includes hidden-wire regressions and 4,000 edits
  checked against the full-grid invariant. `tests/serializers.test.ts` checks
  amplitude round trips, packing, unsupported exports and malformed angles.
- `tests/display-utils.test.ts` checks numeric formatting. `tests/memory-leak.test.ts`
  checks palette cleanup, including localized text retained by a hover tooltip.
  `tests/global-listener-leak.test.ts` separately exercises the keyboard and hash
  listeners and their cleanup.
