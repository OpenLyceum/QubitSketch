/**
 * DisplayedStates.ts
 *
 * Which basis states the probability, amplitude and measurement lists show. The lists have a fixed
 * height that fits STATES_PER_PAGE readable rows, so with 4 or 5 qubits they show one page at a
 * time. Pages follow probability (page 0 holds the most likely states); within a page the rows
 * stay in basis order so they do not jump about while an angle is dragged.
 */
import { DerivedProperty, NumberProperty, type ReadOnlyProperty } from "scenerystack/axon";
import type { Complex } from "scenerystack/dot";
import { roundSymmetric } from "scenerystack/dot";
import { rankStates } from "./displayUtils.js";

const STATES_PER_PAGE = 8;

export type StatePage = {
  /** Number of qubits, for ket labels. */
  readonly qubitCount: number;
  /** The basis states on this page, in basis order. */
  readonly rows: ReadonlyArray<{ readonly index: number; readonly amplitude: Complex }>;
  /** Zero-based page, clamped to the pages that exist. */
  readonly page: number;
  readonly pageCount: number;
  /** 1-based probability ranks of the first and last state shown. */
  readonly firstRank: number;
  readonly lastRank: number;
  readonly stateCount: number;
};

export class DisplayedStates {
  private readonly requestedPageProperty = new NumberProperty(0);
  public readonly pageProperty: ReadOnlyProperty<StatePage>;

  public constructor(stateVectorProperty: ReadOnlyProperty<Complex[]>) {
    this.pageProperty = new DerivedProperty(
      [stateVectorProperty, this.requestedPageProperty],
      (state, requested): StatePage => {
        const pageCount = Math.ceil(state.length / STATES_PER_PAGE);
        const page = Math.min(requested, pageCount - 1);
        const start = page * STATES_PER_PAGE;
        const indices = rankStates(state.map((amplitude) => amplitude.magnitudeSquared))
          .slice(start, start + STATES_PER_PAGE)
          .sort((a, b) => a - b);
        const rows = indices.flatMap((index) => {
          const amplitude = state[index];
          return amplitude === undefined ? [] : [{ index, amplitude }];
        });
        return {
          qubitCount: roundSymmetric(Math.log2(state.length)),
          rows,
          page,
          pageCount,
          firstRank: start + 1,
          lastRank: start + rows.length,
          stateCount: state.length,
        };
      },
    );
  }

  /** Moves by whole pages, staying within the pages that exist. */
  public turnPage(delta: number): void {
    const { page, pageCount } = this.pageProperty.value;
    this.requestedPageProperty.value = Math.max(0, Math.min(pageCount - 1, page + delta));
  }

  public reset(): void {
    this.requestedPageProperty.reset();
  }
}
