/**
 * SimulationPanel.ts
 *
 * The live-simulation readout shown to the right of the circuit. It hosts the
 * state displays, each driven by a DerivedProperty on the model so they update
 * automatically whenever the circuit changes. Nothing here computes physics —
 * that all lives in QuantumSimulator.ts.
 */

import { DerivedProperty, type ReadOnlyProperty } from "scenerystack/axon";
import { HBox, Node, Text, VBox } from "scenerystack/scenery";
import { Panel } from "scenerystack/sun";
import { StringManager } from "../../i18n/StringManager.js";
import QubitSketchColors from "../../QubitSketchColors.js";
import { FONTS } from "../../QubitSketchFonts.js";
import type { QubitSketchModel } from "../model/QubitSketchModel.js";
import { AmplitudeTableNode } from "./AmplitudeTableNode.js";
import { BlochSpheresNode } from "./BlochSpheresNode.js";
import type { CircuitDescriber } from "./CircuitDescriber.js";
import { DisplayedStates } from "./DisplayedStates.js";
import { MeasurementHistogramNode } from "./MeasurementHistogramNode.js";
import { ProbabilityBarsNode } from "./ProbabilityBarsNode.js";
import { StatePager } from "./StatePager.js";

const SIM_PANEL_CONTENT_WIDTH = 280;

// Fixed display heights so the stacked panel always fits the screen; the list
// displays auto-scale their row height to these boxes.
const PROBABILITY_BOX_HEIGHT = 96;
const AMPLITUDE_BOX_HEIGHT = 104;
const MEASUREMENT_BOX_HEIGHT = 84;

export class SimulationPanel extends Panel {
  private readonly displayedStates: DisplayedStates;
  private readonly blochSpheres: BlochSpheresNode;

  public constructor(model: QubitSketchModel, describer: CircuitDescriber) {
    const strings = StringManager.getInstance();
    const titles = strings.getDisplayStrings();

    const displayedStates = new DisplayedStates(model.stateVectorProperty);
    const { pageProperty } = displayedStates;
    const blochSpheres = new BlochSpheresNode(
      model.blochVectorsProperty,
      model.qubitCountProperty,
      SIM_PANEL_CONTENT_WIDTH,
    );

    // Text equivalents of the graphical readouts. They cover every state, not just the shown page.
    const probabilitiesDescriptionProperty = DerivedProperty.deriveAny(
      [
        model.probabilitiesProperty,
        model.inspectStepProperty,
        model.circuitDepthProperty,
        ...describer.stringProperties,
      ],
      () => describer.state(model, model.probabilitiesProperty.value.length),
    );
    const amplitudesDescriptionProperty = DerivedProperty.deriveAny(
      [model.stateVectorProperty, ...describer.stringProperties],
      () => describer.amplitudes(model.stateVectorProperty.value),
    );
    const blochDescriptionProperty = DerivedProperty.deriveAny(
      [model.blochVectorsProperty, ...describer.stringProperties],
      () => describer.blochVectors(model.blochVectorsProperty.value),
    );

    const content = new VBox({
      align: "left",
      spacing: 10,
      children: [
        section(
          titles.probabilitiesStringProperty,
          new ProbabilityBarsNode(pageProperty, SIM_PANEL_CONTENT_WIDTH, PROBABILITY_BOX_HEIGHT),
          probabilitiesDescriptionProperty,
          new StatePager(displayedStates),
        ),
        section(
          titles.amplitudesStringProperty,
          new AmplitudeTableNode(pageProperty, SIM_PANEL_CONTENT_WIDTH, AMPLITUDE_BOX_HEIGHT),
          amplitudesDescriptionProperty,
        ),
        section(titles.blochStringProperty, blochSpheres, blochDescriptionProperty),
        section(
          titles.measurementStringProperty,
          new MeasurementHistogramNode(
            model.probabilitiesProperty,
            pageProperty,
            describer,
            SIM_PANEL_CONTENT_WIDTH,
            MEASUREMENT_BOX_HEIGHT,
          ),
        ),
      ],
    });

    super(content, {
      fill: QubitSketchColors.panelBackgroundColorProperty,
      stroke: QubitSketchColors.panelBorderColorProperty,
      cornerRadius: 8,
      xMargin: 12,
      yMargin: 9,
    });
    this.displayedStates = displayedStates;
    this.blochSpheres = blochSpheres;
  }

  /** Resets the state the panel owns: the state page, the Bloch camera and the shown qubit. */
  public reset(): void {
    this.displayedStates.reset();
    this.blochSpheres.reset();
  }
}

/**
 * Wraps a display node with a bold section title above it, an optional control beside the title,
 * and an optional text equivalent for assistive technology.
 */
function section(
  titleProperty: ReadOnlyProperty<string>,
  body: Node,
  descriptionProperty?: ReadOnlyProperty<string>,
  titleControl?: Node,
): Node {
  const title = new Text(titleProperty, {
    font: FONTS.panelTitle,
    fill: QubitSketchColors.textColorProperty,
  });
  return new VBox({
    align: "left",
    spacing: 4,
    tagName: "div",
    accessibleHeading: titleProperty,
    children: [
      titleControl === undefined ? title : new HBox({ spacing: 14, children: [title, titleControl] }),
      ...(descriptionProperty === undefined ? [] : [new Node({ accessibleParagraph: descriptionProperty })]),
      body,
    ],
  });
}
