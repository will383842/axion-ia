// Petites corrections de boutons de l'espace (M1, M2, M4 à M7). Aucune page ne doit finir en impasse :
// lien mort = « Retrouver mon espace » ; lien valable en accès limité = l'accueil ou l'aide.
// « Télécharger » enregistre (`?dl=1`) ; l'affiche s'ouvre à part. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ dossier: null as Record<string, unknown> | null }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => h.dossier),
  etatLienDossier: vi.fn(async () => "invalide"),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  usePathname: () => "",
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
  redirect: vi.fn((adresse: string) => {
    throw new Error(`REDIRECT ${adresse}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
}));
vi.mock("./actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => true,
}));

import Commissions from "./commissions/page";
import Documents from "./documents/page";
import Outils from "./outils/page";
import KitReseaux from "./supports/kit-reseaux/page";
import Supports from "./supports/page";
import { ecran } from "./_v10/__tests__/demo/jeux-challenge";
import { ID, JETON, JEU_MIXTE, JEUX } from "./_v10/__tests__/commissions-jeux";
import { VueFacturesV10 } from "./_v10/VueFacturesV10";
import { VueMesCommissionsV10 } from "./_v10/VueMesCommissionsV10";

const ESPACE = `/apporteur/dossier/${ID}/${JETON}`;
const RETROUVER = "/apporteur/dossier/retrouver";
const signe = { id: ID, prenom: "Lea", nom: "Marchand", statut: "signe", pieces: [] };
const restreint = { ...signe, statut: "resilie", restreint: true };

const props = () => ({
  params: Promise.resolve({ id: ID, jeton: JETON }),
  searchParams: Promise.resolve({}),
});
const PAGES = {
  documents: Documents,
  outils: Outils,
  commissions: Commissions,
  supports: Supports,
  "kit réseaux": KitReseaux,
};
const rendre = async (page: (typeof PAGES)[keyof typeof PAGES]) =>
  renderToStaticMarkup(await page(props()));
const liens = (html: string) => [...html.matchAll(/<a[^>]*href="([^"]*)"/g)].map((m) => m[1]);

beforeEach(() => {
  h.dossier = null;
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("M1, M2 : un lien mort trouve toujours « Retrouver mon espace »", () => {
  it.each(Object.entries(PAGES))("%s", async (_nom, page) => {
    const html = await rendre(page);
    expect(liens(html)).toContain(RETROUVER);
    expect(html).toContain("Retrouver mon espace");
    expect(liens(html)).not.toContain(ESPACE);
  });

  it.each(Object.entries(PAGES))("%s : un dossier refusé donne le même écran", async (_n, page) => {
    const mort = await rendre(page);
    h.dossier = { ...signe, statut: "refuse" };
    // La grille ne regarde pas le statut : règle inchangée.
    if (page !== Commissions) expect(await rendre(page)).toBe(mort);
  });
});

describe("M2 : contrat terminé, lien valable", () => {
  it.each([
    ["supports", Supports],
    ["kit réseaux", KitReseaux],
  ] as const)("%s : son accueil et l'aide", async (_n, page) => {
    h.dossier = restreint;
    const l = liens(await rendre(page));
    expect(l).toContain(ESPACE);
    expect(l).toContain(`${ESPACE}/aide?sujet=autre`);
    expect(l).not.toContain(RETROUVER);
  });

  it.each([
    ["outils", Outils],
    ["commissions", Commissions],
  ] as const)("%s : retour à son accueil", async (_n, page) => {
    h.dossier = restreint;
    expect(liens(await rendre(page))).toContain(ESPACE);
  });
});

describe("M5 : « Mes documents » en accès limité", () => {
  it("mène à ses documents, sur l'accueil", async () => {
    h.dossier = restreint;
    await expect(Documents(props())).rejects.toThrow(`REDIRECT ${ESPACE}#documents`);
  });

  it("nouvel espace éteint : rien ne change", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "false");
    h.dossier = restreint;
    await expect(Documents(props())).resolves.toBeTruthy();
  });
});

describe("M6 : « Télécharger » enregistre le fichier", () => {
  const contexte = { mode: "apporteur", id: ID, jeton: JETON, base: ESPACE } as const;
  const dossier = { id: ID, prenom: "Lea" };
  const releves = [{ numero: "REL-2026-11", periode: "2026-11", rang: 0 }] as never;
  const pieces = (html: string) =>
    liens(html).filter((l) => /\/(factures|releves)\/[^/]+$/.test(l!));

  it.each(Object.entries({ ...JEUX, mixte: JEU_MIXTE }))("%s", (_n, vue) => {
    for (const html of [
      renderToStaticMarkup(
        <VueFacturesV10
          dossier={dossier}
          contexte={contexte}
          vue={vue}
          releves={releves}
          montants={new Map()}
        />,
      ),
      ...[true, false].map((sousContrat) =>
        renderToStaticMarkup(
          <VueMesCommissionsV10
            dossier={dossier}
            contexte={contexte}
            vue={vue}
            releves={releves}
            sousContrat={sousContrat}
          />,
        ),
      ),
    ]) {
      for (const lien of pieces(html)) expect(lien).toMatch(/\?dl=1$/);
    }
  });

  it("le jeu porte bien des liens de pièces", () => {
    const html = renderToStaticMarkup(
      <VueFacturesV10
        dossier={dossier}
        contexte={contexte}
        vue={JEU_MIXTE}
        releves={releves}
        montants={new Map()}
      />,
    );
    expect(pieces(html.replaceAll("?dl=1", "")).length).toBeGreaterThan(1);
  });
});

describe("M7 : l'affiche s'ouvre dans un nouvel onglet", () => {
  it("le lien « Affiche »", () => {
    const html = renderToStaticMarkup(ecran());
    const a = /<a[^>]*href="[^"]*\/challenge\/affiche\/c-dec"[^>]*>/.exec(html)?.[0];
    expect(a).toContain('target="_blank"');
    expect(a).toContain('rel="noopener"');
  });
});
