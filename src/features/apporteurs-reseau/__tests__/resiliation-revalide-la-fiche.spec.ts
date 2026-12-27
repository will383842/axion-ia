// Résiliation : la fiche et la liste équipe sont revalidées après la transaction (bascule directe).
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  statut: "signe" as string,
  ligne: null as Record<string, unknown> | null,
  journal: [] as Array<Record<string, unknown>>,
  majApporteur: [] as Array<Record<string, unknown>>,
  presentations: [] as Array<Record<string, unknown>>,
  majPresentations: [] as Array<Record<string, unknown>>,
  argent: false,
  tableAbsente: false,
  journalEnPanne: false,
  envois: [] as Array<{ gabarit: string; payload: Record<string, unknown> }>,
  retrait: "ok" as "ok" | "refuse" | "leve",
}));

vi.mock("@/lib/prisma", () => {
  const absente = () => Object.assign(new Error("absente"), { code: "P2021" });
  const prisma = {
    teamMember: {
      findUnique: vi.fn(async () => ({
        slug: "marie-lyon",
        departmentCode: "69",
        citySlug: "lyon",
        afficherVille: true,
        provisoireEnLigneAt: new Date("2026-12-01T00:00:00Z"),
      })),
    },
    apporteurReseau: {
      findUnique: vi.fn(async () => ({
        id: "APP1",
        statut: etat.statut,
        prenom: "Claire",
        email: "claire@example.fr",
        versionLien: 1,
        signatureApporteur: { version: "2.8" },
      })),
      updateMany: vi.fn(async (a: { data: Record<string, unknown> }) => {
        if (etat.statut !== "signe") return { count: 0 };
        etat.majApporteur.push(a.data);
        etat.statut = "resilie";
        return { count: 1 };
      }),
    },
    presentationReservation: {
      findMany: vi.fn(async () => []),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    presentationEntreprise: {
      findMany: vi.fn(async () => etat.presentations),
      update: vi.fn(async (a: Record<string, unknown>) => {
        etat.majPresentations.push(a);
        return {};
      }),
    },
    apporteurAvenant: { findMany: vi.fn(async () => []) },
    apporteurResiliation: {
      findUnique: vi.fn(async () => {
        if (etat.tableAbsente) throw absente();
        return etat.ligne;
      }),
      findMany: vi.fn(async (a: { where: { effetLe: { lte: Date } } }) => {
        if (etat.tableAbsente) throw absente();
        return etat.ligne &&
          !etat.ligne.executeeAt &&
          (etat.ligne.effetLe as Date).getTime() <= a.where.effetLe.lte.getTime()
          ? [etat.ligne]
          : [];
      }),
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        etat.ligne = { ...a.data, executeeAt: null };
        return {};
      }),
      updateMany: vi.fn(async (a: { data: Record<string, unknown> }) => {
        if (etat.ligne && "executeeAt" in a.data) etat.ligne.executeeAt = a.data.executeeAt;
        return { count: 1 };
      }),
    },
    activityLog: {
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        if (etat.journalEnPanne) throw new Error("journal en panne");
        etat.journal.push(a.data);
        return {};
      }),
    },
    $transaction: async (cb: (tx: unknown) => unknown) => {
      // Une erreur dans la transaction ANNULE ses écritures (simulé pour la ligne et le statut).
      const avant = { ligne: etat.ligne, statut: etat.statut, journal: [...etat.journal] };
      try {
        return await cb(prisma);
      } catch (err) {
        etat.ligne = avant.ligne;
        etat.statut = avant.statut;
        etat.journal = avant.journal;
        throw err;
      }
    },
  };
  return { prisma };
});
vi.mock("../commissions", () => ({ dejaEnvoye: vi.fn(async () => false) }));
vi.mock("@/server/email/outbox-service", () => ({ jobIdDejaGare: vi.fn(async () => null) }));
vi.mock("../envois", () => ({
  envoyer: vi.fn(async (e: { gabarit: string; payload: Record<string, unknown> }) => {
    etat.envois.push(e);
    return "envoye";
  }),
}));
vi.mock("../retrait", () => ({ argentEnJeu: vi.fn(async () => etat.argent) }));
vi.mock("../jeton", () => ({
  urlDossier: (id: string, v: number) => `https://exemple.test/dossier/${id.toLowerCase()}/${v}`,
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
const reval = vi.hoisted(() => vi.fn(async (_c: string[]) => true));
vi.mock("@/lib/equipe/revalider-distant", () => ({ revaliderCheminsDepuisLeWorker: reval }));
vi.mock("../page-provisoire-retrait", () => ({
  retirerPageEtCouperLesDemandes: vi.fn(async () => {
    if (etat.retrait === "leve") throw new Error("retrait en panne");
    return etat.retrait === "refuse" ? { ok: false, message: "refus" } : { ok: true };
  }),
}));
vi.mock("../page-equipe-retrait", () => ({
  retirerPageEquipeDeLApporteur: vi.fn(async () => ({})),
}));

import { executerResiliation, notifierResiliation } from "../resiliation";
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";

describe("résiliation : revalidation de la fiche", () => {
  beforeEach(() => {
    etat.statut = "signe";
    etat.ligne = null;
    etat.journal = [];
    reval.mockClear();
  });

  it("après la transaction : /fr/equipe/<slug>, /fr/equipe, /fr et les pages de zone", async () => {
    const maintenant = new Date("2026-12-20T10:00:00Z");
    const r = await executerResiliation("APP1", maintenant, maintenant);
    expect(r.ok).toBe(true);
    const chemins = reval.mock.calls[0]![0];
    expect(chemins.slice(0, 3)).toEqual(["/fr/equipe/marie-lyon", "/fr/equipe", "/fr"]);
    expect(chemins).toEqual(
      expect.arrayContaining(
        cheminsZoneCollaborateur({ departmentCode: "69", citySlug: "lyon", afficherVille: true }),
      ),
    );
    expect(chemins.length).toBeGreaterThan(3);
  });

  it("résiliation déjà faite : aucune revalidation", async () => {
    etat.statut = "resilie";
    const maintenant = new Date("2026-12-20T10:00:00Z");
    const r = await executerResiliation("APP1", maintenant, maintenant);
    expect(r.ok).toBe(false);
    expect(reval).not.toHaveBeenCalled();
  });

  describe("démission : retrait immédiat de la page provisoire", () => {
    const notifier = () =>
      notifierResiliation({
        apporteurId: "APP1",
        adminId: "ADM1",
        initiative: "apporteur",
        fondement: "11.1",
        notifieeLe: new Date("2026-12-20T10:00:00Z"),
        maintenant: new Date("2026-12-20T10:00:00Z"),
      });

    it.each([
      ["le retrait lève", "leve"],
      ["le retrait rend { ok: false } sans lever", "refuse"],
    ] as const)("%s : la fiche est quand même revalidée", async (_t, mode) => {
      etat.retrait = mode;
      const r = await notifier();
      expect(r.ok).toBe(true);
      expect(reval).toHaveBeenCalledTimes(1);
      expect(reval.mock.calls[0]![0].slice(0, 3)).toEqual([
        "/fr/equipe/marie-lyon",
        "/fr/equipe",
        "/fr",
      ]);
    });

    it("retrait réussi : pas de revalidation en double ici (le retrait revalide lui-même)", async () => {
      etat.retrait = "ok";
      await notifier();
      expect(reval).not.toHaveBeenCalled();
    });
  });
});
