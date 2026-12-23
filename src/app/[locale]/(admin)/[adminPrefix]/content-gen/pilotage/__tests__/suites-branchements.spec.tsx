// RELECTURE-407 (3, 6) et revue 389 (A5, A6) : branchements de l'onglet « Visibilité ».
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/pilotage-ia-generative", () => ({
  deposerIaGenerative: async () => {},
}));
vi.mock("@/server/actions/content-gen/pilotage-import-gsc", () => ({
  importerExportGsc: async () => {},
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { ChampFichierBorne } from "../_v2/ChampFichierBorne";
import { IaGenerativeBloc } from "../_v2/IaGenerative";
import { ImportGscVue } from "../_v2/ImportGsc";
import { ValiderCorrection } from "../_v2/ValiderCorrection";

afterEach(cleanup);

const trop = (): File => {
  const f = new File(["x"], "export.csv", { type: "text/csv" });
  Object.defineProperty(f, "size", { value: 30_000_000 });
  return f;
};

describe("champ fichier borné", () => {
  it("juste au-dessus de la limite : poids arrondi au-dessus, champ signalé invalide", () => {
    render(<ChampFichierBorne id="f" maxOctets={2_000_000} aria-label="Fichier" />);
    const champ = screen.getByLabelText("Fichier");
    const f = new File(["x"], "a.csv");
    Object.defineProperty(f, "size", { value: 2_000_001 });
    fireEvent.change(champ, { target: { files: [f] } });
    expect(screen.getByRole("alert").textContent).toContain("(2,1 Mo, 2 Mo au plus)");
    expect(champ.getAttribute("aria-invalid")).toBe("true");
  });
});

describe("les deux dépôts refusent un fichier trop gros", () => {
  it.each([
    ["import Search Console", <ImportGscVue key="g" actif autorise dernier={null} />],
    ["IA générative", <IaGenerativeBloc key="i" source="google" donnees={null} peutDeposer />],
  ])("%s : message, et hors du libellé du champ", (_n, ecran) => {
    const { container } = render(ecran);
    const champ = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(champ, { target: { files: [trop()] } });
    const alerte = screen.getByRole("alert");
    expect(alerte.textContent).toContain("Fichier trop gros");
    expect(alerte.closest("label")).toBeNull();
    expect(champ.validity.customError).toBe(true);
  });
});

describe("section « Valider la correction »", () => {
  const motif = {
    motif: "introuvable_404",
    libelle: "Introuvable (404)",
    avant: 8,
    apres: 0,
    baissePct: 100,
    lien: "https://search.google.com/search-console/index",
  };
  it("interrupteur éteint : rien", () => {
    expect(renderToStaticMarkup(<ValiderCorrection vue={null} />)).toBe("");
  });
  it("motif listé : lien de 44 px qui annonce le nouvel onglet", () => {
    const h = renderToStaticMarkup(<ValiderCorrection vue={{ etat: "lu", motifs: [motif] }} />);
    expect(h).toContain("Introuvable (404)");
    expect(h).toContain("(nouvel onglet)");
    expect(h).toContain("min-h-[44px]");
    expect(h).not.toContain('role="alert"');
  });
  it("illisible : « indisponible », jamais une liste vide", () => {
    const h = renderToStaticMarkup(<ValiderCorrection vue={{ etat: "indisponible" }} />);
    expect(h).toContain("indisponible");
    expect(h).not.toContain("Aucun motif");
  });
});

describe("rappel de la lecture mensuelle", () => {
  it("texte rendu par le serveur : pas de role=alert", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(
      "src/app/[locale]/(admin)/[adminPrefix]/content-gen/pilotage/_v2/EquipeSeo.tsx",
      "utf8",
    );
    expect(src).not.toContain('role="alert"');
    expect(src).toContain("<ValiderCorrection vue={aValider} />");
  });
});
