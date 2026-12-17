/**
 * @vitest-environment node
 * RGPD C3 : l'export art. 15 du client rend les champs du régime garde, jamais la vérification ni la dérogation.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMemberDemande: { findMany: h.findMany } } }));

import { exporterDemandesGardePour } from "../export-client";

beforeEach(() => vi.clearAllMocks());

const LIGNE = {
  submissionId: "s1",
  rappelPersonneAt: new Date("2026-12-16T10:00:00Z"),
  rappelPersonneIssue: "joint",
  secondEssaiAt: new Date("2026-12-16T12:00:00Z"),
  secondEssaiIssue: "pas_joint",
  promesseClientAt: new Date("2026-12-16T09:00:00Z"),
  clientTemoinEnvoyeAt: new Date("2026-12-16T10:05:00Z"),
  clientCreneau: "2026-12-17_matin",
  clientCreneauAt: new Date("2026-12-16T11:00:00Z"),
  clientRienRecuAt: null,
};

describe("export client : demandes du régime garde (C3)", () => {
  it("demande l'ensemble des champs, et AUCUN champ interne ou lié à un tiers", async () => {
    h.findMany.mockResolvedValue([LIGNE]);
    const r = await exporterDemandesGardePour(["s1"]);
    expect(r).toEqual([LIGNE]);
    const arg = h.findMany.mock.calls[0]![0];
    expect(arg.where).toEqual({ submissionId: { in: ["s1"] } });
    expect(Object.keys(arg.select).sort()).toEqual(
      [
        "clientCreneau",
        "clientCreneauAt",
        "clientRienRecuAt",
        "clientTemoinEnvoyeAt",
        "rappelPersonneAt",
        "promesseClientAt",
        "rappelPersonneIssue",
        "secondEssaiAt",
        "secondEssaiIssue",
        "submissionId",
      ].sort(),
    );
    for (const interdit of ["verification", "derogation", "apporteurId"]) {
      expect(JSON.stringify(arg.select)).not.toContain(interdit);
    }
  });

  it("aucune fiche : aucune lecture ; table absente : liste vide ; autre panne : l'export échoue", async () => {
    expect(await exporterDemandesGardePour([])).toEqual([]);
    expect(h.findMany).not.toHaveBeenCalled();
    h.findMany.mockRejectedValueOnce(Object.assign(new Error("absente"), { code: "P2021" }));
    expect(await exporterDemandesGardePour(["s1"])).toEqual([]);
    h.findMany.mockRejectedValueOnce(new Error("connexion perdue"));
    await expect(exporterDemandesGardePour(["s1"])).rejects.toThrow("connexion perdue");
  });

  it("une demande sans aucune trace du régime ne sort pas", async () => {
    h.findMany.mockResolvedValue([
      {
        submissionId: "s2",
        rappelPersonneAt: null,
        rappelPersonneIssue: null,
        secondEssaiAt: null,
        secondEssaiIssue: null,
        promesseClientAt: null,
        clientTemoinEnvoyeAt: null,
        clientCreneau: null,
        clientCreneauAt: null,
        clientRienRecuAt: null,
      },
    ]);
    expect(await exporterDemandesGardePour(["s2"])).toEqual([]);
  });

  it("une ligne qui n'a que secondEssaiAt sort", async () => {
    const seule = {
      submissionId: "s3",
      rappelPersonneAt: null,
      rappelPersonneIssue: null,
      secondEssaiAt: new Date("2026-12-16T12:00:00Z"),
      secondEssaiIssue: null,
      promesseClientAt: null,
      clientTemoinEnvoyeAt: null,
      clientCreneau: null,
      clientCreneauAt: null,
      clientRienRecuAt: null,
    };
    h.findMany.mockResolvedValue([seule]);
    expect(await exporterDemandesGardePour(["s3"])).toEqual([seule]);
  });

  it("la route d'export l'appelle et le rend (rougit si le branchement disparaît)", () => {
    const route = readFileSync(join(process.cwd(), "src/app/api/gdpr-export/route.ts"), "utf8");
    expect(route).toContain("exporterDemandesGardePour(submissions.map");
    expect(route).toMatch(/^\s+demandesGarde,$/m);
  });
});
