// H3 : changement de photo fermé, l'écran ne propose que ce qui marche.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../EspaceCadre", () => ({
  EspaceCadre: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock("../FeuillePhoto", () => ({ FeuillePhoto: () => <b data-feuille="" /> }));
vi.mock("../PhotoCadre", () => ({ PhotoCadre: () => null }));
vi.mock("../actions-photo", () => ({
  retirerPhotoAction: vi.fn(),
  revenirPhotoAction: vi.fn(),
}));

import { TEXTES_PHOTO_V10 as T } from "../../textes-v10/photo";
import { VuePhotoV10 } from "../VuePhotoV10";
import type { VuePhoto } from "../lecture";

const rendre = (changementOuvert: boolean, plus: Partial<VuePhoto> = {}) =>
  renderToStaticMarkup(
    <VuePhotoV10
      dossier={{ id: "d", prenom: "Camille" }}
      jeton="j"
      resultat={{ etat: null, motif: null, note: null }}
      vue={{
        aFiche: true,
        aPhoto: true,
        etat: "photo_en_place",
        aPrecedente: true,
        pagePubliee: false,
        retireeParAxionRemise: false,
        changementOuvert,
        ...plus,
      }}
    />,
  );

describe("« Ma photo »", () => {
  it("ouvert : changer et revenir", () => {
    const html = rendre(true);
    expect(html).toContain("data-feuille");
    expect(html).toContain(T.revenir);
  });
  it("fermé : ni changer ni revenir ; retirer et « Ma page web » restent", () => {
    const html = rendre(false);
    expect(html).not.toContain("data-feuille");
    expect(html).not.toContain(T.revenir);
    expect(html).toContain(T.retirer);
    expect(html).toContain(T.lienMaPage);
    expect(html).not.toContain("Vous pourrez en choisir une autre");
  });
  it("fermé, retirée par l'équipe : aucune invitation à en choisir une autre", () => {
    const html = rendre(false, { etat: "retiree_par_axion", aPhoto: false });
    expect(html).not.toContain("Vous pouvez en choisir");
  });
});
