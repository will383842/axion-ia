// 2-H5e : documents, aide, demandes de contact et « Plus » au style B. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: vi.fn() }));
vi.mock("../../ma-page/demandes-contact/actions", () => ({
  demanderEffacementDemandesContactAction: vi.fn(),
}));

import { commentReservation } from "../../textes-comment";
import { TEXTES_ACCES_DEMANDES as T } from "../../ma-page/demandes-contact/textes";
import { VueAideV10 } from "../VueAideV10";
import { CarteCompte } from "../compte/CartesCompte";
import { VueDemandesContactV10 } from "../VueDemandesContactV10";

const BASE = "/apporteur/dossier/x/jeton";
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const demande = {
  recueLe: "2027-01-05T10:00:00.000Z",
  avecCoordonnees: true,
  masquee: false,
  entreprise: "Atelier inventé",
  telephone: "0600000000",
};

const contact = (p: Partial<Parameters<typeof VueDemandesContactV10>[0]> = {}) =>
  renderToStaticMarkup(
    <VueDemandesContactV10 id="x" jeton="jeton" base={BASE} demandes={[demande as never]} {...p} />,
  );

describe("Demandes de contact, style B", () => {
  it("une demande non prise ne laisse sortir aucune coordonnée", () => {
    const html = contact({ demandes: [{ ...demande, masquee: true } as never] });
    expect(html).not.toContain("Atelier inventé");
    expect(html).not.toContain("0600000000");
  });

  it("textes du code, export, case obligatoire", () => {
    const html = contact();
    expect(texte(html)).toContain(T.effacementConfirmation);
    expect(texte(html)).toContain(T.effacementTexte);
    expect(html).toContain(`href="${BASE}/ma-page/demandes-contact/export"`);
    const caseCochee = html.match(/<input[^>]*name="confirme"[^>]*>/)?.[0] ?? "";
    expect(caseCochee).toContain("required");
  });

  it("panne, liste vide, et code inconnu sans message", () => {
    expect(texte(contact({ demandes: null }))).toContain(T.erreur);
    expect(texte(contact({ demandes: [] }))).toContain(T.vide);
    expect(contact({ erreur: "toString" })).not.toContain('role="alert"');
    expect(texte(contact({ erreur: "confirmer" }))).toContain(T.confirmerManque);
  });
});

/** Les replis de premier niveau : chacun montre son chevron. */
const resumes = (html: string) => html.match(/<summary[\s\S]*?<\/summary>/g) ?? [];

describe("Replis du style B : on voit qu'ils s'ouvrent", () => {
  it("demandes de contact : la demande et les deux droits, repliés, chacun avec son chevron", () => {
    const html = contact();
    expect(resumes(html)).toHaveLength(3);
    for (const r of resumes(html)) expect(r).toContain("data-chevron");
    expect(html).not.toMatch(/<details[^>]* open/);
  });

  it("case oubliée : le bloc de l'effacement est ouvert, la case sous les yeux", () => {
    const ouvert = contact({ erreur: "confirmer" }).match(/<details[^>]* open[\s\S]*?<\/details>/);
    expect(ouvert?.[0]).toContain('name="confirme"');
  });

  it("aide : chaque question a son chevron", () => {
    const ctx = { mode: "apporteur", id: "x", jeton: "jeton", base: BASE } as const;
    const html = renderToStaticMarkup(
      <VueAideV10 ctx={ctx} reservation={commentReservation(60, 6)} />,
    );
    // Six questions, et « Poser une question » qui replie le formulaire.
    expect(resumes(html)).toHaveLength(7);
    for (const r of resumes(html)) expect(r).toContain("data-chevron");
  });

  it("carte repliée : chevron ; carte ouverte : aucun", () => {
    const repliee = renderToStaticMarkup(<CarteCompte icone="fiche" titre="Titre" repli />);
    expect(repliee).toContain("data-chevron");
    expect(renderToStaticMarkup(<CarteCompte icone="fiche" titre="Titre" />)).not.toContain(
      "data-chevron",
    );
  });
});

describe("Aide, style B : « Durée de réservation » (C13)", () => {
  it("reprend les lignes du contrat mot pour mot, et rien sans elles", () => {
    const lignes = commentReservation(60, 6);
    const ctx = { mode: "apporteur", id: "x", jeton: "jeton", base: BASE } as const;
    const avec = texte(renderToStaticMarkup(<VueAideV10 ctx={ctx} reservation={lignes} />));
    for (const l of lignes) expect(avec).toContain(l);
    expect(texte(renderToStaticMarkup(<VueAideV10 ctx={ctx} />))).not.toContain(
      "Durée de réservation",
    );
  });
});
