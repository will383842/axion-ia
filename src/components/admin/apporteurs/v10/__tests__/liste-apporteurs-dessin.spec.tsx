// Lot 6-H4 : la liste des apporteurs au nouveau dessin. Mêmes formulaires, mêmes liens et mêmes
// boutons cachés que la console V10 ; aucune donnée en plus. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/admin/apporteurs/fiche/BlocsFiche", () => ({
  NouvelApporteurForm: () => <button type="button">Nouvel apporteur</button>,
}));
vi.mock("@/components/admin/apporteurs/fiche/ProposerAvenantATous", () => ({
  ProposerAvenantATous: () => <p>contenu-avenant</p>,
}));
vi.mock("@/server/actions/equipe/page-equipe-invitation-groupee", () => ({
  envoyerInvitationsSelectionFormAction: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", () => ({
  LIBELLE_STATUT_APPORTEUR: {
    dossier_en_cours: "Dossier en cours",
    a_verifier: "À vérifier",
    a_completer: "À compléter",
    signe: "Signé",
    refuse: "Refusé",
    resilie: "Terminé",
  },
}));

import { lireCriteres } from "../criteres-liste";
import { ListeApporteursDessin } from "../ListeApporteursDessin";
import { ListeApporteursV10, type ListeApporteursV10Props } from "../ListeApporteursV10";

const ONGLETS = [
  { cle: "actifs", libelle: "Sous contrat", statuts: ["signe"] },
  { cle: "a_verifier", libelle: "À vérifier", statuts: ["a_verifier"] },
  { cle: "en_cours", libelle: "Dossier en cours", statuts: ["dossier_en_cours"] },
  { cle: "retires", libelle: "Retirés", statuts: [] },
  { cle: "fermes", libelle: "Refusés ou terminés", statuts: ["refuse"] },
];

const ligne = (id: string, du: number, verse: number) => ({
  id,
  nom: `Nom ${id}`,
  statut: "signe" as const,
  denomination: `Société ${id}`,
  entreprises: 2,
  commissionsDuesCents: du,
  commissionsVerseesCents: verse,
  creeAt: new Date("2026-01-05T10:00:00Z"),
  signeParSocieteAt: null,
  piecesAJuger: 3,
});

const props = (plus: Partial<ListeApporteursV10Props> = {}): ListeApporteursV10Props =>
  ({
    base: "/fr/admin/apporteurs",
    adminPrefix: "admin",
    onglet: ONGLETS[0]!,
    onglets: ONGLETS,
    compte: () => 2,
    commissionsDuesCents: 12345,
    criteres: lireCriteres({}),
    vues: { liste: [], enregistrer: async () => {}, retirer: async () => {} },
    total: 2,
    page: 1,
    pages: 1,
    lignes: [ligne("a1", 1000, 500), ligne("a2", 0, 0)],
    avenants: {},
    pagesEquipe: {},
    groupe: true,
    identiteSeulement: false,
    masse: async () => {},
    peutCreer: true,
    retour: {},
    ...plus,
  }) as unknown as ListeApporteursV10Props;

const formulaires = (html: string) => [...html.matchAll(/<form\b[^>]*>/g)].map((m) => m[0]).sort();
const liens = (html: string) =>
  [...new Set([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!))].sort();

describe("liste des apporteurs au nouveau dessin", () => {
  it("garde les formulaires et les liens de la console V10", () => {
    const avant = renderToStaticMarkup(<ListeApporteursV10 {...props()} />);
    const apres = renderToStaticMarkup(<ListeApporteursDessin {...props()} />);
    expect(formulaires(apres)).toEqual(formulaires(avant));
    for (const href of liens(avant).filter((h) => !h.includes("tri=")))
      expect(liens(apres)).toContain(href);
    for (const nom of ['name="ids"', 'form="invitation-groupee"', "contenu-avenant"])
      expect(apres).toContain(nom);
  });

  it("montre les montants lus, les tuiles des cinq onglets et la définition de « Versé »", () => {
    const html = renderToStaticMarkup(<ListeApporteursDessin {...props()} />);
    expect(html).toContain("10 €");
    expect(html).toContain("5 €");
    expect(html).toContain("123,45");
    expect(html).toContain("Versé : total depuis le début");
    for (const o of ONGLETS) expect(html).toContain(o.libelle);
    expect(html).toContain('aria-current="page"');
  });

  it("cache ce que le rôle ne peut pas faire : ni création, ni export, ni gestes groupés", () => {
    const html = renderToStaticMarkup(
      <ListeApporteursDessin {...props({ peutCreer: false, masse: undefined, groupe: false })} />,
    );
    expect(html).not.toContain("Nouvel apporteur");
    expect(html).not.toContain("/export?");
    expect(html).not.toContain('type="checkbox" name="ids"');
    expect(html).not.toContain("contenu-avenant");
  });

  it("suit les colonnes choisies", () => {
    const html = renderToStaticMarkup(
      <ListeApporteursDessin {...props({ criteres: lireCriteres({ col: "etat" }) })} />,
    );
    expect(html).not.toContain("Entrée 5 janv.");
    expect(html).not.toContain("À verser 10");
    expect(html).toContain("Sous contrat");
  });

  it("dit quand la liste est vide", () => {
    const html = renderToStaticMarkup(
      <ListeApporteursDessin {...props({ lignes: [], total: 0 })} />,
    );
    expect(html).toContain("Aucun apporteur ici pour l&#x27;instant");
  });
});
