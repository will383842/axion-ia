// Lien personnel BON, page fermée (G3 de la grande vérification) : la page le dit et garde le menu.
// Lien faux, expiré ou espace fermé : la même issue qu'avant, quelle que soit la page. Rien ne doit
// apprendre quoi que ce soit à qui n'a pas de lien valable. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const BASE = `/apporteur/dossier/${ID}`;

const DOSSIERS = {
  "lien-ancien": { id: ID, statut: "signe", prenom: "Alix" },
  "lien-attente": { id: ID, statut: "dossier_en_cours", prenom: "Alix" },
  "lien-restreint": { id: ID, statut: "signe", restreint: true, prenom: "Alix" },
  // Espace fermé : le jeton est bon, le dossier se lit, mais le statut ferme tout.
  "lien-ferme": { id: ID, statut: "refuse", prenom: "Alix" },
} as Record<string, { id: string; statut: string }>;

const h = vi.hoisted(() => ({ lectures: [] as string[] }));

vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("404");
  },
  redirect: (url: string) => {
    throw new Error(`> ${url}`);
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async (_id: string, jeton: string) => {
    h.lectures.push(jeton);
    return DOSSIERS[jeton] ?? null;
  },
  etatLienDossier: async (_id: string, jeton: string) =>
    jeton === "lien-expire" ? { expire: true, versionLien: 1 } : "invalide",
}));
vi.mock("@/features/apporteurs-reseau/contrat-en-vigueur-parmi", () => ({
  contratEnVigueurParmi: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/proposition-appel", () => ({
  avenantAppelActif: async () => process.env.ESSAI_AVENANT_APPEL === "true",
  constaterNotificationAppel: async () => null,
}));
vi.mock("./EspaceCadre", () => ({
  EspaceCadre: ({ titre, children }: { titre: string; children: React.ReactNode }) => (
    <div data-menu="">
      <h1>{titre}</h1>
      {children}
    </div>
  ),
}));

import AvenantAppel from "./avenant-appel/page";
import Reglements from "./challenge/reglements/page";
import Echanges from "./entreprises/echanges/page";
import Trouver from "./entreprises/trouver/page";
import Factures from "./factures/page";
import MesCommissions from "./mes-commissions/page";
import PhotoRecentes from "./photo/recentes/page";
import Photo from "./photo/page";
import Stats from "./stats/page";

type Page = (p: {
  params: Promise<{ id: string; jeton: string }>;
}) => Promise<React.ReactNode> | React.ReactNode;

const PAGES = [
  ["Trouver", Trouver],
  ["Mes échanges", Echanges],
  ["Factures", Factures],
  ["Mon année en chiffres", Stats],
  ["Mes commissions", MesCommissions],
  ["Avenant « appel »", AvenantAppel],
  ["Règlements", Reglements],
] as unknown as [string, Page][];

const ouvrir = async (page: Page, jeton: string) =>
  renderToStaticMarkup(
    (await page({ params: Promise.resolve({ id: ID, jeton }) })) as React.ReactElement,
  );
const issue = (page: Page, jeton: string) =>
  ouvrir(page, jeton).then(
    () => "200",
    (e: Error) => e.message,
  );

const PHRASE = "Cette page n'est pas ouverte dans votre espace.";
/** Le texte lu : le dernier mot d'un titre peut être dans sa propre balise (italique). */
const lu = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

/** `interrupteurs` : les pages elles-mêmes sont-elles allumées ? */
function regler(v10: boolean, interrupteurs: boolean) {
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", v10 ? "true" : "");
  vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", "");
  for (const cle of [
    "APPORTEUR_ANNUAIRE_ENABLED",
    "APPORTEUR_MES_COMMISSIONS_ENABLED",
    "APPORTEUR_CHALLENGES_ESPACE_ENABLED",
    "ESSAI_AVENANT_APPEL",
  ])
    vi.stubEnv(cle, interrupteurs ? "true" : "");
}

beforeEach(() => {
  h.lectures.length = 0;
});
afterEach(() => vi.unstubAllEnvs());

describe.each(PAGES)("%s", (_nom, page) => {
  it.each([true, false])(
    "lien faux ou espace fermé : 404, rien d'autre (page allumée : %s)",
    async (allumee) => {
      regler(true, allumee);
      expect(await issue(page, "lien-faux")).toBe("404");
      // « Mes commissions » : ses pièces restent lisibles selon sa propre règle, qui ne change pas.
      expect(await issue(page, "lien-ferme")).toBe("404");
    },
  );

  it("lien expiré : renvoi vers l'accueil si la page est allumée, 404 sinon (comme avant)", async () => {
    regler(true, true);
    expect(await issue(page, "lien-expire")).toBe(`> ${BASE}/lien-expire`);
    regler(true, false);
    expect(await issue(page, "lien-expire")).toBe("404");
  });

  it("nouvel espace éteint : la page fermée répond 404, comme avant", async () => {
    regler(false, false);
    expect(await issue(page, "lien-ancien")).toBe("404");
  });

  it("lien bon, page fermée : le menu, la phrase, le retour à l'accueil", async () => {
    regler(true, false);
    const html = await ouvrir(page, "lien-ancien");
    expect(html).toContain("data-menu");
    expect(lu(html)).toContain(PHRASE);
    expect(html).toContain("Votre accès fonctionne.");
    expect(html).toContain("Retour à l&#x27;accueil");
    expect(html).toContain(`href="${BASE}/lien-ancien"`);
    expect(html).not.toContain("a pris fin");
  });
});

describe.each([
  ["Ma photo", Photo],
  ["Photos récentes", PhotoRecentes],
] as unknown as [string, Page][])("%s (ouverte à tout dossier signé)", (_nom, page) => {
  it("lien faux, expiré, espace fermé : comme avant", async () => {
    regler(true, false);
    expect(await issue(page, "lien-faux")).toBe("404");
    expect(await issue(page, "lien-ferme")).toBe("404");
    expect(await issue(page, "lien-expire")).toBe(`> ${BASE}/lien-expire`);
  });

  it("accès limité : la page pas ouverte ; nouvel espace éteint : 404, comme avant", async () => {
    regler(true, false);
    expect(lu(await ouvrir(page, "lien-restreint"))).toContain(PHRASE);
    regler(false, false);
    expect(await issue(page, "lien-restreint")).toBe("404");
  });
});

describe("sans menu quand le dossier n'en a pas", () => {
  it("accès limité : la phrase et le retour, sans menu", async () => {
    regler(true, false);
    const html = await ouvrir(Trouver as unknown as Page, "lien-restreint");
    expect(lu(html)).toContain(PHRASE);
    expect(html).not.toContain("data-menu");
    expect(html).toContain(`href="${BASE}/lien-restreint"`);
  });

  it("contrat ancien, annuaire allumé : le cas des captures, plus de « lien mort »", async () => {
    regler(true, true);
    const html = await ouvrir(Trouver as unknown as Page, "lien-ancien");
    expect(lu(html)).toContain(PHRASE);
  });
});
