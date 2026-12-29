// Lot 5-C4 : le contrat des lignes d'avancement. Montants INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, CH, challenge, commande, type Etat, neuf } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({
  e: null as unknown as Etat,
  delai: null as unknown,
  lectures: 0,
  select: {} as Record<string, boolean>,
  prevues: true as boolean | null,
  voie: null as null | "facture_apporteur" | "ferme",
}));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  const base = f.creerPrisma(h.e) as unknown as Record<string, unknown>;
  type Lu = Promise<Record<string, unknown> | null>;
  const challenges = base["challengeApporteur"] as { findUnique: (a: unknown) => Lu };
  const prisma = {
    ...base,
    // Comme la vraie base : une colonne absente du `select` n'est pas rendue.
    challengeApporteur: {
      ...challenges,
      findUnique: async (a: { select: Record<string, boolean> }) => {
        h.select = a.select;
        const c = await challenges.findUnique(a);
        return c && Object.fromEntries(Object.entries(c).filter(([k]) => a.select[k]));
      },
    },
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
vi.mock("../primes-contrat-en-vigueur", () => ({
  voiesDesPrimes: async (l: Array<{ id: string }>) =>
    h.prevues === null
      ? null
      : new Map(h.voie || h.prevues ? l.map((a) => [a.id, h.voie ?? "autofacture"]) : []),
}));
vi.mock("../alerte-interne", () => ({ alerteInterne: async () => true }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { genererReglement } from "../challenge-reglement-genere";
import {
  avancementChallenge,
  type LigneAvancement,
  verseeAuPlusTard,
} from "../challenge-avancement";
import { constaterChallenges } from "../challenge-constat";
import { empreinteChallenge, reglementExclutToutDecompte } from "../challenge-regles";

const ATTENTE = "La prime attend 30 jours après la remise du rapport de chaque Journée.";
const PALIERS = [
  [1, 2, 10_000],
  [2, 4, 30_000],
  [3, 8, 90_000],
] as const;

/** Le challenge tel que la publication le laisse : son empreinte porte ses trois niveaux. */
const janvier = (o: Record<string, unknown> = {}) => {
  const c = challenge({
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
  const jour = (d: unknown) => (d as Date | null)?.toISOString().slice(0, 10) ?? null;
  const regle = {
    ...c,
    debutLe: jour(c["debutLe"]),
    finLe: jour(c["finLe"]),
    paiementJusquAu: jour(c["paiementJusquAu"]),
    affiche: undefined,
  } as unknown as Parameters<typeof empreinteChallenge>[0];
  const niveaux = PALIERS.map(([marche, seuil, montantHtCents]) => ({
    marche,
    seuil,
    montantHtCents,
  }));
  return { ...c, reglementSha256: empreinteChallenge(regle, niveaux) };
};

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
const constater = (le: string) => constaterChallenges(new Date(`${le}T07:00:00Z`));

beforeEach(() => {
  h.prevues = true;
  h.voie = null;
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

  it("une seule commande étalée : chaque niveau a la date de SES Journées", async () => {
    journees(A1, 8, null);
    // Quatre rapports en janvier, deux fin mars, deux pas encore remis.
    for (const [i, r] of ["2027-01-20", "2027-01-20", "2027-01-21", "2027-01-22"].entries())
      h.e.garanties![i]!["rapportRemisLe"] = new Date(`${r}T00:00:00Z`);
    await constater("2027-02-21");
    const lire = async () =>
      (await ligne()).marches.map((m) => [m.etat, m.validableAPartirDe, m.verseeAuPlusTard]);
    expect(await lire()).toEqual([
      ["en_cours", "2027-02-19", "2027-04-21"],
      ["en_cours", "2027-02-21", "2027-04-21"],
      ["en_cours", null, null],
    ]);
    // Tous remis, le dernier en mai : seul le troisième niveau l'attend.
    for (const g of h.e.garanties!.slice(4)) g["rapportRemisLe"] = new Date("2027-05-03T00:00:00Z");
    expect(await lire()).toEqual([
      ["en_cours", "2027-02-19", "2027-04-21"],
      ["en_cours", "2027-02-21", "2027-04-21"],
      ["en_cours", "2027-06-02", "2027-07-07"],
    ]);
  });

  it.each([
    // Le texte d'avant le versement mensuel : une date fixe, ou 65 jours après le rapport.
    [
      "65 jours",
      "Chaque niveau atteint est versé au plus tard le 21 avril 2027, ou 65 jours après la remise du dernier rapport nécessaire pour l’atteindre si cette date est plus tardive.",
      "2027-04-21",
      "2027-07-05",
    ],
    // Le texte du versement mensuel : le 10 du mois.
    [
      "le 10 du mois",
      "Chaque niveau atteint est versé au plus tard le 10 avril 2027 ou, si la vérification du dernier rapport nécessaire finit après le mois de mars 2027, au plus tard le 10 du mois qui suit la fin de cette vérification.",
      "2027-04-10",
      "2027-06-10",
    ],
  ])("la date vient du règlement publié (%s), commande étalée", async (_, quand, acquis, reste) => {
    h.e.challenges[0] = janvier({ reglement: `${ATTENTE} ${quand}` });
    // Ce réglage ne déplace jamais une date écrite.
    h.delai = 40;
    journees(A1, 8, "2027-01-20");
    for (const g of h.e.garanties!.slice(4)) g["rapportRemisLe"] = new Date("2027-05-01T00:00:00Z");
    await constater("2027-02-21");
    expect((await ligne()).marches.map((m) => m.verseeAuPlusTard)).toEqual([acquis, acquis, reste]);
  });

  it("le délai se règle en base ; illisible ou trop court, la valeur de départ sert", async () => {
    journees(A1, 2);
    h.delai = 40;
    expect((await dates())[1]).toBe("2027-05-01");
    h.delai = 5;
    expect((await ligne()).marches[0]!.verseeAuPlusTard).toBe("2027-04-26");
  });

  it.each([
    ["court, rapport tôt", "2027-01-31", "2027-01-20", "2027-04-10"],
    ["court, vérification finie en avril", "2027-01-31", "2027-03-05", "2027-05-10"],
    ["long", "2027-12-31", "2027-01-20", "2027-04-10"],
  ])(
    "règlement généré (%s) : le 10 du mois, jamais 35 jours ni le réglage",
    async (_n, finDuTexte, rapport, attendu) => {
      const reglement = genererReglement({
        debutLe: "2027-01-01",
        finLe: finDuTexte,
        paiementJusquAu: "2027-03-17",
        marches: PALIERS.map(([, seuil, montantHtCents]) => ({
          seuil,
          montantHtCents,
          typeRecompense: "argent" as const,
          libelleRecompense: null,
        })),
        prixNetMinimumCents: null,
        carenceJours: 30,
      });
      h.e.challenges = [janvier({ reglement })];
      h.delai = 40;
      journees(A1, 2, rapport);
      await constater("2027-03-10");
      expect((await ligne(A1, "2027-03-10")).marches[0]!.verseeAuPlusTard).toBe(attendu);
    },
  );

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

describe("rien n'est promis que la validation refuserait", () => {
  const vente = () => h.e.commissions.find((c) => c["activite"] !== "prime_challenge")!;
  const fiche = () => h.e.apporteurs!.find((a) => a["id"] === A1)!;
  /** La prime validée à la marche 1, avec sa commission. */
  const validee = (o: Record<string, unknown> = {}) => {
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
      statut: "due",
      ...o,
    });
  };

  it("vente contestée : la marche reste en cours, sans date", async () => {
    journees(A1, 2);
    await constater("2027-02-21");
    vente()["litigeDepuis"] = new Date("2027-02-20T10:00:00Z");
    expect((await ligne()).marches[0]).toMatchObject({ etat: "en_cours", verseeAuPlusTard: null });
  });

  it.each([{ litigeDepuis: new Date("2027-02-22T10:00:00Z") }, { statut: "en_attente_vigilance" }])(
    "prime validée puis retenue (%o) : aucune date",
    async (o) => {
      journees(A1, 2);
      await constater("2027-02-21");
      validee(o);
      expect((await ligne()).marches[0]).toMatchObject({
        etat: "atteinte",
        verseeAuPlusTard: null,
      });
    },
  );

  it("prime validée et due : la date est promise", async () => {
    journees(A1, 2);
    await constater("2027-02-21");
    validee();
    expect((await ligne()).marches[0]!.verseeAuPlusTard).toBe("2027-04-26");
  });

  it("commission de la prime annulée : non retenue, jamais « validée, 0 € »", async () => {
    journees(A1, 2);
    await constater("2027-02-21");
    validee({ statut: "annulee" });
    const l = await ligne();
    expect([l.prime?.etat, l.totalEnregistreHtCents]).toEqual(["non_retenue", null]);
  });

  it("contrat fini avant la marche du haut : le montant annoncé est celui qui sera payé", async () => {
    journees(A1, 2);
    const id = journees(A1, 4);
    h.e.factures.find((f) => f["id"] === id)!["emiseAt"] = new Date("2027-01-25T10:00:00Z");
    fiche()["resilieAt"] = new Date("2027-01-20T10:00:00Z");
    await constater("2027-02-21");
    expect(h.e.primes[0]!["montantHtCents"]).toBe(30_000);
    const l = await ligne();
    expect([l.releve.nombre, l.totalEnregistreHtCents]).toEqual([6, 10_000]);
    expect(l.marches.map((m) => m.etat)).toEqual(["en_cours", "neutre", "neutre"]);
  });

  it("contrat signé après la facture : en vérification, aucun montant enregistré", async () => {
    journees(A1, 2);
    fiche()["signeParSocieteAt"] = new Date("2027-01-20T10:00:00Z");
    await constater("2027-02-21");
    const l = await ligne();
    expect([l.prime?.etat, l.totalEnregistreHtCents]).toEqual(["en_verification", null]);
    expect(l.marches.every((m) => m.etat === "neutre")).toBe(true);
  });

  it("contrat qui ne prévoit pas les primes : en vérification, ni total ni date", async () => {
    journees(A1, 2);
    await constater("2027-02-21");
    h.prevues = false;
    const l = await ligne();
    expect([l.releve.nombre, l.prime?.etat, l.totalEnregistreHtCents]).toEqual([
      2,
      "en_verification",
      null,
    ]);
    expect(l.marches.every((m) => m.etat === "neutre" && m.verseeAuPlusTard === null)).toBe(true);
  });

  it("avenants illisibles : indisponible", async () => {
    h.prevues = null;
    const r = await avancementChallenge(A1, CH, new Date("2027-02-21T12:00:00Z"));
    expect(r).toEqual({ etat: "indisponible" });
  });

  const COMPLEMENT = {
    id: "v-2",
    palierRang: 2,
    montantHtCents: 20_000,
    statut: "a_valider",
    commissionId: null,
  };
  /** Quatre Journées, première marche validée, complément de la deuxième en attente. */
  const avecComplement = async (o: Record<string, unknown>) => {
    journees(A1, 4);
    await constater("2027-02-21");
    validee(o);
    h.e.versements!.push({ ...COMPLEMENT, primeId: h.e.primes[0]!["id"] });
    return ligne();
  };

  it("première somme annulée : le complément en attente n'est pas annoncé", async () => {
    const l = await avecComplement({ statut: "annulee" });
    expect([l.prime?.etat, l.totalEnregistreHtCents]).toEqual(["non_retenue", null]);
    expect(l.marches.every((m) => m.etat === "neutre")).toBe(true);
  });

  it("première somme suspendue : le niveau du dessus, « en tout », n'a pas de date non plus", async () => {
    const l = await avecComplement({ litigeDepuis: new Date("2027-02-22T10:00:00Z") });
    expect(l.marches.map((m) => [m.etat, m.verseeAuPlusTard])).toEqual([
      ["atteinte", null],
      ["en_cours", null],
      ["neutre", null],
    ]);
  });

  it("complément d'un niveau que le contrat ne couvre plus : pas annoncé", async () => {
    fiche()["resilieAt"] = new Date("2027-01-20T10:00:00Z");
    journees(A1, 2);
    const id = journees(A1, 2);
    h.e.factures.find((f) => f["id"] === id)!["emiseAt"] = new Date("2027-01-25T10:00:00Z");
    await constater("2027-02-21");
    validee();
    h.e.versements!.push({ ...COMPLEMENT, primeId: h.e.primes[0]!["id"] });
    const l = await ligne();
    expect([l.totalEnregistreHtCents, l.marches[1]!.etat]).toEqual([10_000, "neutre"]);
  });

  it("prime validée, contrat signé après les ventes : la date n'est plus promise", async () => {
    journees(A1, 2);
    await constater("2027-02-21");
    validee();
    fiche()["signeParSocieteAt"] = new Date("2027-01-20T10:00:00Z");
    expect((await ligne()).marches[0]!.verseeAuPlusTard).toBeNull();
  });

  it.each([{ apporteurId: A2 }, { parrainage: true }])(
    "litige d'une autre commission sur la même facture (%o) : la date reste",
    async (o) => {
      journees(A1, 2);
      await constater("2027-02-21");
      const litigeDepuis = new Date("2027-02-20T10:00:00Z");
      h.e.commissions.push({ ...vente(), id: "com-autre", litigeDepuis, ...o });
      expect((await ligne()).marches[0]!.verseeAuPlusTard).toBe("2027-04-26");
    },
  );

  it("plusieurs challenges d'une même page : les ventes du réseau ne sont lues qu'une fois", async () => {
    journees(A1, 2);
    const { prisma } = await import("@/lib/prisma");
    const espion = vi.spyOn(prisma.commissionApporteur, "findMany");
    const duReseau = () =>
      espion.mock.calls.filter(([a]) => a?.where && !("apporteurId" in a.where)).length;
    const page = new Date("2027-02-21T12:00:00Z");
    const [x, y] = await Promise.all([
      avancementChallenge(A1, CH, page),
      avancementChallenge(A1, CH, page),
    ]);
    expect([x.etat, y]).toEqual(["ok", x]);
    expect(duReseau()).toBe(1);
    // Une autre page relit : rien n'est gardé d'une visite à l'autre.
    await avancementChallenge(A1, CH, new Date("2027-02-21T12:00:00Z"));
    expect(duReseau()).toBe(2);
    espion.mockRestore();
  });

  it("règlement qui écarte l'achat pour soi : la Journée de sa propre entreprise n'est pas comptée", async () => {
    h.e.challenges = [
      janvier({
        reglement: `${ATTENTE} Ne compte pas une Journée commandée par vous ou votre entreprise.`,
      }),
    ];
    fiche()["siren"] = "111111111";
    journees(A1, 2);
    Object.assign(h.e.clients!.at(-1)!, { siren: "111111111" });
    journees(A1, 3);
    expect((await ligne()).releve.nombre).toBe(3);
  });

  it("prime due sans avenant (facture de l'apporteur) : elle est annoncée et datée", async () => {
    journees(A1, 2);
    await constater("2027-02-21");
    h.voie = "facture_apporteur";
    const l = await ligne();
    expect(l.prime).toEqual({ etat: "enregistree", montantHtCents: 10_000 });
    expect(l.marches[0]!.verseeAuPlusTard).toBe("2027-04-26");
  });

  it("avenant refusé, challenge fermé : en vérification, ni total ni date", async () => {
    journees(A1, 2);
    await constater("2027-02-21");
    h.voie = "ferme";
    const l = await ligne();
    expect(l.prime?.etat).toBe("en_verification");
    expect(l.totalEnregistreHtCents).toBeNull();
    expect(l.marches.every((m) => m.verseeAuPlusTard === null)).toBe(true);
  });

  /** Commande signée le 5 janvier, contrat fini le 10, facture le 15. */
  const commandeAvantLaFin = () => {
    const id = journees(A1, 2);
    h.e.factures.find((f) => f["id"] === id)!["devis"] = {
      acceptedAt: new Date("2027-01-05T10:00:00Z"),
    };
    fiche()["resilieAt"] = new Date("2027-01-10T10:00:00Z");
  };

  it("contrat fini entre la commande et la facture : annoncée, comme la validation l'accepte", async () => {
    commandeAvantLaFin();
    await constater("2027-02-21");
    const l = await ligne();
    expect(l.prime).toEqual({ etat: "enregistree", montantHtCents: 10_000 });
    expect(l.marches[0]!.verseeAuPlusTard).toBe("2027-04-26");
  });

  it("même cas, sans avenant qui garde la prime : la validation refuse, rien n'est promis", async () => {
    commandeAvantLaFin();
    await constater("2027-02-21");
    h.voie = "facture_apporteur";
    const l = await ligne();
    expect(l.prime?.etat).toBe("en_verification");
    expect(l.totalEnregistreHtCents).toBeNull();
  });

  it("prime rétablie par une personne : l'avoir d'une commande mixte porte sur l'autre prestation", async () => {
    h.e.challenges = [
      janvier({
        reglement: `${ATTENTE} Le prix net de chaque Journée est d'au moins 1 300 € HT.`,
        prixNetMinimumCents: 130_000,
      }),
    ];
    const id = commande(h.e, {
      apporteurId: A1,
      journees: 2,
      emiseAt: "2027-01-15T10:00:00Z",
      payeLe: "2027-02-03T10:00:00Z",
      montantHtCents: 400_000,
      avoirHtCents: 80_000,
    });
    const devisId = h.e.factures.find((f) => f["id"] === id)!["devisId"];
    h.e.devis.find((d) => d["id"] === devisId)!["lignes"] = [
      {
        offreCode: "journee-ia",
        designation: "Journée IA",
        quantite: 2,
        prixUnitaireHtCents: 150_000,
      },
      { offreCode: "autre", designation: "Conseil", quantite: 1, prixUnitaireHtCents: 100_000 },
    ];
    // Au prorata : 2 400 € pour deux Journées, sous le minimum. Rétablie : 3 000 €.
    expect((await ligne()).releve.nombre).toBe(0);
    h.e.primes.push({ id: "p", challengeId: CH, apporteurId: A1, motif: "essai (rétablie)" });
    expect((await ligne()).releve.nombre).toBe(2);
  });

  it("niveaux changés depuis la publication : la validation refuse, rien n'est affiché", async () => {
    journees(A1, 2);
    await constater("2027-02-21");
    expect((await ligne()).totalEnregistreHtCents).toBe(10_000);
    h.e.challenges[0]!["reglementSha256"] = "0".repeat(64);
    expect(await avancementChallenge(A1, CH, new Date("2027-02-21T12:00:00Z"))).toEqual({
      etat: "indisponible",
    });
  });

  it("règlement à accepter avant le versement : aucune date tant que l'accord manque", async () => {
    const accord = "Vous acceptez ce règlement dans votre espace avant le versement.";
    h.e.challenges = [janvier({ reglement: `${ATTENTE} ${accord}`, acceptationRequise: true })];
    journees(A1, 2);
    await constater("2027-02-21");
    const sans = await ligne();
    expect(sans.prime).toEqual({ etat: "enregistree", montantHtCents: 10_000 });
    expect(sans.marches[0]!.verseeAuPlusTard).toBeNull();
    h.e.acceptations = [
      { challengeId: CH, apporteurId: A1, versionReglement: 1, accepteLe: new Date() },
    ];
    expect((await ligne()).marches[0]!.verseeAuPlusTard).toBe("2027-04-26");
  });

  it("prime à reprendre : seul ce qui est déjà viré reste dit", async () => {
    journees(A1, 2);
    await constater("2027-02-21");
    validee();
    h.e.primes[0]!["statut"] = "a_reprendre";
    const l = await ligne();
    expect([l.prime?.etat, l.totalEnregistreHtCents]).toEqual(["en_verification", null]);
    expect(l.marches[0]!.etat).toBe("neutre");
  });

  it("période ouverte : une prime déjà en base n'allume aucune marche (R69)", async () => {
    journees(A1, 2);
    h.e.paiements.forEach((_, k) => h.e.paiements.set(k, new Date("2027-01-20T10:00:00Z")));
    await constater("2027-02-21");
    expect(h.e.primes).toHaveLength(1);
    expect((await ligne(A1, "2027-01-25")).marches[0]!.etat).toBe("neutre");
  });

  it("challenge archivé : le relevé s'arrête au jour de l'archivage, comme le constat", async () => {
    h.e.challenges = [janvier({ statut: "archive", archiveAt: new Date("2027-01-10T10:00:00Z") })];
    journees(A1, 2);
    expect((await ligne()).releve.nombre).toBe(0);
  });

  it("le prix minimum copié sur le challenge est lu (la règle du constat en dépend)", async () => {
    await ligne();
    expect(h.select).toHaveProperty("prixNetMinimumCents", true);
  });

  it("challenge illisible en base : indisponible, jamais une erreur de page", async () => {
    h.e.challenges = null as never;
    const r = await avancementChallenge(A1, CH, new Date("2027-02-21T12:00:00Z"));
    expect(r).toEqual({ etat: "indisponible" });
  });
});

it("aucun décompte : une seule définition, accents décomposés et espaces insécables compris", () => {
  expect(reglementExclutToutDecompte("Aucun\u00a0de\u0301compte de votre activité.")).toBe(true);
  expect(reglementExclutToutDecompte("Un décompte vous est remis.")).toBe(false);
});

describe("versement mensuel : la même date que le règlement généré", () => {
  it.each([
    ["2031-05-02", "2031-04-20", "2031-06-10"],
    ["2031-04-17", "2031-04-15", "2031-05-10"],
    ["2031-05-02", "2031-05-09", "2031-06-10"],
    ["2031-05-02", "2031-06-03", "2031-07-10"],
    ["2031-12-15", "2031-12-01", "2032-01-10"],
  ])(
    "client au plus tard le %s, validable le %s : le %s",
    (paiementJusquAu, validable, attendu) => {
      expect(
        verseeAuPlusTard({
          attenteAuReglement: true,
          paiementJusquAu,
          validableAPartirDe: validable,
          delaiJours: 35,
          auDixDuMoisSuivant: true,
        }),
      ).toBe(attendu);
    },
  );
});

describe("ce que la carte doit pouvoir dire (recette 5-H1)", () => {
  const prime = () => h.e.primes[0]!;
  const commissionPrime = (o: Record<string, unknown>) => {
    h.e.commissions.push({
      id: "com-prime",
      apporteurId: A1,
      activite: "prime_challenge",
      montantCents: 9_000,
      statut: "due",
      ...o,
    });
    Object.assign(prime(), {
      statut: "validee",
      palierRang: 1,
      montantHtCents: 9_000,
      commissionId: "com-prime",
    });
  };

  it("sans rien de particulier : aucun champ neuf", async () => {
    journees(A1, 2);
    await constater("2027-02-21");
    const l = await ligne();
    for (const champ of ["avenantRequis", "surSaFacture", "corrigee", "suspendue", "versement"])
      expect(l).not.toHaveProperty(champ);
  });

  it("avenant refusé : dit ; contrat sans avenant : la facture de la personne", async () => {
    journees(A1, 2);
    await constater("2027-02-21");
    h.voie = "ferme";
    expect((await ligne()).avenantRequis).toBe(true);
    h.voie = "facture_apporteur";
    const l = await ligne();
    expect([l.avenantRequis, l.surSaFacture]).toEqual([undefined, true]);
  });

  it("montant corrigé, sous le premier niveau : dit, et la prime garde sa date", async () => {
    journees(A1, 2);
    await constater("2027-02-21");
    commissionPrime({});
    prime()["montantCorrigeHtCents"] = 9_000;
    const l = await ligne();
    expect(l.corrigee).toBe(true);
    expect(l.totalEnregistreHtCents).toBe(9_000);
    expect(l.marches.every((m) => m.etat === "neutre")).toBe(true);
    expect(l.versement).toEqual({ verseeLe: null, verseeAuPlusTard: "2027-04-26" });
  });

  it("corrigée puis virée : le jour du virement", async () => {
    journees(A1, 2);
    await constater("2027-02-21");
    commissionPrime({ statut: "versee", verseeAt: new Date("2027-04-02T10:00:00Z") });
    prime()["montantCorrigeHtCents"] = 9_000;
    expect((await ligne(A1, "2027-04-03")).versement).toEqual({
      verseeLe: "2027-04-02",
      verseeAuPlusTard: null,
    });
  });

  it("commission suspendue : dite, sans date", async () => {
    journees(A1, 2);
    await constater("2027-02-21");
    commissionPrime({ litigeDepuis: new Date("2027-02-22T10:00:00Z") });
    expect((await ligne()).suspendue).toBe(true);
  });
});
