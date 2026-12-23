/**
 * GateInspectorNode.ts
 *
 * A small panel that edits the rotation angle of the currently selected parametrized
 * gate (Rx / Ry / Rz). It is hidden unless `model.selectedCellProperty` points at a
 * paramGate cell; dragging the slider rewrites that cell's angle, which re-simulates
 * the circuit automatically through the model's DerivedProperty chain.
 */
import { DerivedProperty, NumberProperty } from "scenerystack/axon";
import { Dimension2, moduloBetweenDown, Range, roundSymmetric, toFixed } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import { Text, VBox } from "scenerystack/scenery";
import { HSlider, Panel } from "scenerystack/sun";
import { StringManager } from "../../i18n/StringManager.js";
import QubitSketchColors from "../../QubitSketchColors.js";
import { FONTS } from "../../QubitSketchFonts.js";
import type { QubitSketchModel } from "../model/QubitSketchModel.js";
import { formatDegrees } from "./displayUtils.js";
import { rotationLabel } from "./GateNode.js";

/**
 * The slider works in degrees and spans two full turns, because θ and θ + 360° differ by a sign
 * that a controlled rotation makes visible. Angles 720° apart are identical, so every stored angle
 * has an exact equivalent in this range.
 */
const ANGLE_RANGE = new Range(-360, 360);
const MAJOR_TICK_SPACING = 90;
const MINOR_TICK_SPACING = 45;
/** A pointer this close (degrees) to a tick snaps to it. */
const TICK_SNAP_DISTANCE = 5;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/** The angle (radians) in degrees, moved by whole double turns into the slider's range. */
function toSliderDegrees(theta: number): number {
  // Trim the rounding error of π so that 90° reads back as exactly 90.
  const degrees = Number(toFixed((theta * 180) / Math.PI, 6));
  return ANGLE_RANGE.contains(degrees) ? degrees : moduloBetweenDown(degrees, ANGLE_RANGE.min, ANGLE_RANGE.max);
}

/** Rounds a pointer position to a whole degree, or to a tick if one is near. */
function snapDegrees(degrees: number): number {
  const tick = roundSymmetric(degrees / MINOR_TICK_SPACING) * MINOR_TICK_SPACING;
  return Math.abs(degrees - tick) <= TICK_SNAP_DISTANCE ? tick : roundSymmetric(degrees);
}

export class GateInspectorNode extends Panel {
  public constructor(model: QubitSketchModel) {
    const angleProperty = new NumberProperty(90, { range: ANGLE_RANGE });
    const angleStringProperty = StringManager.getInstance().getInspectorStrings().angleStringProperty;
    const a11yControls = StringManager.getInstance().getCircuitA11yStrings().controls;

    const titleText = new Text("", {
      font: FONTS.inspectorTitle,
      fill: QubitSketchColors.textColorProperty,
    });

    const valueStringProperty = new DerivedProperty(
      [angleProperty, angleStringProperty],
      (degrees, label) => `${label}: ${formatDegrees(toRadians(degrees))}°`,
    );
    const valueText = new Text(valueStringProperty, {
      font: FONTS.body,
      fill: QubitSketchColors.textColorProperty,
    });

    const slider = new HSlider(angleProperty, ANGLE_RANGE, {
      accessibleName: angleStringProperty,
      accessibleHelpText: a11yControls.angleHelpTextStringProperty,
      pdomCreateAriaValueText: () =>
        StringUtils.fillIn(a11yControls.angleValuePatternStringProperty.value, {
          degrees: formatDegrees(toRadians(angleProperty.value)),
        }),
      pdomDependencies: [a11yControls.angleValuePatternStringProperty],
      keyboardStep: 15,
      shiftKeyboardStep: 1,
      pageKeyboardStep: 45,
      roundToStepSize: true,
      constrainValue: snapDegrees,
      endDrag: () => model.endThetaEdit(),
      trackSize: new Dimension2(330, 4),
      thumbSize: new Dimension2(14, 26),
      majorTickLength: 18,
      majorTickStroke: QubitSketchColors.textColorProperty,
      minorTickLength: 8,
      minorTickStroke: QubitSketchColors.textColorProperty,
    });

    for (let degrees = ANGLE_RANGE.min; degrees <= ANGLE_RANGE.max; degrees += MINOR_TICK_SPACING) {
      if (degrees % MAJOR_TICK_SPACING === 0) {
        slider.addMajorTick(
          degrees,
          new Text(`${formatDegrees(toRadians(degrees))}°`, {
            font: FONTS.tick,
            fill: QubitSketchColors.textColorProperty,
          }),
        );
      } else {
        slider.addMinorTick(degrees);
      }
    }

    const content = new VBox({ align: "left", spacing: 6, children: [titleText, valueText, slider] });

    super(content, {
      fill: QubitSketchColors.panelBackgroundColorProperty,
      stroke: QubitSketchColors.panelBorderColorProperty,
      cornerRadius: 8,
      xMargin: 12,
      yMargin: 10,
    });

    // Loading a cell's angle into the slider must not echo back as an edit.
    let suppressWrite = false;

    model.selectedCellProperty.link((sel) => {
      const cell = sel === null ? undefined : model.circuitProperty.value[sel.qubit]?.[sel.step];
      if (cell !== undefined && cell.kind === "paramGate") {
        this.visible = true;
        titleText.string = rotationLabel(cell.axis);
        suppressWrite = true;
        angleProperty.value = toSliderDegrees(cell.theta);
        suppressWrite = false;
      } else {
        this.visible = false;
      }
    });

    angleProperty.lazyLink((degrees) => {
      if (suppressWrite) {
        return;
      }
      const sel = model.selectedCellProperty.value;
      if (sel !== null) {
        model.setCellTheta(sel.qubit, sel.step, toRadians(degrees));
      }
    });
  }
}
