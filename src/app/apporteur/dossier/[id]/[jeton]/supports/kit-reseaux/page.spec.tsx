// « Mon kit réseaux » : réservé à un apporteur signé, hors mode restreint, interrupteur allumé ; sinon l'écran
// « Réservé » (jamais un 404). Les ÉTAPES de démonstration ci-dessous ne vivent que dans ce test.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  actif: true,
  code: "abcdefghjk" as string | null,
  contexte: {
    pageEnLigne: true,
    palette: null as string | null,
    accordPage: "n" as "f" | "m" | "n",
  },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => h.dossier),
  etatLienDossier: vi.fn(async () => "invalide"),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => h.actif,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => true,
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("@/features/apporteurs-reseau/carte-code", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/apporteurs-reseau/carte-code")>()),
  assurerCodeCarte: vi.fn(async () => h.code),
}));
vi.mock("@/features/apporteurs-reseau/carte-visite-donnees", () => ({
  lireContexteCarte: vi.fn(async () => h.contexte),
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import { VueKitReseaux } from "../../_vues/VueKitReseaux";
import { VueMesSupports } from "../../_vues/VueMesSupports";
import Page, { metadata } from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const rendre = async (q: Record<string, string> = {}, id = ID) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ id, jeton: "jeton-valide" }),
      searchParams: Promise.resolve(q),
    }),
  );
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

beforeEach(() => {
  h.actif = true;
  h.code = "abcdefghjk";
  h.contexte = { pageEnLigne: true, palette: null, accordPage: "n" };
  h.dossier = { id: ID, statut: "signe", restreint: false, prenom: "Lea", nom: "Marchand" };
});

describe("la page « Mon kit réseaux »", () => {
  it("jamais indexée", () => {
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
  });

  it("apporteur signé : les cinq réseaux, le descriptif, le lien de SA page, les trois images, le prompt", async () => {
    const x = await rendre();
    const t = texte(x);
    for (const n of ["Facebook", "Instagram", "LinkedIn", "TikTok", "Google Business"])
      expect(t).toContain(n);
    expect(x).toContain("data-descriptif");
    expect(x).toContain("Collaborateur Axion-IA.com");
    expect(x).toMatch(/value="[^"]*\/c\/abcdefghjk"/);
    for (const p of ["banniere-bureau", "banniere-mobile", "photo-profil"])
      expect(x).toContain(`/supports/kit-reseaux/${p}/png`);
    expect(x).toContain("dl=1");
    expect(x).toContain("data-prompt-photo");
    expect(t).toContain("Les étapes de ce réseau arrivent bientôt.");
  });

  it("accord féminin (adresse ou fiche)", async () => {
    expect(texte(await rendre({ accord: "f" }))).toContain("Collaboratrice Axion-IA.com");
    h.contexte.accordPage = "f";
    expect(await rendre()).toContain("Collaboratrice Axion-IA.com");
  });

  it.each([
    ["interrupteur éteint", () => void (h.actif = false)],
    ["dossier introuvable", () => void (h.dossier = null)],
    ["non signé", () => void (h.dossier = { ...h.dossier, statut: "invite" })],
    ["restreint", () => void (h.dossier = { ...h.dossier, restreint: true })],
  ])("%s : écran « Réservé »", async (_n, regler) => {
    regler();
    const x = await rendre();
    expect(x).toContain("Réservé");
    expect(x).not.toContain("data-descriptif");
  });

  it("lien d'exemple : « Réservé »", async () => {
    expect(await rendre({}, ID_DOSSIER_EXEMPLE)).toContain("Réservé");
  });
});

describe("la vue du kit", () => {
  const ctx = {
    mode: "apporteur",
    id: ID,
    jeton: "j",
    base: `/apporteur/dossier/${ID}/j`,
  } as const;
  const demo = [
    {
      cle: "facebook",
      nom: "Réseau de démonstration",
      etapes: [
        { titre: "Premier geste", texte: "Texte neutre un." },
        { titre: "Second geste", texte: "Texte neutre deux." },
      ],
    },
  ] as const;

  it("les étapes fournies s'affichent dans l'ordre, numérotées", () => {
    const t = texte(
      renderToStaticMarkup(<VueKitReseaux ctx={ctx} reseaux={demo} accord="m" lienPage={null} />),
    );
    expect(t.indexOf("Étape 1")).toBeLessThan(t.indexOf("Étape 2"));
    expect(t).toContain("Premier geste");
    expect(t).not.toContain("arrivent bientôt");
  });

  it("vue console : aucun lien, aucun jeton", () => {
    const x = renderToStaticMarkup(
      <VueKitReseaux
        ctx={{ mode: "console", id: ID, base: "/fr/x/apporteurs/1/espace" }}
        reseaux={demo}
        accord="m"
        lienPage={null}
      />,
    );
    expect(x).not.toContain("/png");
    expect(x).toContain("data-lien-inerte");
  });

  it("aucun texte sous 18 px", () => {
    const x = renderToStaticMarkup(
      <VueKitReseaux ctx={ctx} reseaux={demo} accord="m" lienPage="https://x.test/c/a" />,
    );
    for (const m of x.matchAll(/text-\[(\d+)px\]/g))
      expect(Number(m[1])).toBeGreaterThanOrEqual(18);
  });
});

describe("la 4e famille dans le hub", () => {
  const ctx = {
    mode: "apporteur",
    id: ID,
    jeton: "j",
    base: `/apporteur/dossier/${ID}/j`,
  } as const;
  it("éteinte : absente", () => {
    const x = renderToStaticMarkup(<VueMesSupports ctx={ctx} q="" carte={null} />);
    expect(x).not.toContain("kit-reseaux");
  });
  it("allumée : une carte vers le kit et une pastille", () => {
    const x = renderToStaticMarkup(<VueMesSupports ctx={ctx} q="" carte={null} kitReseaux />);
    expect(x).toContain(`href="${ctx.base}/supports/kit-reseaux"`);
    expect(x).toContain('href="#kit-reseaux"');
    expect(texte(x)).toContain("Mon kit réseaux");
  });
  it("pendant une recherche : absente", () => {
    expect(
      renderToStaticMarkup(<VueMesSupports ctx={ctx} q="journée" carte={null} kitReseaux />),
    ).not.toContain("kit-reseaux");
  });
});
