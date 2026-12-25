import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("./actions", () => ({ accorderSurLeSiteAction: vi.fn() }));

import { ACCORD_PROVISOIRE } from "@/features/apporteurs-reseau/page-provisoire-textes";

import { BlocSurLeSite } from "./EncartSurLeSite";
import { FormulaireSurLeSite } from "./FormulaireSurLeSite";
import { TEXTES_SUR_LE_SITE } from "./textes";

const DEPARTEMENTS = [
  { code: "38", nom: "Isère" },
  { code: "69", nom: "Rhône" },
];

describe("FormulaireSurLeSite : même case, mêmes textes qu'à la signature", () => {
  it("la case n'est jamais pré-cochée et le bouton est inactif", () => {
    const { container } = render(
      <FormulaireSurLeSite id="i" jeton="j" departements={DEPARTEMENTS} />,
    );
    const caseAccord = container.querySelector<HTMLInputElement>('input[name="pageProvisoire"]');
    expect(caseAccord?.checked).toBe(false);
    expect(screen.getByRole("button", { name: TEXTES_SUR_LE_SITE.bouton })).toHaveProperty(
      "disabled",
      true,
    );
    // Le lieu n'apparaît qu'une fois la case cochée.
    expect(container.querySelector('select[name="provisoireDepartement"]')).toBeNull();
  });

  it("textes de la signature, repris tels quels", () => {
    render(<FormulaireSurLeSite id="i" jeton="j" departements={DEPARTEMENTS} />);
    expect(screen.getByText(ACCORD_PROVISOIRE.caseLibelle)).toBeTruthy();
    expect(screen.getByText(ACCORD_PROVISOIRE.titre)).toBeTruthy();
    expect(screen.getByText(ACCORD_PROVISOIRE.separe)).toBeTruthy();
  });

  it("cochée : choix département / ville ; le bouton ne s'active qu'avec un lieu complet", () => {
    const { container } = render(
      <FormulaireSurLeSite id="i" jeton="j" departements={DEPARTEMENTS} />,
    );
    fireEvent.click(container.querySelector('input[name="pageProvisoire"]')!);
    const bouton = screen.getByRole("button", { name: TEXTES_SUR_LE_SITE.bouton });
    expect(bouton).toHaveProperty("disabled", true);
    const select = container.querySelector<HTMLSelectElement>(
      'select[name="provisoireDepartement"]',
    )!;
    fireEvent.change(select, { target: { value: "38" } });
    expect(bouton).toHaveProperty("disabled", false);
    // Ville cochée sans commune : de nouveau inactif.
    fireEvent.click(container.querySelector('input[name="provisoireVille"]')!);
    expect(bouton).toHaveProperty("disabled", true);
    fireEvent.change(container.querySelector('input[name="provisoireCommune"]')!, {
      target: { value: "Voiron" },
    });
    expect(bouton).toHaveProperty("disabled", false);
  });

  it("le lien du dossier part en champs cachés ; aucun apporteurId", () => {
    const { container } = render(
      <FormulaireSurLeSite id="abc" jeton="tok" departements={DEPARTEMENTS} />,
    );
    expect(container.querySelector<HTMLInputElement>('input[name="id"]')?.value).toBe("abc");
    expect(container.querySelector<HTMLInputElement>('input[name="jeton"]')?.value).toBe("tok");
    expect(container.querySelector('input[name="apporteurId"]')).toBeNull();
  });
});

describe("BlocSurLeSite et textes", () => {
  it("lien vers l'écran, vocabulaire public sans « apporteur »", () => {
    const { container } = render(<BlocSurLeSite base="/apporteur/dossier/i/j" />);
    expect(container.querySelector("a")?.getAttribute("href")).toBe(
      "/apporteur/dossier/i/j/ma-page/sur-le-site",
    );
    expect(container.querySelector("h2")?.textContent).toBe(TEXTES_SUR_LE_SITE.encartTitre);
    expect(container.querySelector("a")?.className).toContain("focus-visible:outline-2");
    const tout = `${container.textContent} ${Object.values(TEXTES_SUR_LE_SITE).join(" ")}`;
    expect(tout).not.toMatch(/apporteur/i);
    expect(tout).toMatch(/collaboratrice ou collaborateur d'Axion-IA\.com/i);
  });
  it("niveau h3 sur demande", () => {
    const { container } = render(<BlocSurLeSite base="/x" niveau="h3" />);
    expect(container.querySelector("h3")).not.toBeNull();
    expect(container.querySelector("h2")).toBeNull();
  });
});
