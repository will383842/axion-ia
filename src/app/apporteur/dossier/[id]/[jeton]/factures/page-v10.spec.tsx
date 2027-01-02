// DS-8 : l'aiguillage de « Mes factures ». Interrupteur éteint = la page rend EXACTEMENT ce que rend
// l'ancienne vue sur les mêmes données (comparaison en direct, aucun instantané figé).
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  vue: null as unknown,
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
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  lireEspaceCommissions: async () => h.vue,
}));
const montants = vi.hoisted(() => vi.fn(async () => new Map()));
const etats = vi.hoisted(() => vi.fn(async () => new Map()));
vi.mock("@/features/apporteurs-reseau/design-v10/montants-pieces", () => ({
  lireMontantsPieces: montants,
  lireEtatsPieces: etats,
}));
vi.mock("@/features/apporteurs-reseau/releve-mensuel/espace", () => ({
  relevesDeLEspace: async () => [],
}));
vi.mock("../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { ID, JETON, JEUX, VIDE } from "../_v10/__tests__/commissions-jeux";
import { VueFactures } from "../_vues/VueFactures";
import Page from "./page";

const DOSSIER = { id: ID, statut: "signe", prenom: "Marie", regimeTva: "assujetti" };
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ id: ID, jeton: JETON }) }));
const ancienne = (vue: never) =>
  renderToStaticMarkup(
    <VueFactures
      dossier={DOSSIER}
      contexte={{ mode: "apporteur", id: ID, jeton: JETON, base: BASE }}
      vue={vue}
      releves={[]}
    />,
  );

beforeEach(() => {
  process.env.APPORTEUR_MES_COMMISSIONS_ENABLED = "true";
  h.dossier = DOSSIER;
});
afterEach(() => {
  for (const k of [
    "APPORTEUR_ESPACE_V10_ENABLED",
    "APPORTEUR_ESPACE_V10_PILOTES",
    "APPORTEUR_SUPPORTS_FICHES_ENABLED",
    "APPORTEUR_MES_COMMISSIONS_ENABLED",
  ])
    delete process.env[k];
});

describe("Mes factures, aiguillage V10", () => {
  it.each([
    ["absent", () => undefined],
    ["« false »", () => (process.env.APPORTEUR_ESPACE_V10_ENABLED = "false")],
    ["pilote d'un autre", () => (process.env.APPORTEUR_ESPACE_V10_PILOTES = "un-autre")],
  ])("%s : le rendu est celui de l'ancienne vue, au caractère près", async (_n, regler) => {
    regler();
    for (const fiches of ["false", "true"]) {
      process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED = fiches;
      for (const vue of [VIDE, ...Object.values(JEUX)]) {
        h.vue = vue;
        expect(await rendre()).toBe(ancienne(vue as never));
      }
    }
  });

  it("allumé pour cet apporteur : la vue V10 (le test ne dort pas)", async () => {
    process.env.APPORTEUR_ESPACE_V10_PILOTES = ID;
    h.vue = JEUX["D-APP-03"];
    const html = await rendre();
    expect(html).not.toBe(ancienne(h.vue as never));
    expect(html).toContain("Factures et relevés");
    expect(html).toContain(`${BASE}/factures/AXI-APP-2026-0014`);
    // Les montants sont lus pour LE dossier du lien, sur les pièces de sa vue.
    expect(montants).toHaveBeenLastCalledWith(ID, JEUX["D-APP-03"].pieces);
    expect(etats).toHaveBeenLastCalledWith(ID, JEUX["D-APP-03"].pieces);
  });
});
