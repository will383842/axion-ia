/**
 * Lot 12 : effacement automatique, à 12 mois, des SEULES lignes de `apporteur_connexions`.
 *
 * Décision : seules les lignes de l'historique de connexion de plus de 12 mois sont effacées.
 * Aucune autre donnée (dossier, contact, pièce, autre table) n'est touchée, et une ligne de
 * moins de 12 mois reste intacte.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

type Ligne = { id: string; debutAt: Date };

const etat = vi.hoisted(() => ({
  connexions: [] as { id: string; debutAt: Date }[],
  autresAppels: [] as string[],
  erreur: null as unknown,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get(_c, modele: string) {
        if (modele === "apporteurConnexion") {
          return {
            deleteMany: vi.fn(async (arg: { where: { debutAt: { lt: Date } } }) => {
              if (etat.erreur) throw etat.erreur;
              const avant = etat.connexions.length;
              etat.connexions = etat.connexions.filter((l) => !(l.debutAt < arg.where.debutAt.lt));
              return { count: avant - etat.connexions.length };
            }),
          };
        }
        // Toute autre table touchée par le module fait rougir le test.
        etat.autresAppels.push(modele);
        return new Proxy({}, { get: () => vi.fn(async () => ({ count: 0 })) });
      },
    },
  ),
}));

import {
  CONNEXIONS_MOIS,
  limiteEffacementConnexions,
  effacerConnexionsEchues,
} from "../journal-connexions-effacement";

const MAINTENANT = new Date("2026-12-04T03:00:00.000Z");
const ligne = (id: string, iso: string): Ligne => ({ id, debutAt: new Date(iso) });

beforeEach(() => {
  etat.connexions = [];
  etat.autresAppels = [];
  etat.erreur = null;
});

describe("limite de 12 mois", () => {
  it("la durée est de 12 mois, écrite en dur", () => {
    expect(CONNEXIONS_MOIS).toBe(12);
  });
  it("la limite est maintenant moins 12 mois", () => {
    expect(limiteEffacementConnexions(MAINTENANT).toISOString()).toBe("2025-12-04T03:00:00.000Z");
  });
});

describe("effacerConnexionsEchues", () => {
  it("efface les lignes de plus de 12 mois", async () => {
    etat.connexions = [
      ligne("vieille", "2025-12-04T02:59:59.000Z"),
      ligne("tres-vieille", "2024-01-01T00:00:00.000Z"),
    ];
    const n = await effacerConnexionsEchues(MAINTENANT);
    expect(n).toBe(2);
    expect(etat.connexions).toEqual([]);
  });

  it("🛑 une ligne de moins de 12 mois n'est JAMAIS touchée (pile à la limite comprise)", async () => {
    etat.connexions = [
      ligne("hier", "2026-12-03T00:00:00.000Z"),
      ligne("11-mois", "2026-01-15T00:00:00.000Z"),
      ligne("pile-12-mois", "2025-12-04T03:00:00.000Z"),
      ligne("vieille", "2025-06-01T00:00:00.000Z"),
    ];
    const n = await effacerConnexionsEchues(MAINTENANT);
    expect(n).toBe(1);
    expect(etat.connexions.map((l) => l.id).sort()).toEqual(["11-mois", "hier", "pile-12-mois"]);
  });

  it("🛑 aucune autre table n'est touchée", async () => {
    etat.connexions = [ligne("vieille", "2024-01-01T00:00:00.000Z")];
    await effacerConnexionsEchues(MAINTENANT);
    expect(etat.autresAppels).toEqual([]);
  });

  it("table absente (P2021, worker plus récent que la migration) : rien à faire, sans erreur", async () => {
    etat.erreur = Object.assign(new Error("table absente"), { code: "P2021" });
    await expect(effacerConnexionsEchues(MAINTENANT)).resolves.toBe(0);
  });

  it("toute autre erreur remonte (le worker la signale)", async () => {
    etat.erreur = new Error("base injoignable");
    await expect(effacerConnexionsEchues(MAINTENANT)).rejects.toThrow("base injoignable");
  });
});
