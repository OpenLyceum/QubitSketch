/**
 * QasmDialog.ts
 *
 * A modal dialog for OpenQASM 2.0 interop (no always-on code panel):
 *   - Export: a read-only view of the current circuit as OpenQASM, with a Copy button.
 *   - Import: a textarea to paste OpenQASM into, with a Load button that replaces the circuit.
 *
 * Text entry uses real <textarea> elements hosted in the scene via Scenery DOM nodes, since
 * Scenery has no native multiline text field. The dialog is built lazily and reused; each open
 * refreshes the export text from the current circuit.
 */
import type { ReadOnlyProperty } from "scenerystack/axon";
import { StringUtils } from "scenerystack/phetcommon";
import { DOM, HBox, Text, VBox } from "scenerystack/scenery";
import { Dialog } from "scenerystack/sim";
import { ButtonNode, TextPushButton } from "scenerystack/sun";
import { StringManager } from "../../i18n/StringManager.js";
import QubitSketchColors from "../../QubitSketchColors.js";
import { FONTS } from "../../QubitSketchFonts.js";
import { circuitToQasm, countOmittedOperations, qasmToCircuit } from "../model/QasmSerializer.js";
import type { QubitSketchModel } from "../model/QubitSketchModel.js";

const TEXTAREA_WIDTH = 340;

function makeTextarea(readOnly: boolean, nameProperty: ReadOnlyProperty<string>): HTMLTextAreaElement {
  const el = document.createElement("textarea");
  el.readOnly = readOnly;
  el.spellcheck = false;
  el.style.width = `${TEXTAREA_WIDTH}px`;
  el.style.height = readOnly ? "118px" : "88px";
  el.style.fontFamily = "monospace";
  el.style.fontSize = "11px";
  el.style.resize = "none";
  el.style.boxSizing = "border-box";
  nameProperty.link((name) => el.setAttribute("aria-label", name));
  return el;
}

function label(textProperty: ReadOnlyProperty<string>): Text {
  return new Text(textProperty, { font: FONTS.captionBold, fill: QubitSketchColors.textColorProperty });
}

/** Returns a function that opens (building once, then reusing) the OpenQASM dialog for `model`. */
export function createQasmDialogOpener(model: QubitSketchModel): () => void {
  const strings = StringManager.getInstance().getQasmStrings();
  let dialog: Dialog | null = null;
  let exportEl: HTMLTextAreaElement;
  let importEl: HTMLTextAreaElement;
  let status: Text;
  let omittedText: Text;

  function build(): void {
    const a11yControls = StringManager.getInstance().getCircuitA11yStrings().controls;
    exportEl = makeTextarea(true, a11yControls.qasmExportStringProperty);
    importEl = makeTextarea(false, a11yControls.qasmImportStringProperty);
    status = new Text("", { font: FONTS.captionSmall, fill: QubitSketchColors.textColorProperty });
    omittedText = new Text("", {
      font: FONTS.captionSmall,
      fill: QubitSketchColors.noticeTextColorProperty,
      maxWidth: TEXTAREA_WIDTH,
    });

    /** Shows a message beside the Load button and announces it. */
    const showStatus = (message: ReadOnlyProperty<string>, isError: boolean): void => {
      status.fill = isError ? QubitSketchColors.noticeTextColorProperty : QubitSketchColors.textColorProperty;
      status.string = message.value;
      status.addAccessibleContextResponse(message.value);
    };
    const showCopied = (): void => showStatus(strings.copiedStringProperty, false);
    const showCopyFailed = (): void => showStatus(strings.copyFailedStringProperty, true);

    const copyButton = new TextPushButton(strings.copyStringProperty, {
      buttonAppearanceStrategy: ButtonNode.FlatAppearanceStrategy,
      listener: () => {
        exportEl.focus();
        exportEl.select();
        let ok = false;
        try {
          ok = document.execCommand("copy");
        } catch {
          ok = false;
        }
        if (ok) {
          showCopied();
        } else if (navigator.clipboard) {
          navigator.clipboard.writeText(exportEl.value).then(showCopied, showCopyFailed);
        } else {
          showCopyFailed();
        }
      },
    });

    const loadButton = new TextPushButton(strings.loadStringProperty, {
      buttonAppearanceStrategy: ButtonNode.FlatAppearanceStrategy,
      listener: () => {
        const parsed = qasmToCircuit(importEl.value);
        if (parsed === null) {
          showStatus(strings.errorStringProperty, true);
          return;
        }
        model.loadCircuit(parsed.circuit, parsed.qubitCount);
        dialog?.hide();
      },
    });

    const content = new VBox({
      align: "left",
      spacing: 8,
      children: [
        label(strings.exportLabelStringProperty),
        // DOM nodes ignore mouse and touch unless input is allowed explicitly.
        new DOM(exportEl, { allowInput: true }),
        omittedText,
        copyButton,
        label(strings.importLabelStringProperty),
        new DOM(importEl, { allowInput: true }),
        new HBox({ spacing: 10, align: "center", children: [loadButton, status] }),
      ],
    });

    dialog = new Dialog(content, {
      // The default Dialog background is white, but in the default (dark) theme the title/labels
      // use a light text color — light-on-white is unreadable. Theme the dialog panel + close
      // button so the contrast holds in both color profiles (projector was already fine on white).
      fill: QubitSketchColors.panelBackgroundColorProperty,
      stroke: QubitSketchColors.panelBorderColorProperty,
      closeButtonColor: QubitSketchColors.textColorProperty,
      title: new Text(strings.titleStringProperty, {
        font: FONTS.dialogTitle,
        fill: QubitSketchColors.textColorProperty,
      }),
    });
  }

  return () => {
    if (dialog === null) {
      build();
    }
    exportEl.value = circuitToQasm(model.circuitProperty.value, model.qubitCountProperty.value);
    const omitted = countOmittedOperations(exportEl.value);
    const omittedPattern =
      omitted === 1 ? strings.omittedSingularPatternStringProperty : strings.omittedPluralPatternStringProperty;
    omittedText.string = StringUtils.fillIn(omittedPattern.value, { count: omitted });
    omittedText.visible = omitted > 0;
    importEl.value = "";
    status.string = "";
    dialog?.show();
  };
}
