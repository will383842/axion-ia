// F6 : une Journée IA facturée pendant un challenge mais non reconnue (case « Journée IA » non cochée,
// ou facture sans devis) ne compte pas — comme pour la commission — mais elle est SIGNALÉE, une fois.
// Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, challenge, commande, Etat } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({ e: null as unknown as Etat }));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  return { prisma: f.creerPrisma(h.e) };
});
vi.mock("../geste-commercial", () => ({
  horsGesteCommercial: async () => ({ gesteCommercial: false }),
}));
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

const APRES = new Date("2027-01-01T08:00:00Z");
const LIGNES_JOURNEE = [{ offreCode: "journee-ia", designation: "Journée IA", quantite: 2 }];

beforeEach(() => {
  h.e.challenges = [challenge({ seuil: 1 })];
  h.e.commissions = [];
  h.e.factures = [];
  h.e.devis = [];
  h.e.paiements = new Map();
  h.e.primes = [];
  h.e.alertes = [];
  h.e.refuserCreation = false;
});

const alertesJournee = () => h.e.alertes.filter((a) => a.startsWith("challenge_journee_"));

describe("Journée IA non reconnue : visible, jamais comptée", () => {
  it("devis non coché : une alerte `challenge_journee_case_non_cochee-<devisId>`, une seule fois", async () => {
    const fid = commande(h.e, { apporteurId: A1, journees: 2, journeeIa: false });
    const devisId = h.e.factures.find((f) => f["id"] === fid)!["devisId"] as string;
    await constaterChallenges(APRES);
    await constaterChallenges(APRES);
    expect(alertesJournee()).toEqual([`challenge_journee_case_non_cochee-${devisId}`]);
    expect(h.e.primes).toHaveLength(0);
  });

  it("facture sans devis : une alerte `challenge_journee_sans_devis-<factureId>`, une seule fois", async () => {
    const fid = commande(h.e, { apporteurId: A1, journees: 2 });
    const f = h.e.factures.find((x) => x["id"] === fid)!;
    f["devisId"] = null;
    f["lignes"] = LIGNES_JOURNEE;
    await constaterChallenges(APRES);
    await constaterChallenges(APRES);
    expect(alertesJournee()).toEqual([`challenge_journee_sans_devis-${fid}`]);
    expect(h.e.primes).toHaveLength(0);
  });

  it("aucun des deux cas ne compte une Journée : une vente reconnue de 1 Journée suffit seule", async () => {
    commande(h.e, { apporteurId: A1, journees: 5, journeeIa: false });
    const sans = commande(h.e, { apporteurId: A1, journees: 5 });
    const f = h.e.factures.find((x) => x["id"] === sans)!;
    f["devisId"] = null;
    f["lignes"] = LIGNES_JOURNEE;
    commande(h.e, { apporteurId: A1, journees: 1 });
    await constaterChallenges(APRES);
    expect(h.e.primes[0]?.["nbJournees"]).toBe(1);
    expect(alertesJournee()).toHaveLength(2);
  });

  it("hors période du challenge : aucune alerte", async () => {
    commande(h.e, {
      apporteurId: A1,
      journees: 2,
      journeeIa: false,
      emiseAt: "2026-11-10T10:00:00Z",
    });
    const sans = commande(h.e, { apporteurId: A1, journees: 2, emiseAt: "2027-01-10T10:00:00Z" });
    const f = h.e.factures.find((x) => x["id"] === sans)!;
    f["devisId"] = null;
    f["lignes"] = LIGNES_JOURNEE;
    await constaterChallenges(APRES);
    expect(alertesJournee()).toEqual([]);
  });

  it("une facture sans devis sans ligne Journée IA : rien à signaler", async () => {
    const fid = commande(h.e, { apporteurId: A1, journees: 2 });
    const f = h.e.factures.find((x) => x["id"] === fid)!;
    f["devisId"] = null;
    f["lignes"] = [{ designation: "Audit", quantite: 1 }];
    await constaterChallenges(APRES);
    expect(alertesJournee()).toEqual([]);
  });

  it("un devis non coché sans ligne Journée IA : rien à signaler", async () => {
    commande(h.e, { apporteurId: A1, journees: 1, journeeIa: false });
    h.e.devis[0]!["lignes"] = [{ designation: "Audit", quantite: 1 }];
    await constaterChallenges(APRES);
    expect(alertesJournee()).toEqual([]);
  });
});
