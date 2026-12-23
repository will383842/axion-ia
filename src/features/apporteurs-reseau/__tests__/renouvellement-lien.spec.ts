/** `renouvelerLienExpire` : mise à jour gardée, journal, envoi à la fiche, alerte, journal de connexion. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  updateMany: vi.fn(),
  log: vi.fn(),
  prep: vi.fn(),
  envoyer: vi.fn(),
  alerte: vi.fn(),
  noter: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: async (f: (tx: unknown) => unknown) =>
      f({
        apporteurReseau: { updateMany: (...a: unknown[]) => h.updateMany(...a) },
        activityLog: { create: (...a: unknown[]) => h.log(...a) },
      }),
  },
}));
vi.mock("../verification", () => ({ preparerLien: (...a: unknown[]) => h.prep(...a) }));
vi.mock("../envois", () => ({ envoyer: (...a: unknown[]) => h.envoyer(...a) }));
vi.mock("../alerte-interne", () => ({ alerteInterne: (...a: unknown[]) => h.alerte(...a) }));
vi.mock("../journal-connexions-requete", () => ({
  noterConnexionDeLaRequete: (...a: unknown[]) => h.noter(...a),
}));

import { alerterDemandeLienRefusee, renouvelerLienExpire } from "../renouvellement-lien";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const NOW = new Date("2026-12-08T10:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  h.updateMany.mockResolvedValue({ count: 1 });
  h.prep.mockResolvedValue({
    ok: true,
    envoi: {
      gabarit: "apporteur-dossier-lien",
      destinataire: "fiche@exemple.fr",
      payload: { dossierUrl: "u" },
      entityType: "ApporteurReseau",
      entityId: ID,
    },
  });
  h.envoyer.mockResolvedValue("envoye");
});

describe("renouvelerLienExpire", () => {
  it("expiré : version +1 gardée, journal, envoi à l'adresse de la fiche, alerte, journal de connexion", async () => {
    expect(await renouvelerLienExpire(ID, 4, NOW)).toBe("envoye");
    expect(h.updateMany).toHaveBeenCalledWith({
      where: { id: ID, statut: "dossier_en_cours", signeParApporteurAt: null, versionLien: 4 },
      data: { versionLien: { increment: 1 } },
    });
    expect(h.log).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "apporteur.lien_renouvele_par_apporteur",
        targetType: "apporteur_reseau",
        targetId: ID,
        changes: { versionLien: 5 },
      }),
    });
    expect(h.envoyer).toHaveBeenCalledWith(
      expect.objectContaining({
        gabarit: "apporteur-dossier-lien",
        destinataire: "fiche@exemple.fr",
        jobId: `lien-renouvele-${ID}-5`,
        payload: { dossierUrl: "u", nouveauLien: true },
      }),
    );
    expect(h.alerte).toHaveBeenCalledWith(
      expect.objectContaining({
        jobId: `apporteur-lien-demande-${ID}-2026-12-08`,
        code: "apporteur_lien_renouvele",
        cibleType: "ApporteurReseau",
        cibleId: ID,
        chemin: `apporteurs/${ID}`,
      }),
    );
    expect(h.noter).toHaveBeenCalledWith(ID, "lien_renouvele", 5);
  });
  it("preparerLien refuse (fiche retirée, fermée, secret absent) : version inchangée, rien d'envoyé", async () => {
    h.prep.mockResolvedValue({ ok: false, message: "retirée" });
    expect(await renouvelerLienExpire(ID, 4, NOW)).toBe("rien");
    for (const f of [h.updateMany, h.log, h.envoyer, h.noter]) expect(f).not.toHaveBeenCalled();
    expect(h.alerte).not.toHaveBeenCalled();
  });
  it("envoi en échec : alerte « échec d'envoi du nouveau lien », pas « nouveau lien parti »", async () => {
    h.envoyer.mockResolvedValue("echec");
    expect(await renouvelerLienExpire(ID, 4, NOW)).toBe("rien");
    expect(h.alerte).toHaveBeenCalledTimes(1);
    expect(h.alerte.mock.calls[0]?.[0]).toMatchObject({ code: "apporteur_lien_renouvele_echec" });
    expect(h.alerte.mock.calls[0]?.[0].titre).toMatch(/échec/i);
  });
  it("au plus UNE alerte par dossier et par jour, même clé quelle que soit la nature", async () => {
    await renouvelerLienExpire(ID, 4, NOW);
    h.envoyer.mockResolvedValue("echec");
    await renouvelerLienExpire(ID, 5, NOW);
    await alerterDemandeLienRefusee(ID, NOW);
    const cles = h.alerte.mock.calls.map((c) => c[0].jobId);
    expect(new Set(cles).size).toBe(1);
    expect(cles[0]).toBe(`apporteur-lien-demande-${ID}-2026-12-08`);
    expect(h.alerte.mock.calls[2]?.[0].titre).toMatch(/trop de demandes/i);
  });
  it("version déjà changée (count 0) : aucun envoi, ni journal, ni alerte", async () => {
    h.updateMany.mockResolvedValue({ count: 0 });
    expect(await renouvelerLienExpire(ID, 4, NOW)).toBe("rien");
    expect(h.prep).toHaveBeenCalledTimes(1); // le contrôle seul, avant la version
    for (const f of [h.log, h.envoyer, h.alerte, h.noter]) expect(f).not.toHaveBeenCalled();
  });
});
