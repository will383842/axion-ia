// « Proposer à tous » de la liste « Actifs » : contrat 2.11 allumé = UN bloc par avenant (n° 1 puis n° 2), jamais un
// envoi qui mêle les deux ; éteint = le bloc unique d'avant. Console V10 éteinte puis allumée.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  allume: false,
  allume12: false,
  allume13: false,
  groupe: false,
  total: { signe: 3, a_verifier: 2, dossier_en_cours: 1, a_completer: 0 } as Record<string, number>,
  lignes: [
    {
      id: "a1",
      nom: "Nom a1",
      statut: "signe",
      denomination: "Société a1",
      entreprises: 2,
      commissionsDuesCents: 1000,
      commissionsVerseesCents: 500,
      creeAt: new Date("2026-01-05T10:00:00Z"),
      signeParSocieteAt: null,
      piecesAJuger: 3,
    },
  ] as Array<Record<string, unknown>>,
}));

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "super_admin" }),
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocsFiche", () => ({
  NouvelApporteurForm: () => <button type="button">Nouvel apporteur</button>,
}));
vi.mock("@/components/admin/apporteurs/fiche/ProposerAvenantATous", () => ({
  ProposerAvenantATous: ({ numero }: { numero?: number }) => (
    <p data-bloc>{numero === undefined ? "bloc-sans-numero" : `bloc-numero-${numero}`}</p>
  ),
}));
vi.mock("@/server/actions/equipe/page-equipe-invitation-groupee", () => ({
  envoyerInvitationsSelectionFormAction: async () => undefined,
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { invitationGroupee: "equipe.invitation_groupee" },
  interrupteurEquipeActif: async () => h.groupe,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-console", () => ({
  lirePagesEquipeDesApporteurs: async () => ({ a1: { libelle: "Publiée" } }),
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
  LIMITE_RECHERCHE: 50,
  compterApporteurs: async () => ({
    parStatut: h.total,
    commissionsDuesCents: 12345,
    retires: 4,
  }),
  listerApporteurs: async () => h.lignes,
  rechercherApporteurs: async () => ({ ids: ["a1"], partielle: false }),
}));

vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-11", () => ({
  contrat2_11Actif: () => h.allume,
}));

vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-12", () => ({
  contrat2_12Actif: () => h.allume12,
}));

vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-13", () => ({
  contrat2_13Actif: () => h.allume13,
}));

// Les vues de la console V10 sont des actions serveur : sans objet ici.
vi.mock("../_listes/actions-masse", () => ({ executerActionGroupee: async () => undefined }));
vi.mock("../_listes/actions", () => ({
  enregistrerVueListe: async () => undefined,
  retirerVueListe: async () => undefined,
}));

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("../_listes/lecture", () => ({
  lireListeApporteurs: async () => ({ lignes: h.lignes, total: 3, page: 1, pages: 2 }),
}));

import Page from "../page";

const rendre = async (sp: Record<string, string> = { onglet: "actifs" }) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "admin" }),
      searchParams: Promise.resolve(sp),
    }),
  );
const blocs = (html: string) =>
  [...html.matchAll(/<p data-bloc[^>]*>([^<]*)<\/p>/g)].map((m) => m[1]);

afterEach(() => vi.unstubAllEnvs());

describe.each([
  ["console ancienne", undefined],
  ["console V10", "true"],
])("« Proposer à tous » de la liste Actifs, %s", (_nom, v10) => {
  beforeEach(() => {
    h.allume = false;
    h.allume12 = false;
    h.allume13 = false;
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", v10 as string);
  });

  it("contrat 2.11 allumé : deux blocs, n° 1 puis n° 2, chacun avec son titre", async () => {
    h.allume = true;
    const html = await rendre();
    expect(blocs(html)).toEqual(["bloc-numero-1", "bloc-numero-2"]);
    const [t1, t2] = [
      html.indexOf("Avenant n° 1 (version 2.8)"),
      html.indexOf("Avenant n° 2 (version 2.11)"),
    ];
    expect(t1).toBeGreaterThan(-1);
    expect(t2).toBeGreaterThan(t1);
  });

  it("contrat 2.11 éteint : le bloc unique d'avant, sans numéro ni mot du n° 2", async () => {
    const html = await rendre();
    expect(blocs(html)).toEqual(["bloc-sans-numero"]);
    expect(html).toContain("Avenant 2.8");
    expect(html).not.toContain("Avenant n° 2");
  });

  it("contrat 2.12 allumé : un troisième bloc, n° 3 ; éteint : aucun mot du n° 3", async () => {
    h.allume = true;
    expect(await rendre()).not.toContain("Avenant n° 3");
    h.allume12 = true;
    const html = await rendre();
    expect(blocs(html)).toEqual(["bloc-numero-1", "bloc-numero-2", "bloc-numero-3"]);
    expect(html).toContain("Avenant n° 3 (version 2.12)");
  });

  it("contrat 2.13 allumé : le bloc n° 4 ; éteint, ou 2.11 éteint : aucun mot du n° 4", async () => {
    h.allume = true;
    expect(await rendre()).not.toContain("Avenant n° 4");
    h.allume13 = true;
    const html = await rendre();
    expect(blocs(html)).toEqual(["bloc-numero-1", "bloc-numero-2", "bloc-numero-4"]);
    expect(html).toContain("Avenant n° 4 (version 2.13)");
    h.allume = false;
    expect(blocs(await rendre())).toEqual(["bloc-sans-numero"]);
  });

  it("hors de l'onglet Actifs : aucun bloc", async () => {
    h.allume = true;
    expect(blocs(await rendre({ onglet: "a_verifier" }))).toEqual([]);
  });
});
