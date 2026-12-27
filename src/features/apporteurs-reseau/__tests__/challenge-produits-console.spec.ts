// Lot 5-C2 : le recompte au clic (« Valider », « Confirmer la reprise ») compte les formations comme le constat.
// Montants INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { A1, CH, challenge, commande, Etat, neuf } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({
  e: null as unknown as Etat,
  pannes: new Set<string>(),
  emails: [] as string[],
}));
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
    h.e.alertes.push(a.jobId);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "admin-1", role: "super_admin" } }),
}));
vi.mock("../annuaire", () => ({
  lireRegistre: async () => ({ ok: true, entreprise: { active: true } }),
  lireEntrepriseParSiren: async () => ({ ok: true, entreprise: { active: true } }),
}));
vi.mock("../siret-apporteur", () => ({ siretDe: async () => null }));
vi.mock("../primes-contrat-en-vigueur", () => ({
  voiesDesPrimes: async (a: Array<{ id: string }>) => new Map(a.map((x) => [x.id, "autofacture"])),
  apporteursCouvertsParLesPrimes: async (l: Array<{ id: string }>) => new Set(l.map((a) => a.id)),
}));
// Les trois mouvements d'argent, réduits à leur effet sur la commission.
vi.mock("../ajustement", () => ({
  annulerCommission: async (id: string) => {
    if (h.pannes.has(id)) return { ok: false, message: "panne" };
    h.e.commissions.find((c) => c["id"] === id)!["statut"] = "annulee";
    return { ok: true };
  },
}));
vi.mock("../manquement", () => ({
  retenir: async (c: { id: string }) => {
    h.e.commissions.find((x) => x["id"] === c.id)!["statut"] = "retenue";
    return { ok: true, numero: "AV-1" };
  },
}));
vi.mock("../resiliation", async (original) => ({
  ...(await original<typeof import("../resiliation")>()),
  enregistrerReprise: async (r: { commissionId: string; demandeeCents: number }) => {
    h.e.commissions.push({
      id: `rep-${r.commissionId}`,
      apporteurId: A1,
      activite: "reprise",
      palier: `reprise-de:${r.commissionId}`,
      montantCents: -r.demandeeCents,
      statut: "reprise",
    });
    return { ok: true, message: "ok", repriseId: `rep-${r.commissionId}` };
  },
}));
vi.mock("../avoir-client", () => ({
  prevenirAjustement: async (a: { ligneId: string }) => void h.emails.push(a.ligneId),
  prevenirRetenue: async (_: string, n: string) => void h.emails.push(n),
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: unknown) => v,
  PII_DECRYPT_PLACEHOLDER: "[illisible]",
}));
vi.mock("../commissions", () => ({
  demanderVigilance: vi.fn(),
  statutApresVigilance: async () => ({ statut: "due", demander: false }),
}));

import { confirmerReprisePrime, validerPrime } from "../actions-primes-console";
import { constaterChallenges } from "../challenge-constat";
import { empreinteChallenge } from "../challenge-regles";

const APRES = new Date("2027-01-01T08:00:00Z");
const PRIME = "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21";
const PALIERS = [
  [1, 2, 11_100],
  [2, 4, 33_300],
  [3, 7, 77_700],
] as const;

const verse = () =>
  h.e.commissions
    .filter((c) => c["activite"] === "prime_challenge")
    .reduce((n, c) => n + (c["montantCents"] as number), 0);
const constater = async () => {
  await constaterChallenges(APRES);
  if (h.e.primes[0]) h.e.primes[0]["id"] = PRIME;
};

/** Une formation apportée : devis sans case « Journée IA » et sans ligne de Journée. */
function formation(): void {
  const f = commande(h.e, { apporteurId: A1, journees: 1, journeeIa: false });
  h.e.devis.at(-1)!["lignes"] = [{ offreCode: "formation-x", designation: "F", quantite: 1 }];
  h.e.origines!.push({ factureId: f, origine: "trouvee_par_apporteur" });
}

beforeEach(() => {
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED = "true";
  Object.assign(h.e, neuf(), {
    traces: [],
    versements: [],
    origines: [],
    historique: [],
    paliers: PALIERS.map(([rang, seuil, montant]) => ({
      challengeId: CH,
      versionReglement: 1,
      rang,
      seuilJournees: seuil,
      montantHtCents: montant,
    })),
    challenges: [
      challenge({
        seuil: 2,
        primeHtCents: 11_100,
        version: null,
        produitsEligibles: ["journee-ia", "formation"],
      }),
    ],
    apporteurs: [
      {
        id: A1,
        siren: "123456789",
        nom: "Fictif",
        email: "fictif@exemple.test",
        noteInterne: null,
        signatureApporteur: null,
        signeParSocieteAt: new Date("2026-11-01T00:00:00Z"),
        resilieAt: null,
      },
    ],
  });
  // Empreinte de publication, niveaux compris : sans elle, les niveaux ne se lisent pas.
  const c = h.e.challenges[0]!;
  const jour = (d: unknown) => (d as Date).toISOString().slice(0, 10);
  c["reglementSha256"] = empreinteChallenge(
    {
      ...(c as unknown as Parameters<typeof empreinteChallenge>[0]),
      debutLe: jour(c["debutLe"]),
      finLe: jour(c["finLe"]),
      paiementJusquAu: jour(c["paiementJusquAu"]),
      affiche: null,
    },
    PALIERS.map(([marche, seuil, montantHtCents]) => ({ marche, seuil, montantHtCents })),
  );
});
afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

describe("le recompte au clic compte les formations", () => {
  it("1 Journée + 1 formation : « Valider » accepte le niveau 1", async () => {
    commande(h.e, { apporteurId: A1, journees: 1 });
    formation();
    await constater();
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
    expect(verse()).toBe(11_100);
  });

  it("3 Journées + 1 formation : le niveau 2 est payé, pas le niveau 1", async () => {
    commande(h.e, { apporteurId: A1, journees: 3 });
    formation();
    await constater();
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
    expect(verse()).toBe(33_300);
  });

  it("« Confirmer la reprise » : le compte tient grâce à la formation", async () => {
    commande(h.e, { apporteurId: A1, journees: 1 });
    formation();
    await constater();
    expect(await validerPrime(PRIME, true)).toEqual({ ok: true });
    h.e.primes[0]!["statut"] = "a_reprendre";
    expect(await confirmerReprisePrime(PRIME, "vérification")).toMatchObject({
      ok: false,
      code: "compte_remonte",
    });
  });
});
