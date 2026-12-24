import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  factureEteinteParAvoir as eteinteLocale,
  STATUTS_FACTURE_OUVERTE as LOCAL,
} from "@/server/crm-sync/lire-dossier";
import { factureEteinteParAvoir } from "@/server/qualiopi/financements/facture-vivante";
import { STATUTS_FACTURE_OUVERTE } from "@/server/qualiopi/financements/statuts-facture";

describe("statuts de facture ouverte : miroir de la synchro CRM", () => {
  it("la copie locale de la synchro égale l'original du domaine financements", () => {
    expect([...LOCAL].sort()).toEqual([...STATUTS_FACTURE_OUVERTE].sort());
  });
});

describe("facture éteinte par avoir : miroir de la synchro CRM", () => {
  const piece = (ht: number, tva: number | null, ttc: number | null, statut = "emise") => ({
    statut,
    montantHtCents: ht,
    montantTvaCents: tva,
    montantTtcCents: ttc,
  });
  const facture = piece(100_000, 20_000, 120_000);
  const total = piece(-100_000, -20_000, -120_000);
  const partiel = piece(-50_000, -10_000, -60_000);

  it.each([
    ["sans avoir", facture, [], false],
    ["avoir total", facture, [total], true],
    ["avoir total annulé", facture, [{ ...total, statut: "annulee" }], false],
    ["avoir partiel", facture, [partiel], false],
    ["deux avoirs partiels", facture, [partiel, partiel], true],
    ["HT nul, 1 centime de TTC", facture, [piece(-100_000, -19_999, -119_999)], true],
    ["TTC nul, 1 centime de HT", facture, [piece(-99_999, -20_001, -120_000)], true],
    ["TTC non renseigné", piece(100_000, 20_000, null), [piece(-100_000, -20_000, null)], true],
    ["TTC et TVA non renseignés", piece(100_000, null, null), [partiel], false],
  ])("%s", (_nom, f, avoirs, attendu) => {
    const entree = { ...f, avoirs };
    expect(factureEteinteParAvoir(entree)).toBe(attendu);
    expect(eteinteLocale(entree)).toBe(attendu);
  });
});
