import { describe, expect, it, vi } from "vitest";

import { entrepriseApporteurBloquee, type DbRegistreApporteur } from "../registre-apporteur-actif";

const MAINTENANT = new Date("2026-12-21T10:00:00Z");
const JOUR = 24 * 60 * 60 * 1000;
const il_y_a = (jours: number) => new Date(MAINTENANT.getTime() - jours * JOUR);

function faux(etat: string | null, pieces: unknown[] = []) {
  const findUnique = vi.fn(async (_a?: unknown) => (etat === null ? null : { etat }));
  const findMany = vi.fn(async (_a?: unknown) => pieces as never);
  const db = {
    apporteurControleRegistre: { findUnique },
    pieceApporteur: { findMany },
  } as unknown as DbRegistreApporteur;
  return { db, findUnique, findMany };
}
const piece = (extra: Record<string, unknown> = {}) => ({
  id: "P1",
  type: "immatriculation",
  statut: "conforme",
  verifieeAt: il_y_a(10),
  remplaceeAt: null,
  purgeeAt: null,
  ...extra,
});

describe("entrepriseApporteurBloquee", () => {
  it("fermée sans pièce : bloqué", async () => {
    const { db } = faux("fermee");
    expect(await entrepriseApporteurBloquee(db, "A1", MAINTENANT)).toBe(true);
  });
  it("fermée + justificatif conforme de moins de 90 jours : non bloqué", async () => {
    const { db, findMany } = faux("fermee", [piece()]);
    expect(await entrepriseApporteurBloquee(db, "A1", MAINTENANT)).toBe(false);
    expect(findMany.mock.calls[0]![0]).toMatchObject({
      where: {
        apporteurId: "A1",
        type: "immatriculation",
        statut: "conforme",
        remplaceeAt: null,
        purgeeAt: null,
      },
    });
  });
  it("fermée + pièce de plus de 90 jours : bloqué", async () => {
    const { db } = faux("fermee", [piece({ verifieeAt: il_y_a(91) })]);
    expect(await entrepriseApporteurBloquee(db, "A1", MAINTENANT)).toBe(true);
  });
  it("fermée + justificatif de 90 jours pile : non bloqué", async () => {
    const { db } = faux("fermee", [piece({ verifieeAt: il_y_a(90) })]);
    expect(await entrepriseApporteurBloquee(db, "A1", MAINTENANT)).toBe(false);
  });
  it("fermée + justificatif de 90 jours + 1 ms : bloqué", async () => {
    const v = new Date(MAINTENANT.getTime() - 90 * JOUR - 1);
    const { db } = faux("fermee", [piece({ verifieeAt: v })]);
    expect(await entrepriseApporteurBloquee(db, "A1", MAINTENANT)).toBe(true);
  });
  it("fermée + justificatif jugé dans le futur : bloqué", async () => {
    const v = new Date(MAINTENANT.getTime() + 1);
    const { db } = faux("fermee", [piece({ verifieeAt: v })]);
    expect(await entrepriseApporteurBloquee(db, "A1", MAINTENANT)).toBe(true);
  });
  it("fermée + pièce remplacée : bloqué", async () => {
    const { db } = faux("fermee", [piece({ remplaceeAt: il_y_a(1) })]);
    expect(await entrepriseApporteurBloquee(db, "A1", MAINTENANT)).toBe(true);
  });
  it("fermée + pièce purgée : bloqué", async () => {
    const { db } = faux("fermee", [piece({ purgeeAt: il_y_a(1) })]);
    expect(await entrepriseApporteurBloquee(db, "A1", MAINTENANT)).toBe(true);
  });
  it.each(["active", "introuvable"])("%s : non bloqué, pièces non lues", async (etat) => {
    const { db, findMany } = faux(etat);
    expect(await entrepriseApporteurBloquee(db, "A1", MAINTENANT)).toBe(false);
    expect(findMany).not.toHaveBeenCalled();
  });
  it("aucune ligne : non bloqué", async () => {
    const { db } = faux(null);
    expect(await entrepriseApporteurBloquee(db, "A1", MAINTENANT)).toBe(false);
  });
  it("table absente (P2021) : non bloqué", async () => {
    const { db, findUnique } = faux("fermee");
    findUnique.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    expect(await entrepriseApporteurBloquee(db, "A1", MAINTENANT)).toBe(false);
  });
  it("autre erreur : relancée", async () => {
    const { db, findUnique } = faux("fermee");
    findUnique.mockRejectedValue(new Error("base indisponible"));
    await expect(entrepriseApporteurBloquee(db, "A1", MAINTENANT)).rejects.toThrow(
      "base indisponible",
    );
  });
  it("erreur sur la lecture des pièces : relancée", async () => {
    const { db, findMany } = faux("fermee");
    findMany.mockRejectedValue(new Error("pièces illisibles"));
    await expect(entrepriseApporteurBloquee(db, "A1", MAINTENANT)).rejects.toThrow(
      "pièces illisibles",
    );
  });
});
