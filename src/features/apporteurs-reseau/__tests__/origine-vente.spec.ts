// Lot 5-C1 : origine des ventes (CH-OR1, CH-OR2 ; scénarios R23 à R28). Montants INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, CH, challenge, commande, Etat, neuf } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({ e: null as unknown as Etat, role: "super_admin" }));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  return { prisma: f.creerPrisma(h.e) };
});
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: h.role } }) }));
vi.mock("../paiement-integral", () => ({
  lirePaiementsIntegrauxParFacture: async (ids: string[]) =>
    new Map(ids.map((i) => [i, h.e.paiements.get(i) ?? null])),
}));
vi.mock("../alerte-interne", () => ({ alerteInterne: async () => true }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { prisma } from "@/lib/prisma";

import {
  corrigerOrigineVenteAction,
  listerJourneesEcarteesAction,
  poserOrigineVenteAction,
  reprendreOriginesAction,
} from "../actions-origine-console";
import { constaterChallenges, recompterPrime } from "../challenge-constat";
import { preuveEcarteeSousVerrou } from "../origine-vente";
import { lireOriginesVentes, viderOriginesVentes } from "../origine-vente-rgpd";

const PENDANT = new Date("2026-12-15T08:00:00Z");
const APRES = new Date("2027-01-01T08:00:00Z");
const AXION = "trouvee_par_axion";
const APPORTEUR = "trouvee_par_apporteur";

const origines = () => h.e.origines ?? [];
const histo = () => h.e.historique ?? [];
const CLAUSE = "Une Journée trouvée par Axion-IA.com ne compte pas pour la prime.";
const declarees = () => {
  for (const c of h.e.commissions) c["presentationId"] ??= "pr-1";
};
const nonDeclarees = () => {
  for (const c of h.e.commissions) c["presentationId"] = null;
};
const chal = () => h.e.challenges[0] as never;

beforeEach(() => {
  Object.assign(h.e, neuf(), { traces: [], paliers: [], origines: [], historique: [] });
  h.e.challenges = [challenge({ reglement: CLAUSE })];
  h.role = "super_admin";
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  vi.useFakeTimers();
  vi.setSystemTime(PENDANT);
});
afterEach(() => {
  vi.useRealTimers();
  delete process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED;
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

describe("poser et corriger", () => {
  it("R26 : super administrateur seul, motif obligatoire, historique sans texte libre", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 3 });
    h.role = "admin";
    expect(await poserOrigineVenteAction({ factureId: f, origine: AXION })).toMatchObject({
      code: "role",
    });
    h.role = "super_admin";
    expect(await poserOrigineVenteAction({ factureId: f, origine: APPORTEUR })).toEqual({
      ok: true,
    });
    const e = { factureId: f, origine: AXION, motif: " " };
    expect(await corrigerOrigineVenteAction(e)).toMatchObject({ code: "motif" });
    expect(await corrigerOrigineVenteAction({ ...e, motif: "Vendue par Madame Fictive" })).toEqual({
      ok: true,
    });
    expect(origines()).toHaveLength(1);
    expect(origines()[0]).toMatchObject({ origine: AXION, motif: "Vendue par Madame Fictive" });
    expect(histo()).toHaveLength(2);
    expect(histo()[1]).toMatchObject({
      objetType: "vente_origine",
      objetId: f,
      avant: { origine: APPORTEUR },
      apres: { origine: AXION },
      auteur: "adm-1",
      motif: "correction",
    });
    expect(JSON.stringify(histo())).not.toContain("Fictive");
    expect(await corrigerOrigineVenteAction({ ...e, motif: "encore" })).toMatchObject({
      code: "inchangee",
    });
  });

  it("R28 : valeur inconnue refusée ; facture sans commission refusée", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 3 });
    expect(await poserOrigineVenteAction({ factureId: f, origine: "autre" })).toMatchObject({
      code: "origine_inconnue",
    });
    h.e.commissions = [];
    expect(await poserOrigineVenteAction({ factureId: f, origine: AXION })).toMatchObject({
      code: "sans_commission",
    });
    expect(origines()).toEqual([]);
  });

  it("R26 : une vente qui fonde une prime validée ne se retire plus, mais se rend toujours", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    await poserOrigineVenteAction({ factureId: f, origine: APPORTEUR });
    await constaterChallenges(APRES);
    h.e.primes[0]!["statut"] = "validee";
    vi.setSystemTime(APRES);
    const e = { factureId: f, motif: "erreur" };
    expect(await corrigerOrigineVenteAction({ ...e, origine: AXION })).toMatchObject({
      code: "periode_constatee",
    });
    h.e.origines = [{ factureId: f, origine: AXION }];
    expect(await corrigerOrigineVenteAction({ ...e, origine: APPORTEUR })).toEqual({ ok: true });
  });

  it("payée après la fin : retirée avant la validation ; posée à tort : rendue, la prime naît", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10, payeLe: "2027-01-10T10:00:00Z" });
    const g = commande(h.e, { apporteurId: A2, journees: 10 });
    h.e.origines = [{ factureId: g, origine: AXION }];
    vi.setSystemTime(new Date("2027-01-11T08:00:00Z"));
    // La prime existe déjà, « à valider » : elle ne fige rien.
    await constaterChallenges(new Date("2027-01-11T07:00:00Z"));
    expect(h.e.primes).toMatchObject([{ apporteurId: A1, statut: "a_valider" }]);
    expect(await poserOrigineVenteAction({ factureId: f, origine: AXION })).toEqual({ ok: true });
    const e = { factureId: g, origine: APPORTEUR, motif: "erreur de saisie" };
    expect(await corrigerOrigineVenteAction(e)).toEqual({ ok: true });
    await constaterChallenges(new Date("2027-01-12T08:00:00Z"));
    expect(h.e.primes.map((p) => [p["apporteurId"], p["statut"]])).toEqual([
      [A1, "refusee"],
      [A2, "a_valider"],
    ]);
  });

  it("éteint : tout est refusé", async () => {
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    const f = commande(h.e, { apporteurId: A1, journees: 3 });
    expect(await poserOrigineVenteAction({ factureId: f, origine: AXION })).toMatchObject({
      code: "eteint",
    });
    expect(await reprendreOriginesAction()).toMatchObject({ code: "eteint" });
  });
});

describe("constat", () => {
  it("R23, R24 : une vente trouvée par Axion ne compte pas, la commission ne bouge pas", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    commande(h.e, { apporteurId: A2, journees: 10 });
    const commissions = structuredClone(h.e.commissions);
    await poserOrigineVenteAction({ factureId: f, origine: AXION });
    await constaterChallenges(APRES);
    expect(h.e.primes.map((p) => p["apporteurId"])).toEqual([A2]);
    expect(h.e.commissions).toEqual(commissions);
    expect((await recompterPrime(chal(), A1)).nbJournees).toBe(0);
  });

  it("règlement muet sur l'origine (déjà publié) : rien n'est durci", async () => {
    h.e.challenges = [challenge()];
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    h.e.origines = [{ factureId: f, origine: AXION }];
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(1);
    expect((await recompterPrime(chal(), A1)).nbJournees).toBe(10);
  });

  it("toute facture de la même commande écarte la commande", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    const devisId = h.e.factures.find((x) => x["id"] === f)!["devisId"];
    h.e.factures.push({ id: "solde", devisId, statut: "brouillon", avoirDeId: null });
    h.e.origines = [{ factureId: "solde", origine: AXION }];
    expect((await recompterPrime(chal(), A1)).nbJournees).toBe(0);
  });

  it("réglage éteint : résultat inchangé, l'origine n'est pas lue", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    h.e.origines = [{ factureId: f, origine: AXION }];
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(1);
  });

  it("journées écartées, chacune avec sa raison, dont même SIREN", async () => {
    h.e.challenges = [
      challenge({
        reglement: `Une Journée commandée par vous ou par votre entreprise ne compte pas. ${CLAUSE}`,
      }),
    ];
    const f = commande(h.e, { apporteurId: A1, journees: 2 });
    commande(h.e, { apporteurId: A2, journees: 2 });
    commande(h.e, { apporteurId: A1, journees: 2, payeLe: null });
    commande(h.e, { apporteurId: A1, journees: 2, journeeIa: false });
    h.e.origines = [{ factureId: f, origine: AXION }];
    for (const d of h.e.devis) d["clientId"] = "cl-1";
    h.e.clients = [{ id: "cl-1", siren: "123456789", siret: null }];
    h.e.apporteurs = [{ id: A1, siren: "999999999" }];
    const r = await listerJourneesEcarteesAction(CH);
    expect(r.ok && r.ecartees.map((x) => x.motif).sort()).toEqual([
      "case_non_cochee",
      "hors_delai_ou_impayee",
      "meme_siren",
      "origine_axion",
    ]);
  });
});

describe("reprise", () => {
  it("R28 : relancée deux fois sans doublon ; dans le doute, rien n'est écrit", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 2 });
    const g = commande(h.e, { apporteurId: A1, journees: 2 });
    const oubliee = commande(h.e, { apporteurId: A2, journees: 2, journeeIa: false });
    const audit = commande(h.e, { apporteurId: A2, journees: 2, journeeIa: false });
    const devisAudit = h.e.factures.find((x) => x["id"] === audit)!["devisId"];
    h.e.devis.find((d) => d["id"] === devisAudit)!["lignes"] = [
      { designation: "Audit", quantite: 1 },
    ];
    declarees();
    h.e.commissions.find((c) => c["factureId"] === audit)!["activite"] = "audit";
    h.e.commissions.find((c) => c["factureId"] === g)!["presentationId"] = null;
    const r = await reprendreOriginesAction();
    expect(r).toMatchObject({ ok: true, bilan: { posees: 2, aVerifier: [g, oubliee] } });
    expect(origines().map((o) => [o["factureId"], o["origine"]])).toEqual([
      [f, APPORTEUR],
      [audit, AXION],
    ]);
    expect(await reprendreOriginesAction()).toMatchObject({ bilan: { posees: 0, dejaPosees: 2 } });
    expect(histo()).toHaveLength(2);
  });

  it("une décision prise sur une autre facture de la commande est respectée", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 2 });
    declarees();
    const devisId = h.e.factures.find((x) => x["id"] === f)!["devisId"];
    h.e.factures.push({ id: "ancienne", devisId, statut: "annulee", avoirDeId: null });
    h.e.origines = [{ factureId: "ancienne", origine: AXION }];
    expect(await reprendreOriginesAction()).toMatchObject({ bilan: { posees: 0, dejaPosees: 1 } });
  });
});

describe("reprise : la liste « à vérifier » reste complète", () => {
  const seule = async () =>
    ((await reprendreOriginesAction()) as { bilan: { aVerifier: string[] } }).bilan.aVerifier;

  it("relancée : une vente incertaine y reste, jusqu'à ce qu'une personne pose son origine", async () => {
    const g = commande(h.e, { apporteurId: A1, journees: 2 });
    nonDeclarees();
    expect(await seule()).toEqual([g]);
    expect(await seule()).toEqual([g]);
    await poserOrigineVenteAction({ factureId: g, origine: AXION });
    expect(await seule()).toEqual([]);
  });

  it("écartée par un passage, puis reconnue comme Journée : signalée, et une personne peut confirmer", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 2, journeeIa: false });
    const devisId = h.e.factures.find((x) => x["id"] === f)!["devisId"];
    const devis = h.e.devis.find((d) => d["id"] === devisId)!;
    const lignes = devis["lignes"];
    devis["lignes"] = [{ designation: "Prestation", quantite: 1 }];
    h.e.commissions[0]!["activite"] = "audit";
    expect(await seule()).toEqual([]);
    expect(origines()[0]).toMatchObject({ origine: AXION });
    Object.assign(devis, { lignes, journeeIa: true });
    declarees();
    expect(await seule()).toEqual([f]);
    const e = { factureId: f, origine: AXION, motif: "vérifié" };
    expect(await corrigerOrigineVenteAction(e)).toEqual({ ok: true });
    expect(await corrigerOrigineVenteAction(e)).toMatchObject({ code: "inchangee" });
    expect(await seule()).toEqual([]);
  });

  it("lignes illisibles ou quantité non entière : dans le doute, rien n'est écrit", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 2, journeeIa: false });
    const devisId = h.e.factures.find((x) => x["id"] === f)!["devisId"];
    const devis = h.e.devis.find((d) => d["id"] === devisId)!;
    devis["lignes"] = [{ designation: "Journée IA", quantite: 1.5 }];
    expect(await seule()).toEqual([f]);
    devis["lignes"] = null;
    expect(await seule()).toEqual([f]);
    expect(origines()).toEqual([]);
  });

  it("commande à deux factures : une seule décision, une seule entrée", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 2 });
    const g = commande(h.e, { apporteurId: A1, journees: 2 });
    const facture = (id: string) => h.e.factures.find((x) => x["id"] === id)!;
    facture(g)["devisId"] = facture(f)["devisId"];
    nonDeclarees();
    expect(await seule()).toEqual([f]);
    h.e.commissions.find((c) => c["factureId"] === g)!["presentationId"] = "pr-1";
    expect(await reprendreOriginesAction()).toMatchObject({ bilan: { posees: 2, aVerifier: [] } });
    expect(origines().map((o) => o["origine"])).toEqual([APPORTEUR, APPORTEUR]);
  });
});

it("une formation déclarée par l'apporteur n'est jamais écrite « Axion » d'office", async () => {
  const f = commande(h.e, { apporteurId: A1, journees: 1, journeeIa: false });
  h.e.devis[0]!["lignes"] = [{ designation: "Formation équipe", quantite: 1 }];
  declarees();
  expect(await reprendreOriginesAction()).toMatchObject({ bilan: { posees: 0, aVerifier: [f] } });
  expect(origines()).toEqual([]);
});

it("confirmation sur un écran périmé : la décision d'une autre personne n'est pas écrasée", async () => {
  const f = commande(h.e, { apporteurId: A1, journees: 1 });
  declarees();
  await reprendreOriginesAction();
  const e = { factureId: f, motif: "vérifié", attendue: APPORTEUR };
  expect(await corrigerOrigineVenteAction({ ...e, origine: AXION })).toEqual({ ok: true });
  expect(await corrigerOrigineVenteAction({ ...e, origine: APPORTEUR })).toMatchObject({
    code: "modifiee",
  });
  expect(origines()[0]).toMatchObject({ origine: AXION });
});

it("activité pas encore classée, vente déclarée : jamais « Axion » d'office", async () => {
  const f = commande(h.e, { apporteurId: A1, journees: 1, journeeIa: false });
  h.e.devis[0]!["lignes"] = [{ designation: "Prestation", quantite: 1 }];
  declarees();
  h.e.commissions[0]!["activite"] = "inconnue";
  expect(await reprendreOriginesAction()).toMatchObject({ bilan: { posees: 0, aVerifier: [f] } });
  expect(origines()).toEqual([]);
});

it("retrait sur un écran périmé : la confirmation d'une autre personne n'est pas écrasée", async () => {
  const f = commande(h.e, { apporteurId: A1, journees: 1 });
  declarees();
  await reprendreOriginesAction();
  const e = { factureId: f, motif: "vérifié", attendue: APPORTEUR, ecrituresVues: 1 };
  expect(await corrigerOrigineVenteAction({ ...e, origine: APPORTEUR })).toEqual({ ok: true });
  expect(await corrigerOrigineVenteAction({ ...e, origine: AXION })).toMatchObject({
    code: "modifiee",
  });
  expect(origines()[0]).toMatchObject({ origine: APPORTEUR });
  expect(await corrigerOrigineVenteAction({ ...e, origine: AXION, ecrituresVues: 2 })).toEqual({
    ok: true,
  });
});

describe("deux gestes à la fois", () => {
  it("deux corrections identiques : une seule passe, une seule écriture d'historique", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 2 });
    await poserOrigineVenteAction({ factureId: f, origine: APPORTEUR });
    const e = { factureId: f, origine: AXION, motif: "erreur de saisie" };
    const r = await Promise.all([corrigerOrigineVenteAction(e), corrigerOrigineVenteAction(e)]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.find((x) => !x.ok)).toMatchObject({ code: "inchangee" });
    expect(histo().filter((x) => x["motif"] === "correction")).toHaveLength(1);
  });

  it("deux poses contraires : la première seule", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 2 });
    const r = await Promise.all([
      poserOrigineVenteAction({ factureId: f, origine: APPORTEUR }),
      poserOrigineVenteAction({ factureId: f, origine: AXION }),
    ]);
    expect(r).toEqual([{ ok: true }, expect.objectContaining({ code: "deja_posee" })]);
    expect(origines()).toHaveLength(1);
  });

  it("retirer une vente attend le verrou de chaque prime de l'apporteur", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    h.e.primes = [{ id: "p1", apporteurId: A1, statut: "a_valider", preuves: [] }];
    const verrous = vi.spyOn(prisma, "$executeRaw");
    await poserOrigineVenteAction({ factureId: f, origine: AXION });
    expect(verrous.mock.calls.map((c) => c[1])).toContain("prime-challenge:p1");
    verrous.mockRestore();
  });

  it("vente retirée pendant une validation : la validation le voit, sous le verrou de la prime", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    const preuves = [{ factureId: f }];
    const voir = (reglement: string) =>
      prisma.$transaction((tx) => preuveEcarteeSousVerrou(tx, "p1", reglement, preuves));
    expect(await voir(CLAUSE)).toBe(false);
    await poserOrigineVenteAction({ factureId: f, origine: AXION });
    expect(await voir(CLAUSE)).toBe(true);
    expect(await voir("Règlement muet.")).toBe(false);
  });
});

describe("export et effacement", () => {
  it("chaque apporteur ne reçoit que ses ventes, sans l'administrateur auteur", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 2 });
    const g = commande(h.e, { apporteurId: A2, journees: 2 });
    await poserOrigineVenteAction({ factureId: f, origine: APPORTEUR });
    await poserOrigineVenteAction({ factureId: g, origine: AXION });
    const a1 = await lireOriginesVentes(A1);
    expect(a1.map((x) => x.origine)).toEqual([APPORTEUR]);
    expect(a1[0]!.historique).toHaveLength(1);
    expect(JSON.stringify(a1)).not.toContain("adm-1");
  });

  it("commande partagée : le texte libre n'est rendu à aucun des deux apporteurs", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 2 });
    const seule = commande(h.e, { apporteurId: A1, journees: 2 });
    h.e.commissions.push({ ...h.e.commissions[0], id: "c-partagee", apporteurId: A2 });
    h.e.origines = [f, seule].map((factureId) => ({
      factureId,
      origine: AXION,
      preuve: "texte libre",
      motif: "texte libre",
    }));
    const vide = { origine: AXION, preuve: null, motif: null };
    expect(await lireOriginesVentes(A1)).toMatchObject([vide, { preuve: "texte libre" }]);
    expect(await lireOriginesVentes(A2)).toMatchObject([vide]);
  });

  it("à l'effacement de l'apporteur, preuve et motif sont vidés, la ligne reste", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 2 });
    const g = commande(h.e, { apporteurId: A2, journees: 2 });
    h.e.origines = [f, g].map((factureId) => ({
      factureId,
      origine: AXION,
      preuve: "texte libre",
      motif: "texte libre",
    }));
    await viderOriginesVentes(A1);
    expect(origines()[0]).toMatchObject({ origine: AXION, preuve: null, motif: null });
    expect(origines()[1]).toMatchObject({ preuve: "texte libre" });
  });
});
