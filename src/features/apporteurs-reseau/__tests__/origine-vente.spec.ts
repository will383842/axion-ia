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

import {
  corrigerOrigineVenteAction,
  listerJourneesEcarteesAction,
  poserOrigineVenteAction,
  reprendreOriginesAction,
} from "../actions-origine-console";
import { constaterChallenges, recompterPrime } from "../challenge-constat";
import { lireOriginesVentes, viderOriginesVentes } from "../origine-vente-rgpd";

const PENDANT = new Date("2026-12-15T08:00:00Z");
const APRES = new Date("2027-01-01T08:00:00Z");
const AXION = "trouvee_par_axion";
const APPORTEUR = "trouvee_par_apporteur";

const origines = () => h.e.origines ?? [];
const histo = () => h.e.historique ?? [];
const declarees = () => {
  for (const c of h.e.commissions) c["presentationId"] ??= "pr-1";
};
const chal = () => h.e.challenges[0] as never;

beforeEach(() => {
  Object.assign(h.e, neuf(), { traces: [], paliers: [], origines: [], historique: [] });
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

  it("R26 : période constatée, l'origine ne change plus", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 3 });
    await poserOrigineVenteAction({ factureId: f, origine: APPORTEUR });
    vi.setSystemTime(APRES);
    expect(
      await corrigerOrigineVenteAction({ factureId: f, origine: AXION, motif: "erreur" }),
    ).toMatchObject({ code: "periode_constatee" });
    expect(origines()[0]).toMatchObject({ origine: APPORTEUR });
    const g = commande(h.e, { apporteurId: A2, journees: 3 });
    expect(await poserOrigineVenteAction({ factureId: g, origine: AXION })).toMatchObject({
      code: "periode_constatee",
    });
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
        reglement: "Une Journée commandée par vous ou par votre entreprise ne compte pas.",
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
  it("R28 : relancée deux fois sans doublon ; déclarée = apporteur, le reste = Axion", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 2 });
    const g = commande(h.e, { apporteurId: A1, journees: 2 });
    const audit = commande(h.e, { apporteurId: A2, journees: 2, journeeIa: false });
    declarees();
    h.e.commissions.find((c) => c["factureId"] === g)!["presentationId"] = null;
    const r = await reprendreOriginesAction();
    expect(r).toMatchObject({ ok: true, bilan: { posees: 3, aVerifier: [g] } });
    const de = (id: string) => origines().find((o) => o["factureId"] === id)!["origine"];
    expect([de(f), de(g), de(audit)]).toEqual([APPORTEUR, AXION, AXION]);
    expect(await reprendreOriginesAction()).toMatchObject({
      bilan: { posees: 0, dejaPosees: 3 },
    });
    expect(origines()).toHaveLength(3);
    expect(histo()).toHaveLength(3);
  });

  it("période constatée : une Journée incertaine reste sans ligne, à vérifier", async () => {
    const g = commande(h.e, { apporteurId: A1, journees: 2 });
    h.e.commissions[0]!["presentationId"] = null;
    vi.setSystemTime(APRES);
    expect(await reprendreOriginesAction()).toMatchObject({
      bilan: { posees: 0, aVerifier: [g] },
    });
    expect(origines()).toEqual([]);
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
