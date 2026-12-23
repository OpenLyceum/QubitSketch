/**
 * circuit-url-sync.test.ts
 *
 * The URL hash sync: saves wait for a pause in editing, a browser that refuses them does not
 * break the sim, and an unreadable link is kept and reported.
 */
import { stepTimer } from "scenerystack/axon";
import { afterEach, describe, expect, it, vi } from "vitest";
import { serialize } from "../src/circuit-screen/model/CircuitSerializer.js";
import { attachUrlSync, URL_SAVE_DELAY } from "../src/circuit-screen/model/CircuitUrlSync.js";
import { QubitSketchModel } from "../src/circuit-screen/model/QubitSketchModel.js";
import { grid, H } from "./helpers.js";

let dispose: (() => void) | null = null;

function attach(hash = ""): QubitSketchModel {
  window.location.hash = hash;
  const model = new QubitSketchModel();
  dispose = attachUrlSync(model);
  return model;
}

function passTime(ms: number): void {
  stepTimer.emit(ms / 1000);
}

afterEach(() => {
  dispose?.();
  dispose = null;
  vi.restoreAllMocks();
  window.location.hash = "";
});

describe("URL hash sync", () => {
  it("saves once, after a pause, however many edits came before", () => {
    const model = attach();
    const replaceState = vi.spyOn(window.history, "replaceState");
    model.selectedToolProperty.value = "Rx";
    model.placeCell(0, 0);
    for (let i = 1; i <= 200; i++) {
      model.setCellTheta(0, 0, i / 100);
      passTime(10);
    }
    expect(replaceState).not.toHaveBeenCalled();
    passTime(URL_SAVE_DELAY + 1);
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(decodeURIComponent(String(replaceState.mock.calls[0]![2]))).toContain("pX2,");
  });

  it("keeps the model and its listeners working when replaceState throws", () => {
    const model = attach();
    const replaceState = vi.spyOn(window.history, "replaceState").mockImplementation(() => {
      throw new DOMException("too many calls", "SecurityError");
    });
    const seen: number[] = [];
    model.circuitProperty.lazyLink(() => seen.push(model.probabilitiesProperty.value[0]!));
    for (let qubit = 0; qubit < 3; qubit++) {
      model.placeCell(qubit, 0);
      expect(() => passTime(URL_SAVE_DELAY + 1)).not.toThrow();
    }
    expect(replaceState).toHaveBeenCalledTimes(3);
    expect(seen.map((p) => Math.round(p * 1000))).toEqual([500, 250, 125]);
  });

  it("does not save after it is disposed", () => {
    const model = attach();
    const replaceState = vi.spyOn(window.history, "replaceState");
    model.placeCell(0, 0);
    dispose!();
    passTime(URL_SAVE_DELAY + 1);
    expect(replaceState).not.toHaveBeenCalled();
  });

  it("loads a valid link without a notice or undo history", () => {
    const model = attach(`#circuit=${encodeURIComponent(serialize(grid({ "1,2": H }), 4))}`);
    expect(model.circuitProperty.value[1]![2]).toEqual(H);
    expect(model.qubitCountProperty.value).toBe(4);
    expect(model.noticeProperty.value).toBeNull();
    expect(model.canUndoProperty.value).toBe(false);
  });

  it.each(["#circuit=nonsense", "#circuit=%zz", `#circuit=${encodeURIComponent('{"v":1,"q":2,"c":["gNope"]}')}`])(
    "keeps and reports the unreadable link %s until the first edit",
    (hash) => {
      const model = attach(hash);
      expect(model.noticeProperty.value).toEqual({ kind: "invalidLink" });
      passTime(URL_SAVE_DELAY + 1);
      expect(window.location.hash).toBe(hash);
      model.placeCell(0, 0);
      expect(model.noticeProperty.value).toBeNull();
    },
  );

  it("reports an unreadable link entered later and leaves the circuit alone", () => {
    const model = attach();
    model.placeCell(0, 0);
    window.location.hash = "#circuit=nonsense";
    window.dispatchEvent(new Event("hashchange"));
    passTime(URL_SAVE_DELAY + 1);
    expect(model.noticeProperty.value).toEqual({ kind: "invalidLink" });
    expect(window.location.hash).toBe("#circuit=nonsense");
    expect(model.circuitProperty.value[0]![0]).toEqual(H);
  });
});
