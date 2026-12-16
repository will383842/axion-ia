// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ChampPhoto } from "./ChampPhoto";
import { RecadragePhoto, cadreParDefaut } from "./RecadragePhoto";
import { dimensionsSortie, reduire } from "./reduire-photo";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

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

describe("aperçu rond", () => {
  function styles(largeur: number, hauteur: number) {
    const { container } = render(
      <RecadragePhoto
        src="blob:x"
        largeur={largeur}
        hauteur={hauteur}
        onValider={() => undefined}
      />,
    );
    const img = container.querySelector(".rounded-full img") as HTMLImageElement;
    return { img, c: lire() };
  }
  it.each([
    ["portrait", 1000, 2000],
    ["paysage", 4000, 3000],
  ])("photo %s : hauteur = hauteur / (l × largeur)", (_n, largeur, hauteur) => {
    const { img, c } = styles(largeur, hauteur);
    expect(parseFloat(img.style.width)).toBeCloseTo(100 / c.l);
    expect(parseFloat(img.style.height)).toBeCloseTo((hauteur * 100) / (c.l * largeur));
    // Le cadre du cercle couvre la même zone que le cadre 4:5 : l'image y garde ses proportions.
    expect(parseFloat(img.style.height) / parseFloat(img.style.width)).toBeCloseTo(
      hauteur / largeur,
    );
  });
});

describe("RecadragePhoto : détection tardive et accessibilité", () => {
  function avecDetecteur() {
    let fin: (
      v: { boundingBox: { x: number; y: number; width: number; height: number } }[],
    ) => void = () => undefined;
    vi.stubGlobal(
      "FaceDetector",
      class {
        detect() {
          return new Promise((ok) => (fin = ok as typeof fin));
        }
      },
    );
    return (v: number) => fin([{ boundingBox: { x: v, y: v, width: 10, height: 10 } }]);
  }
  function rendre() {
    const r = render(
      <RecadragePhoto src="blob:x" largeur={4000} hauteur={3000} onValider={() => undefined} />,
    );
    const img = r.container.querySelector("img") as HTMLImageElement;
    Object.defineProperty(img, "complete", { value: true });
    Object.defineProperty(img, "naturalWidth", { value: 4000 });
    Object.defineProperty(img, "naturalHeight", { value: 3000 });
    return r;
  }
  it("ignore le visage détecté si l'apporteuse a déjà bougé", async () => {
    const detecter = avecDetecteur();
    const { rerender } = rendre();
    // `complete` est posé après le montage : on relance l'effet en changeant les dimensions.
    rerender(
      <RecadragePhoto src="blob:x" largeur={4001} hauteur={3000} onValider={() => undefined} />,
    );
    fireEvent.keyDown(screen.getByTestId("cadre-photo"), { key: "ArrowRight" });
    const apres = lire();
    detecter(3000);
    await Promise.resolve();
    await Promise.resolve();
    expect(lire()).toEqual(apres);
  });
  it("ignore le visage détecté si elle a zoomé", async () => {
    const detecter = avecDetecteur();
    const { rerender } = rendre();
    rerender(
      <RecadragePhoto src="blob:x" largeur={4001} hauteur={3000} onValider={() => undefined} />,
    );
    fireEvent.change(screen.getByLabelText("Zoom"), { target: { value: "2" } });
    const apres = lire();
    detecter(3000);
    await Promise.resolve();
    await Promise.resolve();
    expect(lire()).toEqual(apres);
  });
  it("annonce position et zoom en français après un déplacement", () => {
    render(
      <RecadragePhoto src="blob:x" largeur={4000} hauteur={3000} onValider={() => undefined} />,
    );
    const zone = screen.getByTestId("annonce-cadre");
    expect(zone.getAttribute("aria-live")).toBe("polite");
    expect(zone.textContent).toBe("");
    fireEvent.keyDown(screen.getByTestId("cadre-photo"), { key: "ArrowRight" });
    expect(zone.textContent).toMatch(/Zoom 100 %.*depuis la gauche.*depuis le haut/);
  });
});

describe("ChampPhoto", () => {
  const props = {
    choisir: "Choisir une photo",
    changer: "Changer de photo",
    alt: "Votre photo",
    preparation: "Préparation…",
    tropLourde: "Photo trop lourde",
  };
  function simuler(l: number, h: number, ok = true) {
    vi.stubGlobal("createImageBitmap", async () => ({ width: l, height: h, close: vi.fn() }));
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: () => "blob:t", revokeObjectURL: () => undefined }),
    );
    const vrai = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(
      (t: string, o?: ElementCreationOptions) => {
        if (t !== "canvas") return vrai(t, o);
        return {
          width: 0,
          height: 0,
          getContext: () => ({ fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: "" }),
          toBlob: (cb: (b: Blob | null) => void) =>
            cb(ok ? new Blob(["x"], { type: "image/jpeg" }) : null),
        } as unknown as HTMLElement;
      },
    );
  }
  const choisirFichier = async (container: HTMLElement) => {
    const input = container.querySelector("input[type=file]") as HTMLInputElement;
    const f = new File(["x"], "p.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [f] } });
    return input;
  };

  it("photo non 4:5 : cadrage proposé et envoi bloqué jusqu'à la validation", async () => {
    simuler(4000, 3000);
    const { container } = render(<ChampPhoto {...props} />);
    const input = await choisirFichier(container);
    await screen.findByTestId("cadre-photo");
    await waitFor(() =>
      expect(input.validationMessage).toBe(
        "Cadrez votre photo, puis cliquez sur Valider le cadrage",
      ),
    );
    expect(input.checkValidity()).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Valider ce cadrage" }));
    await waitFor(() => expect(screen.queryByTestId("cadre-photo")).toBeNull());
    // La validité se lève dans un effet qui suit le retrait du cadre : on l'attend (flaky sous charge CI).
    await waitFor(() => expect(input.checkValidity()).toBe(true));
  });
  it("photo déjà en 4:5 : pas de cadrage exigé", async () => {
    simuler(1000, 1250);
    const { container } = render(<ChampPhoto {...props} />);
    const input = await choisirFichier(container);
    await waitFor(() => expect(screen.getByAltText("Votre photo")).toBeTruthy());
    expect(screen.queryByTestId("cadre-photo")).toBeNull();
    expect(input.checkValidity()).toBe(true);
  });
  it("échec du recadrage : message clair, jamais l'original", async () => {
    simuler(4000, 3000);
    const { container } = render(<ChampPhoto {...props} />);
    const input = await choisirFichier(container);
    await screen.findByTestId("cadre-photo");
    vi.restoreAllMocks();
    vi.stubGlobal("createImageBitmap", async () => {
      throw new Error("non");
    });
    fireEvent.click(screen.getByRole("button", { name: "Valider ce cadrage" }));
    const alerte = await screen.findByRole("alert");
    expect(alerte.textContent).toBe(
      "Cette photo ne peut pas être recadrée ici, essayez une autre photo",
    );
    expect(input.checkValidity()).toBe(false);
  });
});

describe("reduire avec cadre en échec", () => {
  it("ne renvoie jamais l'original (EXIF/GPS) : null", async () => {
    vi.stubGlobal("createImageBitmap", async () => {
      throw new Error("non");
    });
    const f = new File(["x"], "p.jpg", { type: "image/jpeg" });
    expect(await reduire(f, { x: 0, y: 0, l: 0.5, h: 0.5 })).toBeNull();
    expect(await reduire(f)).toBe(f);
  });
  it("ferme l'ImageBitmap", async () => {
    const close = vi.fn();
    vi.stubGlobal("createImageBitmap", async () => ({ width: 10, height: 10, close }));
    vi.spyOn(document, "createElement").mockReturnValue({
      getContext: () => null,
      toBlob: (cb: (b: Blob) => void) => cb(new Blob(["x"])),
    } as unknown as HTMLElement);
    await reduire(new File(["x"], "p.png"));
    expect(close).toHaveBeenCalledOnce();
  });
});
