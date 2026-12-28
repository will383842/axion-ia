// R5 (recette console) : la qualité et le secrétariat ne voient pas les boutons que le serveur refuse.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {}, push() {} }) }));
vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({}));

import { ParrainEtNote } from "@/components/admin/apporteurs/fiche/BlocsFiche";

const rendu = (peutModifier: boolean) =>
  renderToStaticMarkup(
    <ParrainEtNote
      apporteurId="a1"
      parrainId="p1"
      parrainsPossibles={[{ id: "p1", nom: "Parrain Inventé" }]}
      note="Note inventée"
      peutModifier={peutModifier}
    />,
  );

describe("parrain et note", () => {
  it("sans le droit : lus, aucun bouton ni champ", () => {
    const html = rendu(false);
    expect(html).toContain("Parrain Inventé");
    expect(html).toContain("Note inventée");
    expect(html).not.toMatch(/<(button|select|textarea)/);
  });
  it("avec le droit : le formulaire", () => {
    expect(rendu(true)).toContain("Enregistrer la note");
  });
});
