// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RecadragePhoto, cadreParDefaut } from "./RecadragePhoto";
import { dimensionsSortie, reduire } from "./reduire-photo";

afterEach(cleanup);

const lire = () => JSON.parse(screen.getByTestId("cadre-photo").getAttribute("data-cadre") ?? "{}");

describe("cadre par défaut", () => {
  it("centré, haut à 4 %, hauteur maximale (photo large)", () => {
    const c = cadreParDefaut(4000, 3000);
    expect(c.h).toBeCloseTo(1);
    expect(c.l).toBeCloseTo(0.6); // 0,8 × 3000 / 4000
    expect(c.x).toBeCloseTo(0.2);
    expect(c.y).toBe(0);
  });
  it("photo haute : haut du cadre à 4 %", () => {
    const c = cadreParDefaut(1000, 2000);
    expect(c.l).toBe(1);
    expect(c.y).toBeCloseTo(0.04);
    expect((c.l * 1000) / (c.h * 2000)).toBeCloseTo(0.8);
  });
});

describe("RecadragePhoto", () => {
  it("affiche le cadre par défaut et se déplace aux flèches, borné", () => {
    render(
      <RecadragePhoto src="blob:x" largeur={4000} hauteur={3000} onValider={() => undefined} />,
    );
    const avant = lire();
    const cadre = screen.getByTestId("cadre-photo");
    fireEvent.keyDown(cadre, { key: "ArrowRight" });
    expect(lire().x).toBeGreaterThan(avant.x);
    for (let i = 0; i < 200; i++) fireEvent.keyDown(cadre, { key: "ArrowLeft" });
    expect(lire().x).toBe(0);
  });
  it("le zoom réduit le cadre et « Valider » rend le cadre courant", () => {
    const valider = vi.fn();
    render(<RecadragePhoto src="blob:x" largeur={1000} hauteur={1250} onValider={valider} />);
    fireEvent.change(screen.getByLabelText("Zoom"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Valider ce cadrage" }));
    expect(valider).toHaveBeenCalledOnce();
    expect(valider.mock.calls[0]![0].l).toBeCloseTo(0.5);
  });
});

describe("reduire", () => {
  function simuler(l: number, h: number) {
    vi.stubGlobal("createImageBitmap", async () => ({ width: l, height: h }));
    const dessin = vi.fn();
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ fillRect: vi.fn(), drawImage: dessin, fillStyle: "" }),
      toBlob: (ok: (b: Blob) => void) => ok(new Blob(["x"], { type: "image/jpeg" })),
    };
    vi.spyOn(document, "createElement").mockReturnValue(canvas as unknown as HTMLElement);
    return { canvas, dessin };
  }
  const f = new File(["x"], "p.png", { type: "image/png" });

  it("avec cadre : sortie exactement 4:5, côté ≥ 400", async () => {
    const { canvas, dessin } = simuler(3000, 2000);
    await reduire(f, { x: 0.1, y: 0.1, l: 0.4, h: 0.75 }); // zone 1200 × 1500 = 4:5
    expect(canvas.width).toBe(1200);
    expect(canvas.height).toBe(1500);
    expect(canvas.width * 5).toBe(canvas.height * 4);
    expect(dessin).toHaveBeenCalledWith(expect.anything(), 300, 200, 1200, 1500, 0, 0, 1200, 1500);
  });
  it("zone trop petite : agrandie à 400 × 500", () => {
    expect(dimensionsSortie(250)).toEqual({ largeur: 400, hauteur: 500, agrandi: true });
    expect(dimensionsSortie(5000)).toEqual({ largeur: 1600, hauteur: 2000, agrandi: false });
  });
  it("sans cadre : photo entière inchangée (côté long ≤ 2048)", async () => {
    const { canvas, dessin } = simuler(4096, 2048);
    await reduire(f);
    expect(canvas.width).toBe(2048);
    expect(canvas.height).toBe(1024);
    expect(dessin).toHaveBeenCalledWith(expect.anything(), 0, 0, 4096, 2048, 0, 0, 2048, 1024);
  });
});
