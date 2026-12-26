// Le constat ne crée aucune prime pour un dossier d'essai (même filtre que l'annonce). Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, commande, neuf, Etat } from "./challenge-constat-faux";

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
import { PREFIXE_NOTE_ESSAI, SIREN_SOCIETE } from "../dossier-essai";

const APRES = new Date("2027-01-01T08:00:00Z");
const fiche = (o: Record<string, unknown>) => ({
  id: A1,
  siren: "123456789",
  nom: "Fictif",
  email: "fictif@exemple.test",
  noteInterne: null,
  ...o,
});

beforeEach(() => {
  Object.assign(h.e, neuf(), { apporteurs: [] });
});

describe("dossiers d'essai", () => {
  it.each([
    ["SIREN de la Société", { siren: SIREN_SOCIETE }],
    ["note interne d'essai", { noteInterne: `${PREFIXE_NOTE_ESSAI}interne` }],
    ["nom ESSAI et adresse +essai@", { nom: "ESSAI", email: "x+essai@exemple.test" }],
  ])("%s : aucune prime", async (_cas, o) => {
    h.e.apporteurs = [fiche(o)];
    commande(h.e, { apporteurId: A1, journees: 10 });
    commande(h.e, { apporteurId: A2, journees: 10 });
    await constaterChallenges(APRES);
    expect(h.e.primes.map((p) => p["apporteurId"])).toEqual([A2]);
  });

  it("une prime déjà là n'est ni rouverte ni supprimée", async () => {
    h.e.apporteurs = [fiche({ siren: SIREN_SOCIETE })];
    commande(h.e, { apporteurId: A1, journees: 10 });
    const prime = {
      id: "p-ancienne",
      challengeId: h.e.challenges[0]!["id"],
      apporteurId: A1,
      statut: "refusee",
      motif: MOTIF_REFUS_RECOMPTE,
      nbJournees: 10,
    };
    h.e.primes = [{ ...prime }];
    await constaterChallenges(APRES);
    expect(h.e.primes).toEqual([prime]);
  });
});
