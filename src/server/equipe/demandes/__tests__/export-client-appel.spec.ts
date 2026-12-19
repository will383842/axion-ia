/**
 * @vitest-environment node
 * RGPD art. 15 : ce que le régime « appel » écrit sur le CLIENT (ses demandes et le journal des déclarations).
 * Jamais l'identité de l'apporteur, `saisi_par`, ni `controle_*`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ demandes: vi.fn(), journal: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { findMany: h.demandes },
    teamMemberDemandeAppel: { findMany: h.journal },
  },
}));

import { chiffrerParole } from "@/lib/chiffrer-parole";
import { exporterAppelsPour } from "../export-client";

const CLE = process.env["PII_ENCRYPTION_KEY"];
beforeEach(() => {
  vi.clearAllMocks();
  process.env["PII_ENCRYPTION_KEY"] = "cd".repeat(32);
});
afterEach(() => {
  if (CLE === undefined) delete process.env["PII_ENCRYPTION_KEY"];
  else process.env["PII_ENCRYPTION_KEY"] = CLE;
});

const DEMANDE = {
  id: "d1",
  submissionId: "s1",
  appelEtat: "essai",
  appelJusquAt: new Date("2026-12-20T10:00:00Z"),
  appelProlongations: 1,
  appelPrisAt: null,
};

describe("export client : régime « appel »", () => {
  it("lit ses demandes au régime appel par fiche, et les lignes du journal, déchiffrées", async () => {
    h.demandes.mockResolvedValue([DEMANDE]);
    h.journal.mockResolvedValue([
      {
        demandeId: "d1",
        nature: "essai",
        faitAt: new Date("2026-12-18T09:00:00Z"),
        moyen: "telephone",
        suite: "rappel",
        motifSansSuite: null,
        personneJointe: chiffrerParole("Mme Durand"),
        note: chiffrerParole("à rappeler"),
      },
    ]);
    const r = await exporterAppelsPour(["s1"]);
    expect(h.demandes.mock.calls[0]![0].where).toEqual({
      submissionId: { in: ["s1"] },
      regime: "appel",
    });
    expect(h.journal.mock.calls[0]![0].where).toEqual({ demandeId: { in: ["d1"] } });
    expect(r).toEqual([
      {
        submissionId: "s1",
        etat: "essai",
        jusquLe: DEMANDE.appelJusquAt,
        prolongations: 1,
        prisLe: null,
        declarations: [
          {
            nature: "essai",
            faitLe: new Date("2026-12-18T09:00:00Z"),
            moyen: "telephone",
            suite: "rappel",
            motifSansSuite: null,
            personneJointe: "Mme Durand",
            note: "à rappeler",
          },
        ],
      },
    ]);
  });

  it("ne demande AUCUN champ sur l'apporteur, ni saisi_par, ni controle_*", async () => {
    h.demandes.mockResolvedValue([DEMANDE]);
    h.journal.mockResolvedValue([]);
    await exporterAppelsPour(["s1"]);
    const select = JSON.stringify([
      h.demandes.mock.calls[0]![0].select,
      h.journal.mock.calls[0]![0].select,
    ]);
    for (const interdit of ["apporteur", "saisiPar", "controle", "auteur", "certification"]) {
      expect(select).not.toContain(interdit);
    }
  });

  it("aucune fiche, aucune demande : aucune lecture du journal", async () => {
    expect(await exporterAppelsPour([])).toEqual([]);
    expect(h.demandes).not.toHaveBeenCalled();
    h.demandes.mockResolvedValue([]);
    expect(await exporterAppelsPour(["s1"])).toEqual([]);
    expect(h.journal).not.toHaveBeenCalled();
  });

  it("tables ou colonnes pas encore migrées (P2021, P2022) : liste vide ; autre panne : l'export échoue", async () => {
    for (const code of ["P2021", "P2022"]) {
      h.demandes.mockRejectedValueOnce(Object.assign(new Error("absente"), { code }));
      expect(await exporterAppelsPour(["s1"])).toEqual([]);
    }
    h.demandes.mockRejectedValueOnce(new Error("connexion perdue"));
    await expect(exporterAppelsPour(["s1"])).rejects.toThrow("connexion perdue");
  });
});
