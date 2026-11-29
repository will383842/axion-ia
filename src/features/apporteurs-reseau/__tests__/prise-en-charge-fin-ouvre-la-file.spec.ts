// Art. 3.5 : la fin d'une prise en charge Société déclenche l'ouverture du premier rang. C'est
// automatique : l'ouverture relit `perimetreOccupe`, qui compte la prise en charge.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { creerFaux, D, ligne, presentation } from "./file-attente-faux";

const m = vi.hoisted(() => ({
  occupe: false,
  envoyes: [] as Array<Record<string, unknown>>,
  resultat: "envoye" as string,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: unknown) => v,
  encryptPii: (v: unknown) => v,
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../occupation", () => ({ perimetreOccupe: vi.fn(async () => m.occupe) }));
vi.mock("../envois", () => ({
  envoyer: vi.fn(async (e: Record<string, unknown>) => {
    m.envoyes.push(e);
    return m.resultat;
  }),
}));

import { passerFileAttente } from "../file-attente";

const bilan = () => ({ erreurs: 0 }) as { erreurs: number } & Record<string, number>;

beforeEach(() => {
  m.occupe = false;
  m.envoyes = [];
  m.resultat = "envoye";
});

describe("prise en charge terminée → ouverture du premier rang", () => {
  it("aucun e-mail tant que la prise en charge occupe, puis un e-mail dès qu'elle prend fin", async () => {
    const { etat, db } = creerFaux({
      file: [ligne({ id: "a" })],
      presentations: [presentation("P-a")],
    });
    m.occupe = true; // prise en charge Société en cours
    await passerFileAttente(D("2026-12-01T09:00:00Z"), bilan(), db);
    expect(m.envoyes).toHaveLength(0);
    m.occupe = false; // prise en charge terminée (protection passée, ou repos fini)
    await passerFileAttente(D("2026-12-02T09:00:00Z"), bilan(), db);
    expect(m.envoyes).toHaveLength(1);
    expect(etat.file.find((l) => l.id === "a")!.statut).toBe("informee");
  });
});
