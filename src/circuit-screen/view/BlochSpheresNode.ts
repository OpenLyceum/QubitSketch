/**
 * BlochSpheresNode.ts
 *
 * The Bloch-sphere display: one large, interactive 3D sphere for the focused
 * qubit, plus a row of small thumbnails (one per qubit), a radio group that picks the focus.
 *
 * Each sphere is an orthographic 3D projection (see BlochSphereNode). Dragging
 * the large sphere rotates a single shared camera (azimuth + elevation), so the
 * big sphere and every thumbnail spin together — a genuine "rotate the 3D view"
 * interaction rather than the old flat 2D projection.
 *
 * When a qubit is entangled its reduced state is mixed: the arrow shrinks toward
 * the center (shown as a dot), a direct cue that "this qubit alone no longer has
 * a definite state."
 */

import { Multilink, NumberProperty, PatternStringProperty, type ReadOnlyProperty } from "scenerystack/axon";
import type { Vector3 } from "scenerystack/dot";
import { Shape } from "scenerystack/kite";
import { Circle, HStrut, Node, RichDragListener, Text, VBox } from "scenerystack/scenery";
import { RectangularRadioButtonGroup } from "scenerystack/sun";
import { MAX_QUBITS } from "../../common/model/GateType.js";
import { StringManager } from "../../i18n/StringManager.js";
import QubitSketchColors from "../../QubitSketchColors.js";
import { FONTS } from "../../QubitSketchFonts.js";
import { BlochSphereNode } from "./BlochSphereNode.js";

const BIG_RADIUS = 46;
const THUMB_RADIUS = 11;
const THUMB_SPACING = 2;
const SECTION_GAP = 6;
// Initial camera: looking from slightly off-axis and above the equator so all
// three axes are visible (azimuth ≈ −36°, elevation ≈ 20°).
const INITIAL_AZIMUTH = -Math.PI / 5;
const INITIAL_ELEVATION = Math.PI / 9;
const ROTATE_SPEED = 0.01; // radians of camera rotation per pixel dragged
const MIN_ELEVATION = -1.45; // clamp near ±83° to avoid looking straight down the pole
const MAX_ELEVATION = 1.45;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export class BlochSpheresNode extends Node {
  private readonly blochVectorsProperty: ReadOnlyProperty<Vector3[]>;
  private readonly availableWidth: number;

  // View-only camera + focus state (shared by the big sphere and all thumbnails).
  private readonly selectedQubitProperty = new NumberProperty(0);
  private readonly azimuthProperty = new NumberProperty(INITIAL_AZIMUTH);
  private readonly elevationProperty = new NumberProperty(INITIAL_ELEVATION);

  private readonly bigSphere: BlochSphereNode;
  private readonly bigLabel: Text;
  private readonly thumbs: BlochSphereNode[] = [];

  public constructor(
    blochVectorsProperty: ReadOnlyProperty<Vector3[]>,
    qubitCountProperty: ReadOnlyProperty<number>,
    width: number,
  ) {
    super();
    this.blochVectorsProperty = blochVectorsProperty;
    this.availableWidth = width;
    const qubitIndexPatternProperty = StringManager.getInstance().getQubitLabelStrings().indexPatternStringProperty;
    const a11yControls = StringManager.getInstance().getCircuitA11yStrings().controls;
    // Keeps the panel section the same width (and the sphere centred) for every qubit count.
    this.addChild(new HStrut(width));

    // ── Large focused sphere ──────────────────────────────────────────────────
    this.bigSphere = new BlochSphereNode({ radius: BIG_RADIUS, detailed: true });
    this.bigSphere.centerX = width / 2;
    this.bigSphere.centerY = BIG_RADIUS + 2;
    this.addChild(this.bigSphere);

    // Transparent disc over the big sphere captures drags (the sphere's own parts
    // are non-pickable so they never steal the pointer).
    const dragArea = new Circle(BIG_RADIUS, {
      centerX: width / 2,
      centerY: BIG_RADIUS + 2,
      fill: "rgba(0,0,0,0)",
      cursor: "pointer",
      tagName: "div",
      focusable: true,
      focusHighlight: Shape.circle(0, 0, BIG_RADIUS + 5),
      accessibleName: a11yControls.blochSphereStringProperty,
      accessibleHelpText: a11yControls.blochSphereHelpTextStringProperty,
    });
    const rotateCamera = (delta: { x: number; y: number }): void => {
      this.azimuthProperty.value += delta.x * ROTATE_SPEED;
      this.elevationProperty.value = clamp(
        this.elevationProperty.value - delta.y * ROTATE_SPEED,
        MIN_ELEVATION,
        MAX_ELEVATION,
      );
    };
    dragArea.addInputListener(
      new RichDragListener({
        dragListenerOptions: {
          drag: (_event, listener) => {
            rotateCamera(listener.modelDelta);
          },
        },
        keyboardDragListenerOptions: {
          dragSpeed: 200,
          shiftDragSpeed: 80,
          drag: (_event, listener) => {
            rotateCamera(listener.modelDelta);
          },
        },
      }),
    );
    this.addChild(dragArea);

    // "qN" caption naming the focused qubit. The index is a pattern value so the
    // label is not built by concatenating a localized string.
    const focusedLabelProperty = new PatternStringProperty(qubitIndexPatternProperty, {
      index: this.selectedQubitProperty,
    });
    this.bigLabel = new Text(focusedLabelProperty, {
      font: FONTS.blochLabel,
      fill: QubitSketchColors.textColorProperty,
      centerX: width / 2,
      top: this.bigSphere.bottom + 2,
    });
    this.addChild(this.bigLabel);

    // ── Thumbnail strip ───────────────────────────────────────────────────────
    const thumbGroup = new RectangularRadioButtonGroup(
      this.selectedQubitProperty,
      Array.from({ length: MAX_QUBITS }, (_, q) => ({
        value: q,
        createNode: () => {
          const sphere = new BlochSphereNode({ radius: THUMB_RADIUS });
          this.thumbs.push(sphere);
          const label = new Text(new PatternStringProperty(qubitIndexPatternProperty, { index: q }), {
            font: FONTS.monoTick,
            fill: QubitSketchColors.textColorProperty,
          });
          return new VBox({ spacing: 1, children: [sphere, label] });
        },
        options: {
          accessibleName: new PatternStringProperty(a11yControls.blochSelectorItemPatternStringProperty, { qubit: q }),
        },
      })),
      {
        orientation: "horizontal",
        spacing: THUMB_SPACING,
        accessibleName: a11yControls.blochSelectorStringProperty,
        radioButtonOptions: {
          baseColor: QubitSketchColors.panelBackgroundColorProperty,
          xMargin: 4,
          yMargin: 2,
          buttonAppearanceStrategyOptions: {
            selectedStroke: QubitSketchColors.selectedToolHighlightColorProperty,
            selectedLineWidth: 2,
            deselectedStroke: null,
            deselectedButtonOpacity: 1,
          },
          contentAppearanceStrategyOptions: { deselectedContentOpacity: 1 },
        },
      },
    );
    thumbGroup.top = this.bigLabel.bottom + SECTION_GAP;
    this.addChild(thumbGroup);

    qubitCountProperty.link((count) => {
      // Keep the focus in range when the count shrinks.
      this.selectedQubitProperty.value = Math.min(this.selectedQubitProperty.value, count - 1);
      for (let q = 0; q < MAX_QUBITS; q++) {
        thumbGroup.getButtonForValue(q).visible = q < count;
      }
      thumbGroup.centerX = width / 2;
    });
    // Re-render every sphere whenever the state, focus, or camera changes.
    Multilink.multilink(
      [blochVectorsProperty, this.selectedQubitProperty, this.azimuthProperty, this.elevationProperty],
      () => this.updateAll(),
    );
  }

  /** Restores the initial camera and shows qubit 0. */
  public reset(): void {
    this.selectedQubitProperty.reset();
    this.azimuthProperty.reset();
    this.elevationProperty.reset();
  }

  /** Renders the big sphere and every thumbnail from the current state + camera. */
  private updateAll(): void {
    const vectors = this.blochVectorsProperty.value;
    const azimuth = this.azimuthProperty.value;
    const elevation = this.elevationProperty.value;
    const selected = this.selectedQubitProperty.value;

    this.bigSphere.render(vectors[selected] ?? null, azimuth, elevation);
    this.bigLabel.centerX = this.availableWidth / 2;

    for (const [q, sphere] of this.thumbs.entries()) {
      sphere.render(vectors[q] ?? null, azimuth, elevation);
    }
  }
}
