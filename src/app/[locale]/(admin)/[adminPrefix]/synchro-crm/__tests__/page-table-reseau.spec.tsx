/**
 * Fiche CRM3 — la carte des drapeaux dit si la table de suivi des apporteurs
 * existe ; sans droit d'accès, rien n'est lu.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  gardePage: vi.fn(),
  getCrmSyncHealth: vi.fn(),
  lireEtatTableReseau: vi.fn(),
  compterSuiviReseau: vi.fn(),
}));

vi.mock("@/server/auth/garde-page", () => ({ gardePage: d.gardePage }));
vi.mock("@/server/crm-sync/health", () => ({ getCrmSyncHealth: d.getCrmSyncHealth }));
vi.mock("@/server/crm-sync/table-reseau", () => ({
  lireEtatTableReseau: d.lireEtatTableReseau,
}));
vi.mock("@/server/crm-sync/suivi-reseau", () => ({
  compterSuiviReseau: d.compterSuiviReseau,
}));
vi.mock("@/server/actions/crm-sync/replay", () => ({ rejouerLigneCrmSyncAction: vi.fn() }));

import SynchroCrmPage from "../page";

const sante = {
  enabled: false,
  candidatesEnabled: false,
  guideEnabled: false,
  configured: false,
  backlog: 0,
  backlogThreshold: 100,
  lastSentAt: null,
  sent24h: 0,
  failures24h: 0,
  counts: { gave_up: 0 },
  oldestPendingMinutes: null,
  oldestPendingAt: null,
  reconciliation: { enabled: false, windowDays: 7, since: null, families: [] },
  inbound: { total: 0, last24h: 0, lastAt: null },
  errors: [],
};

const rendre = async () =>
  renderToStaticMarkup(
    await SynchroCrmPage({ params: Promise.resolve({ locale: "fr", adminPrefix: "console" }) }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  d.gardePage.mockResolvedValue({ autorise: true, role: "admin", peutEcrire: true });
  d.getCrmSyncHealth.mockResolvedValue(sante);
  d.compterSuiviReseau.mockResolvedValue(null);
});

describe("Synchro CRM — table de suivi des apporteurs", () => {
  it.each([
    ["presente", "table présente"],
    ["absente", "table absente"],
    ["incomplete", "table incomplète"],
    ["non_verifiable", "non vérifiable"],
  ])("état %s : affiche « %s »", async (etat, texte) => {
    d.lireEtatTableReseau.mockResolvedValue(etat);
    expect(await rendre()).toContain(`Suivi des apporteurs : </span>${texte}</p>`);
  });

  it.each([
    [0, "0 dossier d&#x27;essai non envoyé<"],
    [2, "2 dossiers d&#x27;essai non envoyés<"],
  ])("%s dossier(s) d'essai : le nombre est affiché", async (essaisEcartes, texte) => {
    d.lireEtatTableReseau.mockResolvedValue("presente");
    d.compterSuiviReseau.mockResolvedValue({
      contresignes: 3,
      recus: 3,
      refuses: 0,
      ignores: 0,
      jamaisRecus: 0,
      recusAnciens: 0,
      essaisEcartes,
    });
    expect(await rendre()).toContain(texte);
  });

  it("sans accès : refus, aucune lecture", async () => {
    d.gardePage.mockResolvedValue({ autorise: false, role: null, motif: "Rôle insuffisant." });
    const html = await rendre();
    expect(html).not.toContain("Suivi des apporteurs");
    expect(d.lireEtatTableReseau).not.toHaveBeenCalled();
    expect(d.getCrmSyncHealth).not.toHaveBeenCalled();
  });
});

describe("Synchro CRM — données personnelles des lignes en erreur", () => {
  const erreur = {
    id: "e1",
    eventType: "contact",
    subjectRef: "REF-PERSONNE",
    universe: "u",
    status: "failed",
    attempts: 1,
    responseStatus: 500,
    lastError: "boom",
    lastAttemptAt: null,
    createdAt: new Date(),
    payload: { nom: "CORPS-ENVOYE" },
  };

  it.each(["reader", "editor"])("rôle %s : ni source, ni corps, et rien n'est lu", async (role) => {
    d.gardePage.mockResolvedValue({ autorise: true, role, peutEcrire: role === "editor" });
    d.lireEtatTableReseau.mockResolvedValue("presente");
    d.getCrmSyncHealth.mockResolvedValue({ ...sante, errors: [erreur] });
    const html = await rendre();
    expect(html).not.toContain("Voir le corps envoyé");
    expect(html).not.toContain("REF-PERSONNE");
    expect(d.getCrmSyncHealth).toHaveBeenCalledWith({ avecDonnees: false });
  });

  it("administrateur : source et corps", async () => {
    d.lireEtatTableReseau.mockResolvedValue("presente");
    d.getCrmSyncHealth.mockResolvedValue({ ...sante, errors: [erreur] });
    const html = await rendre();
    expect(html).toContain("Voir le corps envoyé");
    expect(html).toContain("REF-PERSONNE");
    expect(d.getCrmSyncHealth).toHaveBeenCalledWith({ avecDonnees: true });
  });
});

describe("Synchro CRM — étapes des contrats", () => {
  beforeEach(() => d.lireEtatTableReseau.mockResolvedValue("presente"));
  afterEach(() => vi.unstubAllEnvs());

  it("canal éteint : rien", async () => {
    vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "false");
    expect(await rendre()).not.toContain("Étapes des contrats");
  });

  it("empreintes éteintes : l'écran le dit", async () => {
    vi.stubEnv("CRM_SYNC_ENABLED", "true");
    vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
    vi.stubEnv("CRM_SYNC_RESEAU_ETAPES_ENABLED", "true");
    vi.stubEnv("CRM_SYNC_RESEAU_EMPREINTES_ENABLED", "false");
    expect(await rendre()).toContain("ni étape, ni nom, ni contrat non contresigné ne partent");
  });
});
