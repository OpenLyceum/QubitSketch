/**
 * CircuitUrlSync.ts
 *
 * Two-way sync between the model's circuit and the URL hash (`#circuit=<encoded>`),
 * so a circuit is shareable just by copying the address bar. On load the hash is
 * parsed into the model; after an edit the model is written back to the hash via
 * history.replaceState (no new browser-history entries — in-app undo handles that).
 *
 * Writes wait for a short pause in editing. Safari throws a SecurityError after about 100
 * replaceState calls in a short window, which one slider drag would exceed; and an exception
 * thrown inside a circuitProperty notification would keep later listeners from running.
 *
 * A hash that cannot be read is left in the address bar until the first edit, so the user can
 * inspect it, and is reported through `model.noticeProperty`.
 */
import { stepTimer, type TimerListener } from "scenerystack/axon";
import { QueryStringMachine } from "scenerystack/query-string-machine";
import { CIRCUIT_QUERY_KEY, qubitSketchQueryParameterSchema } from "../../preferences/qubitSketchQueryParameters.js";
import { deserialize, serialize } from "./CircuitSerializer.js";
import type { QubitSketchModel } from "./QubitSketchModel.js";

/** Pause in editing after which the circuit is written to the URL (ms).  @internal Exported for unit tests; not part of the application API. */
export const URL_SAVE_DELAY = 250;

function isEmptyCircuit(circuit: ReadonlyArray<ReadonlyArray<{ kind: string }>>): boolean {
  return circuit.every((row) => row.every((cell) => cell.kind === "empty"));
}

/**
 * The encoded circuit in a `#circuit=` hash, parsed with the sim's query schema.
 * Returns null when the hash has no circuit parameter.
 */
function circuitFromHash(hash: string): string | null {
  const raw = hash.replace(/^#/, "");
  if (raw === "") {
    return null;
  }
  const parameterString = raw.startsWith("?") ? raw : `?${raw}`;
  if (!QueryStringMachine.containsKeyForString(CIRCUIT_QUERY_KEY, parameterString)) {
    return null;
  }
  const value = QueryStringMachine.getAllForString(qubitSketchQueryParameterSchema, parameterString).circuit;
  return value !== null && value.length > 0 ? value : null;
}

/**
 * Reads the circuit in the current URL hash: null if the hash carries none, "invalid" if it
 * carries one that cannot be parsed.
 */
function readHash(): ReturnType<typeof deserialize> | "invalid" {
  try {
    const encoded = circuitFromHash(window.location.hash);
    return encoded === null ? null : (deserialize(encoded) ?? "invalid");
  } catch {
    // Malformed percent-encoding throws while decoding.
    return "invalid";
  }
}

/**
 * Wires URL ↔ model syncing. Safe to call once at model creation.
 *
 * Returns a disposer that removes the global `hashchange` listener, cancels a waiting
 * save and unlinks the model Property listeners. The `hashchange` listener lives on `window`,
 * which never releases it on its own and whose closure captures the model, so
 * the disposer MUST be called when the model is torn down — otherwise `window`
 * retains the model for the lifetime of the page (a leak whenever a new model is
 * created, e.g. tests or hot-reload). No-op (returns a no-op disposer) outside a
 * browser.
 */
export function attachUrlSync(model: QubitSketchModel): () => void {
  if (typeof window === "undefined") {
    return () => {
      /* no window to detach from */
    };
  }

  let pendingSave: TimerListener | null = null;

  const cancelPendingSave = (): void => {
    if (pendingSave !== null) {
      stepTimer.clearTimeout(pendingSave);
      pendingSave = null;
    }
  };

  const save = (): void => {
    pendingSave = null;
    const { pathname, search } = window.location;
    const circuit = model.circuitProperty.value;
    // Keep a clean URL for an empty circuit.
    const hash = isEmptyCircuit(circuit)
      ? ""
      : `#${CIRCUIT_QUERY_KEY}=${encodeURIComponent(serialize(circuit, model.qubitCountProperty.value))}`;
    try {
      window.history.replaceState(null, "", `${pathname}${search}${hash}`);
    } catch {
      // The browser refused (e.g. Safari's rate limit). The next edit tries again.
    }
  };

  const scheduleSave = (): void => {
    cancelPendingSave();
    pendingSave = stepTimer.setTimeout(save, URL_SAVE_DELAY);
  };

  const initial = readHash();
  if (initial === "invalid") {
    model.showInvalidLinkNotice();
  } else if (initial !== null) {
    // restoreCircuit applies the grid + qubit count without creating undo history.
    model.restoreCircuit(initial.circuit, initial.qubitCount);
  }

  // Linked after the initial load, which must not echo back out as a save.
  model.circuitProperty.lazyLink(scheduleSave);
  model.qubitCountProperty.lazyLink(scheduleSave);

  // A hash edit from outside the app (pasting a shared #circuit= link into this tab, or
  // back/forward across hashes) should load that circuit. Our own writes use replaceState,
  // which never fires hashchange. Loading via loadCircuit keeps the previous circuit
  // recoverable with undo.
  const onHashChange = (): void => {
    // A save still waiting would overwrite the hash the user just entered.
    cancelPendingSave();
    const parsed = readHash();
    if (parsed === "invalid") {
      model.showInvalidLinkNotice();
    } else if (
      parsed !== null &&
      serialize(parsed.circuit, parsed.qubitCount) !==
        serialize(model.circuitProperty.value, model.qubitCountProperty.value)
    ) {
      model.loadCircuit(parsed.circuit, parsed.qubitCount);
    }
  };
  window.addEventListener("hashchange", onHashChange);

  return () => {
    window.removeEventListener("hashchange", onHashChange);
    cancelPendingSave();
    model.circuitProperty.unlink(scheduleSave);
    model.qubitCountProperty.unlink(scheduleSave);
  };
}
