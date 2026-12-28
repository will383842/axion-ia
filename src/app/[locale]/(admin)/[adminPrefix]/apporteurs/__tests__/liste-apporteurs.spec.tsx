// Rendu serveur de la liste des apporteurs (lot 1 de la refonte) : onglets, cartes, tableau,
// pagination. Modèle : qualiopi/clients/__tests__/page-filtre-statut.spec.tsx.
import { requeteScellee } from "@/features/apporteurs-reseau/message-scelle";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  appels: [] as Array<Record<string, unknown>>,
  total: { signe: 3, a_verifier: 2, dossier_en_cours: 1, a_completer: 0 } as Record<string, number>,
  retires: 4,
  lignes: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "super_admin" }),
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocsFiche", () => ({
  NouvelApporteurForm: () => <button type="button">Nouvel apporteur</button>,
}));
vi.mock("@/components/admin/apporteurs/fiche/ProposerAvenantATous", () => ({
  ProposerAvenantATous: () => <p>contenu-avenant</p>,
}));
vi.mock("@/server/actions/equipe/page-equipe-invitation-groupee", () => ({
  envoyerInvitationsSelectionFormAction: async () => undefined,
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { invitationGroupee: "equipe.invitation_groupee" },
  interrupteurEquipeActif: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-console", () => ({
  lirePagesEquipeDesApporteurs: async () => ({}),
}));
vi.mock("@/features/apporteurs-reseau/avenant/console", () => ({
  lireAvenantsDesApporteurs: async () => ({ a1: { statut: "propose", relancePossible: true } }),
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
  PAR_PAGE: 2,
  compterApporteurs: async () => ({
    parStatut: h.total,
    commissionsDuesCents: 12345,
    retires: h.retires,
  }),
  listerApporteurs: async (o: Record<string, unknown>) => {
    h.appels.push(o);
    return h.lignes;
  },
}));

// Les vues de la console V10 sont des actions serveur : sans objet ici.
vi.mock("../_listes/actions-masse", () => ({ executerActionGroupee: async () => undefined }));
vi.mock("../_listes/actions", () => ({
  enregistrerVueListe: async () => undefined,
  retirerVueListe: async () => undefined,
}));

import Page from "../page";

const ligne = (id: string, statut: string) => ({
  id,
  nom: `Nom ${id}`,
  statut,
  denomination: `Société ${id}`,
  entreprises: 2,
  commissionsDuesCents: 1000,
  commissionsVerseesCents: 500,
  creeAt: new Date("2026-01-05T10:00:00Z"),
  signeParSocieteAt: null,
  piecesAJuger: 3,
});

const rendre = async (sp: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "admin" }),
      searchParams: Promise.resolve(sp),
    }),
  );

beforeEach(() => {
  h.appels = [];
  h.lignes = [ligne("a1", "signe")];
});

describe("liste des apporteurs", () => {
  it("garde les 5 onglets avec leur compte, et lit chacun avec ses statuts", async () => {
    const html = await rendre();
    for (const [lib, n] of [
      ["Sous contrat", 3],
      ["À vérifier", 2],
      ["Dossier en cours", 3],
      ["Retirés", 4],
      ["Refusés ou terminés", 0],
    ] as const) {
      expect(html).toMatch(new RegExp(`${lib}[\\s\\S]{0,400}>${n}<`));
    }
    expect(html).toContain('href="/fr/admin/apporteurs?onglet=retires"');
    expect(h.appels[0]).toMatchObject({ statuts: ["signe"], page: 1 });
    await rendre({ onglet: "retires" });
    expect(h.appels[1]).toMatchObject({ retires: true });
    await rendre({ onglet: "a_verifier" });
    expect(h.appels[2]).toMatchObject({ statuts: ["a_verifier"] });
    await rendre({ onglet: "fermes" });
    expect(h.appels[3]).toMatchObject({ statuts: ["refuse", "resilie"] });
  });

  it("chaque carte pointe vers son propre onglet, sans doublon", async () => {
    const html = await rendre();
    const cibles = [
      "/fr/admin/apporteurs?onglet=actifs",
      "/fr/admin/apporteurs?onglet=a_verifier",
      "/fr/admin/apporteurs?onglet=en_cours",
      "/fr/admin/apporteurs/commissions",
    ];
    for (const c of cibles) expect(html).toContain(`href="${c}"`);
    expect(html).toContain("123,45");
  });

  it("n'a ni lien isolé de changements de compte, ni lien Entreprises présentées", async () => {
    const html = await rendre();
    expect(html).not.toContain("changements-de-compte");
    expect(html).not.toContain("Entreprises présentées");
  });

  it("tableau : nom en lien vers la fiche, état en badge plein, montants à droite, pas de ton info", async () => {
    const html = await rendre();
    expect(html).toContain('href="/fr/admin/apporteurs/a1"');
    expect(html).toContain("Société a1");
    expect(html).toContain("admin-badge-plein--success");
    expect(html).toContain("Pièces à juger");
    expect(html).toContain("text-right");
    expect(html).toContain("À relancer");
    expect(html).not.toContain("--info");
  });

  it("ton par statut : à vérifier en avertissement, terminé en neutre", async () => {
    h.lignes = [ligne("b1", "a_verifier")];
    expect(await rendre({ onglet: "a_verifier" })).toContain("admin-badge-plein--warning");
    h.lignes = [ligne("c1", "resilie")];
    expect(await rendre({ onglet: "fermes" })).toContain("admin-badge-plein--neutral");
  });

  it("l'avenant 2.8 est dans un bloc replié, sous le tableau, onglet Actifs seulement", async () => {
    const html = await rendre();
    expect(html).toMatch(/<details(?![^>]*\sopen)[^>]*>/);
    expect(html.indexOf("</table>")).toBeLessThan(html.indexOf("Avenant 2.8"));
    expect(html).toContain("contenu-avenant");
    expect(await rendre({ onglet: "a_verifier" })).not.toContain("contenu-avenant");
  });

  it("état vide : AdminEmptyState", async () => {
    h.lignes = [];
    const html = await rendre();
    expect(html).toContain("admin-empty-state");
    expect(html).toContain("Aucun apporteur ici pour l&#x27;instant");
    expect(html).not.toContain("<table");
  });

  it("pagination : Page 2 sur 2 garde l'onglet dans les liens", async () => {
    h.total = { signe: 3 };
    const html = await rendre({ page: "2" });
    expect(html).toContain("Page 2 sur 2");
    expect(html).toContain('href="/fr/admin/apporteurs?onglet=actifs&amp;page=1"');
    expect(h.appels[0]).toMatchObject({ page: 2 });
  });

  it("le message de retour d'une suppression est annoncé", async () => {
    expect(
      await rendre(
        Object.fromEntries(new URLSearchParams(requeteScellee("retrait", "Dossier effacé"))),
      ),
    ).toContain("Dossier effacé");
  });
});
