/**
 * displayed-states.test.ts
 *
 * Paging of the basis-state lists, so 4 and 5 qubits never squeeze more than 8 rows into a box.
 */
import { Property } from "scenerystack/axon";
import { Complex } from "scenerystack/dot";
import { describe, expect, it } from "vitest";
import { DisplayedStates } from "../src/circuit-screen/view/DisplayedStates.js";

/** A state vector with the given probabilities at the given indices. */
function state(length: number, probabilities: Record<number, number>): Complex[] {
  return Array.from({ length }, (_, i) => new Complex(Math.sqrt(probabilities[i] ?? 0), 0));
}

function indices(displayed: DisplayedStates): number[] {
  return displayed.pageProperty.value.rows.map((row) => row.index);
}

describe("DisplayedStates", () => {
  it("shows every state, in basis order, up to 3 qubits", () => {
    const displayed = new DisplayedStates(new Property(state(8, { 7: 1 })));
    expect(indices(displayed)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(displayed.pageProperty.value.pageCount).toBe(1);
  });

  it("puts the most likely states on the first page, in basis order", () => {
    const displayed = new DisplayedStates(new Property(state(32, { 30: 0.6, 17: 0.4 })));
    expect(indices(displayed)).toEqual([0, 1, 2, 3, 4, 5, 17, 30]);
  });

  it("reaches every state exactly once by paging, and stops at the ends", () => {
    const displayed = new DisplayedStates(new Property(state(32, { 9: 0.5, 20: 0.5 })));
    displayed.turnPage(-1);
    const seen = [...indices(displayed)];
    for (let i = 0; i < 3; i++) {
      displayed.turnPage(1);
      seen.push(...indices(displayed));
    }
    expect(seen.sort((a, b) => a - b)).toEqual(Array.from({ length: 32 }, (_, i) => i));
    displayed.turnPage(1);
    expect(displayed.pageProperty.value.page).toBe(3);
    displayed.reset();
    expect(displayed.pageProperty.value.page).toBe(0);
  });

  it("falls back to a page that exists when the register shrinks", () => {
    const stateProperty = new Property(state(32, { 0: 1 }));
    const displayed = new DisplayedStates(stateProperty);
    displayed.turnPage(3);
    stateProperty.value = state(4, { 0: 1 });
    expect(indices(displayed)).toEqual([0, 1, 2, 3]);
  });
});
