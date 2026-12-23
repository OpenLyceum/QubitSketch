/**
 * StringManager.ts
 *
 * Centralizes all localized string access for the simulation.
 *
 * Strings are loaded from JSON files per locale and wrapped in reactive
 * Property objects by SceneryStack. When the user switches language in the
 * Preferences dialog, all StringProperties update automatically.
 *
 * ── How to add a locale ───────────────────────────────────────────────────────
 * 1. Create src/i18n/strings_XX.json with the same keys as strings_en.json
 * 2. Import it below and add `XX: stringsXX` to the locale map
 * 3. Add "XX" to `availableLocales` in src/init.ts
 *
 * ── How to add a string ───────────────────────────────────────────────────────
 * 1. Add the key + English value to strings_en.json
 * 2. Add the same key + translated value to ALL other locale files
 *    (TypeScript will show an error here if any locale is missing a key)
 * 3. Expose the new StringProperty via a new getter method below
 *
 * ── JSON and getter layout (fleet standard, see Baton CONVENTIONS.md §4) ──────
 * Top-level keys, in order: "title", "screens", domain groups, "a11y", "preferences".
 * Accessibility text is nested per screen: "a11y.<screenKey>" matches "screens.<screenKey>";
 * text shared by several screens goes in "a11y.common".
 * Getters: getTitleStringProperty, getScreenNames, getA11yStrings (whole a11y tree),
 * get<Screen>A11yStrings (one screen), getPreferences, and get<Group>Strings for every
 * other top-level group. Fill {{placeholders}} with PatternStringProperty or
 * StringUtils.fillIn, never String.replace.
 */

import type { ReadOnlyProperty } from "scenerystack/axon";
import { LocalizedString } from "scenerystack/chipper";
import type { SelectedTool } from "../common/model/GateType.js";
import stringsEn from "./strings_en.json";
import stringsEs from "./strings_es.json";
import stringsFr from "./strings_fr.json";

// ── Compile-time key-parity check ─────────────────────────────────────────────
// English is the canonical shape; every other locale must match it exactly.
// TypeScript errors here if any locale file is missing (or adds) a key relative to
// English. Add one `satisfies` line per new locale so the check stays exhaustive.
// biome-ignore lint/complexity/noVoid: intentional compile-time type assertion
void (stringsFr satisfies typeof stringsEn);
// biome-ignore lint/complexity/noVoid: intentional compile-time type assertion
void (stringsEn satisfies typeof stringsFr);
// biome-ignore lint/complexity/noVoid: intentional compile-time type assertion
void (stringsEs satisfies typeof stringsEn);
// biome-ignore lint/complexity/noVoid: intentional compile-time type assertion
void (stringsEn satisfies typeof stringsEs);

const stringProperties = LocalizedString.getNestedStringProperties({
  en: stringsEn,
  fr: stringsFr,
  es: stringsEs,
});

export class StringManager {
  private static instance: StringManager | null = null;

  private constructor() {
    // Private — obtain via getInstance()
  }

  public static getInstance(): StringManager {
    if (StringManager.instance === null) {
      StringManager.instance = new StringManager();
    }
    return StringManager.instance;
  }

  public getTitleStringProperty(): ReadOnlyProperty<string> {
    return stringProperties.titleStringProperty;
  }

  /**
   * Accessibility (Interactive Description) StringProperties: the screen-summary
   * regions and the live current-details template. See the shared OpenLyceum
   * ACCESSIBILITY.md convention.
   */
  public getA11yStrings() {
    return stringProperties.a11y;
  }

  /** The `a11y.circuit` group: summary, current details, controls and responses for the Circuit screen. */
  public getCircuitA11yStrings() {
    return stringProperties.a11y.circuit;
  }

  /** Language-independent "q{{index}}" caption for a Bloch sphere. */
  public getQubitLabelStrings(): {
    readonly indexPatternStringProperty: ReadOnlyProperty<string>;
  } {
    return {
      indexPatternStringProperty: stringProperties.qubits.indexPatternStringProperty,
    };
  }

  /**
   * Qubit-count selector readout. Two patterns (singular/plural) keep the count
   * grammatically correct down to "1 qubit"; the fleet uses simple {{count}}
   * patterns rather than ICU plurals.
   */
  public getQubitSelectorStrings(): {
    readonly qubitCountSingularPatternStringProperty: ReadOnlyProperty<string>;
    readonly qubitCountPluralPatternStringProperty: ReadOnlyProperty<string>;
  } {
    return {
      qubitCountSingularPatternStringProperty: stringProperties.qubitSelector.qubitCountSingularPatternStringProperty,
      qubitCountPluralPatternStringProperty: stringProperties.qubitSelector.qubitCountPluralPatternStringProperty,
    };
  }

  public getScreenNames(): {
    readonly circuitStringProperty: ReadOnlyProperty<string>;
  } {
    return {
      circuitStringProperty: stringProperties.screens.circuitStringProperty,
    };
  }

  /** Titles for the four simulation displays. */
  public getDisplayStrings(): {
    readonly probabilitiesStringProperty: ReadOnlyProperty<string>;
    readonly amplitudesStringProperty: ReadOnlyProperty<string>;
    readonly blochStringProperty: ReadOnlyProperty<string>;
    readonly measurementStringProperty: ReadOnlyProperty<string>;
  } {
    return {
      probabilitiesStringProperty: stringProperties.displays.probabilitiesStringProperty,
      amplitudesStringProperty: stringProperties.displays.amplitudesStringProperty,
      blochStringProperty: stringProperties.displays.blochStringProperty,
      measurementStringProperty: stringProperties.displays.measurementStringProperty,
    };
  }

  /** Column headers for the amplitude table. */
  public getTableStrings(): {
    readonly stateStringProperty: ReadOnlyProperty<string>;
    readonly amplitudeStringProperty: ReadOnlyProperty<string>;
    readonly magnitudeStringProperty: ReadOnlyProperty<string>;
    readonly phaseStringProperty: ReadOnlyProperty<string>;
  } {
    return {
      stateStringProperty: stringProperties.table.stateStringProperty,
      amplitudeStringProperty: stringProperties.table.amplitudeStringProperty,
      magnitudeStringProperty: stringProperties.table.magnitudeStringProperty,
      phaseStringProperty: stringProperties.table.phaseStringProperty,
    };
  }

  /** Labels for the measurement buttons. */
  public getButtonStrings(): {
    readonly measureStringProperty: ReadOnlyProperty<string>;
    readonly clearShotsStringProperty: ReadOnlyProperty<string>;
  } {
    return {
      measureStringProperty: stringProperties.buttons.measureStringProperty,
      clearShotsStringProperty: stringProperties.buttons.clearShotsStringProperty,
    };
  }

  /** Total-shots readout. Zero has its own string because languages disagree on its number. */
  public getShotsStrings(): {
    readonly zeroStringProperty: ReadOnlyProperty<string>;
    readonly singularPatternStringProperty: ReadOnlyProperty<string>;
    readonly pluralPatternStringProperty: ReadOnlyProperty<string>;
  } {
    return stringProperties.shots;
  }

  /** Readout of the control that pages the basis-state lists. */
  public getStatePagerStrings(): {
    readonly rangePatternStringProperty: ReadOnlyProperty<string>;
  } {
    return stringProperties.statePager;
  }

  /** Messages shown when an edit is refused or a shared link cannot be read. */
  public getNoticesStrings(): {
    readonly controlledColumnStringProperty: ReadOnlyProperty<string>;
    readonly swapColumnStringProperty: ReadOnlyProperty<string>;
    readonly hiddenWireStringProperty: ReadOnlyProperty<string>;
    readonly invalidLinkStringProperty: ReadOnlyProperty<string>;
  } {
    return stringProperties.notices;
  }

  /** Labels for the rotation-gate angle inspector. */
  public getInspectorStrings(): {
    readonly angleStringProperty: ReadOnlyProperty<string>;
  } {
    return {
      angleStringProperty: stringProperties.inspector.angleStringProperty,
    };
  }

  /** Labels for the step-through inspect transport. */
  public getInspectStrings(): {
    readonly liveStringProperty: ReadOnlyProperty<string>;
  } {
    return {
      liveStringProperty: stringProperties.inspect.liveStringProperty,
    };
  }

  /** Icon glyphs drawn as text on buttons. */
  public getGlyphStrings(): {
    readonly undoStringProperty: ReadOnlyProperty<string>;
    readonly redoStringProperty: ReadOnlyProperty<string>;
    readonly decrementStringProperty: ReadOnlyProperty<string>;
    readonly incrementStringProperty: ReadOnlyProperty<string>;
    readonly previousStringProperty: ReadOnlyProperty<string>;
    readonly nextStringProperty: ReadOnlyProperty<string>;
    readonly removeStringProperty: ReadOnlyProperty<string>;
  } {
    return stringProperties.glyphs;
  }

  /** Labels for the OpenQASM export/import dialog. */
  public getQasmStrings(): {
    readonly buttonStringProperty: ReadOnlyProperty<string>;
    readonly titleStringProperty: ReadOnlyProperty<string>;
    readonly exportLabelStringProperty: ReadOnlyProperty<string>;
    readonly importLabelStringProperty: ReadOnlyProperty<string>;
    readonly copyStringProperty: ReadOnlyProperty<string>;
    readonly copiedStringProperty: ReadOnlyProperty<string>;
    readonly loadStringProperty: ReadOnlyProperty<string>;
    readonly errorStringProperty: ReadOnlyProperty<string>;
    readonly copyFailedStringProperty: ReadOnlyProperty<string>;
    readonly omittedSingularPatternStringProperty: ReadOnlyProperty<string>;
    readonly omittedPluralPatternStringProperty: ReadOnlyProperty<string>;
  } {
    const q = stringProperties.qasm;
    return {
      buttonStringProperty: q.buttonStringProperty,
      titleStringProperty: q.titleStringProperty,
      exportLabelStringProperty: q.exportLabelStringProperty,
      importLabelStringProperty: q.importLabelStringProperty,
      copyStringProperty: q.copyStringProperty,
      copiedStringProperty: q.copiedStringProperty,
      loadStringProperty: q.loadStringProperty,
      errorStringProperty: q.errorStringProperty,
      copyFailedStringProperty: q.copyFailedStringProperty,
      omittedSingularPatternStringProperty: q.omittedSingularPatternStringProperty,
      omittedPluralPatternStringProperty: q.omittedPluralPatternStringProperty,
    };
  }

  /** Label, placeholder, and per-preset names for the Example Circuits dropdown. */
  public getExampleStrings(): {
    readonly labelStringProperty: ReadOnlyProperty<string>;
    readonly chooseStringProperty: ReadOnlyProperty<string>;
    readonly names: Record<string, ReadOnlyProperty<string>>;
  } {
    const e = stringProperties.examples;
    return {
      labelStringProperty: e.labelStringProperty,
      chooseStringProperty: e.chooseStringProperty,
      names: {
        bell: e.bellStringProperty,
        ghz: e.ghzStringProperty,
        chsh: e.chshStringProperty,
        teleport: e.teleportStringProperty,
        superdense: e.superdenseStringProperty,
        eraser: e.eraserStringProperty,
        symmetry: e.symmetryStringProperty,
        grover: e.groverStringProperty,
        qft: e.qftStringProperty,
        adder: e.adderStringProperty,
      },
    };
  }

  /** One-line descriptions for each palette tool, keyed by {@link SelectedTool}. */
  public getDescriptionStrings(): Record<SelectedTool, ReadOnlyProperty<string>> {
    const d = stringProperties.descriptions;
    return {
      H: d.HStringProperty,
      X: d.XStringProperty,
      Y: d.YStringProperty,
      Z: d.ZStringProperty,
      S: d.SStringProperty,
      T: d.TStringProperty,
      Sdg: d.SdgStringProperty,
      Tdg: d.TdgStringProperty,
      Vx: d.VxStringProperty,
      Rx: d.RxStringProperty,
      Ry: d.RyStringProperty,
      Rz: d.RzStringProperty,
      control: d.controlStringProperty,
      antiControl: d.antiControlStringProperty,
      swap: d.swapStringProperty,
      eraser: d.eraserStringProperty,
    };
  }

  /** Simulation-specific preference labels shown in Preferences → Simulation. */
  public getPreferences() {
    return stringProperties.preferences;
  }
}
