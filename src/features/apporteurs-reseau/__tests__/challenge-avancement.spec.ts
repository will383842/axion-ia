// Lot 5-C4 : le contrat des lignes d'avancement. Montants INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, CH, challenge, commande, type Etat, neuf } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({
  e: null as unknown as Etat,
  delai: null as unknown,
  lectures: 0,
}));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  const base = f.creerPrisma(h.e) as unknown as Record<string, unknown>;
  const prisma = {
    ...base,
    challengeReglage: {
      findUnique: async () => (h.delai === null ? null : { valeur: h.delai }),
    },
  };
  return {
    prisma: new Proxy(prisma, {
      get: (t, k) => {
        h.lectures += 1;
        return (t as Record<string | symbol, unknown>)[k];
      },
    }),
  };
});
vi.mock("../paiement-integral", () => ({
  lirePaiementsIntegrauxParFacture: async (ids: string[]) =>
    new Map(ids.map((i) => [i, h.e.paiements.get(i) ?? null])),
}));
vi.mock("../alerte-interne", () => ({ alerteInterne: async () => true }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import {
  avancementChallenge,
  type LigneAvancement,
  verseeAuPlusTard,
} from "../challenge-avancement";
import { constaterChallenges } from "../challenge-constat";
import { empreinteChallenge } from "../challenge-regles";

const ATTENTE = "La prime attend 30 jours après la remise du rapport de chaque Journée.";
const PALIERS = [
  [1, 2, 10_000],
  [2, 4, 30_000],
  [3, 8, 90_000],
] as const;

const janvier = (o: Record<string, unknown> = {}) =>
  challenge({
    debutLe: new Date("2027-01-01T00:00:00Z"),
    finLe: new Date("2027-01-31T00:00:00Z"),
    paiementJusquAu: new Date("2027-03-17T00:00:00Z"),
    seuil: 2,
    primeHtCents: 10_000,
    reglement: ATTENTE,
    niveau: "mensuel",
    version: 1,
    ...o,
  });

/** Une commande de janvier, payée le 3 février, avec son rapport remis (ou non). */
function journees(apporteurId: string, n: number, rapport: string | null = "2027-02-20") {
  const id = commande(h.e, {
    apporteurId,
    journees: n,
    emiseAt: "2027-01-15T10:00:00Z",
    payeLe: "2027-02-03T10:00:00Z",
  });
  const devisId = h.e.factures.find((f) => f["id"] === id)!["devisId"] as string;
  const clientId = `client-${devisId}`;
  h.e.devis.find((d) => d["id"] === devisId)!["clientId"] = clientId;
  (h.e.clients ??= []).push({ id: clientId, raisonSociale: `Entreprise ${apporteurId}` });
  // Un dossier par Journée, chacun à sa date.
  for (let j = 0; j < n; j++)
    (h.e.garanties ??= []).push({
      clientId,
      devisId,
      factureId: null,
      auditMissionId: null,
      dateJournee: new Date(Date.UTC(2027, 0, 15 + j)),
      rapportRemisLe: rapport ? new Date(`${rapport}T00:00:00Z`) : null,
      demandeRecueLe: null,
      decision: null,
      archiveLe: null,
    });
  return id;
}

async function ligne(apporteurId = A1, le = "2027-02-21"): Promise<LigneAvancement> {
  const r = await avancementChallenge(apporteurId, CH, new Date(`${le}T12:00:00Z`));
  if (r.etat !== "ok") throw new Error(`état ${r.etat}`);
  return r.ligne;
}
/** Comme la publication : l'empreinte couvre la règle et ses niveaux (relue par le constat). */
const figerEmpreinte = () => {
  for (const c of h.e.challenges) {
    const jour = (k: string) => (c[k] as Date).toISOString().slice(0, 10);
    c["reglementSha256"] = empreinteChallenge(
      {
        ...(c as unknown as Parameters<typeof empreinteChallenge>[0]),
        debutLe: jour("debutLe"),
        finLe: jour("finLe"),
        paiementJusquAu: jour("paiementJusquAu"),
        affiche: null,
      },
      (h.e.paliers ?? [])
        .filter((l) => l["challengeId"] === c["id"])
        .map((l) => ({
          marche: l["rang"] as number,
          seuil: l["seuilJournees"] as number,
          montantHtCents: l["montantHtCents"] as number,
        })),
    );
  }
};
const constater = (le: string) => {
  figerEmpreinte();
  return constaterChallenges(new Date(`${le}T07:00:00Z`));
};

beforeEach(() => {
  Object.assign(h.e, neuf(), {
    challenges: [janvier()],
    paliers: PALIERS.map(([rang, seuilJournees, montantHtCents]) => ({
      challengeId: CH,
      versionReglement: 1,
      rang,
      seuilJournees,
      montantHtCents,
    })),
    versements: [],
    garanties: [],
    clients: [],
    apporteurs: [A1, A2].map((id) => ({
      id,
      siren: "123456789",
      nom: "Fictif",
      email: "fictif@exemple.test",
      noteInterne: null,
      signeParSocieteAt: new Date("2026-06-01T00:00:00Z"),
      resilieAt: null,
      effaceLe: null,
    })),
  });
  h.delai = null;
  h.lectures = 0;
  vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("éteint", () => {
  it.each([
    "APPORTEUR_CHALLENGES_PALIERS_ENABLED",
    "APPORTEUR_CHALLENGES_ESPACE_ENABLED",
    "APPORTEUR_ESPACE_V10_ENABLED",
  ])("%s éteint : rien, et aucune lecture", async (nom) => {
    vi.stubEnv(nom, "");
    const r = await avancementChallenge(A1, CH, new Date("2027-02-21T12:00:00Z"));
    expect(r).toEqual({ etat: "eteint" });
    expect(h.lectures).toBe(0);
  });
});

describe("les marches", () => {
  it("période ouverte : le relevé compte, aucune marche ne s'allume (R69)", async () => {
    journees(A1, 6);
    h.e.paiements.forEach((_, k) => h.e.paiements.set(k, new Date("2027-01-20T10:00:00Z")));
    const l = await ligne(A1, "2027-01-25");
    expect(l.releve.nombre).toBe(6);
    expect(l.periode.close).toBe(false);
    expect(l.marches.map((m) => m.etat)).toEqual(["neutre", "neutre", "neutre"]);
    expect(l.prime).toBeNull();
    expect(l.totalEnregistreHtCents).toBeNull();
  });

  it("période close, sans prime en base : rien n'est annoncé", async () => {
    journees(A1, 6);
    const l = await ligne();
    expect(l.marches.every((m) => m.etat === "neutre" && m.verseeAuPlusTard === null)).toBe(true);
  });

  it("le montant affiché est celui de la prime créée par le constat (R68)", async () => {
    journees(A1, 6);
    await constater("2027-02-21");
    const l = await ligne();
    expect(h.e.primes[0]!["montantHtCents"]).toBe(30_000);
    expect(l.prime).toEqual({ etat: "enregistree", montantHtCents: 30_000 });
    expect(l.totalEnregistreHtCents).toBe(30_000);
    expect(l.marches.map((m) => m.etat)).toEqual(["en_cours", "en_cours", "neutre"]);
    expect(l.marches[2]!.validableAPartirDe).toBeNull();
    expect(l.marches[2]!.verseeAuPlusTard).toBeNull();
  });

  it("deux apporteurs : chacun ne voit que ses Journées et sa prime", async () => {
    journees(A1, 2);
    journees(A2, 10);
    await constater("2027-02-21");
    const [un, deux] = [await ligne(A1), await ligne(A2)];
    expect(un.releve.lignes.map((x) => x.clientNom)).toEqual([`Entreprise ${A1}`]);
    expect([un.releve.nombre, un.totalEnregistreHtCents]).toEqual([2, 10_000]);
    expect([deux.releve.nombre, deux.totalEnregistreHtCents]).toEqual([10, 90_000]);
  });

  it("étapes passées : aucune marche non atteinte", async () => {
    h.e.challenges = [janvier({ niveau: "annuel", typeLigne: "etapes_passees" })];
    journees(A1, 6);
    await constater("2027-02-21");
    expect((await ligne()).marches.map((m) => m.seuil)).toEqual([2, 4]);
  });

  it("virement fait : la marche dit le jour, plus de date promise ; le complément reste en cours", async () => {
    journees(A1, 6);
    await constater("2027-02-21");
    Object.assign(h.e.primes[0]!, {
      statut: "validee",
      palierRang: 1,
      montantHtCents: 10_000,
      commissionId: "com-prime",
    });
    h.e.commissions.push({
      id: "com-prime",
      apporteurId: A1,
      activite: "prime_challenge",
      montantCents: 10_000,
      statut: "versee",
      verseeAt: new Date("2027-03-25T10:00:00Z"),
    });
    h.e.versements!.push({
      id: "v-complement",
      primeId: h.e.primes[0]!["id"],
      palierRang: 2,
      montantHtCents: 20_000,
      statut: "a_valider",
    });
    const l = await ligne(A1, "2027-03-26");
    expect(l.marches[0]).toMatchObject({
      etat: "atteinte",
      verseeLe: "2027-03-25",
      verseeAuPlusTard: null,
    });
    expect(l.marches[1]).toMatchObject({ etat: "en_cours", verseeLe: null });
    expect(l.marches[1]!.verseeAuPlusTard).toBe("2027-04-26");
    expect(l.prime).toEqual({ etat: "validee", montantHtCents: 30_000 });
  });

  it("prime refusée : non retenue, rien d'allumé ni de daté", async () => {
    journees(A1, 6);
    await constater("2027-02-21");
    Object.assign(h.e.primes[0]!, { statut: "refusee", motif: "texte interne" });
    const l = await ligne();
    expect(l.prime?.etat).toBe("non_retenue");
    expect(l.totalEnregistreHtCents).toBeNull();
    expect(l.marches.every((m) => m.etat === "neutre")).toBe(true);
    expect(JSON.stringify(l)).not.toContain("texte interne");
  });
});

describe("les deux dates (R73)", () => {
  const dates = async () => {
    await constater("2027-02-21");
    const m = (await ligne()).marches[0]!;
    return [m.validableAPartirDe, m.verseeAuPlusTard];
  };

  it("rapport le 20/02 : validable le 22/03, versée au plus tard le 26/04", async () => {
    journees(A1, 2);
    expect(await dates()).toEqual(["2027-03-22", "2027-04-26"]);
  });

  it("rapport tôt : la date limite de paiement commande", async () => {
    journees(A1, 2, "2027-01-20");
    expect(await dates()).toEqual(["2027-02-19", "2027-04-21"]);
  });

  it("rapport pas encore remis : aucune date promise", async () => {
    journees(A1, 2, null);
    expect(await dates()).toEqual([null, null]);
  });

  it("un rapport qui manque sur une Journée de trop ne retarde pas le niveau du bas", async () => {
    journees(A1, 2, "2027-01-20");
    journees(A1, 4, null);
    await constater("2027-02-21");
    const l = await ligne();
    expect(l.marches[0]!.verseeAuPlusTard).toBe("2027-04-21");
    expect(l.marches[1]).toMatchObject({ etat: "en_cours", verseeAuPlusTard: null });
  });

  it("le délai se règle en base ; illisible ou trop court, la valeur de départ sert", async () => {
    journees(A1, 2);
    h.delai = 40;
    expect((await dates())[1]).toBe("2027-05-01");
    h.delai = 5;
    expect((await ligne()).marches[0]!.verseeAuPlusTard).toBe("2027-04-26");
  });

  it("règlement sans attente du rapport : aucune date de versement n'est inventée", () => {
    expect(
      verseeAuPlusTard({
        attenteAuReglement: false,
        paiementJusquAu: "2027-03-31",
        validableAPartirDe: "2027-02-03",
        delaiJours: 35,
      }),
    ).toBeNull();
  });
});

describe("aucun relevé", () => {
  const lire = () => avancementChallenge(A1, CH, new Date("2027-02-21T12:00:00Z"));

  it.each([
    "Axion IA ne publie aucun classement et ne vous communique aucun décompte de votre activité.",
    "Aucun décompte de votre activité ne vous est communiqué.",
  ])("règlement qui exclut tout décompte (%s) : absent", async (clause) => {
    h.e.challenges = [janvier({ reglement: `${ATTENTE} ${clause}` })];
    journees(A1, 6);
    expect(await lire()).toEqual({ etat: "absent" });
  });

  it("challenge d'avant les niveaux : absent", async () => {
    h.e.challenges = [janvier({ niveau: null, version: null })];
    journees(A1, 6);
    expect(await lire()).toEqual({ etat: "absent" });
  });
});

describe("origine des ventes", () => {
  const axion = () => {
    const id = journees(A1, 2);
    (h.e.origines ??= []).push({ factureId: id, origine: "axion" });
    journees(A1, 1);
  };

  it("règlement muet : une vente trouvée par Axion compte", async () => {
    axion();
    expect((await ligne()).releve.nombre).toBe(3);
  });

  it("règlement qui l'exclut : elle n'est ni comptée ni relevée", async () => {
    h.e.challenges = [
      janvier({ reglement: `${ATTENTE} Une Journée trouvée par Axion-IA.com ne compte pas.` }),
    ];
    axion();
    const l = await ligne();
    expect(l.releve.nombre).toBe(1);
    expect(l.releve.lignes).toHaveLength(1);
  });
});

describe("produits qui comptent", () => {
  it("une formation comptée est dite telle quelle au relevé, jamais comme une Journée IA", async () => {
    h.e.challenges = [janvier({ produitsEligibles: ["journee-ia", "formation"] })];
    journees(A1, 1);
    const id = commande(h.e, {
      apporteurId: A1,
      journees: 1,
      journeeIa: false,
      emiseAt: "2027-01-20T10:00:00Z",
      payeLe: "2027-02-03T10:00:00Z",
    });
    h.e.devis.at(-1)!["lignes"] = [{ offreCode: "formation-x", designation: "F", quantite: 1 }];
    (h.e.origines ??= []).push({ factureId: id, origine: "trouvee_par_apporteur" });
    const l = await ligne();
    expect(l.releve.lignes.map((x) => x.produit)).toEqual(["journee-ia", "formation"]);
  });
});

describe("absent", () => {
  it.each([
    { niveau: "cooptation" },
    { niveau: "demarrage" },
    { statut: "brouillon" },
    { debutLe: new Date("2027-05-01T00:00:00Z") },
  ])("%o : pas de ligne", async (o) => {
    h.e.challenges = [janvier(o)];
    const r = await avancementChallenge(A1, CH, new Date("2027-02-21T12:00:00Z"));
    expect(r).toEqual({ etat: "absent" });
  });

  it("source illisible : indisponible, jamais un chiffre faux", async () => {
    journees(A1, 2);
    h.e.paliers = [];
    const r = await avancementChallenge(A1, CH, new Date("2027-02-21T12:00:00Z"));
    expect(r).toEqual({ etat: "indisponible" });
  });
});
