// « Mes factures » : accès, pièces de l'apporteur, avoir sans date, liens de téléchargement.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  vue: null as unknown,
  releves: [] as unknown[],
  commissions: true,
  challenges: true,
  lire: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => h.commissions,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.challenges,
}));
vi.mock("../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  lireEspaceCommissions: (...a: unknown[]) => {
    h.lire(...a);
    return h.vue;
  },
}));
vi.mock("@/features/apporteurs-reseau/releve-mensuel/espace", () => ({
  relevesDeLEspace: async () => h.releves,
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import Page, { metadata } from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const BASE = `/apporteur/dossier/${ID}/jeton-valide`;

const params = (id = ID) => ({ params: Promise.resolve({ id, jeton: "jeton-valide" }) });
const rendre = async (id = ID) => renderToStaticMarkup(await Page(params(id)));
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const vide = { entreprises: [], horsEntreprise: [], virements: [], pieces: [], tronque: false };
const riche = {
  ...vide,
  pieces: [
    { numero: "AXI-APP-2026-0014", genre: "facture", le: new Date("2026-11-18T09:00:00Z") },
    { numero: "AXI-APP-2026-0011", genre: "avoir", le: null },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  h.dossier = {
    id: ID,
    statut: "signe",
    prenom: "Marie",
    restreint: false,
    regimeTva: "assujetti",
  };
  h.commissions = true;
  h.challenges = true;
  h.vue = vide;
  h.releves = [];
});

describe("accès", () => {
  it("noindex", () =>
    expect(metadata.robots).toMatchObject({ index: false, follow: false, nocache: true }));

  it.each([
    ["interrupteur éteint", () => (h.commissions = false)],
    ["lien invalide", () => (h.dossier = null)],
    ["mode restreint", () => (h.dossier = { ...(h.dossier as object), restreint: true })],
    [
      "dossier non signé",
      () => (h.dossier = { ...(h.dossier as object), statut: "dossier_en_cours" }),
    ],
  ])("%s : 404", async (_n, regler) => {
    regler();
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.lire).not.toHaveBeenCalled();
  });

  it("lien d'exemple : écran d'exemple, jamais un 404, sans lire la base", async () => {
    h.dossier = null;
    const html = await rendre(ID_DOSSIER_EXEMPLE);
    expect(texte(html)).toContain("lien d'exemple");
    expect(h.lire).not.toHaveBeenCalled();
  });

  it("lit le dossier relu, pas l'identifiant de l'adresse", async () => {
    await rendre("AUTRE-ID-DANS-L-ADRESSE");
    expect(h.lire).toHaveBeenCalledWith({ id: ID, regimeTva: "assujetti" }, expect.any(Date));
  });
});

describe("rendu", () => {
  it("dit comment naissent les autofactures", async () => {
    const t = texte(await rendre());
    expect(t).toContain("a réglé la prestation en totalité");
    expect(t).toContain("Vous les recevez aussi par e-mail.");
    expect(t).not.toContain("prestation est réalisée");
  });

  it("une carte par pièce, avec le lien de téléchargement exact", async () => {
    h.vue = riche;
    const html = await rendre();
    const t = texte(html);
    expect(t).toContain("Facture n° AXI-APP-2026-0014 du 18 novembre 2026");
    expect(t).toContain("Avoir n° AXI-APP-2026-0011");
    expect(t).not.toContain("undefined");
    expect(html).toContain(`${BASE}/factures/AXI-APP-2026-0014`);
    expect(html).toContain(`${BASE}/factures/AXI-APP-2026-0011`);
    expect(t).toContain("Télécharger le PDF");
  });

  it("un avoir sans date ne plante pas et ne recopie pas « du »", async () => {
    h.vue = { ...vide, pieces: [{ numero: "AXI-APP-2026-0011", genre: "avoir", le: null }] };
    const t = texte(await rendre());
    expect(t).toContain("Avoir n° AXI-APP-2026-0011");
    expect(t).not.toMatch(/Avoir n° AXI-APP-2026-0011 du/);
  });

  it("état vide : « Aucune facture pour l'instant. »", async () => {
    expect(texte(await rendre())).toContain("Aucune facture pour l'instant.");
  });

  it("données tronquées : la phrase de borne s'ajoute", async () => {
    h.vue = { ...riche, tronque: true };
    expect(texte(await rendre())).toContain("Les plus anciennes ne sont pas affichées.");
  });

  it("les relevés envoyés sont repris sous les factures", async () => {
    h.releves = [
      {
        numero: "REL-2026-10-0004",
        periode: "2026-10",
        rang: 0,
        envoyeAt: new Date("2026-11-03T09:00:00Z"),
      },
    ];
    const html = await rendre();
    expect(texte(html)).toContain("Mes relevés mensuels");
    expect(html).toContain(`${BASE}/releves/REL-2026-10-0004`);
  });

  it("un seul h1", async () => {
    const html = await rendre();
    expect(html.match(/<h1/g)?.length ?? 0).toBe(1);
  });
});
