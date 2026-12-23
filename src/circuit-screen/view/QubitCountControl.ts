/**
 * QubitCountControl.ts
 *
 * The −/＋ stepper above the circuit: a "−" button, an "N qubits" readout, and a "+" button.
 * Editing routes through model.setQubitCount (clamped, undoable); the readout tracks
 * qubitCountProperty and the active locale.
 */
import { DerivedProperty, type ReadOnlyProperty } from "scenerystack/axon";
import { Dimension2 } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import { Node, Rectangle, Text } from "scenerystack/scenery";
import { FlatAppearanceStrategy, RectangularPushButton } from "scenerystack/sun";
import { MAX_QUBITS, MIN_QUBITS } from "../../common/model/GateType.js";
import { StringManager } from "../../i18n/StringManager.js";
import QubitSketchColors from "../../QubitSketchColors.js";
import { QUBIT_COUNT_CONTROL } from "../../QubitSketchConstants.js";
import { FONTS } from "../../QubitSketchFonts.js";
import type { QubitSketchModel } from "../model/QubitSketchModel.js";

export class QubitCountControl extends Node {
  public constructor(model: QubitSketchModel) {
    super();

    const { BUTTON_SIZE, BUTTON_RADIUS, READOUT_WIDTH, READOUT_HEIGHT, SPACING } = QUBIT_COUNT_CONTROL;

    const strings = StringManager.getInstance();
    const a11yControls = strings.getCircuitA11yStrings().controls;
    const makeButton = (delta: 1 | -1, accessibleName: ReadOnlyProperty<string>): RectangularPushButton => {
      const glyphs = strings.getGlyphStrings();
      return new RectangularPushButton({
        content: new Text(delta < 0 ? glyphs.decrementStringProperty : glyphs.incrementStringProperty, {
          font: FONTS.stepperButton,
          fill: QubitSketchColors.textColorProperty,
        }),
        size: new Dimension2(BUTTON_SIZE, BUTTON_SIZE),
        xMargin: 0,
        yMargin: 0,
        cornerRadius: BUTTON_RADIUS,
        baseColor: QubitSketchColors.buttonColorProperty,
        disabledColor: QubitSketchColors.buttonDisabledColorProperty,
        buttonAppearanceStrategy: FlatAppearanceStrategy,
        listener: () => model.setQubitCount(model.qubitCountProperty.value + delta),
        enabledProperty: new DerivedProperty([model.qubitCountProperty], (count) =>
          delta < 0 ? count > MIN_QUBITS : count < MAX_QUBITS,
        ),
        accessibleName,
      });
    };

    const minusButton = makeButton(-1, a11yControls.removeQubitStringProperty);
    this.addChild(minusButton);

    // Count readout
    const readoutX = BUTTON_SIZE + SPACING;
    const readoutBox = new Rectangle(readoutX, 0, READOUT_WIDTH, READOUT_HEIGHT, {
      fill: QubitSketchColors.slotBackgroundColorProperty,
      stroke: QubitSketchColors.panelBorderColorProperty,
      lineWidth: 1,
      cornerRadius: BUTTON_RADIUS,
      pickable: false,
    });
    this.addChild(readoutBox);

    const qubitSelectorStrings = strings.getQubitSelectorStrings();
    const readoutStringProperty = new DerivedProperty(
      [
        model.qubitCountProperty,
        qubitSelectorStrings.qubitCountSingularPatternStringProperty,
        qubitSelectorStrings.qubitCountPluralPatternStringProperty,
      ],
      (count, singular, plural) => StringUtils.fillIn(count === 1 ? singular : plural, { count }),
    );
    const readoutText = new Text(readoutStringProperty, {
      font: FONTS.control,
      fill: QubitSketchColors.textColorProperty,
      centerX: readoutX + READOUT_WIDTH / 2,
      centerY: BUTTON_SIZE / 2,
      pickable: false,
    });
    this.addChild(readoutText);

    const plusButton = makeButton(1, a11yControls.addQubitStringProperty);
    plusButton.left = readoutX + READOUT_WIDTH + SPACING;
    this.addChild(plusButton);

    // Re-center the readout whenever its text changes (qubit count or locale).
    readoutStringProperty.link(() => {
      readoutText.centerX = readoutX + READOUT_WIDTH / 2;
    });
  }
}
