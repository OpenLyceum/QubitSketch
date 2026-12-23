/**
 * circuit-editing.spec.ts
 *
 * Browser checks for paths the unit tests cannot reach: real pointer and touch input on the QASM
 * text boxes, keyboard editing through the parallel DOM, and the layout of the readout panel.
 */
import { expect, type Page, test } from "@playwright/test";
import type { Node } from "scenerystack/scenery";
import type { QubitSketchModel } from "../../src/circuit-screen/model/QubitSketchModel.js";

type SimulationWindow = {
  phet: { joist: { sim: { selectedScreenProperty: { value: { model: QubitSketchModel; view: Node } } } } };
};

async function open(page: Page, query = ""): Promise<void> {
  await page.goto(`/?ea${query}`);
  await page.getByRole("button", { name: "OpenQASM import and export" }).waitFor({ state: "attached" });
  await page.waitForFunction(() => document.querySelector("#splash-container") === null);
}

/** The content of one circuit cell. */
function cell(page: Page, qubit: number, step: number) {
  return page.evaluate(
    ([q, s]) =>
      (window as unknown as SimulationWindow).phet.joist.sim.selectedScreenProperty.value.model.circuitProperty.value[
        q!
      ]![s!],
    [qubit, step],
  );
}

function circuitButton(page: Page, name: string | RegExp) {
  return page.getByRole("button", { name, exact: typeof name === "string" });
}

/** Opens the QASM dialog and returns its import box. */
async function openDialog(page: Page) {
  await circuitButton(page, "OpenQASM import and export").press("Enter");
  const box = page.locator('textarea[aria-label="OpenQASM program to import"]');
  await expect(box).toBeVisible();
  return box;
}

const PROGRAM = "OPENQASM 2.0; qreg q[2]; x q[1];";

test("a mouse click focuses the import box, and the typed program loads", async ({ page }) => {
  await open(page);
  const box = await openDialog(page);
  await box.click();
  await expect(box).toBeFocused();
  await page.keyboard.type(PROGRAM);
  await expect(box).toHaveValue(PROGRAM);
  await circuitButton(page, "Load").press("Enter");
  await expect.poll(() => cell(page, 1, 0)).toEqual({ kind: "gate", gate: "X" });
});

test.describe("touch", () => {
  test.use({ hasTouch: true });

  test("a tap focuses the import box", async ({ page }) => {
    await open(page);
    const box = await openDialog(page);
    await box.tap();
    await expect(box).toBeFocused();
    await page.keyboard.type("abc");
    await expect(box).toHaveValue("abc");
  });
});

test("Ctrl+Z in the import box undoes the typing, not the circuit", async ({ page }) => {
  await open(page);
  await circuitButton(page, "Qubit 0, step 1: empty").press("Enter");
  const box = await openDialog(page);
  await box.click();
  await page.keyboard.type("abc");
  await page.keyboard.press("Control+z");
  await expect(box).not.toHaveValue("abc");
  // Nor while another control of the dialog has focus.
  await circuitButton(page, "Copy").focus();
  await page.keyboard.press("Control+z");
  await expect.poll(() => cell(page, 0, 0)).toEqual({ kind: "gate", gate: "H" });
});

test("Enter on a rotation opens its angle, which steps by 15 and 1 degrees", async ({ page }) => {
  await open(page);
  await circuitButton(page, /^Rx\(θ\)/).press("Enter");
  await expect(circuitButton(page, /^Rx\(θ\)/)).toHaveAttribute("aria-pressed", "true");
  await circuitButton(page, "Qubit 0, step 1: empty").press("Enter");
  await circuitButton(page, /^Hadamard/).press("Enter");
  await circuitButton(page, "Qubit 1, step 1: empty").press("Enter");
  const slider = page.getByRole("slider", { name: "Angle" });
  await expect(slider).toBeHidden();

  await circuitButton(page, "Qubit 0, step 1: Rx rotation of 90 degrees").press("Enter");
  await expect(slider).toHaveAttribute("aria-valuetext", /^90 degrees/);
  for (let i = 0; i < 3; i++) {
    await slider.press("ArrowLeft");
  }
  await expect(slider).toHaveAttribute("aria-valuetext", /^45 degrees/);
  await slider.press("Shift+ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuetext", /^46 degrees/);
  await expect(circuitButton(page, "Qubit 0, step 1: Rx rotation of 46 degrees")).toBeAttached();
});

test("nudging a negative controlled rotation keeps its turn", async ({ page }) => {
  await open(page);
  const box = await openDialog(page);
  await box.fill("OPENQASM 2.0; qreg q[2]; h q[0]; crz(-pi/4) q[0],q[1];");
  await circuitButton(page, "Load").press("Enter");
  await circuitButton(page, "Qubit 1, step 2: Rz rotation of −45 degrees").press("Enter");
  await page.getByRole("slider", { name: "Angle" }).press("Shift+ArrowRight");
  await expect(circuitButton(page, "Qubit 1, step 2: Rz rotation of −44 degrees")).toBeAttached();
});

test("the qubit count and Bloch sphere can be changed from the keyboard", async ({ page }) => {
  await open(page);
  const add = circuitButton(page, "Add a qubit");
  await add.press("Enter");
  await add.press("Enter");
  await expect(page.getByText("The circuit has 5 qubits.", { exact: false }).first()).toBeAttached();
  await expect(add).toHaveAttribute("aria-disabled", "true");
  await page.getByRole("radio", { name: "Qubit 0" }).press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Qubit 1" })).toBeChecked();
  await circuitButton(page, "Reset All").press("Enter");
  await expect(page.getByRole("radio", { name: "Qubit 0" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Qubit 3" })).toBeHidden();
});

test("a right-click on an empty slot places nothing, and a refused placement is announced", async ({ page }) => {
  await open(page);
  const slot = await page.evaluate(() => {
    const { view } = (window as unknown as SimulationWindow).phet.joist.sim.selectedScreenProperty.value;
    const node = view.getSubtreeNodes().find((n) => n.accessibleName === "Qubit 0, step 1: empty")!;
    return { x: node.globalBounds.centerX, y: node.globalBounds.centerY };
  });
  await page.mouse.click(slot.x, slot.y, { button: "right" });
  await expect.poll(() => cell(page, 0, 0)).toEqual({ kind: "empty" });
  await page.mouse.click(slot.x, slot.y);
  await expect.poll(() => cell(page, 0, 0)).toEqual({ kind: "gate", gate: "H" });

  await circuitButton(page, "Qubit 1, step 1: empty").press("Enter");
  await circuitButton(page, /^Control/).press("Enter");
  await circuitButton(page, "Qubit 2, step 1: empty").press("Enter");
  await expect(page.locator("[aria-live]", { hasText: "A controlled column can hold only one gate." })).toBeAttached();
});

for (const qubits of [3, 4, 5]) {
  test(`with ${qubits} qubits the panel fits and nothing covers it`, async ({ page }) => {
    await open(page, `&qubits=${qubits}`);
    const layout = await page.evaluate(() => {
      const { view } = (window as unknown as SimulationWindow).phet.joist.sim.selectedScreenProperty.value;
      const nodes = view.getSubtreeNodes();
      const named = (name: string) => nodes.find((n) => n.accessibleName === name)!.globalBounds;
      let panel = nodes.find((n) => n.accessibleName === "Measure")!;
      while (panel.parent !== view) {
        panel = panel.parent!;
      }
      const kets = nodes.filter((n) => /^\|[01]+⟩$/.test((n as unknown as { string?: string }).string ?? ""));
      const rows = kets.filter((n) => n.globalBounds.minX < panel.globalBounds.minX + 80);
      const tops = rows.map((n) => n.globalBounds.centerY).sort((a, b) => a - b);
      return {
        covered: ["Reset All", "OpenQASM import and export"].some((name) =>
          named(name).intersectsBounds(panel.globalBounds),
        ),
        bottom: panel.globalBounds.maxY,
        viewBottom: view.localToGlobalBounds((view as unknown as { layoutBounds: typeof panel.bounds }).layoutBounds)
          .maxY,
        rowCount: rows.length,
        closestRows: Math.min(...tops.slice(1).map((top, i) => top - tops[i]!)),
      };
    });
    expect(layout.covered).toBe(false);
    expect(layout.bottom).toBeLessThanOrEqual(layout.viewBottom);
    expect(layout.rowCount).toBe(24);
    expect(layout.closestRows).toBeGreaterThan(8);
  });
}
