// Une prime refusée D'OFFICE (recompte sous le seuil) redevient « à valider » si le compte remonte.
// Un refus décidé par une personne n'est jamais rouvert. Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, commande, neuf, Etat } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({ e: null as unknown as Etat }));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  return { prisma: f.creerPrisma(h.e) };
});
vi.mock("../paiement-integral", () => ({
  lirePaiementsIntegrauxParFacture: async (ids: string[]) =>
    new Map(ids.map((i) => [i, h.e.paiements.get(i) ?? null])),
}));
vi.mock("../alerte-interne", () => ({
  alerteInterne: async (a: { jobId: string }) => {
    if (h.e.alertes.includes(a.jobId)) return false;
    h.e.alertes.push(a.jobId);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { constaterChallenges } from "../challenge-constat";
import { MOTIF_REFUS_RECOMPTE } from "../challenge-regles";

const APRES = new Date("2027-01-01T08:00:00Z");
const PLUS_TARD = new Date("2027-01-02T08:00:00Z");
const ENFIN = new Date("2027-01-03T08:00:00Z");
const HORS_FENETRE = new Date("2027-06-15T08:00:00Z");

beforeEach(() => {
  Object.assign(h.e, neuf());
});

const avoirTotal = (factureId: string) =>
  h.e.factures.push({
    id: `avoir-${factureId}`,
    devisId: null,
    numero: "AV-9",
    statut: "payee",
    avoirDeId: factureId,
    montantHtCents: -1_500_000,
    emiseAt: new Date("2026-12-28T10:00:00Z"),
    paidAt: new Date("2026-12-28T10:00:00Z"),
  });

/** Constat, puis remboursement total : la prime est refusée d'office. */
async function refuseeDOffice(): Promise<void> {
  const f = commande(h.e, { apporteurId: A1, journees: 10 });
  await constaterChallenges(APRES);
  avoirTotal(f);
  await constaterChallenges(APRES);
  expect(h.e.primes[0]).toMatchObject({ statut: "refusee", motif: MOTIF_REFUS_RECOMPTE });
}

describe("prime refusée d'office", () => {
  it("le compte remonte : « à valider », recomptée, décision effacée, alerte interne", async () => {
    await refuseeDOffice();
    commande(h.e, { apporteurId: A1, journees: 11, emiseAt: "2026-12-29T10:00:00Z" });
    await constaterChallenges(PLUS_TARD);
    expect(h.e.primes).toHaveLength(1);
    expect(h.e.primes[0]).toMatchObject({
      statut: "a_valider",
      motif: null,
      decideeAt: null,
      nbJournees: 11,
      atteintLe: new Date("2026-12-29T00:00:00Z"),
    });
    expect(h.e.alertes.filter((a) => a.startsWith("challenge-prime-rouverte-"))).toHaveLength(1);
  });

  it("refusée, rouverte, refusée de nouveau : chaque alerte part", async () => {
    await refuseeDOffice();
    const g = commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(PLUS_TARD);
    avoirTotal(g);
    await constaterChallenges(ENFIN);
    expect(h.e.primes[0]!["statut"]).toBe("refusee");
    expect(h.e.alertes.filter((a) => a.startsWith("challenge-prime-sous-le-seuil-"))).toHaveLength(
      2,
    );
  });

  it.each([
    ["un autre motif", { motif: "Refus décidé après échange.", decideePar: "adm-1" }],
    ["le même motif saisi à la main", { motif: MOTIF_REFUS_RECOMPTE, decideePar: "adm-1" }],
  ])("refus d'une personne (%s) : jamais rouvert", async (_cas, decision) => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(APRES);
    Object.assign(h.e.primes[0]!, { statut: "refusee", decideeAt: APRES, ...decision });
    await constaterChallenges(PLUS_TARD);
    expect(h.e.primes[0]).toMatchObject({ statut: "refusee", ...decision });
  });

  it("hors période de constat : elle reste refusée", async () => {
    await refuseeDOffice();
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(HORS_FENETRE);
    expect(h.e.primes[0]!["statut"]).toBe("refusee");
  });
});
