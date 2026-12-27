// Lot 5-C2 : produits qui comptent, challenge par challenge (CH-OR3 ; scénarios R23 et R25). Montants INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { A1, challenge, commande, Etat, neuf } from "./challenge-constat-faux";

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
  alerteInterne: async (a: { code: string }) => {
    h.e.alertes.push(a.code);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { constaterChallenges, lireJournees, recompterPrime } from "../challenge-constat";
import { controlerRapports } from "../challenge-controle-comptage";
import { preuveEcarteeSousVerrou } from "../origine-vente";
import { produitsQuiComptent } from "../challenge-regles";

const APRES = new Date("2027-01-01T08:00:00Z");
const APPORTEUR = "trouvee_par_apporteur";
const AXION = "trouvee_par_axion";

/** Une formation : devis sans case « Journée IA » et sans ligne de Journée. */
function formation(o: { origine?: string; activite?: string } = {}): string {
  const f = commande(h.e, { apporteurId: A1, journees: 1, journeeIa: false });
  const devis = h.e.devis.at(-1)!;
  devis["lignes"] = [{ offreCode: "formation-x", designation: "Formation", quantite: 1 }];
  if (o.activite) h.e.commissions.at(-1)!["activite"] = o.activite;
  if (o.origine) h.e.origines!.push({ factureId: f, origine: o.origine });
  return f;
}

const regler = (produitsEligibles: unknown, seuil = 1, o: Record<string, unknown> = {}) => {
  h.e.challenges = [challenge({ seuil, produitsEligibles, ...o })];
};
const EXCLUT_AXION = "Les Journées trouvées par Axion-IA.com ne comptent pas.";
const primes = () => h.e.primes;

beforeEach(() => {
  Object.assign(h.e, neuf(), { traces: [], paliers: [], origines: [], historique: [] });
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
});
afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

describe("produitsQuiComptent", () => {
  it("sans liste : le produit du challenge seul ; liste : les seuls produits connus", () => {
    expect(produitsQuiComptent({ produit: "journee-ia" })).toEqual(["journee-ia"]);
    expect(produitsQuiComptent({ produit: "journee-ia", produitsEligibles: null })).toEqual([
      "journee-ia",
    ]);
    expect(
      produitsQuiComptent({
        produit: "journee-ia",
        produitsEligibles: ["journee-ia", "formation", "audit"],
      }),
    ).toEqual(["journee-ia", "formation"]);
  });

  it("liste illisible ou sans aucun produit connu : null, jamais une supposition", () => {
    for (const v of ["formation", {}, [], ["audit"], [1]])
      expect(produitsQuiComptent({ produit: "journee-ia", produitsEligibles: v })).toBeNull();
  });
});

describe("le constat", () => {
  it("R23 : Journée apportée compte ; trouvée par Axion-IA.com non", async () => {
    regler(null, 2, { reglement: EXCLUT_AXION });
    commande(h.e, { apporteurId: A1, journees: 1 });
    const axion = commande(h.e, { apporteurId: A1, journees: 1 });
    h.e.origines!.push({ factureId: axion, origine: AXION });
    expect(await constaterChallenges(APRES)).toBe(0);
    h.e.origines = [];
    expect(await constaterChallenges(APRES)).toBe(1);
  });

  it("R25 : formation non cochée : ne compte pas, même apportée", async () => {
    regler(null);
    formation({ origine: APPORTEUR });
    expect(await constaterChallenges(APRES)).toBe(0);
  });

  it("R25 : formation cochée et apportée : compte pour une unité, à côté des Journées", async () => {
    regler(["journee-ia", "formation"], 3);
    commande(h.e, { apporteurId: A1, journees: 2 });
    formation({ origine: APPORTEUR });
    expect(await constaterChallenges(APRES)).toBe(1);
    expect(primes()[0]).toMatchObject({ nbJournees: 3 });
    expect(primes()[0]!["preuves"]).toContainEqual(
      expect.objectContaining({ produit: "formation", journees: 1 }),
    );
  });

  it("R25 : formation cochée sans origine écrite ou trouvée par Axion-IA.com : ne compte pas", async () => {
    regler(["journee-ia", "formation"]);
    formation();
    formation({ origine: AXION });
    expect(await constaterChallenges(APRES)).toBe(0);
  });

  it("une conférence ou un audit ne sont pas des formations", async () => {
    regler(["journee-ia", "formation"]);
    formation({ origine: APPORTEUR, activite: "conference" });
    formation({ origine: APPORTEUR, activite: "audit" });
    expect(await constaterChallenges(APRES)).toBe(0);
  });

  it("un autre challenge sans la case ne compte pas la formation", async () => {
    h.e.challenges = [
      challenge({ seuil: 1, produitsEligibles: ["journee-ia", "formation"] }),
      challenge({ id: "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a11", seuil: 1 }),
    ];
    formation({ origine: APPORTEUR });
    expect(await constaterChallenges(APRES)).toBe(1);
    expect(primes()[0]!["challengeId"]).toBe(h.e.challenges[0]!["id"]);
  });

  it("liste illisible : ni prime créée ni prime touchée, l'équipe est prévenue", async () => {
    regler(["inconnu"]);
    commande(h.e, { apporteurId: A1, journees: 3 });
    expect(await constaterChallenges(APRES)).toBe(0);
    expect(h.e.alertes).toContain("challenge_produits_illisibles");
  });

  it("réglage éteint : la liste n'est pas lue, rien ne change", async () => {
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    regler(["formation"], 2);
    commande(h.e, { apporteurId: A1, journees: 2 });
    formation({ origine: APPORTEUR });
    expect(await constaterChallenges(APRES)).toBe(1);
    expect(primes()[0]).toMatchObject({ nbJournees: 2 });
  });
});

describe("ce qui n'est pas lisible n'est pas une formation", () => {
  it.each([
    ["Journée en quantité non entière", [{ offreCode: "journee-ia", quantite: 0.5 }]],
    ["lignes illisibles", {}],
  ])("%s, case non cochée : ne compte pas", async (_, lignes) => {
    regler(["journee-ia", "formation"]);
    formation({ origine: APPORTEUR });
    h.e.devis.at(-1)!["lignes"] = lignes;
    expect(await constaterChallenges(APRES)).toBe(0);
  });
});

describe("le recompte et la lecture", () => {
  it("recompte avec la liste : même compte que le constat ; sans la liste : Journées seules", async () => {
    regler(["journee-ia", "formation"]);
    commande(h.e, { apporteurId: A1, journees: 1 });
    formation({ origine: APPORTEUR });
    const c = h.e.challenges[0] as never as Parameters<typeof recompterPrime>[0];
    expect((await recompterPrime(c, A1)).nbJournees).toBe(2);
    expect((await recompterPrime({ ...c, produitsEligibles: undefined }, A1)).nbJournees).toBe(1);
  });

  it("lireJournees ne rend aucune formation sans qu'on la demande", async () => {
    formation({ origine: APPORTEUR });
    expect((await lireJournees(false)).lues).toEqual([]);
    expect((await lireJournees(false, true)).lues).toMatchObject([
      { produit: "formation", journees: 1 },
    ]);
  });
});

/** Le solde, facturé après la pose : sa commission n'a aucune ligne d'origine. */
function solde(acompte: string): string {
  const f = h.e.factures.find((x) => x["id"] === acompte)!;
  const id = `${acompte}-solde`;
  h.e.factures.push({ ...f, id, numero: "FA-SOLDE" });
  h.e.paiements.set(id, h.e.paiements.get(acompte)!);
  const c = h.e.commissions.find((x) => x["factureId"] === acompte)!;
  h.e.commissions.push({ ...c, id: `c${id}`, factureId: id });
  return id;
}

describe("une formation en plusieurs factures", () => {
  it.each(["acompte", "solde"])(
    "origine posée sur l'acompte, %s lu d'abord : compte",
    async (o) => {
      regler(["journee-ia", "formation"], 2);
      commande(h.e, { apporteurId: A1, journees: 1 });
      solde(formation({ origine: APPORTEUR }));
      if (o === "solde") h.e.commissions.reverse();
      expect(await constaterChallenges(APRES)).toBe(1);
      expect(primes()[0]).toMatchObject({ nbJournees: 2 });
    },
  );
});

describe("la relecture sous verrou d'une formation", () => {
  const relire = (factureId: string, factureCleId = factureId) =>
    preuveEcarteeSousVerrou(
      { $executeRaw: async () => 1 } as never,
      "p1",
      "Règlement muet sur l'origine.",
      [{ factureId, factureCleId, produit: "formation" }],
    );

  it("retirée à Axion-IA.com entre le recompte et l'écriture : écartée", async () => {
    const f = formation({ origine: AXION });
    expect(await relire(f)).toBe(true);
  });

  it("origine apportée posée sur une autre facture de la commande : gardée", async () => {
    const f = formation({ origine: APPORTEUR });
    expect(await relire(f, solde(f))).toBe(false);
  });

  it("origine disparue : écartée", async () => {
    const f = formation();
    expect(await relire(f)).toBe(true);
  });
});

describe("le rapport", () => {
  it("une formation reste « rapport non daté » : elle est interdite à la publication", async () => {
    // TRANCHÉ : aucun passage pour elle tant qu'un règlement n'écrit pas son attente, son prix et son poids.
    const f = formation({ origine: APPORTEUR });
    h.e.devis.at(-1)!["clientId"] = "C1";
    const [code] = await controlerRapports({
      reglement: "La prime attend 30 jours après la remise du rapport de chaque Journée comptée.",
      aujourdhui: "2027-06-01",
      preuves: [
        {
          factureId: f,
          numero: "FA",
          jourFacture: "2026-12-10",
          journees: 1,
          payeeIntegralementLe: "2026-12-20",
          produit: "formation",
        },
      ],
    });
    expect(code).toBe("rapport_non_date");
  });

  it("un dossier de Journée du même client prouve la Journée, jamais la formation", async () => {
    const j = commande(h.e, { apporteurId: A1, journees: 1 });
    h.e.devis.at(-1)!["clientId"] = "C1";
    const f = formation({ origine: APPORTEUR });
    h.e.devis.at(-1)!["clientId"] = "C1";
    h.e.garanties = [
      {
        clientId: "C1",
        devisId: null,
        factureId: null,
        auditMissionId: null,
        dateJournee: new Date("2026-12-12"),
        rapportRemisLe: new Date("2026-12-20"),
        demandeRecueLe: null,
        decision: null,
        archiveLe: null,
      },
    ];
    const preuve = {
      numero: "FA",
      jourFacture: "2026-12-10",
      journees: 1,
      payeeIntegralementLe: "2026-12-20",
    };
    const codes = await controlerRapports({
      reglement: "La prime attend 30 jours après la remise du rapport de chaque Journée comptée.",
      aujourdhui: "2027-06-01",
      preuves: [
        { ...preuve, factureId: j },
        { ...preuve, factureId: f, produit: "formation" },
      ],
    });
    expect(codes).toEqual([null, "rapport_non_date"]);
  });
});
