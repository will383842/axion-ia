// Le constat garde ou reprend une prime VALIDÉE avec le compte de la validation. Valeurs fictives.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, challenge, commande, neuf, type Etat } from "./challenge-constat-faux";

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
vi.mock("../alerte-interne", () => ({ alerteInterne: async () => true }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { constaterChallengesAvecEtat } from "../challenge-constat";

const APRES = new Date("2027-01-01T08:00:00Z");
const COMMANDE = "Votre contrat doit être en cours le jour où le client signe la commande.";

const vente = (apporteurId: string, signee: string, emiseAt = "2026-12-10T10:00:00Z") => {
  const id = commande(h.e, { apporteurId, journees: 1, emiseAt });
  const f = h.e.factures.find((x) => x["id"] === id)!;
  f["devis"] = { acceptedAt: new Date(`${signee}T10:00:00Z`) };
  return id;
};
/** Une fiche complète : le constat lit aussi le nom et l'e-mail (dossiers d'essai). */
const fiche = (o: Record<string, unknown>) => ({
  id: A1,
  siren: "123456789",
  nom: "Fictif",
  email: "fictif@exemple.test",
  noteInterne: null,
  ...o,
});
const prime = (id: string, apporteurId: string, statut = "validee") =>
  h.e.primes.push({
    id,
    challengeId: h.e.challenges[0]!["id"],
    apporteurId,
    statut,
    motif: null,
    commissionId: null,
  });
const statut = (id: string) => h.e.primes.find((p) => p["id"] === id)!["statut"];

beforeEach(() => {
  Object.assign(h.e, neuf(), { apporteurs: [] });
});

describe("constat d'une prime validée", () => {
  it("commande signée avant le contrat : elle ne maintient pas la prime", async () => {
    h.e.challenges = [challenge({ seuil: 2, reglement: COMMANDE })];
    h.e.apporteurs = [fiche({ signeParSocieteAt: new Date("2026-12-05T10:00:00Z") })];
    vente(A1, "2026-12-02");
    vente(A1, "2026-12-06");
    prime("p1", A1);
    await constaterChallengesAvecEtat(APRES);
    expect(statut("p1")).toBe("a_reprendre");
  });

  it("deux commandes pendant le contrat : la prime reste validée", async () => {
    h.e.challenges = [challenge({ seuil: 2, reglement: COMMANDE })];
    vente(A1, "2026-12-02");
    vente(A1, "2026-12-06");
    prime("p1", A1);
    await constaterChallengesAvecEtat(APRES);
    expect(statut("p1")).toBe("validee");
  });

  it("règlement sans cette clause, contrat fini avant le jour du seuil : à reprendre", async () => {
    h.e.challenges = [challenge({ seuil: 2 })];
    h.e.apporteurs = [fiche({ resilieAt: new Date("2026-12-12T10:00:00Z") })];
    vente(A1, "2026-12-02");
    vente(A1, "2026-12-13", "2026-12-14T10:00:00Z");
    prime("p1", A1);
    await constaterChallengesAvecEtat(APRES);
    expect(statut("p1")).toBe("a_reprendre");
  });

  it("contrat illisible pour l'une : elle ne change pas, la suivante est traitée, le passage le dit", async () => {
    h.e.challenges = [challenge({ seuil: 2, reglement: COMMANDE })];
    vente(A1, "2026-12-02");
    const f = vente(A1, "2026-12-06");
    h.e.factures.find((x) => x["id"] === f)!["devis"] = {
      get acceptedAt(): Date {
        throw new Error("illisible");
      },
    };
    vente(A2, "2026-12-02");
    prime("p1", A1);
    prime("p2", A2);
    const { interrompu } = await constaterChallengesAvecEtat(APRES);
    expect(statut("p1")).toBe("validee");
    expect(statut("p2")).toBe("a_reprendre");
    expect(interrompu).toBe("technique");
  });
});
