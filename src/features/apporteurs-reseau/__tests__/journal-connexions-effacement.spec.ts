/**
 * Lot 12 : allègement automatique, à 12 mois, des SEULES lignes de `apporteur_connexions`.
 *
 * Décision du propriétaire : au-delà de 12 mois, les champs sensibles sont VIDÉS (updateMany) ;
 * aucune ligne n'est supprimée, aucune autre table touchée, une ligne récente reste intacte.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";

type Ligne = {
  id: string;
  debutAt: Date;
  ipHash: string | null;
  ville: string | null;
  allegeeAt: Date | null;
};

const etat = vi.hoisted(() => ({
  connexions: [] as Ligne[],
  suppressions: 0,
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
            deleteMany: vi.fn(async () => {
              etat.suppressions++;
              return { count: 0 };
            }),
            delete: vi.fn(async () => {
              etat.suppressions++;
              return {};
            }),
            updateMany: vi.fn(
              async (arg: {
                where: { debutAt: { lt: Date }; allegeeAt: null };
                data: Record<string, unknown>;
              }) => {
                if (etat.erreur) throw etat.erreur;
                let n = 0;
                for (const l of etat.connexions) {
                  if (l.debutAt < arg.where.debutAt.lt && l.allegeeAt === null) {
                    Object.assign(l, arg.data);
                    n++;
                  }
                }
                return { count: n };
              },
            ),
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
const ligne = (id: string, iso: string): Ligne => ({
  id,
  debutAt: new Date(iso),
  ipHash: "abcd1234abcd1234",
  ville: "Lyon",
  allegeeAt: null,
});

beforeEach(() => {
  etat.connexions = [];
  etat.autresAppels = [];
  etat.suppressions = 0;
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
  it("vide les champs sensibles des lignes de plus de 12 mois et garde les lignes", async () => {
    etat.connexions = [
      ligne("vieille", "2025-12-04T02:59:59.000Z"),
      ligne("tres-vieille", "2024-01-01T00:00:00.000Z"),
    ];
    const n = await effacerConnexionsEchues(MAINTENANT);
    expect(n).toBe(2);
    expect(etat.connexions).toHaveLength(2);
    for (const l of etat.connexions) {
      expect(l.ipHash).toBeNull();
      expect(l.ville).toBeNull();
      expect(l.allegeeAt).toEqual(MAINTENANT);
    }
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
    for (const l of etat.connexions.filter((x) => x.id !== "vieille")) {
      expect(l.ipHash, l.id).toBe("abcd1234abcd1234");
      expect(l.ville, l.id).toBe("Lyon");
      expect(l.allegeeAt, l.id).toBeNull();
    }
  });

  it("🛑 aucune ligne n'est supprimée (ni delete ni deleteMany)", async () => {
    etat.connexions = [ligne("vieille", "2024-01-01T00:00:00.000Z")];
    await effacerConnexionsEchues(MAINTENANT);
    expect(etat.suppressions).toBe(0);
    expect(etat.connexions).toHaveLength(1);
    const src = readFileSync(
      "src/features/apporteurs-reseau/journal-connexions-effacement.ts",
      "utf8",
    );
    expect(src).not.toMatch(/apporteurConnexion\s*\.\s*delete/);
  });

  it("une ligne déjà allégée n'est pas retouchée (date conservée)", async () => {
    const deja = { ...ligne("deja", "2024-01-01T00:00:00.000Z"), ipHash: null, ville: null };
    deja.allegeeAt = new Date("2025-06-01T00:00:00.000Z");
    etat.connexions = [deja];
    expect(await effacerConnexionsEchues(MAINTENANT)).toBe(0);
    expect(etat.connexions[0]!.allegeeAt).toEqual(new Date("2025-06-01T00:00:00.000Z"));
  });

  it("🛑 aucune autre table n'est touchée", async () => {
    etat.connexions = [ligne("vieille", "2024-01-01T00:00:00.000Z")];
    await effacerConnexionsEchues(MAINTENANT);
    expect(etat.autresAppels).toEqual([]);
  });

  it("table absente (P2021) : rien à faire, sans erreur", async () => {
    etat.erreur = Object.assign(new Error("table absente"), { code: "P2021" });
    await expect(effacerConnexionsEchues(MAINTENANT)).resolves.toBe(0);
  });

  it("toute autre erreur remonte (le worker la signale)", async () => {
    etat.erreur = new Error("base injoignable");
    await expect(effacerConnexionsEchues(MAINTENANT)).rejects.toThrow("base injoignable");
  });
});
