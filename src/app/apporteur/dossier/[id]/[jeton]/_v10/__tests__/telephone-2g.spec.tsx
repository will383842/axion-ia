/**
 * Lot 2-G : téléphone, lisibilité et clavier du nouvel espace. Sans la propriété facultative, les composants partagés
 * gardent leurs classes ; avec elle, plus un texte sous 18 px.
 */
import { render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("../../actions-compte", () => ({
  annulerChangementCompteAction: vi.fn(),
  demanderChangementCompteAction: vi.fn(),
}));
vi.mock("../../demandes/actions", () => ({
  formulaireEssaiPersonne: vi.fn(),
  formulaireRappelPersonne: vi.fn(),
}));

import { DepotPiece } from "@/components/dossier-en-ligne/DepotPiece";
import { BlocPourDemarrer } from "../../_communs/BlocPourDemarrer";
import { FormulaireAide } from "../../aide/FormulaireAide";
import { BoutonRappel } from "../../demandes/BoutonRappel";
import { MonCompteBancaire } from "../../MonCompteBancaire";
import { OngletsSoulignes } from "../blocs/OngletsSoulignes";
import { PlusFeuille } from "../PlusFeuille";

const SOUS_18 = /text-\[1[0-7]px\]/;
const TEXTES = {
  connexionPerdue: "c",
  facultatif: "f",
  conforme: "ok",
  ajoutee: "ajoutée",
  aRetransmettre: (m: string) => m,
  apercuDe: (p: string) => p,
  voirLePdf: "voir",
  dateDelivrance: "date",
  envoi: "envoi",
  remplacer: "remplacer",
};

const partages = (corps18: boolean) => [
  <DepotPiece
    key="piece"
    corps18={corps18}
    action={async () => ({ ok: true })}
    textes={TEXTES}
    id="i"
    jeton="j"
    type="vigilance"
    libelle="Attestation"
    aide="aide"
    piece={null}
    motifLibelle={null}
    avecDate
    photosMobile
  />,
  <MonCompteBancaire
    key="compte"
    corps18={corps18}
    id="i"
    jeton="j"
    vue={{ etat: "a-confirmer", fin4: "1234", demandeId: "d" }}
  />,
  <FormulaireAide key="aide" corps18={corps18} envoyerAction={vi.fn()} />,
  <BoutonRappel
    key="rappel"
    corps18={corps18}
    id="i"
    jeton="j"
    demandeId="d"
    entreprise="E"
    retour="/r"
  />,
];

describe("lot 2-G : composants partagés", () => {
  it("nouvel espace : aucun texte sous 18 px, aucune pâleur", () => {
    for (const e of partages(true)) {
      const h = renderToStaticMarkup(e);
      expect(h).not.toMatch(SOUS_18);
      expect(h).not.toContain("opacity-60");
    }
  });

  it("espace actuel : les classes d'avant restent", () => {
    for (const e of partages(false)) expect(renderToStaticMarkup(e)).toMatch(SOUS_18);
  });

  it("« Pour démarrer » : l'étape en attente ne pâlit que dans l'espace actuel", () => {
    const etapes = [
      { cle: "page" as const, fait: false, href: "/a" },
      { cle: "fiche" as const, fait: false, href: "/b" },
      { cle: "message" as const, fait: false, href: "/c" },
    ] as unknown as React.ComponentProps<typeof BlocPourDemarrer>["etapes"];
    const nouveau = renderToStaticMarkup(<BlocPourDemarrer etapes={etapes} v10 />);
    expect(nouveau).not.toContain("opacity-60");
    expect(nouveau).not.toContain("font-serif");
    const actuel = renderToStaticMarkup(<BlocPourDemarrer etapes={etapes} />);
    expect(actuel).toContain("font-serif");
  });
});

describe("lot 2-G : téléphone", () => {
  const feuille = (
    <PlusFeuille libelle="Plus" titre="t" fermer="f" classeCase="c" actif={false} dessin={null}>
      <a href="#x">Mes supports</a>
    </PlusFeuille>
  );

  it("« Plus » s'ouvre sans JavaScript (details), puis devient une feuille", () => {
    const serveur = renderToStaticMarkup(feuille);
    expect(serveur).toContain("<details");
    expect(serveur).toContain('href="#x"');
    expect(serveur).not.toContain("<dialog");
    const { container } = render(feuille);
    expect(container.querySelector("dialog")).not.toBeNull();
    expect(container.querySelector("details")).toBeNull();
  });

  it("les onglets passent à la ligne au téléphone", () => {
    const h = renderToStaticMarkup(
      <OngletsSoulignes etiquette="S" onglets={[{ href: "/a", libelle: "Un" }]} />,
    );
    expect(h).toContain("flex-wrap");
  });
});
