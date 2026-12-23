// Art. 3.5, l. 213 : `recuesAvant` ne retient que les déclarations REÇUES strictement avant la
// limite (filtre `recueAt: { lt }` de `lireAutresOccupants`). Le faux applique vraiment le filtre :
// sans lui, la déclaration reçue APRÈS la limite serait comptée.
import { describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ lignes: [] as Array<Record<string, unknown>> }));

vi.mock("server-only", () => ({}));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, vrai.AVANT_2_6] as const)),
  };
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationReservation: { findMany: vi.fn(async () => []) },
    presentationEntreprise: {
      findMany: vi.fn(
        async (a: { where: { statut: unknown; recueAt?: { lt: Date }; id?: { not: string } } }) => {
          const st = a.where.statut;
          const liste = typeof st === "string" ? [st] : (st as { in: string[] }).in;
          return etat.lignes.filter(
            (l) =>
              liste.includes(l.statut as string) &&
              (!a.where.recueAt || (l.recueAt as Date).getTime() < a.where.recueAt.lt.getTime()),
          );
        },
      ),
    },
  },
}));

import { prisma } from "@/lib/prisma";
import { lireAutresOccupants, perimetreOccupeParPresentation } from "../occupation";

const P = { siren: "123456782", siret: null, entreprise: true };
const MAINT = new Date("2026-11-20T10:00:00Z");
const LIMITE = new Date("2026-11-10T10:00:00Z");
const ligne = (id: string, recueAt: string) => ({
  id,
  apporteurId: `APP-${id}`,
  statut: "reservee",
  contactEnvoyeAt: new Date(recueAt),
  recueAt: new Date(recueAt),
  protegeeJusquAt: null,
});

describe("recuesAvant : le filtre recueAt < limite", () => {
  it("lireAutresOccupants : la déclaration reçue AVANT la limite est lue, celle reçue APRÈS ne l'est pas", async () => {
    etat.lignes = [ligne("avant", "2026-11-05T10:00:00Z"), ligne("apres", "2026-11-15T10:00:00Z")];
    const { autres } = await lireAutresOccupants(prisma as never, {
      siren: P.siren,
      perimetre: { siret: null, entreprise: true, exclus: [] },
      recuesAvant: LIMITE,
    });
    expect(autres.map((a) => a.id)).toEqual(["avant"]);
    // Sans limite : les deux.
    const tout = await lireAutresOccupants(prisma as never, {
      siren: P.siren,
      perimetre: { siret: null, entreprise: true, exclus: [] },
    });
    expect(tout.autres.map((a) => a.id)).toEqual(["avant", "apres"]);
  });

  it("perimetreOccupeParPresentation : seule une déclaration APRÈS la limite n'occupe pas ; une AVANT occupe", async () => {
    etat.lignes = [ligne("apres", "2026-11-15T10:00:00Z")];
    expect(
      await perimetreOccupeParPresentation(prisma as never, P, MAINT, { recuesAvant: LIMITE }),
    ).toBe(false);
    expect(await perimetreOccupeParPresentation(prisma as never, P, MAINT)).toBe(true);
    etat.lignes = [ligne("avant", "2026-11-05T10:00:00Z"), ligne("apres", "2026-11-15T10:00:00Z")];
    expect(
      await perimetreOccupeParPresentation(prisma as never, P, MAINT, { recuesAvant: LIMITE }),
    ).toBe(true);
  });
});

describe("réservations lues par le client reçu (transaction)", () => {
  it("perimetreOccupeParPresentation lit les réservations manquantes avec le client de la transaction", async () => {
    etat.lignes = [{ ...ligne("r1", "2026-11-05T10:00:00Z") }];
    const global = prisma.presentationReservation.findMany as unknown as ReturnType<typeof vi.fn>;
    global.mockClear();
    const findMany = vi.fn(async () => []);
    const tx = {
      presentationEntreprise: prisma.presentationEntreprise,
      teamMemberDemande: (prisma as never as { teamMemberDemande?: unknown }).teamMemberDemande,
      presentationReservation: { findMany },
    };
    await perimetreOccupeParPresentation(tx as never, P, MAINT);
    expect(findMany).toHaveBeenCalled();
    expect(global).not.toHaveBeenCalled();
  });
});
