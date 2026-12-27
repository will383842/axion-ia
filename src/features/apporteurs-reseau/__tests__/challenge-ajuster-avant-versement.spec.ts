// Lot 5-B4 (R51, R51 bis) : ajuster avant versement, rien après, fraude seulement ensuite. Montants INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { A1, CH, challenge, commande, Etat, neuf } from "./challenge-constat-faux";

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
    h.e.alertes.push(a.jobId);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
const h2 = vi.hoisted(() => ({
  reprises: [] as string[],
  avis: [] as unknown[],
  role: "super_admin",
  e: null as unknown,
  retenues: [] as string[],
}));
vi.mock("../manquement", () => ({
  retenir: async (l: { id: string }) => {
    const c = (h2.e as Etat).commissions.find((x) => x["id"] === l.id)!;
    if (c["statut"] !== "due") return { ok: false };
    c["statut"] = "retenue";
    h2.retenues.push(l.id);
    return { ok: true, numero: `AV-${h2.retenues.length}`, avoir: undefined };
  },
}));
vi.mock("../resiliation", () => ({
  PREFIXE_PALIER_REPRISE: "reprise:",
  enregistrerReprise: async (a: { commissionId: string }) => {
    h2.reprises.push(a.commissionId);
    return { ok: true, repriseId: `r${h2.reprises.length}` };
  },
}));
vi.mock("../avoir-client", () => ({
  prevenirAjustement: async (a: unknown) => void h2.avis.push(a),
  prevenirRetenue: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "admin-1", role: h2.role } }),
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
vi.mock("../commissions", () => ({
  demanderVigilance: vi.fn(),
  statutApresVigilance: async () => ({ statut: "due", demander: false }),
}));

import { empreinteChallenge } from "../challenge-regles";
import {
  confirmerReprisePrime,
  garderPrime,
  ramenerAuNiveau,
  refuserPrime,
  reprendrePrimePourFraude,
  retablirPrime,
  validerPrime,
} from "../actions-primes-console";
import { constaterChallenges } from "../challenge-constat";
import { leverSuspension } from "../litige";

const APRES = new Date("2027-01-01T08:00:00Z");
const PRIME = "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21";
const TROIS = [
  [1, 2, 11_100],
  [2, 4, 33_300],
  [3, 7, 77_700],
] as const;

/** L'empreinte posée à la publication : le constat refuse des paliers qui ne la suivent pas. */
const empreinte = (c: Record<string, unknown>) => {
  const jour = (d: unknown) => (d as Date).toISOString().slice(0, 10);
  return (empreinteChallenge as (regle: unknown, paliers: unknown) => string)(
    {
      ...c,
      debutLe: jour(c["debutLe"]),
      finLe: jour(c["finLe"]),
      paiementJusquAu: jour(c["paiementJusquAu"]),
      affiche: undefined,
    },
    TROIS.map(([marche, seuil, montantHtCents]) => ({ marche, seuil, montantHtCents })),
  );
};
/** À rappeler quand un essai change le challenge après sa mise en place. */
const figer = () => (h.e.challenges[0]!["reglementSha256"] = empreinte(h.e.challenges[0]!));

const commissions = () => h.e.commissions.filter((c) => c["activite"] === "prime_challenge");
const prime = () => h.e.primes[0]!;
/** La prime du faux porte un identifiant court : la console exige un UUID. */
const constater = async () => {
  await constaterChallenges(APRES);
  if (h.e.primes[0]) h.e.primes[0]["id"] = PRIME;
};
const valider = () => validerPrime(PRIME, true);

beforeEach(() => {
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED = "true";
  Object.assign(h.e, neuf(), {
    traces: [],
    versements: [],
    paliers: TROIS.map(([rang, seuil, montant]) => ({
      challengeId: CH,
      versionReglement: 1,
      rang,
      seuilJournees: seuil,
      montantHtCents: montant,
    })),
    challenges: [challenge({ seuil: 2, primeHtCents: 11_100, version: null })],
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
  figer();
});
afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

/** Rembourse en entier la commande d'identifiant `f`. */
const rembourser = (f: string) => {
  const facture = h.e.factures.find((x) => x["id"] === f)!;
  h.e.factures.push({
    id: `${f}-avoir`,
    devisId: null,
    numero: "AV-1",
    statut: "payee",
    avoirDeId: f,
    montantHtCents: -(facture["montantHtCents"] as number),
    emiseAt: APRES,
    paidAt: APRES,
  });
};
const actives = () => commissions().filter((c) => c["statut"] !== "annulee");
const viree = () => commissions().forEach((c) => (c["statut"] = "versee"));
const engage = () => actives().reduce((n, c) => n + (c["montantCents"] as number), 0);
const commander = (journees: number) => commande(h.e, { apporteurId: A1, journees });

beforeEach(() => {
  h2.reprises.length = 0;
  h2.avis.length = 0;
  h2.role = "super_admin";
  h2.e = h.e;
  h2.retenues.length = 0;
});

/** Deux paliers validés l'un après l'autre : première commission et complément. */
async function deuxVersements() {
  commander(2);
  await constater();
  await valider();
  const seconde = commander(2);
  await constater();
  await valider();
  expect(engage()).toBe(33_300);
  return seconde;
}

describe("avant le versement : la prime suit le compte, sans avoir", () => {
  it("validée d'un coup au deuxième palier puis baisse : la ligne descend", async () => {
    commander(2);
    const seconde = commander(2);
    await constater();
    await valider();
    expect(engage()).toBe(33_300);
    rembourser(seconde);
    await constater();
    await constater();
    expect(engage()).toBe(11_100);
    expect(prime()).toMatchObject({ statut: "validee", palierRang: 1, montantHtCents: 11_100 });
    expect(commissions()).toHaveLength(1);
    expect(h2.avis).toEqual([]);
  });

  it("deux lignes puis baisse : le complément est annulé, et revient si le compte remonte", async () => {
    const seconde = await deuxVersements();
    rembourser(seconde);
    await constater();
    expect(engage()).toBe(11_100);
    expect(actives()).toHaveLength(1);
    commander(2);
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(engage()).toBe(33_300);
  });

  it("ligne déjà sur autofacture : suspendue, jamais modifiée", async () => {
    const seconde = await deuxVersements();
    commissions()[1]!["autofactureNumero"] = "AF-1";
    rembourser(seconde);
    await constater();
    expect(commissions()[1]).toMatchObject({ montantCents: 22_200 });
    expect(commissions()[1]!["litigeDepuis"]).toBeInstanceOf(Date);
    expect(h.e.alertes.join()).toContain("bloque");
  });

  it("à valider : la prime descend au palier encore atteint", async () => {
    commander(2);
    const seconde = commander(2);
    await constater();
    rembourser(seconde);
    await constater();
    expect(prime()).toMatchObject({ statut: "a_valider", montantHtCents: 11_100 });
  });

  it("sous le premier palier : à reprendre, les deux lignes suspendues puis annulées", async () => {
    await deuxVersements();
    for (const f of h.e.factures.filter((x) => !x["avoirDeId"])) rembourser(f["id"] as string);
    await constater();
    expect(prime()["statut"]).toBe("a_reprendre");
    expect(commissions().every((c) => c["litigeDepuis"] instanceof Date)).toBe(true);
    expect(await confirmerReprisePrime(PRIME, "remboursé")).toEqual({ ok: true });
    expect(actives()).toEqual([]);
  });
});

describe("après le versement : acquise ; fraude seulement", () => {
  it("remboursement après le virement : rien ne bouge", async () => {
    const seconde = await deuxVersements();
    viree();
    rembourser(seconde);
    await constater();
    expect(engage()).toBe(33_300);
    expect(prime()).toMatchObject({ statut: "validee", montantHtCents: 33_300 });
  });

  it("première virée, complément pas encore : le complément est gelé, puis annulé à la confirmation", async () => {
    await deuxVersements();
    commissions()[0]!["statut"] = "versee";
    for (const f of h.e.factures.filter((x) => !x["avoirDeId"])) rembourser(f["id"] as string);
    await constater();
    expect(prime()["statut"]).toBe("a_reprendre");
    expect(commissions()[1]!["litigeDepuis"]).toBeInstanceOf(Date);
    expect(await confirmerReprisePrime(PRIME, "remboursé")).toEqual({ ok: true });
    expect(engage()).toBe(11_100);
  });

  it("fraude : motif obligatoire, les deux versements repris", async () => {
    await deuxVersements();
    viree();
    expect(await reprendrePrimePourFraude(PRIME, "")).toMatchObject({ ok: false, code: "motif" });
    expect(await reprendrePrimePourFraude(PRIME, "faux client")).toEqual({ ok: true });
    expect(h2.reprises).toHaveLength(2);
    expect(prime()["statut"]).toBe("reprise");
  });
});

describe("rétablir ce qu'un refus a écarté", () => {
  it("prime refusée : de nouveau à valider, puis payée par la validation ; motif exigé", async () => {
    commander(2);
    await constater();
    await refuserPrime(PRIME, "à revoir");
    expect(await retablirPrime(PRIME, "")).toMatchObject({ ok: false, code: "motif" });
    expect(await retablirPrime(PRIME, "vérifié avec le client", null, true)).toEqual({ ok: true });
    expect(prime()).toMatchObject({ statut: "a_valider" });
    expect(prime()["motif"]).toContain("(rétablie)");
    expect(commissions()).toEqual([]);
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(engage()).toBe(11_100);
    expect(prime()["motif"]).toBe("(rétablie)");
    expect(await retablirPrime(PRIME, "encore")).toMatchObject({ ok: false });
  });

  it("complément refusé par une personne : de nouveau à valider", async () => {
    commander(2);
    await constater();
    await valider();
    commander(2);
    await constater();
    await refuserPrime(PRIME, "à revoir");
    const v = h.e.versements!.find((x) => x["statut"] === "refusee")!;
    v["id"] = "4d0f3a9c-2b4e-4c8a-8f55-3a7e6d5c4b21";
    expect(await retablirPrime(PRIME, "vérifié", v["id"] as string)).toEqual({ ok: true });
    expect(v).toMatchObject({ statut: "a_valider", decideePar: null });
    expect(await valider()).toEqual({ ok: true });
    expect(engage()).toBe(33_300);
  });

  it("après une demande d'effacement : rien ne se rouvre", async () => {
    commander(2);
    await constater();
    Object.assign(prime(), { statut: "refusee", motif: "effacement RGPD" });
    expect(await retablirPrime(PRIME, "vérifié")).toMatchObject({ ok: false });
    expect(prime()["statut"]).toBe("refusee");
  });

  it("réservé au super administrateur, et rien quand les niveaux sont éteints", async () => {
    commander(2);
    await constater();
    await refuserPrime(PRIME, "à revoir");
    for (const role of ["admin", "editeur", "redacteur", "lecteur"]) {
      h2.role = role;
      expect(await retablirPrime(PRIME, "vérifié")).toMatchObject({ ok: false, code: "role" });
    }
    h2.role = "super_admin";
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    expect(await retablirPrime(PRIME, "vérifié")).toMatchObject({ ok: false, code: "eteint" });
    expect(prime()["statut"]).toBe("refusee");
  });

  it("la trace garde le refus effacé, et le second clic est refusé", async () => {
    commander(2);
    await constater();
    await refuserPrime(PRIME, "à revoir");
    const r = await Promise.all([retablirPrime(PRIME, "vérifié"), retablirPrime(PRIME, "encore")]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    // Sans l'attestation sur l'avoir, le compte d'une commande mixte ne change pas.
    expect(prime()["motif"]).toBe("vérifié");
    const traces = (h.e.traces as Array<Record<string, unknown>>).filter(
      (t) => t["action"] === "challenge_prime.retablie",
    );
    expect(traces).toHaveLength(1);
    expect(traces[0]!["changes"]).toMatchObject({
      motif: "vérifié",
      avant: { motif: "à revoir", decideePar: "admin-1" },
    });
  });

  it("complément retiré par le constat, ou par un effacement : jamais rétabli à la main", async () => {
    commander(2);
    await constater();
    await valider();
    commander(2);
    await constater();
    const v = h.e.versements!.find((x) => x["statut"] === "a_valider")!;
    v["id"] = "4d0f3a9c-2b4e-4c8a-8f55-3a7e6d5c4b21";
    for (const o of [
      { motif: "recompte sous le seuil", decideePar: null },
      { motif: "effacement RGPD", decideePar: "admin-1" },
    ]) {
      Object.assign(v, { statut: "refusee", ...o });
      expect(await retablirPrime(PRIME, "vérifié", v["id"] as string)).toMatchObject({ ok: false });
      expect(v["statut"]).toBe("refusee");
    }
  });
});

describe("baisse puis remontée : aucun niveau n'est perdu", () => {
  it("niveau 2 jamais payé, niveau 3 validé, retour au 2, puis de nouveau au 3", async () => {
    commander(2);
    await constater();
    await valider();
    commander(2);
    await constater();
    const x = commander(3);
    await constater();
    await valider();
    expect(engage()).toBe(77_700);
    rembourser(x);
    await constater();
    expect(engage()).toBe(33_300);
    commander(3);
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(engage()).toBe(77_700);
  });

  it("le niveau atteint est celui franchi pendant le contrat", async () => {
    const x = commande(h.e, { apporteurId: A1, journees: 2, emiseAt: "2026-12-05T10:00:00Z" });
    commande(h.e, { apporteurId: A1, journees: 2, emiseAt: "2026-12-06T10:00:00Z" });
    commande(h.e, { apporteurId: A1, journees: 3, emiseAt: "2026-12-20T10:00:00Z" });
    h.e.apporteurs![0]!["resilieAt"] = new Date("2026-12-15T10:00:00Z");
    await constater();
    await valider();
    expect(engage()).toBe(33_300);
    rembourser(x);
    await constater();
    expect(engage()).toBe(11_100);
  });
});

describe("niveau par niveau, après une baisse", () => {
  it("niveau 2 retiré par une baisse : il reste payable quand le niveau 3 attend une Journée contestée", async () => {
    const seconde = await deuxVersements();
    rembourser(seconde);
    await constater();
    expect(engage()).toBe(11_100);
    commander(2);
    const contestee = commander(3);
    h.e.commissions.find((c) => c["factureId"] === contestee)!["litigeDepuis"] = APRES;
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(engage()).toBe(33_300);
  });
});

describe("alertes du constat", () => {
  it("arrêt technique : l'équipe est prévenue", async () => {
    const prisma = (await import("@/lib/prisma")).prisma;
    const espion = vi
      .spyOn(prisma.challengeApporteur, "findMany")
      .mockRejectedValueOnce(new Error("base indisponible"));
    await constaterChallenges(APRES);
    espion.mockRestore();
    expect(h.e.alertes.some((a) => a.startsWith("challenge-constat-technique-"))).toBe(true);
  });
});

describe("ligne déjà sur autofacture", () => {
  const suspendue = async () => {
    commander(2);
    const seconde = commander(2);
    await constater();
    await valider();
    commissions()[0]!["autofactureNumero"] = "AF-1";
    rembourser(seconde);
    await constater();
    expect(commissions()[0]!["litigeMotif"]).toContain("[niveau à vérifier]");
  };
  const actions = () => (h.e.traces as Array<Record<string, unknown>>).map((t) => t["action"]);

  it("suspension tracée et signalée une fois, levée et tracée si le compte remonte", async () => {
    await suspendue();
    expect(actions()).toContain("commission_apporteur.suspendue");
    const n = h.e.alertes.length;
    await constater();
    expect(h.e.alertes).toHaveLength(n);
    commander(2);
    await constater();
    expect(commissions()[0]!["litigeDepuis"]).toBeNull();
    expect(actions()).toContain("commission_apporteur.suspension_levee");
    expect(engage()).toBe(33_300);
  });

  it("prime gardée : cette suspension est levée aussi, et ne revient pas", async () => {
    await suspendue();
    for (const f of h.e.factures.filter((x) => !x["avoirDeId"]).slice(0, 1))
      rembourser(f["id"] as string);
    await constater();
    expect(prime()["statut"]).toBe("a_reprendre");
    expect(await garderPrime(PRIME, "geste")).toEqual({ ok: true });
    expect(commissions()[0]!["litigeDepuis"]).toBeNull();
    // Deux Journées de retour : la prime gardée ne bouge plus.
    commander(2);
    await constater();
    expect(commissions()[0]!["litigeDepuis"]).toBeNull();
    expect(engage()).toBe(33_300);
  });
});

describe("prix minimum et avoir sur une commande mixte", () => {
  const PRIX = 70_000;
  const REGLEMENT =
    "Prix : une Journée compte seulement si son prix net facturé, remises déduites, est d’au moins 700 € HT.";
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", String(PRIX));
    h.e.challenges = [
      challenge({ seuil: 2, primeHtCents: 11_100, version: null, reglement: REGLEMENT }),
    ];
    figer();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("le réglage change après la publication : le prix copié sur le challenge fait foi", async () => {
    Object.assign(h.e.challenges[0]!, { prixNetMinimumCents: PRIX });
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "90000");
    commande(h.e, { apporteurId: A1, journees: 2, montantHtCents: 2 * PRIX });
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(engage()).toBe(11_100);
  });

  /** Deux Journées et une formation ; la formation est ensuite remboursée. */
  const mixte = async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 2, montantHtCents: 2 * PRIX + 265_000 });
    h.e.devis[0]!["lignes"] = [
      { offreCode: "journee-ia", designation: "J", quantite: 2, prixUnitaireHtCents: PRIX },
      { offreCode: "formation", designation: "F", quantite: 1, prixUnitaireHtCents: 265_000 },
    ];
    await constater();
    h.e.factures.push({
      ...h.e.factures[0]!,
      id: `${f}-avoir`,
      devisId: null,
      avoirDeId: f,
      gesteCommercial: false,
      montantHtCents: -265_000,
    });
    await constater();
    expect(prime()["statut"]).toBe("refusee");
  };
  it("rétablie avec l'attestation : le constat la garde, la validation la paie", async () => {
    await mixte();
    expect(await retablirPrime(PRIME, "avoir de la formation lu", null, true)).toEqual({
      ok: true,
    });
    await constater();
    expect(prime()["statut"]).toBe("a_valider");
    expect(await valider()).toEqual({ ok: true });
    await constater();
    expect(prime()["statut"]).toBe("validee");
    expect(engage()).toBe(11_100);
  });
  it("un second avoir sur la même facture alerte de nouveau", async () => {
    await mixte();
    const alertes = () =>
      new Set(h.e.alertes.filter((a) => a.startsWith("challenge-avoir-commande-mixte"))).size;
    expect(alertes()).toBe(1);
    const avoir = h.e.factures.at(-1)!;
    h.e.factures.push({ ...avoir, id: "second-avoir", montantHtCents: -10_000 });
    await constater();
    expect(alertes()).toBe(2);
  });
  it("rétablie sans l'attestation : le constat la refuse de nouveau", async () => {
    await mixte();
    expect(await retablirPrime(PRIME, "à revoir")).toEqual({ ok: true });
    await constater();
    expect(prime()["statut"]).toBe("refusee");
  });
});

describe("aucune somme au-dessus du niveau atteint, aucune somme due perdue", () => {
  it("sous le seuil, puis retour à un niveau plus bas : ajusté dans le même passage", async () => {
    const a = commander(2);
    const b = commander(5);
    await constater();
    await valider();
    expect(engage()).toBe(77_700);
    const lignes = h.e.commissions;
    rembourser(a);
    rembourser(b);
    await constater();
    expect(prime()["statut"]).toBe("a_reprendre");
    h.e.commissions = lignes;
    h.e.factures = h.e.factures.filter((f) => f["avoirDeId"] !== a);
    await constater();
    expect(prime()).toMatchObject({ statut: "validee", montantHtCents: 11_100 });
    expect(engage()).toBe(11_100);
  });

  it("complément déjà sur autofacture : lui seul est suspendu, la première somme reste due", async () => {
    commander(2);
    await constater();
    await valider();
    const b = commander(5);
    await constater();
    await valider();
    commissions()[1]!["autofactureNumero"] = "AF-1";
    rembourser(b);
    await constater();
    expect(commissions().map((c) => [c["statut"], !!c["litigeDepuis"]])).toEqual([
      ["due", false],
      ["due", true],
    ]);
    commander(5);
    await constater();
    expect(commissions().every((c) => !c["litigeDepuis"])).toBe(true);
    expect(engage()).toBe(77_700);
  });

  it("prime gardée, puis complément validé : une baisse ajuste de nouveau", async () => {
    const a = commander(2);
    await constater();
    await valider();
    rembourser(a);
    await constater();
    expect(await garderPrime(PRIME, "geste")).toEqual({ ok: true });
    commander(2);
    const b = commander(5);
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(engage()).toBe(77_700);
    rembourser(b);
    await constater();
    expect(engage()).toBe(11_100);
  });
});

describe("ramener au niveau atteint", () => {
  const vivantes = () =>
    commissions().filter((c) => !["annulee", "retenue"].includes(c["statut"] as string));
  const du = () => vivantes().reduce((n, c) => n + (c["montantCents"] as number), 0);
  const ramener = () => ramenerAuNiveau(PRIME, "autofacture trop haute");

  /** 333 sur une seule ligne, facturée, puis retour au niveau 1. */
  const premiereFacturee = async () => {
    commander(2);
    const b = commander(2);
    await constater();
    await valider();
    commissions()[0]!["autofactureNumero"] = "AF-1";
    rembourser(b);
    await constater();
  };
  /** 111 libre, 222 puis 444 ; la dernière ligne est facturée, puis retour au niveau 2. */
  const complementFacture = async () => {
    commander(2);
    await constater();
    await valider();
    commander(2);
    await constater();
    await valider();
    const c = commander(3);
    await constater();
    await valider();
    commissions()[2]!["autofactureNumero"] = "AF-3";
    rembourser(c);
    await constater();
  };

  it("première ligne facturée : avoir, une ligne neuve du niveau atteint, la prime la suit", async () => {
    await premiereFacturee();
    expect(await ramener()).toEqual({ ok: true });
    expect(h2.retenues).toHaveLength(1);
    expect(vivantes()).toHaveLength(1);
    expect(du()).toBe(11_100);
    expect(prime()).toMatchObject({
      montantHtCents: 11_100,
      palierRang: 1,
      commissionId: vivantes()[0]!["id"],
    });
    expect(h.e.versements!.filter((v) => v["statut"] === "validee")).toHaveLength(1);
    expect(commissions()[0]!["litigeDepuis"]).toBeNull();
    const trace = (h.e.traces as Array<Record<string, unknown>>).find(
      (t) => t["action"] === "challenge_prime.ramenee_au_niveau",
    );
    expect(trace!["changes"]).toMatchObject({
      avant: { montantCents: 33_300 },
      apres: { montantCents: 11_100 },
    });
    // Ni le constat suivant, ni un second clic ne créent autre chose.
    await constater();
    expect(await ramener()).toMatchObject({ ok: false, code: "rien_a_ramener" });
    expect(commissions()).toHaveLength(2);
    expect(du()).toBe(11_100);
  });

  it("complément facturé : lui seul est remplacé, du seul manque", async () => {
    await complementFacture();
    expect(await ramener()).toEqual({ ok: true });
    expect(h2.retenues).toEqual([commissions()[2]!["id"]]);
    expect(du()).toBe(33_300);
    expect(prime()).toMatchObject({ montantHtCents: 33_300 });
    await constater();
    expect(du()).toBe(33_300);
    // Le compte remonte : le complément se repropose, jamais plus que le niveau.
    commander(3);
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(du()).toBe(77_700);
  });

  it("une somme virée reste acquise", async () => {
    commander(2);
    await constater();
    await valider();
    viree();
    commander(2);
    const b = commander(3);
    await constater();
    await valider();
    commissions()[1]!["autofactureNumero"] = "AF-2";
    rembourser(b);
    const c = h.e.factures.filter((f) => !f["avoirDeId"])[1]!;
    rembourser(c["id"] as string);
    await constater();
    expect(await ramener()).toEqual({ ok: true });
    expect(commissions()[0]!["statut"]).toBe("versee");
    expect(vivantes()).toHaveLength(1);
    expect(du()).toBe(11_100);
    expect(prime()).toMatchObject({ montantHtCents: 11_100, palierRang: 1 });
  });

  it("complément facturé plus haut que le manque : une ligne neuve du seul manque", async () => {
    commander(2);
    await constater();
    await valider();
    const b = commander(2);
    const c = commander(3);
    await constater();
    await valider();
    expect(du()).toBe(77_700);
    commissions()[1]!["autofactureNumero"] = "AF-2";
    rembourser(c);
    await constater();
    expect(await ramener()).toEqual({ ok: true });
    expect(vivantes().map((x) => x["montantCents"])).toEqual([11_100, 22_200]);
    expect(prime()).toMatchObject({
      montantHtCents: 33_300,
      palierRang: 2,
      commissionId: commissions()[0]!["id"],
    });
    await constater();
    expect(du()).toBe(33_300);
    expect(b).toBeTruthy();
  });

  it("échec après l'avoir : le second clic termine, sans second avoir ni double ligne", async () => {
    await premiereFacturee();
    const prisma = (await import("@/lib/prisma")).prisma;
    const espion = vi
      .spyOn(prisma.commissionApporteur, "create")
      .mockRejectedValueOnce(new Error("base indisponible"));
    expect(await ramener()).toMatchObject({ ok: false, code: "technique" });
    espion.mockRestore();
    expect(du()).toBe(0);
    await constater();
    expect(await ramener()).toEqual({ ok: true });
    expect(h2.retenues).toHaveLength(1);
    expect(du()).toBe(11_100);
    expect(await ramener()).toMatchObject({ ok: false });
    expect(du()).toBe(11_100);
  });

  it("une ligne virée malgré la suspension n'est jamais reprise", async () => {
    await premiereFacturee();
    viree();
    expect(await ramener()).toMatchObject({ ok: false, code: "rien_a_ramener" });
    expect(h2.retenues).toHaveLength(0);
  });

  it("marche du niveau portée par une somme restante : la ligne neuve prend celle qui se libère", async () => {
    commander(2);
    await constater();
    await valider();
    const b = commander(5);
    await constater();
    await valider();
    commissions()[1]!["autofactureNumero"] = "AF-2";
    // La première somme porte déjà la marche 2, comme après une baisse antérieure.
    h.e.versements!.find((v) => v["commissionId"] === commissions()[0]!["id"])!["palierRang"] = 2;
    rembourser(b);
    commander(2);
    await constater();
    expect(await ramener()).toEqual({ ok: true });
    expect(vivantes().map((x) => x["montantCents"])).toEqual([11_100, 22_200]);
    expect(
      h.e.versements!.filter((v) => v["statut"] === "validee").map((v) => v["palierRang"]),
    ).toEqual([2, 3]);
    expect(prime()).toMatchObject({ montantHtCents: 33_300 });
  });

  it("refusé : autre rôle, niveaux éteints, compte remonté, aucun niveau, motif vide", async () => {
    await premiereFacturee();
    h2.role = "admin";
    expect(await ramener()).toMatchObject({ ok: false, code: "role" });
    h2.role = "super_admin";
    expect(await ramenerAuNiveau(PRIME, " ")).toMatchObject({ ok: false, code: "motif" });
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    expect(await ramener()).toMatchObject({ ok: false, code: "eteint" });
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
    commander(2);
    expect(await ramener()).toMatchObject({ ok: false, code: "compte_remonte" });
    for (const f of h.e.factures.filter((x) => !x["avoirDeId"])) {
      if (!h.e.factures.some((a) => a["avoirDeId"] === f["id"])) rembourser(f["id"] as string);
    }
    expect(await ramener()).toMatchObject({ ok: false, code: "sous_seuil" });
    expect(h2.retenues).toHaveLength(0);
    expect(commissions()).toHaveLength(1);
  });

  it("échec après l'avoir, puis compte remonté plus haut : la somme validée revient, le reste se valide", async () => {
    await premiereFacturee();
    const prisma = (await import("@/lib/prisma")).prisma;
    const espion = vi
      .spyOn(prisma.commissionApporteur, "create")
      .mockRejectedValueOnce(new Error("base indisponible"));
    expect(await ramener()).toMatchObject({ ok: false, code: "technique" });
    espion.mockRestore();
    commander(5);
    await constater();
    expect(await ramener()).toEqual({ ok: true });
    expect(du()).toBe(33_300);
    expect(h2.retenues).toHaveLength(1);
    await constater();
    expect(du()).toBe(33_300);
    expect(await valider()).toEqual({ ok: true });
    expect(du()).toBe(77_700);
  });

  it("reprise confirmée, puis compte remonté : plus rien à ramener", async () => {
    commander(2);
    await constater();
    await valider();
    viree();
    commander(5);
    await constater();
    await valider();
    commissions()[1]!["autofactureNumero"] = "AF-2";
    const [a, b] = h.e.factures.map((f) => f["id"] as string);
    rembourser(b!);
    await constater();
    expect(commissions()[1]!["litigeMotif"]).toContain("[niveau à vérifier]");
    rembourser(a!);
    await constater();
    expect(await confirmerReprisePrime(PRIME, "confirmée")).toEqual({ ok: true });
    commander(7);
    await constater();
    expect(await ramener()).toMatchObject({ ok: false, code: "rien_a_ramener" });
    expect(du()).toBe(11_100);
  });

  it("suspendue à la main avant la baisse : levée, elle ne repart pas avec l'ancien montant", async () => {
    commander(2);
    const b = commander(2);
    await constater();
    await valider();
    const ligne = commissions()[0]!;
    Object.assign(ligne, {
      autofactureNumero: "AF-1",
      litigeDepuis: APRES,
      litigeMotif: "à vérifier",
    });
    rembourser(b);
    await constater();
    expect(ligne["litigeMotif"]).toBe("à vérifier");
    expect(await leverSuspension(ligne["id"] as string, "admin-1", APRES)).toMatchObject({
      ok: false,
      message: expect.stringContaining("reposée"),
    });
    expect(ligne["litigeMotif"]).toContain("[niveau à vérifier]");
    expect(await ramener()).toEqual({ ok: true });
    expect(du()).toBe(11_100);
  });

  it("suspendue à la main, puis prime « à reprendre » : ni la première somme ni le complément ne se lèvent", async () => {
    commander(2);
    await constater();
    await valider();
    commander(5);
    await constater();
    await valider();
    for (const [i, c] of commissions().entries())
      Object.assign(c, {
        autofactureNumero: `AF-${i}`,
        litigeDepuis: APRES,
        litigeMotif: "à vérifier",
      });
    for (const f of h.e.factures.map((x) => x["id"] as string)) rembourser(f);
    await constater();
    expect(prime()["statut"]).toBe("a_reprendre");
    for (const c of commissions()) {
      expect(await leverSuspension(c["id"] as string, "admin-1", APRES)).toMatchObject({
        ok: false,
        message: expect.stringContaining("reprise de la prime"),
      });
      expect(c["litigeDepuis"]).toEqual(APRES);
    }
  });

  it("la suspension « niveau » ne se lève pas à la main", async () => {
    await premiereFacturee();
    const r = await leverSuspension(commissions()[0]!["id"] as string, "admin-1");
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("ramenée au niveau") });
    expect(commissions()[0]!["litigeDepuis"]).not.toBeNull();
  });

  it("« rétablie » survit au refus d'un contrôle", async () => {
    Object.assign(h.e.challenges[0]!, {
      reglement: "La prime attend 30 jours après la remise du rapport de chaque Journée.",
    });
    figer();
    commander(2);
    await constater();
    await refuserPrime(PRIME, "à revoir");
    await retablirPrime(PRIME, "vérifié", null, true);
    for (const d of h.e.devis) d["clientId"] = "client-1";
    expect(await valider()).toMatchObject({ ok: false, code: "rapport_non_date" });
    expect(prime()["motif"]).toContain("[contrôle]");
    expect(prime()["motif"]).toContain("(rétablie)");
  });
});
