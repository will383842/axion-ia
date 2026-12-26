import { beforeEach, describe, expect, it, vi } from "vitest";

const gardePage = vi.fn();
const chargerPilotageSeo = vi.fn();
const chargerProspects = vi.fn();
vi.mock("@/server/auth/garde-page", () => ({ gardePage: (...a: unknown[]) => gardePage(...a) }));
vi.mock("@/server/actions/content-gen/pilotage", () => ({
  chargerPilotageSeo: () => chargerPilotageSeo(),
  chargerDecisionsSeo: async () => null,
  chargerMajArticlesAValider: async () => null,
  chargerIndexationSeo: async () => null,
  chargerAmeliorationsSeo: async () => ({ etat: "eteint" }),
  chargerSitemapsSeo: async () => null,
  chargerAujourdhui: async () => null,
  chargerPagesTemoins: async () => null,
  chargerOpportunitesValeur: async () => null,
  chargerObjectifs: async () => null,
  chargerIaBing: async () => null,
  chargerProspectsObjectifs: async () => null,
  chargerClarity: async () => undefined,
}));

vi.mock("@/server/actions/content-gen/prospects", () => ({
  chargerProspects: () => chargerProspects(),
}));

vi.mock("@/server/actions/content-gen/pilotage-corrections-indexation", () => ({
  validerCorrectionIndexation: vi.fn(),
  ecarterCorrectionIndexation: vi.fn(),
}));
vi.mock("@/server/actions/content-gen/pilotage-explorees", () => ({
  arreterEssaiExplorees: vi.fn(),
  demarrerEssaiExplorees: vi.fn(),
  ecarterExploree: vi.fn(),
  fusionnerExploree: vi.fn(),
  marquerExploreeEnrichie: vi.fn(),
  reecrireExploree: vi.fn(),
}));
vi.mock("@/server/actions/content-gen/pilotage-decider", () => ({
  validerPropositionSeo: async () => {},
  refuserPropositionSeo: async () => {},
  annulerEnMesureSeo: async () => {},
}));
vi.mock("@/server/actions/content-gen/pilotage-concurrents", () => ({
  enregistrerConcurrentsSeo: async () => {},
}));
vi.mock("@/server/actions/content-gen/pilotage-ia-generative", () => ({
  deposerIaGenerative: async () => {},
}));
vi.mock("@/server/actions/content-gen/pilotage-lecture-mensuelle", () => ({
  deposerLectureMensuelleSeo: async () => {},
}));

vi.mock("@/server/actions/content-gen/pilotage-maj-articles", () => ({
  validerMajArticle: async () => {},
  refuserMajArticle: async () => {},
}));

vi.mock("@/server/actions/content-gen/marquer-alerte-seo", () => ({
  marquerAlerteSeoAction: async () => ({ ok: true, fausses: 0 }),
}));
vi.mock("@/server/actions/content-gen/indexnow-ping", () => ({
  pingIndexNowAction: async () => ({ ok: true, status: 200, message: "", urlsPinged: 0 }),
}));
const chargerInterrupteurs = vi.fn();
vi.mock("@/server/seo-pilotage/interrupteurs/releve", () => ({
  chargerInterrupteurs: () => chargerInterrupteurs(),
}));
const chargerEnvoisBing = vi.fn();
vi.mock("@/server/seo-pilotage/lecture-unique/envois-bing", () => ({
  chargerEnvoisBing: () => chargerEnvoisBing(),
}));
const compterActualitesAnciennes = vi.fn();
vi.mock("@/server/seo-pilotage/lecture-unique/actualites-anciennes", () => ({
  compterActualitesAnciennes: () => compterActualitesAnciennes(),
}));
vi.mock("@/env", () => ({ env: {} }));
vi.mock("../_v2/ImportGsc", () => ({ ImportGsc: () => <p>import-gsc</p> }));

import PilotageSeoPage, { metadata } from "../page";

const props = {
  params: Promise.resolve({ locale: "fr", adminPrefix: "admin" }),
  searchParams: Promise.resolve({}),
};

describe("page Visibilité : accès", () => {
  it("titre de l'onglet du navigateur : « Visibilité | Axion-IA.com »", () => {
    expect(metadata.title).toBe("Visibilité | Axion-IA.com");
  });

  beforeEach(() => {
    gardePage.mockReset();
    chargerPilotageSeo.mockReset();
    chargerProspects.mockReset();
  });

  it("passe par la garde de la console avant toute lecture", async () => {
    gardePage.mockResolvedValue({ autorise: false, motif: "role" });
    await PilotageSeoPage(props);
    expect(gardePage).toHaveBeenCalledWith("consultation", "/fr/admin/login");
    expect(chargerPilotageSeo).not.toHaveBeenCalled();
  });

  it("si la garde redirige (pas de session), aucune lecture n'a lieu", async () => {
    gardePage.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(PilotageSeoPage(props)).rejects.toThrow("NEXT_REDIRECT");
    expect(chargerPilotageSeo).not.toHaveBeenCalled();
  });

  it("accès accordé : charge le modèle", async () => {
    gardePage.mockResolvedValue({ autorise: true, role: "admin", peutEcrire: true });
    chargerPilotageSeo.mockResolvedValue({ etat: "eteint" });
    await PilotageSeoPage(props);
    expect(chargerPilotageSeo).toHaveBeenCalledOnce();
  });

  it("rôle d'écriture non éditeur (secrétaire) : refus nommé, aucune lecture", async () => {
    gardePage.mockResolvedValue({ autorise: true, role: "secretaire", peutEcrire: true });
    await PilotageSeoPage(props);
    expect(chargerPilotageSeo).not.toHaveBeenCalled();
  });

  it("onglet Prospects : un administrateur déclenche la lecture des prospects", async () => {
    gardePage.mockResolvedValue({ autorise: true, role: "admin", peutEcrire: true });
    chargerPilotageSeo.mockResolvedValue({ etat: "eteint" });
    chargerProspects.mockResolvedValue(null);
    await PilotageSeoPage({ ...props, searchParams: Promise.resolve({ onglet: "prospects" }) });
    expect(chargerProspects).toHaveBeenCalledOnce();
  });

  it("onglet Prospects : un éditeur n'ouvre jamais la lecture des prospects", async () => {
    gardePage.mockResolvedValue({ autorise: true, role: "editor", peutEcrire: true });
    chargerPilotageSeo.mockResolvedValue({ etat: "eteint" });
    await PilotageSeoPage({ ...props, searchParams: Promise.resolve({ onglet: "prospects" }) });
    expect(chargerProspects).not.toHaveBeenCalled();
  });

  it.each([
    ["super_admin", 1],
    ["admin", 1],
    ["editor", 0],
  ] as const)("Santé, rôle %s : relevé des interrupteurs lu %i fois", async (role, fois) => {
    chargerInterrupteurs.mockReset();
    gardePage.mockResolvedValue({ autorise: true, role, peutEcrire: true });
    chargerPilotageSeo.mockResolvedValue({ etat: "actif", source: {} });
    await PilotageSeoPage({ ...props, searchParams: Promise.resolve({ onglet: "sante" }) });
    expect(chargerInterrupteurs).toHaveBeenCalledTimes(fois);
  });

  it.each([
    ["super_admin", 1],
    ["admin", 1],
    ["editor", 0],
  ] as const)(
    "IA et Bing, rôle %s : envois par expéditeur et actualités anciennes lus %i fois",
    async (role, fois) => {
      chargerEnvoisBing.mockReset();
      compterActualitesAnciennes.mockReset();
      gardePage.mockResolvedValue({ autorise: true, role, peutEcrire: true });
      chargerPilotageSeo.mockResolvedValue({ etat: "actif", source: {} });
      await PilotageSeoPage({ ...props, searchParams: Promise.resolve({ onglet: "ia-bing" }) });
      expect(chargerEnvoisBing).toHaveBeenCalledTimes(fois);
      expect(compterActualitesAnciennes).toHaveBeenCalledTimes(fois);
    },
  );

  it("les autres onglets ne lisent pas les prospects", async () => {
    gardePage.mockResolvedValue({ autorise: true, role: "admin", peutEcrire: true });
    chargerPilotageSeo.mockResolvedValue({ etat: "eteint" });
    await PilotageSeoPage(props);
    expect(chargerProspects).not.toHaveBeenCalled();
  });
});
