// Lot L11 : recherche dans la liste des apporteurs (rendu serveur).
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  appels: [] as Array<Record<string, unknown>>,
  recherches: [] as Array<Record<string, unknown>>,
  ids: [] as string[],
  partielle: false,
  lignes: [] as Array<Record<string, unknown>>,
  role: "super_admin",
}));

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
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
  LIBELLE_STATUT_APPORTEUR: { signe: "Signé", a_verifier: "À vérifier" },
  PAR_PAGE: 2,
  LIMITE_RECHERCHE: 2000,
  compterApporteurs: async () => ({
    parStatut: { signe: 30 },
    commissionsDuesCents: 0,
    retires: 0,
  }),
  rechercherApporteurs: async (o: Record<string, unknown>) => {
    h.recherches.push(o);
    return { ids: h.ids, partielle: h.partielle };
  },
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

const rendre = async (sp: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "admin" }),
      searchParams: Promise.resolve(sp),
    }),
  );

const ligne = {
  id: "a1",
  nom: "Hélène Martin",
  statut: "signe",
  denomination: "Société Lyon",
  entreprises: 0,
  commissionsDuesCents: 0,
  commissionsVerseesCents: 0,
  creeAt: new Date("2026-01-05T10:00:00Z"),
  signeParSocieteAt: null,
  piecesAJuger: 0,
};

beforeEach(() => {
  h.appels = [];
  h.recherches = [];
  h.ids = ["a1"];
  h.partielle = false;
  h.lignes = [ligne];
  h.role = "super_admin";
});

describe("liste des apporteurs : recherche (L11)", () => {
  it("affiche un champ GET simple, qui garde l'onglet, sans JavaScript client", async () => {
    const html = await rendre({ onglet: "a_verifier" });
    const form = html.match(/<form[^>]*>/)![0];
    expect(form).toContain('method="get"');
    expect(form).toContain('role="search"');
    expect(html).toContain('name="q"');
    expect(html).toContain('name="onglet" value="a_verifier"');
    expect(html).toContain("Nom, e-mail, ville ou SIREN");
    expect(html).not.toContain("Effacer la recherche");
  });

  it("q vide : comportement actuel, aucune recherche", async () => {
    await rendre({ q: "   " });
    expect(h.recherches).toEqual([]);
    expect(h.appels[0]).toEqual({ statuts: ["signe"], page: 1 });
  });

  it("q renseigné : la recherche reste dans l'onglet et la liste ne montre que les fiches trouvées", async () => {
    const html = await rendre({ q: "  lyon " });
    expect(h.recherches[0]).toEqual({ statuts: ["signe"], q: "lyon" });
    expect(h.appels[0]).toMatchObject({ statuts: ["signe"], page: 1, ids: ["a1"] });
    expect(html).toContain("1 résultat pour « lyon » dans l&#x27;onglet « Sous contrat »");
    expect(html).toContain("Effacer la recherche");
    expect(html).toContain('value="lyon"');
  });

  it("onglet Retirés : la recherche porte sur les retirés", async () => {
    await rendre({ onglet: "retires", q: "x" });
    expect(h.recherches[0]).toMatchObject({ retires: true, q: "x" });
  });

  it("aucun résultat : message clair et état vide", async () => {
    h.ids = [];
    h.lignes = [];
    const html = await rendre({ q: "zzz" });
    expect(html).toContain("Aucun résultat pour « zzz »");
    expect(html).toContain("Aucun apporteur ne correspond");
  });

  it("les onglets et la pagination gardent la recherche", async () => {
    h.ids = ["a1", "a2", "a3"];
    const html = await rendre({ q: "lyon" });
    expect(html).toContain("onglet=a_verifier&amp;q=lyon");
    expect(html).toMatch(/page=2[^"]*q=lyon|q=lyon[^"]*page=2/);
  });

  it("dit la limite quand elle est atteinte", async () => {
    h.partielle = true;
    expect(await rendre({ q: "x" })).toContain("2000 fiches les plus récentes");
  });

  it("aucune couleur bleue", async () => {
    expect(await rendre({ q: "x" })).not.toMatch(/--info|blue/);
  });

  it.each(["reader", "editor"])(
    "rôle %s : la recherche est limitée à l'identité affichée, champ et message compris",
    async (role) => {
      h.role = role;
      const html = await rendre({ q: "lyon" });
      expect(h.recherches[0]).toMatchObject({ q: "lyon", identiteSeulement: true });
      expect(html).toContain("Nom ou dénomination");
      expect(html).not.toContain("e-mail, ville ou SIREN");
    },
  );

  it.each(["super_admin", "admin"])(
    "rôle %s : recherche complète, sans restriction",
    async (role) => {
      h.role = role;
      const html = await rendre({ q: "lyon" });
      expect(h.recherches[0]).not.toHaveProperty("identiteSeulement");
      expect(html).toContain("Nom, e-mail, ville ou SIREN");
    },
  );
});
