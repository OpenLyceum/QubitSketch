/**
 * MeasurementHistogramNode.ts
 *
 * A "Measure" button that samples a single outcome from the current probability
 * distribution and tallies it into a histogram, plus a "Clear" button to reset
 * the tally. With enough shots the histogram approaches the probability bars —
 * the link between amplitudes and what you'd actually observe.
 *
 * Pedagogical simplification: this samples the DISPLAYED statevector (the
 * inspect-mode prefix state when inspect is active, the final state otherwise)
 * for display only. It does NOT collapse the state or affect any gates (no
 * mid-circuit measurement). See README limitations. Whenever that distribution
 * changes — a circuit edit, a qubit-count change, or an inspect scrub — the
 * tally is cleared, so the histogram never mixes shots from different
 * distributions.
 */
import { DerivedProperty, Multilink, Property, type ReadOnlyProperty } from "scenerystack/axon";
import { dotRandom, roundSymmetric } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import { Node, Rectangle, Text } from "scenerystack/scenery";
import { FlatAppearanceStrategy, RectangularPushButton } from "scenerystack/sun";
import { Utterance } from "scenerystack/utterance-queue";
import { StringManager } from "../../i18n/StringManager.js";
import QubitSketchColors from "../../QubitSketchColors.js";
import { FONTS } from "../../QubitSketchFonts.js";
import type { CircuitDescriber } from "./CircuitDescriber.js";
import type { StatePage } from "./DisplayedStates.js";
import { basisRowFont, ketLabel } from "./displayUtils.js";

const MAX_ROW_HEIGHT = 16;
const LABEL_WIDTH = 52;
const COUNT_WIDTH = 44;

/** Samples an index from a probability distribution via cumulative sum. */
function sampleOutcome(probabilities: number[]): number {
  const r = dotRandom.nextDouble();
  let acc = 0;
  for (let i = 0; i < probabilities.length; i++) {
    acc += probabilities[i] ?? 0;
    if (r < acc) {
      return i;
    }
  }
  return probabilities.length - 1; // numerical fallback
}

export class MeasurementHistogramNode extends Node {
  public constructor(
    probabilitiesProperty: ReadOnlyProperty<number[]>,
    pageProperty: ReadOnlyProperty<StatePage>,
    describer: CircuitDescriber,
    width: number,
    boxHeight: number,
  ) {
    super();

    const labels = StringManager.getInstance().getButtonStrings();
    const a11y = StringManager.getInstance().getCircuitA11yStrings();
    const measuredUtterance = new Utterance();
    const shotsProperty = new Property<number[]>(new Array(probabilitiesProperty.value.length).fill(0));

    // Any change to the sampled distribution (circuit edit, qubit-count change, inspect scrub)
    // invalidates the old tally, so clear it rather than mixing shots from different circuits.
    probabilitiesProperty.lazyLink((probabilities) => {
      shotsProperty.value = new Array(probabilities.length).fill(0);
    });

    const measureButton = new RectangularPushButton({
      accessibleName: labels.measureStringProperty,
      accessibleHelpText: a11y.controls.measureHelpTextStringProperty,
      content: new Text(labels.measureStringProperty, {
        font: FONTS.body,
        fill: QubitSketchColors.onGateTextColorProperty,
      }),
      baseColor: QubitSketchColors.histogramBarColorProperty,
      buttonAppearanceStrategy: FlatAppearanceStrategy,
      listener: () => {
        const idx = sampleOutcome(probabilitiesProperty.value);
        const next = shotsProperty.value.slice();
        next[idx] = (next[idx] ?? 0) + 1;
        shotsProperty.value = next;
        const n = roundSymmetric(Math.log2(next.length));
        const total = next.reduce((a, b) => a + b, 0);
        measuredUtterance.alert = StringUtils.fillIn(a11y.responses.measuredPatternStringProperty.value, {
          state: ketLabel(idx, n),
          total,
        });
        this.addAccessibleContextResponse(measuredUtterance);
      },
    });

    const clearButton = new RectangularPushButton({
      accessibleName: labels.clearShotsStringProperty,
      accessibleHelpText: a11y.controls.clearShotsHelpTextStringProperty,
      accessibleContextResponse: a11y.responses.shotsClearedStringProperty,
      content: new Text(labels.clearShotsStringProperty, {
        font: FONTS.body,
        fill: QubitSketchColors.onGateTextColorProperty,
      }),
      baseColor: QubitSketchColors.eraserColorProperty,
      buttonAppearanceStrategy: FlatAppearanceStrategy,
      left: measureButton.right + 8,
      listener: () => {
        shotsProperty.value = new Array(shotsProperty.value.length).fill(0);
      },
    });

    this.addChild(measureButton);
    this.addChild(clearButton);

    const shotsStrings = StringManager.getInstance().getShotsStrings();
    const totalStringProperty = new DerivedProperty(
      [
        shotsProperty,
        shotsStrings.zeroStringProperty,
        shotsStrings.singularPatternStringProperty,
        shotsStrings.pluralPatternStringProperty,
      ],
      (shots, zero, singular, plural) => {
        const count = shots.reduce((a, b) => a + b, 0);
        return count === 0 ? zero : StringUtils.fillIn(count === 1 ? singular : plural, { count });
      },
    );
    const totalText = new Text(totalStringProperty, {
      font: FONTS.monoCaption,
      fill: QubitSketchColors.textColorProperty,
      left: clearButton.right + 12,
      centerY: measureButton.centerY,
    });
    this.addChild(totalText);
    this.addChild(
      new Node({
        accessibleParagraph: DerivedProperty.deriveAny(
          [shotsProperty, totalStringProperty, ...describer.stringProperties],
          () => [totalStringProperty.value, describer.shots(shotsProperty.value)].filter((s) => s !== "").join(": "),
        ),
      }),
    );

    const bars = new Node({ y: measureButton.bottom + 8 });
    this.addChild(bars);

    const trackLeft = LABEL_WIDTH;
    const trackWidth = width - LABEL_WIDTH - COUNT_WIDTH;

    Multilink.multilink([shotsProperty, pageProperty], (shots, { rows, qubitCount }) => {
      bars.removeAllChildren();
      const total = shots.reduce((a, b) => a + b, 0);
      const rowHeight = Math.min(MAX_ROW_HEIGHT, boxHeight / rows.length);
      const font = basisRowFont(rowHeight);

      for (const [i, { index }] of rows.entries()) {
        const count = shots[index] ?? 0;
        const fraction = total > 0 ? count / total : 0;
        const y = i * rowHeight;

        bars.addChild(
          new Text(ketLabel(index, qubitCount), {
            font,
            fill: QubitSketchColors.textColorProperty,
            right: LABEL_WIDTH - 6,
            centerY: y + rowHeight / 2,
          }),
        );
        bars.addChild(
          new Rectangle(trackLeft, y + 1, trackWidth, rowHeight - 2, {
            fill: QubitSketchColors.slotBackgroundColorProperty,
            cornerRadius: 2,
          }),
        );
        if (count > 0) {
          bars.addChild(
            new Rectangle(trackLeft, y + 1, Math.max(1, trackWidth * fraction), rowHeight - 2, {
              fill: QubitSketchColors.histogramBarColorProperty,
              cornerRadius: 2,
            }),
          );
        }
        bars.addChild(
          new Text(`${count}`, {
            font,
            fill: QubitSketchColors.textColorProperty,
            left: trackLeft + trackWidth + 6,
            centerY: y + rowHeight / 2,
          }),
        );
      }
    });
  }
}
