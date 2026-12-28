// Gagnants et récompenses (lot 5-G2) : éteint = introuvable ; ni rédacteur ni lecteur, export
// compris ; adresse et gestes au super administrateur seul ; un message par refus. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import type { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin",
  nature: true,
  lectures: [] as string[],
  journal: vi.fn(async () => ({})),
  commander: vi.fn(async (): Promise<unknown> => ({ ok: true, id: "l" })),
  lots: [] as Record<string, unknown>[],
  statutPrime: "validee",
  illisible: "",
  saisiLe: null as Date | null,
}));

const P1 = "00000000-0000-4000-8000-000000000001";
const P2 = "00000000-0000-4000-8000-000000000002";
const C1 = "00000000-0000-4000-8000-00000000000c";
const L1 = "00000000-0000-4000-8000-00000000000a";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("INTROUVABLE");
  },
  redirect: (u: string) => {
    throw new Error(`REDIRECTION ${u}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "a1", role: h.role } }) }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-nature", () => ({
  challengesNatureActifs: () => h.nature,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-primes", () => ({
  challengesPrimesActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/challenge-recompenses", () => ({
  marquerLotCommande: h.commander,
  marquerLotRemis: vi.fn(),
  refuserLot: vi.fn(),
  annulerRemiseLot: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/prime-challenge", () => ({
  dejaEngageCents: async () => 0,
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string) => {
    if (v === h.illisible) throw new Error("illisible");
    return v;
  },
}));
vi.mock("@/lib/prisma", () => {
  const lit = (nom: string, rendu: () => unknown) => ({
    findMany: async () => {
      h.lectures.push(nom);
      return rendu();
    },
  });
  const prime = (id: string, apporteurId: string) => ({
    id,
    apporteurId,
    challengeId: C1,
    statut: h.statutPrime,
    atteintLe: new Date("2027-03-02T00:00:00Z"),
    nbJournees: 3,
    palierRang: 1,
    montantHtCents: 12_300,
    montantCorrigeHtCents: null,
  });
  return {
    prisma: {
      challengePrime: lit("primes", () => [prime(P1, "z"), prime(P2, "b")]),
      challengeApporteur: lit("challenges", () => [
        { id: C1, titre: "Printemps", primeHtCents: 1 },
      ]),
      apporteurReseau: lit("apporteurs", () => [
        { id: "z", prenom: "Zoé", nom: "Exemple" },
        { id: "b", prenom: "Bob", nom: "=Essai" },
      ]),
      challengeRemiseLot: lit("lots", () => h.lots),
      activityLog: {
        ...lit("journal", () =>
          h.saisiLe
            ? [
                {
                  targetId: "00000000-0000-4000-8000-00000000000a",
                  action: "challenge_lot.commande",
                  createdAt: h.saisiLe,
                },
              ]
            : [],
        ),
        create: h.journal,
      },
    },
  };
});

import { commanderLotAction } from "../actions";
import { lireFiltres, lireRecompenses } from "../donnees";
import { GET } from "../export/route";
import Page from "../page";

const lot = (surcharge: Record<string, unknown> = {}) => ({
  id: L1,
  primeId: P1,
  palierRang: 1,
  typeRecompense: "coffret",
  libelle: "Coffret d'essai",
  valeurHtCents: 12_300,
  statut: "lot_a_commander",
  choisiLe: new Date("2027-03-05T10:00:00Z"),
  commandeLe: null,
  remisLe: null,
  fournisseur: null,
  factureFournisseurNumero: null,
  coutReelTtcCents: null,
  adresseLivraison: "1 rue Inventée",
  adresseVideeLe: null,
  ...surcharge,
});

const rendre = async (sp: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "x" }),
      searchParams: Promise.resolve(sp),
    }),
  );

const exporter = (q = "") =>
  GET({ nextUrl: new URL(`https://exemple.test/x${q}`) } as unknown as NextRequest, {
    params: Promise.resolve({ locale: "fr", adminPrefix: "x" }),
  });

beforeEach(() => {
  h.role = "super_admin";
  h.nature = true;
  h.statutPrime = "validee";
  h.illisible = "";
  h.saisiLe = null;
  h.lectures.length = 0;
  h.lots = [lot()];
  vi.clearAllMocks();
});
afterEach(() => vi.useRealTimers());

describe("gagnants et récompenses", () => {
  it("réglage éteint : page et export introuvables, geste refusé, rien n'est lu", async () => {
    h.nature = false;
    await expect(rendre()).rejects.toThrow("INTROUVABLE");
    expect((await exporter()).status).toBe(404);
    await expect(commanderLotAction(new FormData())).rejects.toThrow("INTROUVABLE");
    expect(h.lectures).toEqual([]);
    expect(h.commander).not.toHaveBeenCalled();
  });

  it.each(["editor", "reader"])(
    "« %s » : ni page, ni export, ni geste, aucun nom",
    async (role) => {
      h.role = role;
      expect(await rendre()).not.toContain("Zoé");
      expect((await exporter()).status).toBe(403);
      await expect(commanderLotAction(new FormData())).rejects.toThrow("erreur=role");
      expect(h.lectures).toEqual([]);
    },
  );

  it("liste triée par nom ; adresse et gestes pour le super administrateur", async () => {
    const html = await rendre();
    expect(html.indexOf("Bob")).toBeLessThan(html.indexOf("Zoé"));
    expect(html).toContain("1 rue Inventée");
    expect(html).toContain("Noter la commande");
    expect(html).toContain("Exporter en tableur");
  });

  it("secrétaire : lit la liste, sans adresse, sans geste, sans export", async () => {
    h.role = "secretaire";
    const html = await rendre();
    expect(html).toContain("Zoé");
    expect(html).not.toContain("1 rue Inventée");
    expect(html).not.toContain("Noter la commande");
    expect(html).not.toContain("Exporter en tableur");
    expect((await exporter()).status).toBe(403);
  });

  it("filtres par type et par statut ; une valeur inconnue est ignorée", async () => {
    const argent = await lireRecompenses(lireFiltres({ type: "argent" }), { adresses: false });
    expect(argent.lignes.map((l) => l.nom)).toEqual(["Bob =Essai"]);
    const lots = await lireRecompenses(lireFiltres({ statut: "lot_a_commander" }), {
      adresses: false,
    });
    expect(lots.lignes.map((l) => l.lotId)).toEqual([L1]);
    expect(lireFiltres({ type: "x", statut: "toString", challenge: "1" })).toEqual({
      type: "",
      statut: "",
      challenge: "",
    });
  });

  it("alertes : commande tardive, remise tardive, adresse effacée", async () => {
    const alertes = async (maintenant: string) =>
      (
        await lireRecompenses(lireFiltres({ type: "coffret" }), {
          adresses: false,
          maintenant: new Date(maintenant),
        })
      ).lignes[0]!.alertes;
    expect(await alertes("2027-03-12T12:00:00Z")).toEqual([]);
    expect(await alertes("2027-03-13T12:00:00Z")).toEqual(["À commander depuis plus de 7 jours"]);
    h.lots = [
      lot({
        statut: "commande",
        commandeLe: new Date("2027-03-06T00:00:00Z"),
        adresseLivraison: null,
        adresseVideeLe: new Date("2027-03-10T00:00:00Z"),
      }),
    ];
    expect(await alertes("2027-04-06T12:00:00Z")).toEqual([
      "Commandé depuis plus de 30 jours, pas remis",
      "Adresse de livraison effacée : la demander avant la remise",
    ]);
  });

  it("lot refusé : la prime reparaît en argent, et le total ne compte rien deux fois", async () => {
    h.lots = [lot({ statut: "refuse" })];
    const seul = await lireRecompenses(lireFiltres({}), { adresses: false });
    const zoe = seul.lignes.filter((l) => l.nom === "Zoé Exemple");
    expect(zoe.map((l) => [l.type, l.montantHtCents]).sort()).toEqual([
      ["argent", 12_300],
      ["coffret", 0],
    ]);
    h.lots.push(lot({ id: P2.replace(/2$/, "b"), statut: "commande" }));
    const deux = await lireRecompenses(lireFiltres({}), { adresses: false });
    expect(deux.lignes.reduce((n, l) => n + l.montantHtCents, 0)).toBe(24_600);
  });

  it("prime à reprendre : le lot ne la cache pas", async () => {
    h.statutPrime = "a_reprendre";
    const { lignes } = await lireRecompenses(lireFiltres({ statut: "a_reprendre" }), {
      adresses: false,
    });
    expect(lignes.find((l) => l.lotId === L1)?.alertes).toContain("Prime : à reprendre");
  });

  it("tri par nom, même quand l'identifiant dit l'inverse", async () => {
    h.lots = [];
    const { lignes } = await lireRecompenses(lireFiltres({}), { adresses: false });
    expect(lignes.map((l) => l.id)).toEqual([P2, P1]);
  });

  it("journal en panne : aucun fichier", async () => {
    h.journal.mockRejectedValueOnce(new Error("panne"));
    await expect(exporter()).rejects.toThrow("panne");
  });

  it("export : les mêmes lignes, sans adresse, formule neutralisée, inscrit au journal", async () => {
    const r = await exporter("?type=argent");
    expect(r.status).toBe(200);
    const csv = await r.text();
    expect(csv).toContain("Bob =Essai");
    expect(csv).not.toContain("Zoé");
    expect(csv).not.toContain("Inventée");
    expect(csv).toContain("123,00");
    expect(h.journal).toHaveBeenCalledOnce();
  });

  it("un nom illisible ne prive que sa ligne de nom", async () => {
    h.illisible = "Zoé";
    const { lignes } = await lireRecompenses(lireFiltres({}), { adresses: false });
    expect(lignes.map((l) => l.nom)).toEqual(["Apporteur", "Bob =Essai"]);
  });

  it("historique : le jour est celui de Paris", async () => {
    h.saisiLe = new Date("2027-03-06T23:30:00Z");
    expect(await rendre()).toContain("Commandé : saisi le 07/03/2027");
  });

  it("après un geste, les filtres sont gardés ; une valeur forgée est ignorée", async () => {
    expect(await rendre({ type: "coffret" })).toContain('name="filtres" value="type=coffret"');
    const fd = new FormData();
    fd.set("lotId", L1);
    fd.set("filtres", "type=coffret&statut=<b>");
    await expect(commanderLotAction(fd)).rejects.toThrow(/gagnants\?retour=commande&type=coffret$/);
    h.commander.mockResolvedValueOnce({ ok: false, code: "valeur" });
    await expect(commanderLotAction(fd)).rejects.toThrow(/\?erreur=valeur&type=coffret$/);
  });

  it("commande : saisie en euros, journal, retour ; chaque refus a son message", async () => {
    const fd = new FormData();
    fd.set("lotId", L1);
    fd.set("fournisseur", "Maison d'essai");
    fd.set("commandeLe", "2027-03-06");
    fd.set("montant", "123,00");
    await expect(commanderLotAction(fd)).rejects.toThrow("retour=commande");
    expect(h.commander).toHaveBeenCalledWith(L1, "a1", {
      fournisseur: "Maison d'essai",
      commandeLe: "2027-03-06",
      montantTtcCents: 12_300,
    });
    expect(h.journal).toHaveBeenCalledOnce();

    h.commander.mockResolvedValueOnce({ ok: false, code: "valeur" });
    await expect(commanderLotAction(fd)).rejects.toThrow("erreur=valeur");
    expect(h.journal).toHaveBeenCalledOnce();
    expect(await rendre({ erreur: "valeur" })).toContain("égal à la prime HT");
    expect(await rendre({ erreur: "<b>" })).not.toContain("&lt;b&gt;");
  });
});
