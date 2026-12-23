/**
 * CircuitScreenView.ts
 *
 * Top-level view for the quantum circuit builder screen.
 *
 * Layout (1024 × 618 virtual coordinate space):
 *   - Gate palette panel — left edge, vertically centered
 *   - Circuit canvas     — center, fills remaining horizontal space
 *   - Qubit count row    — above the circuit (+ / − buttons + count display)
 *   - Notice             — above the example-circuits dropdown, only when there is one
 *   - Simulation panel   — right edge, full height
 *   - QASM, Reset All    — bottom right of the circuit area, clear of the panel
 */
import { type EmptySelfOptions, optionize } from "scenerystack/phet-core";
import { StringUtils } from "scenerystack/phetcommon";
import { Node, Rectangle, Text } from "scenerystack/scenery";
import { ResetAllButton } from "scenerystack/scenery-phet";
import { ScreenView, type ScreenViewOptions } from "scenerystack/sim";
import { FlatAppearanceStrategy, RectangularPushButton } from "scenerystack/sun";
import { Utterance } from "scenerystack/utterance-queue";
import { FLAT_RESET_ALL_BUTTON_OPTIONS } from "../../common/QubitSketchButtonOptions.js";
import { StringManager } from "../../i18n/StringManager.js";
import QubitSketchColors from "../../QubitSketchColors.js";
import { SCREEN_VIEW_MARGIN } from "../../QubitSketchConstants.js";
import { FONTS } from "../../QubitSketchFonts.js";
import type { Grid } from "../model/CircuitGrid.js";
import type { QubitSketchModel } from "../model/QubitSketchModel.js";
import { CIRCUIT_CANVAS_HEIGHT, CIRCUIT_CANVAS_WIDTH, CircuitCanvas } from "./CircuitCanvas.js";
import { CircuitDescriber } from "./CircuitDescriber.js";
import { CircuitNoticeNode } from "./CircuitNoticeNode.js";
import { CircuitScreenSummaryContent } from "./CircuitScreenSummaryContent.js";
import { ExampleCircuitsComboBox } from "./ExampleCircuitsComboBox.js";
import { GateInspectorNode } from "./GateInspectorNode.js";
import { GatePalettePanel } from "./GatePalettePanel.js";
import { InspectControlNode } from "./InspectControlNode.js";
import { createQasmDialogOpener } from "./QasmDialog.js";
import { QubitCountControl } from "./QubitCountControl.js";
import { SimulationPanel } from "./SimulationPanel.js";
import { attachUndoRedoKeyboardShortcuts } from "./undoRedoKeyboardShortcuts.js";

export type CircuitScreenViewOptions = ScreenViewOptions;

export class CircuitScreenView extends ScreenView {
  private readonly simulationPanel: SimulationPanel;

  public constructor(model: QubitSketchModel, providedOptions?: CircuitScreenViewOptions) {
    const describer = new CircuitDescriber();
    const options = optionize<CircuitScreenViewOptions, EmptySelfOptions, ScreenViewOptions>()(
      {
        screenSummaryContent: new CircuitScreenSummaryContent(model, describer),
      },
      providedOptions,
    );
    super(options);

    // ── Background ────────────────────────────────────────────────────────────
    const background = new Rectangle(0, 0, this.layoutBounds.width, this.layoutBounds.height, {
      fill: QubitSketchColors.backgroundColorProperty,
    });
    this.addChild(background);

    // ── Circuit canvas ────────────────────────────────────────────────────────
    // Created first so the palette can use it as a drag-and-drop drop target.
    const circuitCanvas = new CircuitCanvas(model, describer);

    // Layer that floating drag previews are added to (kept on top of everything).
    const dragLayer = new Node({ pickable: false });
    // Layer for hover tooltips (kept above everything else).
    const tooltipLayer = new Node({ pickable: false });
    // Layer for the Example-circuits dropdown list. Unlike the layers above it must stay
    // interactive (the list items are clickable), so it is not pickable:false.
    const popupLayer = new Node();

    // ── Gate palette (left side) ──────────────────────────────────────────────
    const palette = new GatePalettePanel(model, {
      dragLayer,
      dropTarget: circuitCanvas,
      overlayLayer: tooltipLayer,
    });
    palette.left = SCREEN_VIEW_MARGIN;
    palette.centerY = this.layoutBounds.centerY;
    this.addChild(palette);

    // ── Simulation panel (right side) ─────────────────────────────────────────
    const simulationPanel = new SimulationPanel(model, describer);
    simulationPanel.right = this.layoutBounds.maxX - SCREEN_VIEW_MARGIN;
    simulationPanel.top = SCREEN_VIEW_MARGIN;
    this.addChild(simulationPanel);
    this.simulationPanel = simulationPanel;

    // ── Qubit count control (above circuit) ───────────────────────────────────
    const qubitControlNode = new QubitCountControl(model);

    // Position circuit canvas: centered horizontally between the palette and the panel
    const availableLeft = palette.right + SCREEN_VIEW_MARGIN;
    const availableRight = simulationPanel.left - SCREEN_VIEW_MARGIN;
    const circuitX = availableLeft + (availableRight - availableLeft - CIRCUIT_CANVAS_WIDTH) / 2;
    circuitCanvas.x = circuitX;
    circuitCanvas.y = this.layoutBounds.centerY - CIRCUIT_CANVAS_HEIGHT / 2 + 20;

    qubitControlNode.left = circuitCanvas.x;
    qubitControlNode.bottom = circuitCanvas.y - 12;

    this.addChild(qubitControlNode);
    this.addChild(circuitCanvas);

    // ── Example circuits dropdown (above the qubit-count row) ─────────────────
    const examplesCombo = new ExampleCircuitsComboBox(model, popupLayer);
    examplesCombo.left = circuitCanvas.x;
    examplesCombo.bottom = qubitControlNode.top - 8;
    this.addChild(examplesCombo);

    // ── Notice about a refused edit or an unreadable link (above the examples) ─
    const noticeNode = new CircuitNoticeNode(model, CIRCUIT_CANVAS_WIDTH);
    noticeNode.left = circuitCanvas.x;
    noticeNode.bottom = examplesCombo.top - 14;
    this.addChild(noticeNode);

    // ── Undo / redo (next to the qubit-count control) ─────────────────────────
    // Shared styling: a flat (un-gradiented) look, a vivid enabled fill that stands out from
    // the background, and a dark disabled fill so a disabled button stays muted instead of
    // glaring white.
    const buttonAppearance = {
      baseColor: QubitSketchColors.buttonColorProperty,
      disabledColor: QubitSketchColors.buttonDisabledColorProperty,
      buttonAppearanceStrategy: FlatAppearanceStrategy,
    } as const;
    const a11y = StringManager.getInstance().getCircuitA11yStrings();
    const a11yControls = a11y.controls;
    const circuitUtterance = new Utterance();
    const inspectUtterance = new Utterance();
    const circuitListener = (circuit: Grid, previous: Grid | null): void => {
      if (previous !== null) {
        circuitUtterance.alert = `${describer.edit(circuit, previous)} ${describer.state(model)}`;
        this.addAccessibleContextResponse(circuitUtterance);
      }
    };
    const qubitCountListener = (count: number): void => {
      circuitUtterance.alert = `${describer.size(count)} ${describer.state(model)}`;
      this.addAccessibleContextResponse(circuitUtterance);
    };
    const inspectListener = (step: number | null): void => {
      inspectUtterance.alert =
        step === null
          ? a11y.responses.inspectLiveStringProperty
          : StringUtils.fillIn(a11y.responses.inspectStepPatternStringProperty.value, {
              step,
              depth: model.circuitDepthProperty.value,
            });
      this.addAccessibleContextResponse(inspectUtterance);
    };
    model.circuitProperty.lazyLink(circuitListener);
    model.qubitCountProperty.lazyLink(qubitCountListener);
    model.inspectStepProperty.lazyLink(inspectListener);
    this.disposeEmitter.addListener(() => {
      model.circuitProperty.unlink(circuitListener);
      model.qubitCountProperty.unlink(qubitCountListener);
      model.inspectStepProperty.unlink(inspectListener);
    });
    const undoButton = new RectangularPushButton({
      ...buttonAppearance,
      content: new Text(StringManager.getInstance().getGlyphStrings().undoStringProperty, {
        font: FONTS.toolbarGlyph,
        fill: QubitSketchColors.textColorProperty,
      }),
      listener: () => model.undo(),
      enabledProperty: model.canUndoProperty,
      accessibleName: a11yControls.undoStringProperty,
    });
    const redoButton = new RectangularPushButton({
      ...buttonAppearance,
      content: new Text(StringManager.getInstance().getGlyphStrings().redoStringProperty, {
        font: FONTS.toolbarGlyph,
        fill: QubitSketchColors.textColorProperty,
      }),
      listener: () => model.redo(),
      enabledProperty: model.canRedoProperty,
      accessibleName: a11yControls.redoStringProperty,
    });
    undoButton.left = qubitControlNode.right + 24;
    undoButton.centerY = qubitControlNode.centerY;
    redoButton.left = undoButton.right + 6;
    redoButton.centerY = qubitControlNode.centerY;
    this.addChild(undoButton);
    this.addChild(redoButton);

    // ── Step-through inspect transport (right of undo/redo) ───────────────────
    const inspectControl = new InspectControlNode(model);
    inspectControl.left = redoButton.right + 24;
    inspectControl.centerY = qubitControlNode.centerY;
    this.addChild(inspectControl);

    // Keyboard: Ctrl/Cmd+Z = undo, Ctrl+Y or Ctrl/Cmd+Shift+Z = redo. The shortcut
    // lives on the global `window`, so it must be removed when this view is disposed
    // or `window` would retain the listener (and, through it, the model) forever.
    // Joist hides this view from the PDOM while a dialog is open.
    this.disposeEmitter.addListener(attachUndoRedoKeyboardShortcuts(model, () => this.pdomVisible));

    // ── Rotation-gate angle inspector (below the circuit) ─────────────────────
    const inspector = new GateInspectorNode(model);
    inspector.left = circuitCanvas.x;
    inspector.top = circuitCanvas.y + CIRCUIT_CANVAS_HEIGHT + 16;
    this.addChild(inspector);

    // ── Reset All button ──────────────────────────────────────────────────────
    const resetAllButton = new ResetAllButton({
      ...FLAT_RESET_ALL_BUTTON_OPTIONS,
      listener: () => {
        model.reset();
        this.reset();
      },
      right: availableRight,
      bottom: this.layoutBounds.maxY - SCREEN_VIEW_MARGIN,
      accessibleName: a11yControls.resetAllStringProperty,
    });
    this.addChild(resetAllButton);

    // ── OpenQASM export/import (left of Reset All) ───────────────
    const openQasmDialog = createQasmDialogOpener(model);
    const qasmButton = new RectangularPushButton({
      ...buttonAppearance,
      content: new Text(StringManager.getInstance().getQasmStrings().buttonStringProperty, {
        font: FONTS.panelTitle,
        fill: QubitSketchColors.textColorProperty,
      }),
      listener: openQasmDialog,
      accessibleName: a11yControls.openQasmStringProperty,
      accessibleHelpText: a11yControls.openQasmHelpTextStringProperty,
    });
    qasmButton.right = resetAllButton.left - 16;
    qasmButton.centerY = resetAllButton.centerY;
    this.addChild(qasmButton);

    // Drag previews, tooltips, and the dropdown list float above all other content.
    this.addChild(dragLayer);
    this.addChild(tooltipLayer);
    this.addChild(popupLayer);

    // ── Accessibility: keyboard / reading traversal order ───────────────────────
    // Deterministic Tab/reading order: tools, qubit count, the circuit grid,
    // the angle slider, examples, undo/redo, inspect controls, readouts, export, and Reset All last.
    // ScreenView throws if you set pdomOrder on itself, so use a wrapper Node.
    this.addChild(
      new Node({
        pdomOrder: [
          noticeNode,
          palette,
          qubitControlNode,
          circuitCanvas,
          inspector,
          examplesCombo,
          undoButton,
          redoButton,
          inspectControl,
          simulationPanel,
          qasmButton,
          resetAllButton,
        ],
      }),
    );
  }

  public reset(): void {
    // The rest of the view follows the model.
    this.simulationPanel.reset();
  }

  public override step(_dt: number): void {
    // No per-frame animation.
  }
}
