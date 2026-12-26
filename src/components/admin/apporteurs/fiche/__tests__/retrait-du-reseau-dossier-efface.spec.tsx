// Plan 39-2 : un dossier effacé n'affiche ni « Rien n'a été effacé » ni « Remettre dans le réseau »,
// mais « Dossier effacé le … ».
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-retrait", () => ({
  remettreDansLeReseauFormAction: vi.fn(),
  retirerDuReseauFormAction: vi.fn(),
  supprimerDefinitivementFormAction: vi.fn(),
}));

import { RetraitDuReseau } from "../RetraitDuReseau";

const base = {
  apporteurId: "a1",
  nomComplet: "[effacé] [effacé]",
  sousContrat: false,
  refusSuppression: "Dossier déjà effacé le 03/12/2026.",
} as const;

describe("RetraitDuReseau · dossier effacé", () => {
  it("affiche « Dossier effacé le … », sans bouton de remise ni « Rien n'a été effacé »", () => {
    const html = renderToStaticMarkup(
      <RetraitDuReseau {...base} retireLe="03/12/2026" effaceLe="03/12/2026" />,
    );
    expect(html).toMatch(/Dossier <strong>effacé<\/strong> le 03\/12\/2026/);
    expect(html).toMatch(/Dossier effacé le 03\/12\/2026\./);
    expect(html).not.toContain("Remettre dans le réseau");
    expect(html).not.toContain("Rien n&#x27;a été effacé");
    expect(html).not.toContain("Effacer le dossier</summary>");
  });

  it("dossier seulement classé : le bouton de remise reste proposé", () => {
    const html = renderToStaticMarkup(
      <RetraitDuReseau {...base} refusSuppression={null} retireLe="03/12/2026" effaceLe={null} />,
    );
    expect(html).toContain("Remettre dans le réseau");
    expect(html).toContain("Rien n&#x27;a été effacé");
    expect(html).toContain("rappel automatique");
  });
});
