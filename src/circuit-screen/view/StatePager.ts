/**
 * StatePager.ts
 *
 * The "◀ Rank 1–8 of 32 ▶" control that pages the state lists. Hidden when every basis state
 * already fits.
 */
import { DerivedProperty } from "scenerystack/axon";
import { StringUtils } from "scenerystack/phetcommon";
import { HBox, Text } from "scenerystack/scenery";
import { FlatAppearanceStrategy, RectangularPushButton } from "scenerystack/sun";
import { StringManager } from "../../i18n/StringManager.js";
import QubitSketchColors from "../../QubitSketchColors.js";
import { FONTS } from "../../QubitSketchFonts.js";
import type { DisplayedStates } from "./DisplayedStates.js";

export class StatePager extends HBox {
  public constructor(displayedStates: DisplayedStates) {
    const strings = StringManager.getInstance();
    const glyphs = strings.getGlyphStrings();
    const a11yControls = strings.getCircuitA11yStrings().controls;
    const { pageProperty } = displayedStates;

    const rangeStringProperty = new DerivedProperty(
      [pageProperty, strings.getStatePagerStrings().rangePatternStringProperty],
      (page, pattern) =>
        StringUtils.fillIn(pattern, { first: page.firstRank, last: page.lastRank, total: page.stateCount }),
    );

    const buttonOptions = {
      baseColor: QubitSketchColors.buttonColorProperty,
      disabledColor: QubitSketchColors.buttonDisabledColorProperty,
      buttonAppearanceStrategy: FlatAppearanceStrategy,
      xMargin: 6,
      yMargin: 2,
      touchAreaXDilation: 4,
      touchAreaYDilation: 6,
      accessibleHelpText: a11yControls.statesHelpTextStringProperty,
      accessibleContextResponse: rangeStringProperty,
    } as const;
    const glyph = (property: typeof glyphs.nextStringProperty): Text =>
      new Text(property, { font: FONTS.tick, fill: QubitSketchColors.textColorProperty });

    super({
      spacing: 6,
      children: [
        new RectangularPushButton({
          ...buttonOptions,
          content: glyph(glyphs.previousStringProperty),
          listener: () => displayedStates.turnPage(-1),
          enabledProperty: new DerivedProperty([pageProperty], ({ page }) => page > 0),
          accessibleName: a11yControls.previousStatesStringProperty,
        }),
        new Text(rangeStringProperty, { font: FONTS.captionSmall, fill: QubitSketchColors.textColorProperty }),
        new RectangularPushButton({
          ...buttonOptions,
          content: glyph(glyphs.nextStringProperty),
          listener: () => displayedStates.turnPage(1),
          enabledProperty: new DerivedProperty([pageProperty], ({ page, pageCount }) => page < pageCount - 1),
          accessibleName: a11yControls.nextStatesStringProperty,
        }),
      ],
      visibleProperty: new DerivedProperty([pageProperty], ({ pageCount }) => pageCount > 1),
    });
  }
}
