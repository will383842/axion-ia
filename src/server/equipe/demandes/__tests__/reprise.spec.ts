/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  actif: true,
  echues: [] as Array<{ id: string; memberId: string; fenetreRappelFinAt: Date }>,
  ouvertes: [] as Array<{ id: string; memberId: string }>,
  rebonds: [] as Array<{ jobId: string | null }>,
  pris: new Set<string>(),
  demandeFindMany: vi.fn(),
  demandeUpdateMany: vi.fn(),
  logFindMany: vi.fn(),
  eventCreate: vi.fn(),
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { fenetreRappel: "equipe.fenetre_rappel" },
  interrupteurEquipeActif: async () => h.actif,
}));

import { finFenetreRappel } from "@/lib/equipe/fenetre-rappel";
import { JOB_ID_DEMANDE_VIA_PAGE, passerRepriseDemandes } from "../reprise";

const NOW = new Date("2026-12-08T13:00:00.000Z");
const FIN = new Date("2026-12-08T12:00:00.000Z");

function db() {
  return {
    teamMemberDemande: {
      findMany: (args: { where: { fenetreRappelFinAt: { lte?: Date; gt?: Date } } }) => {
        h.demandeFindMany(args);
        return Promise.resolve(args.where.fenetreRappelFinAt.lte ? h.echues : h.ouvertes);
      },
      updateMany: (args: { where: { id: string } }) => {
        h.demandeUpdateMany(args);
        if (h.pris.has(args.where.id)) return Promise.resolve({ count: 0 });
        h.pris.add(args.where.id);
        return Promise.resolve({ count: 1 });
      },
    },
    emailLog: {
      findMany: (args: unknown) => {
        h.logFindMany(args);
        return Promise.resolve(h.rebonds);
      },
    },
    teamMemberEvent: { create: (args: unknown) => h.eventCreate(args) },
  } as never;
}

beforeEach(() => {
  h.actif = true;
  h.echues = [];
  h.ouvertes = [];
  h.rebonds = [];
  h.pris = new Set();
  vi.clearAllMocks();
});

describe("passerRepriseDemandes [DEM-1c]", () => {
  it("T-R1 : interrupteur éteint → aucune lecture, aucune écriture", async () => {
    h.actif = false;
    h.echues = [{ id: "d1", memberId: "m1", fenetreRappelFinAt: FIN }];
    expect(await passerRepriseDemandes(NOW, db())).toEqual({ reprises: 0 });
    expect(h.demandeFindMany).not.toHaveBeenCalled();
    expect(h.demandeUpdateMany).not.toHaveBeenCalled();
    expect(h.eventCreate).not.toHaveBeenCalled();
  });

  it("T-R2 : échéance passée → repriseAt = fin de fenêtre, motif echeance, un événement", async () => {
    h.echues = [{ id: "d1", memberId: "m1", fenetreRappelFinAt: FIN }];
    expect(await passerRepriseDemandes(NOW, db())).toEqual({ reprises: 1 });
    expect(h.demandeUpdateMany).toHaveBeenCalledWith({
      where: {
        id: "d1",
        repriseAt: null,
        rappelPersonneAt: null,
        rappelAxionAt: null,
        AND: [{ OR: [{ regime: null }, { regime: { not: "appel_v4" } }] }],
      },
      data: { repriseAt: FIN, repriseMotif: "echeance", reprisePar: "systeme" },
    });
    expect(h.eventCreate).toHaveBeenCalledTimes(1);
    expect(h.eventCreate).toHaveBeenCalledWith({
      data: {
        memberId: "m1",
        action: "demande.reprise",
        actor: "systeme",
        details: { demandeId: "d1", motif: "echeance" },
      },
    });
  });

  it("deux horloges, une seule par demande : la reprise « échéance » ne lit que les lignes AVEC fenêtre de 4 h ; une demande sous régime garde (aucune fenêtre écrite, `fenetreRappelFinAt` nul) n'est reprise qu'à son heure limite (18 h / 11 h) par `passerGardes`", async () => {
    await passerRepriseDemandes(NOW, db());
    // `fenetreRappelFinAt: { lte }` exclut les valeurs nulles : la fenêtre interne de 240 min ouvrées ne touche jamais le régime garde.
    expect(h.demandeFindMany.mock.calls[0]?.[0].where.fenetreRappelFinAt).toEqual({ lte: NOW });
  });

  it("l'instant de reprise « échéance » est la fin de fenêtre de 240 min ouvrées (lundi 10 h 05 → 14 h 05), pas 18 h / 11 h", async () => {
    const fin = finFenetreRappel(new Date("2026-12-07T09:05:00.000Z"));
    expect(fin.toISOString()).toBe("2026-12-07T13:05:00.000Z");
    h.echues = [{ id: "d9", memberId: "m1", fenetreRappelFinAt: fin }];
    await passerRepriseDemandes(new Date("2026-12-07T13:10:00.000Z"), db());
    expect(h.demandeUpdateMany.mock.calls[0]?.[0].data.repriseAt).toEqual(fin);
  });

  it("la lecture exclut les lignes déjà reprises ou rappelées", async () => {
    await passerRepriseDemandes(NOW, db());
    expect(h.demandeFindMany.mock.calls[0]?.[0]).toMatchObject({
      where: {
        fenetreRappelFinAt: { lte: NOW },
        repriseAt: null,
        rappelPersonneAt: null,
        rappelAxionAt: null,
      },
      take: 200,
    });
  });

  it("T-R3 : rejoué deux fois, ou deux passages en parallèle → une écriture, un événement", async () => {
    h.echues = [{ id: "d1", memberId: "m1", fenetreRappelFinAt: FIN }];
    const [a, b] = await Promise.all([
      passerRepriseDemandes(NOW, db()),
      passerRepriseDemandes(NOW, db()),
    ]);
    expect(a.reprises + b.reprises).toBe(1);
    expect(await passerRepriseDemandes(NOW, db())).toEqual({ reprises: 0 });
    expect(h.eventCreate).toHaveBeenCalledTimes(1);
  });

  it("T-R4 : un clic posé entre la lecture et l'écriture gagne (compte 0 → rien)", async () => {
    h.echues = [{ id: "d1", memberId: "m1", fenetreRappelFinAt: FIN }];
    h.pris.add("d1");
    expect(await passerRepriseDemandes(NOW, db())).toEqual({ reprises: 0 });
    expect(h.eventCreate).not.toHaveBeenCalled();
  });

  it("T-R5 : e-mail #7 rebondi, fenêtre ouverte → motif email_non_remis, repriseAt = maintenant", async () => {
    h.ouvertes = [
      { id: "d2", memberId: "m2" },
      { id: "d3", memberId: "m3" },
    ];
    h.rebonds = [{ jobId: `${JOB_ID_DEMANDE_VIA_PAGE}d2` }];
    expect(await passerRepriseDemandes(NOW, db())).toEqual({ reprises: 1 });
    expect(h.demandeUpdateMany).toHaveBeenCalledTimes(1);
    expect(h.demandeUpdateMany).toHaveBeenCalledWith({
      where: {
        id: "d2",
        repriseAt: null,
        rappelPersonneAt: null,
        rappelAxionAt: null,
        AND: [{ OR: [{ regime: null }, { regime: { not: "appel_v4" } }] }],
      },
      data: { repriseAt: NOW, repriseMotif: "email_non_remis", reprisePar: "systeme" },
    });
    expect(h.eventCreate).toHaveBeenCalledWith({
      data: {
        memberId: "m2",
        action: "demande.reprise",
        actor: "systeme",
        details: { demandeId: "d2", motif: "email_non_remis" },
      },
    });
  });

  it("T-R6 : colonne ou table absente (P2022 / P2021) → { reprises: 0 }, aucune exception", async () => {
    for (const code of ["P2022", "P2021"]) {
      const faux = {
        teamMemberDemande: {
          findMany: () => Promise.reject(Object.assign(new Error("absent"), { code })),
        },
      } as never;
      await expect(passerRepriseDemandes(NOW, faux)).resolves.toEqual({ reprises: 0 });
    }
  });

  it("une autre erreur de base remonte (le worker la journalise)", async () => {
    const faux = {
      teamMemberDemande: { findMany: () => Promise.reject(new Error("base HS")) },
    } as never;
    await expect(passerRepriseDemandes(NOW, faux)).rejects.toThrow("base HS");
  });

  it("T-R7 : le source n'envoie ni e-mail, ni message Telegram, ni alerte", () => {
    const src = readFileSync(join(process.cwd(), "src/server/equipe/demandes/reprise.ts"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    expect(src).not.toMatch(/enqueueEmail|telegram|notif/i);
  });
});

describe("T-R8 : le worker connaît et aiguille `demandes-reprise`", () => {
  it("NOMS_PAR_TYPE le contient", () => {
    const w = readFileSync(
      join(process.cwd(), "src/server/queue/workers/apporteur-crons-worker.ts"),
      "utf8",
    );
    expect(w).toMatch(/"demandes-reprise": true/);
    // aiguillé AVANT le calcul de `type` (sinon repli sur relance-invitation)
    expect(w.indexOf('est("demandes-reprise")')).toBeGreaterThan(-1);
    expect(w.indexOf('est("demandes-reprise")')).toBeLessThan(w.indexOf("const type ="));
  });
  it("la planification est posée, toutes les 5 minutes, jobId stable", () => {
    const q = readFileSync(join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
    expect(q).toMatch(/PATTERN_DEMANDES_REPRISE = "\*\/5 \* \* \* \*"/);
    expect(q).toMatch(
      /type: "demandes-reprise" as const,\s*pattern: PATTERN_DEMANDES_REPRISE,\s*jobId: "apporteur-demandes-reprise-cron"/,
    );
  });
});
