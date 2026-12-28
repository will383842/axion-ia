// @vitest-environment node
/**
 * La bascule de l'espace client (ADR 0086), sur une base en mémoire qui ANNULE la transaction en échec.
 * Le verrou et la vraie annulation sont prouvés sur Postgres (`espace-client-bascule.spec.ts`).
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { basculerEspaceClient } from "../bascule";
import { lireInterrupteur, type EtatEspaceClient } from "../interrupteur";

const ADMIN = "00000000-0000-4000-8000-000000000001";

function base(valeur?: unknown) {
  const etat = { valeur, journal: [] as unknown[] };
  const panne = { journal: false };
  const ordre: string[] = [];
  const setting = {
    findUnique: async () => {
      ordre.push("lecture");
      return etat.valeur === undefined ? null : { value: etat.valeur };
    },
    upsert: async (a: { update: { value: unknown; updatedBy: string } }) => {
      ordre.push("réglage");
      etat.valeur = a.update.value;
    },
  };
  const tx = {
    $executeRaw: async () => void ordre.push("verrou"),
    setting,
    activityLog: {
      create: async ({ data }: { data: unknown }) => {
        ordre.push("journal");
        if (panne.journal) throw new Error("journal refusé");
        etat.journal.push(data);
      },
    },
  };
  const client = {
    setting,
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => {
      const avant = { valeur: etat.valeur, journal: [...etat.journal] };
      try {
        return await fn(tx);
      } catch (e) {
        Object.assign(etat, avant);
        throw e;
      }
    },
  };
  const basculer = (e: string) =>
    basculerEspaceClient({ etat: e as EtatEspaceClient, adminUserId: ADMIN }, client as never);
  return { etat, panne, ordre, basculer, lire: () => lireInterrupteur(client as never) };
}

describe("basculerEspaceClient", () => {
  it("verrou, lecture, réglage, puis journal : qui, avant, après", async () => {
    const b = base();
    expect(await b.basculer("essai")).toEqual({ avant: "eteint", apres: "essai" });
    expect(b.ordre).toEqual(["verrou", "lecture", "réglage", "journal"]);
    expect(b.etat.valeur).toEqual({ etat: "essai" });
    expect(b.etat.journal).toEqual([
      expect.objectContaining({
        adminUserId: ADMIN,
        action: "espace_client.interrupteur_bascule",
        targetType: "setting",
        targetId: null,
        changes: { cle: "espace_client.actif", avant: "eteint", apres: "essai" },
      }),
    ]);
  });

  it.each(["actif", "ouverte", "", "OUVERT"])("« %s » est refusé, rien n'est touché", async (e) => {
    const b = base({ etat: "essai" });
    await expect(b.basculer(e)).rejects.toThrow(/état invalide/);
    expect(b.ordre).toEqual([]);
  });

  it.each([null, "ouvert", ["ouvert"], { etat: "actif" }, { ouvert: true }])(
    "un réglage illisible (%j) compte comme éteint",
    async (valeur) => {
      expect(await base(valeur).basculer("essai")).toEqual({ avant: "eteint", apres: "essai" });
    },
  );

  it("sans trace, pas de bascule", async () => {
    const b = base({ etat: "eteint" });
    b.panne.journal = true;
    await expect(b.basculer("ouvert")).rejects.toThrow("journal refusé");
    expect(await b.lire()).toBe("eteint");
  });

  it("le retour à éteint vaut dès la lecture suivante", async () => {
    const b = base({ etat: "ouvert" });
    expect(await b.lire()).toBe("ouvert");
    await b.basculer("eteint");
    expect(await b.lire()).toBe("eteint");
  });
});
