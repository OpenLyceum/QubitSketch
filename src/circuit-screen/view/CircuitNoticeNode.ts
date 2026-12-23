/**
 * CircuitNoticeNode.ts
 *
 * One line of text that says why the last action did nothing: a placement the column rules refuse,
 * or a shared link that could not be read. It appears and is announced when the model reports a
 * notice, and disappears at the next edit or tool change.
 */
import { DerivedProperty } from "scenerystack/axon";
import { Text } from "scenerystack/scenery";
import { StringManager } from "../../i18n/StringManager.js";
import QubitSketchColors from "../../QubitSketchColors.js";
import { FONTS } from "../../QubitSketchFonts.js";
import type { QubitSketchModel } from "../model/QubitSketchModel.js";

export class CircuitNoticeNode extends Text {
  public constructor(model: QubitSketchModel, maxWidth: number) {
    const strings = StringManager.getInstance().getNoticesStrings();
    const messageProperty = new DerivedProperty(
      [
        model.noticeProperty,
        strings.controlledColumnStringProperty,
        strings.swapColumnStringProperty,
        strings.hiddenWireStringProperty,
        strings.invalidLinkStringProperty,
      ],
      (notice, controlledColumn, swapColumn, hiddenWire, invalidLink) => {
        if (notice === null) {
          return "";
        }
        if (notice.kind === "invalidLink") {
          return invalidLink;
        }
        const reason = notice.kind === "swapColumn" ? swapColumn : controlledColumn;
        return notice.onHiddenWire ? `${reason} ${hiddenWire}` : reason;
      },
    );

    super(messageProperty, {
      font: FONTS.control,
      fill: QubitSketchColors.noticeTextColorProperty,
      maxWidth,
      // Readable on the page too, since a notice raised while loading comes before any announcement.
      tagName: "p",
      innerContent: messageProperty,
      visibleProperty: new DerivedProperty([model.noticeProperty], (notice) => notice !== null),
    });

    // Linked to the notice, not the message, so a repeated refusal is announced again.
    model.noticeProperty.lazyLink((notice) => {
      if (notice !== null) {
        this.addAccessibleContextResponse(messageProperty.value);
      }
    });
  }
}
