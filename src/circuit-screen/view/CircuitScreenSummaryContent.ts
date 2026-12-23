/**
 * CircuitScreenSummaryContent.ts
 *
 * Accessible screen summary (SceneryStack Interactive Description). Describes the
 * circuit play area and controls, gives an interaction hint, and exposes a LIVE
 * "current details" paragraph derived from the model: the number of qubits, the gates
 * in each step, and the basis states that result.
 *
 * Follows the OpenLyceum accessibility convention; see the canonical
 * SceneryStackTemplate/SimScreenSummaryContent.ts.
 */
import { DerivedProperty } from "scenerystack/axon";
import { ScreenSummaryContent } from "scenerystack/sim";
import { StringManager } from "../../i18n/StringManager.js";
import type { QubitSketchModel } from "../model/QubitSketchModel.js";
import type { CircuitDescriber } from "./CircuitDescriber.js";

export class CircuitScreenSummaryContent extends ScreenSummaryContent {
  public constructor(model: QubitSketchModel, describer: CircuitDescriber) {
    const a11y = StringManager.getInstance().getCircuitA11yStrings();

    super({
      playAreaContent: a11y.screenSummary.playAreaStringProperty,
      controlAreaContent: a11y.screenSummary.controlAreaStringProperty,
      currentDetailsContent: DerivedProperty.deriveAny(
        [
          model.circuitProperty,
          model.probabilitiesProperty,
          model.inspectStepProperty,
          model.circuitDepthProperty,
          ...describer.stringProperties,
        ],
        () => describer.currentDetails(model),
      ),
      interactionHintContent: a11y.screenSummary.interactionHintStringProperty,
    });
  }
}
