/**
 * @vitest-environment node
 * Effacement : le journal des déclarations d'appel est NEUTRALISÉ (note, personne jointe, motif de contrôle à NULL),
 * jamais supprimé. Les demandes liées sont mises à l'écart de la campagne (motif « effacement »).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => {
  const appels = new Map<string, ReturnType<typeof vi.fn>>();
  const defaut = (modele: string, methode: string) => {
    const cle = `${modele}.${methode}`;
    if (!appels.has(cle)) {
      const f = vi.fn(async () =>
        methode === "findMany" ? [] : methode === "findUnique" ? null : { count: 0 },
      );
      appels.set(cle, f);
    }
    return appels.get(cle)!;
  };
  return { appels, defaut };
});

vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: (_c, modele: string) =>
        new Proxy({}, { get: (_m, methode: string) => h.defaut(modele, methode) }),
    },
  ),
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmail: () => "h",
  hashEmailForLookup: () => "empreinte",
}));
vi.mock("@/lib/r2-storage", () => ({ deleteFromR2: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/partners-sync/producteurs/client", () => ({
  chargeClientAvant: vi.fn(),
  emettreFaitClient: vi.fn(),
}));

import { eraseReseauApporteurForEmail, eraseSubmissionsForEmail } from "@/lib/rgpd-erase";

const f = (modele: string, methode: string) => h.defaut(modele, methode);
const NEUTRE = { note: null, personneJointe: null, controleMotif: null };

beforeEach(() => {
  for (const m of h.appels.values()) {
    m.mockReset();
  }
  h.appels.clear();
});

describe("effacement de la personne (fiches) : journal d'appel", () => {
  it("lit les fiches par empreinte AVANT l'anonymisation, puis neutralise le journal de SES demandes, sans supprimer", async () => {
    f("submission", "findMany").mockResolvedValue([{ id: "s1" }, { id: "s2" }]);
    f("teamMemberDemande", "findMany").mockResolvedValue([{ id: "d1" }]);
    await eraseSubmissionsForEmail("personne@exemple.invalid");

    const lecture = f("submission", "findMany");
    expect(lecture.mock.calls[0]![0].where.OR).toContainEqual({ contactEmailHash: "empreinte" });
    expect(lecture.mock.invocationCallOrder[0]!).toBeLessThan(
      f("submission", "updateMany").mock.invocationCallOrder[0]!,
    );
    expect(f("teamMemberDemande", "findMany").mock.calls[0]![0].where).toEqual({
      submissionId: { in: ["s1", "s2"] },
    });
    expect(f("teamMemberDemandeAppel", "updateMany")).toHaveBeenCalledWith({
      where: { demandeId: { in: ["d1"] } },
      data: NEUTRE,
    });
    expect(f("teamMemberDemandeAppel", "deleteMany")).not.toHaveBeenCalled();
    expect(f("teamMemberDemandeAppel", "delete")).not.toHaveBeenCalled();
  });

  it("met les mêmes demandes à l'écart de la campagne, motif « effacement »", async () => {
    f("submission", "findMany").mockResolvedValue([{ id: "s1" }]);
    f("teamMemberDemande", "findMany").mockResolvedValue([{ id: "d1" }]);
    await eraseSubmissionsForEmail("personne@exemple.invalid");
    expect(f("teamMemberDemande", "updateMany")).toHaveBeenCalledWith({
      where: { submissionId: { in: ["s1"] } },
      data: { campagneExclueAt: expect.any(Date), campagneExclueMotif: "effacement" },
    });
    expect(f("teamMemberDemande", "deleteMany")).not.toHaveBeenCalled();
  });

  it("aucune fiche : aucune écriture dans le journal", async () => {
    await eraseSubmissionsForEmail("personne@exemple.invalid");
    expect(f("teamMemberDemandeAppel", "updateMany")).not.toHaveBeenCalled();
  });

  it("table ou colonne pas encore migrée (P2021, P2022) : l'effacement aboutit ; autre panne : elle remonte", async () => {
    f("submission", "findMany").mockResolvedValue([{ id: "s1" }]);
    f("teamMemberDemande", "findMany").mockResolvedValue([{ id: "d1" }]);
    for (const code of ["P2021", "P2022"]) {
      f("teamMemberDemandeAppel", "updateMany").mockRejectedValueOnce(
        Object.assign(new Error("absente"), { code }),
      );
      await expect(eraseSubmissionsForEmail("personne@exemple.invalid")).resolves.toEqual({
        anonymized: 0,
      });
    }
    f("teamMemberDemandeAppel", "updateMany").mockRejectedValueOnce(new Error("connexion perdue"));
    await expect(eraseSubmissionsForEmail("personne@exemple.invalid")).rejects.toThrow(
      "connexion perdue",
    );
  });
});

describe("effacement côté réseau : la présentation liée et l'apporteur", () => {
  const APPORTEUR = {
    id: "a1",
    signeParSocieteAt: null,
    contratCle: null,
    contratSigneCle: null,
    _count: { commissions: 0 },
  };

  it("la présentation est lue PAR l'empreinte de la personne, et le journal de ses demandes est neutralisé", async () => {
    f("presentationEntreprise", "findMany").mockResolvedValue([{ id: "p1" }]);
    f("teamMemberDemande", "findMany").mockResolvedValue([{ id: "d9" }]);
    await eraseReseauApporteurForEmail("personne@exemple.invalid");
    expect(f("presentationEntreprise", "findMany").mock.calls[0]![0].where).toEqual({
      personneEmailHash: "empreinte",
    });
    expect(f("teamMemberDemande", "findMany").mock.calls[0]![0].where).toEqual({
      presentationId: { in: ["p1"] },
    });
    expect(f("teamMemberDemandeAppel", "updateMany")).toHaveBeenCalledWith({
      where: { demandeId: { in: ["d9"] } },
      data: NEUTRE,
    });
    expect(f("teamMemberDemande", "updateMany")).toHaveBeenCalledWith({
      where: { presentationId: { in: ["p1"] } },
      data: { campagneExclueAt: expect.any(Date), campagneExclueMotif: "effacement" },
    });
  });

  it("l'apporteur : SES seules lignes (par son identifiant), jamais supprimées", async () => {
    f("apporteurReseau", "findUnique").mockResolvedValue(APPORTEUR);
    await eraseReseauApporteurForEmail("apporteur@exemple.invalid");
    expect(f("teamMemberDemandeAppel", "updateMany")).toHaveBeenCalledWith({
      where: { apporteurId: "a1" },
      data: NEUTRE,
    });
    expect(f("teamMemberDemandeAppel", "deleteMany")).not.toHaveBeenCalled();
  });

  it("tables pas encore migrées (P2021, P2022) : l'effacement aboutit ; autre panne : elle remonte", async () => {
    f("apporteurReseau", "findUnique").mockResolvedValue(APPORTEUR);
    for (const code of ["P2021", "P2022"]) {
      f("teamMemberDemandeAppel", "updateMany").mockRejectedValueOnce(
        Object.assign(new Error("absente"), { code }),
      );
      await expect(eraseReseauApporteurForEmail("a@exemple.invalid")).resolves.toMatchObject({
        apporteur: "efface",
      });
    }
    f("teamMemberDemandeAppel", "updateMany").mockRejectedValueOnce(new Error("connexion perdue"));
    await expect(eraseReseauApporteurForEmail("a@exemple.invalid")).rejects.toThrow(
      "connexion perdue",
    );
  });
});
