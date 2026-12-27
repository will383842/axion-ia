/**
 * Lot VM-4 : « dû » de la console et relevé avec un avoir partiel, réglage allumé puis éteint.
 * Montants inventés.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { commission, piece } from "../releve-mensuel/__tests__/fixtures";
import {
  calculerReleve,
  PREFIXE_PALIER_REPRISE as PREFIXE_DU_RELEVE,
} from "../releve-mensuel/calcul";
import { PREFIXE_PALIER_REPRISE } from "../resiliation";
import { totauxCommissions } from "../totaux-commissions";

vi.mock("server-only", () => ({}));

const due = {
  statut: "due",
  montantCents: 50_000,
  activite: "formation",
  verseeAt: null,
  releveMois: null,
};
const avoirPartiel = { ...due, statut: "reprise", montantCents: -12_500, releveMois: "2099-01" };

afterEach(() => vi.unstubAllEnvs());

describe("« dû » de la console avec une réduction avant versement", () => {
  it("allumé : la réduction rattachée et non virée est retirée", () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
    expect(totauxCommissions([due, avoirPartiel]).commissionsDuesCents).toBe(37_500);
  });

  it("éteint : comme avant", () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "false");
    expect(totauxCommissions([due, avoirPartiel]).commissionsDuesCents).toBe(50_000);
  });

  it("le préfixe lu par l'espace est celui de la reprise", () => {
    expect(PREFIXE_DU_RELEVE).toBe(PREFIXE_PALIER_REPRISE);
  });
});

const AVOIR = "AXI-APP-2026-0002";
const F = "AXI-APP-2026-0001";
/** Réduction de 25 € d'une ligne de 100 €, émise le 20/10. */
const reduction = (over: Parameters<typeof commission>[0]) =>
  commission({
    id: "c-2",
    statut: "reprise",
    montantCents: -2_500,
    palier: `${PREFIXE_PALIER_REPRISE}c-1`,
    avoirNumero: AVOIR,
    autofactureEmiseAt: new Date("2026-10-20T10:00:00Z"),
    ...over,
  });
const piecesDuReleve = [
  piece(),
  piece({
    numero: AVOIR,
    genre: "avoir",
    totalHtCents: 2_500,
    totalTvaCents: 500,
    totalTtcCents: 3_000,
    emiseAt: new Date("2026-10-20T10:00:00Z"),
  }),
];
const releve = (commissions: ReturnType<typeof commission>[]) =>
  calculerReleve({
    periode: "2026-10",
    preparationAt: new Date("2026-12-02T08:00:00Z"),
    commissions,
    pieces: piecesDuReleve,
  }).contenu;

describe("relevé avec une réduction avant versement", () => {
  // Le reste est annulé en novembre : la réduction d'octobre est soldée en « neutralisation ».
  const soldeeEnNovembre = () => [
    commission({ statut: "retenue" }),
    reduction({
      activite: "neutralisation",
      verseeAt: new Date("2026-11-05T10:00:00Z"),
    }),
  ];

  it("allumé : le relevé d'octobre préparé après garde la ligne réduite (D9)", () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
    expect(releve(soldeeEnNovembre()).report.facturesNonVirees).toMatchObject([
      { pieceNumero: F, htCents: 7_500 },
    ]);
  });

  it("éteint : comme avant", () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "false");
    expect(releve(soldeeEnNovembre()).report.facturesNonVirees).toEqual([]);
  });

  it("allumé : l'avoir d'une ligne suspendue n'est pas retiré du viré de l'autre (D1)", () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
    const c = releve([
      commission({ litigeDepuis: new Date("2026-10-21T10:00:00Z") }),
      commission({ id: "c-3", verseeAt: new Date("2026-10-25T10:00:00Z"), statut: "versee" }),
      reduction({}),
    ]);
    expect(c.virements).toMatchObject([{ reference: F, montantTtcCents: 12_000 }]);
  });
});
