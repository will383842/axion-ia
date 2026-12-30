/**
 * Prisma 5.22 rend un succès quand le `COMMIT` d'une transaction interactive est
 * refusé par un contrôle différé. Chaque transaction exposée finit donc par
 * `controlerAvantDeValider`. La preuve sur PostgreSQL est dans
 * `tests/integration/commit-refuse` ; ici, ce qui se vérifie sans base.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { validerRattachement } from "@/features/dossier-client/rattacher";
import { depotEtapesPrisma } from "@/server/visio/prise-d-etape";

/** Fichier → nombre de transactions exposées qu'il ouvre. */
const EXPOSEES: ReadonlyArray<readonly [string, number]> = [
  ["src/server/visio/prise-d-etape.ts", 1],
  ["src/features/dossier-client/valider.ts", 1],
  ["src/features/dossier-client/documents/ajouter.ts", 1],
  ["src/features/dossier-client/actions-rencontres.ts", 1],
  ["src/features/dossier-client/fiche-auto.ts", 1],
  ["src/features/dossier-client/creer-prospect.ts", 1],
  ["src/features/dossier-client/fusionner.ts", 1],
  ["src/features/dossier-client/defaire-fusion.ts", 1],
  ["src/features/dossier-client/deplacer.ts", 1],
];

describe("chaque transaction exposée contrôle avant de valider", () => {
  it.each(EXPOSEES)("%s", (fichier, combien) => {
    const source = readFileSync(fichier, "utf8");
    expect(source.match(/^\s+await controlerAvantDeValider\(tx\);$/gm) ?? []).toHaveLength(combien);
  });
});

describe("étape du circuit visio", () => {
  it("contrôle après les écritures de l'étape, et l'erreur remonte", async () => {
    const appels: string[] = [];
    const tx = {
      $executeRaw: async () => 1,
      $executeRawUnsafe: async (sql: string) => {
        appels.push(sql);
        throw new Error("refus différé");
      },
      retraitAccord: { findFirst: async () => null },
      $queryRaw: async () => [],
    };
    const db = { $transaction: async (fn: (t: unknown) => unknown) => fn(tx) };
    await expect(
      depotEtapesPrisma(db as never).terminer(
        { id: "t", rencontreId: "r", execution: 1 } as never,
        async () => {
          appels.push("écritures");
          return [];
        },
      ),
    ).rejects.toThrow("refus différé");
    expect(appels).toEqual(["écritures", "SET CONSTRAINTS ALL IMMEDIATE"]);
  });
});

describe("« Ranger »", () => {
  it("verrouille le rendez-vous avant de le lire", async () => {
    const appels: string[] = [];
    const tx = {
      $queryRaw: async (sql: TemplateStringsArray) => {
        appels.push(sql.join("?"));
        return [];
      },
      rencontre: {
        findUnique: async () => {
          appels.push("lecture");
          return null;
        },
      },
    };
    await expect(
      validerRattachement(tx as never, { rencontreId: "r", clientId: "c", parAdminId: null }),
    ).rejects.toThrow("Rendez-vous introuvable.");
    expect(appels).toEqual([expect.stringContaining("FOR UPDATE"), "lecture"]);
  });
});
