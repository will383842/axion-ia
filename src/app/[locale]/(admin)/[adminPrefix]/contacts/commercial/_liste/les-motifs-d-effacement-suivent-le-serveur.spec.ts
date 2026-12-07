// Le navigateur a sa copie des motifs d'effacement (il ne peut pas importer le
// module serveur, qui tire Prisma). Elle doit rester identique à la source.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import * as serveur from "@/features/admin-submissions/garde-suppression-candidat";
import * as client from "./motifs-effacement";

describe("les motifs d'effacement du navigateur", () => {
  it("sont ceux du serveur : mot, motifs, libellés", () => {
    expect(client.MOT_CONFIRMATION).toBe(serveur.MOT_CONFIRMATION);
    expect([...client.MOTIFS_EFFACEMENT]).toEqual([...serveur.MOTIFS_EFFACEMENT]);
    expect(client.LIBELLE_MOTIF).toEqual(serveur.LIBELLE_MOTIF);
  });

  it("aucun composant client n'importe le module serveur (il tire Prisma)", () => {
    for (const f of [
      "DialogEffacementCandidats.tsx",
      "SelectionCandidats.tsx",
      "MenuLigneCandidat.tsx",
    ]) {
      expect(readFileSync(join(__dirname, f), "utf8")).not.toContain("garde-suppression-candidat");
    }
  });
});
