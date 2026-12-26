/** `conflit-rattrapage.ts` : valider après le terme, sauf si une autre déclaration occupe l'entreprise. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ alerteInterne: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../alerte-interne", () => ({ alerteInterne: h.alerteInterne }));

import { alerterConflitRattrapage, rattrapageEnConflit } from "../conflit-rattrapage";

const MAINTENANT = new Date("2026-12-15T10:00:00Z");
const jours = (n: number) => new Date(MAINTENANT.getTime() + n * 86_400_000);
const P = { id: "p", siren: "000000000" };
const SIRET_A = "00000000000001";
const SIRET_B = "00000000000002";

interface Rivale {
  statut: string;
  protegeeJusquAt?: Date | null;
  reservation?: { echueAt?: Date | null; reserveeJusquAt?: Date };
  siret?: string;
}

function base(rivale: Rivale | null, siretDeP?: string) {
  const etabs = [
    ...(siretDeP ? [{ presentationId: "p", siret: siretDeP }] : []),
    ...(rivale?.siret ? [{ presentationId: "r", siret: rivale.siret }] : []),
  ].map((e) => ({ ...e, entreprise: false, exclus: [], etendueAt: null }));
  const db = {
    presentationEntreprise: {
      findMany: vi.fn(async () =>
        rivale
          ? [
              {
                id: "r",
                statut: rivale.statut,
                recueAt: jours(-80),
                protegeeJusquAt: rivale.protegeeJusquAt ?? null,
              },
            ]
          : [],
      ),
    },
    presentationReservation: {
      findMany: vi.fn(async () =>
        rivale?.reservation
          ? [
              {
                presentationId: "r",
                reserveeJusquAt: rivale.reservation.reserveeJusquAt ?? jours(-20),
                echueAt: rivale.reservation.echueAt ?? null,
                rendezVousPrisAt: null,
                valideeAt: null,
              },
            ]
          : [],
      ),
    },
    presentationEtablissement: { findMany: vi.fn(async () => etabs) },
  };
  return db as unknown as Parameters<typeof rattrapageEnConflit>[0] & typeof db;
}

const conflit = (r: Rivale | null, siretDeP?: string) =>
  rattrapageEnConflit(base(r, siretDeP), P, MAINTENANT);

beforeEach(() => vi.clearAllMocks());

describe("rattrapageEnConflit", () => {
  it.each<[string, Rivale | null, boolean]>([
    ["aucune autre déclaration", null, false],
    ["réservée, terme pas encore passé", { statut: "reservee", reservation: {} }, true],
    ["réservée sans ligne de réservation", { statut: "reservee" }, true],
    ["réservée mais échue", { statut: "reservee", reservation: { echueAt: jours(-1) } }, false],
    ["validée, protection en cours", { statut: "confirmee", protegeeJusquAt: jours(1) }, true],
    ["validée, protection finie", { statut: "confirmee", protegeeJusquAt: jours(-1) }, false],
    [
      "terminée, dans les 30 jours",
      { statut: "terminee", reservation: { reserveeJusquAt: jours(-10), echueAt: jours(-10) } },
      true,
    ],
    [
      "terminée, 30 jours passés",
      { statut: "terminee", reservation: { reserveeJusquAt: jours(-40), echueAt: jours(-40) } },
      false,
    ],
  ])("%s", async (_nom, rivale, attendu) => {
    expect(await conflit(rivale)).toBe(attendu);
  });

  it("deux établissements différents ne se gênent pas, le même établissement si", async () => {
    expect(await conflit({ statut: "reservee", siret: SIRET_B }, SIRET_A)).toBe(false);
    expect(await conflit({ statut: "reservee", siret: SIRET_A }, SIRET_A)).toBe(true);
  });

  it("ne se compare jamais à elle-même, et reste sur la même entreprise", async () => {
    const db = base(null);
    await rattrapageEnConflit(db, P, MAINTENANT);
    expect(db.presentationEntreprise.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ siren: P.siren, id: { not: "p" } }),
      }),
    );
  });
});

describe("alerterConflitRattrapage", () => {
  it("alerte critique, avec un identifiant stable (une seule fois par présentation)", async () => {
    await alerterConflitRattrapage("p", MAINTENANT);
    await alerterConflitRattrapage("p", jours(1));
    const envois = h.alerteInterne.mock.calls.map(([a]) => a);
    expect(envois[0]).toMatchObject({ niveau: "critique", cibleId: "p" });
    expect(envois[1].jobId).toBe(envois[0].jobId);
  });
});
