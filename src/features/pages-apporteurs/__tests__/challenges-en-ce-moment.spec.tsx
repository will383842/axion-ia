/**
 * La page « Primes et challenges » dit seule, chaque jour, quels challenges sont ouverts. Dates inventées (2031),
 * heure de Paris ; seule la base est simulée.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown> & { statut: string; debutLe: Date; finLe: Date };
const base = vi.hoisted(() => ({ lignes: [] as unknown[], panne: false, appels: 0 }));

vi.mock("@/lib/prisma", () => {
  const lire = () => {
    base.appels += 1;
    if (base.panne) throw new Error("base en panne");
    return base.lignes as Ligne[];
  };
  return {
    prisma: {
      challengePalier: { findMany: async () => [], count: async () => 0 },
      challengeApporteur: {
        findMany: async (a: {
          where: {
            id?: { in: string[] };
            niveau?: string;
            debutLe?: { lte: Date };
            finLe?: { gte: Date };
          };
        }) => {
          const toutes = lire();
          // La référence d'un challenge réservé.
          if (a.where.id) return toutes.filter((l) => a.where.id!.in.includes(l["id"] as string));
          if (a.where.niveau === "demarrage")
            return toutes.filter((l) => l["niveau"] === "demarrage");
          return toutes
            .filter((l) => l.statut === "publie" && l.debutLe <= a.where.debutLe!.lte)
            .filter((l) => l.finLe >= a.where.finLe!.gte)
            .sort((x, y) => x.debutLe.getTime() - y.debutLe.getTime());
        },
        findFirst: async (a: { where: { finLe: { lt: Date } } }) =>
          lire()
            .filter((l) => l.statut === "publie" && !l["suspenduLe"] && l.finLe < a.where.finLe.lt)
            .sort((x, y) => y.finLe.getTime() - x.finLe.getTime())[0] ?? null,
      },
    },
  };
});

import { PageApporteurs } from "../gabarits/Page";
import { entreesPlan } from "../plan-et-llms";
import { etatReel, lireContenu } from "../publication";
import { entreeParSlug } from "../registre";
import { dateDeMiseAJour, SLUG_CHALLENGES } from "../seo";

const jour = (j: string) => new Date(`${j}T00:00:00.000Z`);
const ligne = (titre: string, debut: string, fin: string, plus: Record<string, unknown> = {}) => ({
  id: titre,
  titre,
  statut: "publie",
  produit: "journee-ia",
  critere: "facturees_dans_la_periode",
  seuil: 3,
  primeHtCents: 11_100,
  reglement: "Règlement d'essai.",
  debutLe: jour(debut),
  finLe: jour(fin),
  paiementJusquAu: null,
  suspenduLe: null,
  ...plus,
});
const premiersPas = (plus: Record<string, unknown> = {}) =>
  ligne("Premiers pas", "2031-01-01", "2032-03-31", {
    niveau: "demarrage",
    dureeIndividuelleJours: 90,
    departAuPlusTotLe: jour("2031-01-01"),
    entrantsJusquAu: jour("2031-12-31"),
    ...plus,
  });
const challengeA = (plus: Record<string, unknown> = {}) =>
  ligne("Challenge A", "2031-06-01", "2031-06-30", plus);

const texteBrut = async () => (await lireContenu(SLUG_CHALLENGES))!;

async function rendre(instant: string) {
  vi.setSystemTime(new Date(instant));
  const page = { ...(await texteBrut()), publieLe: "2026-12-30" };
  const entree = entreeParSlug(SLUG_CHALLENGES)!;
  const html = renderToStaticMarkup(await PageApporteurs({ page, entree }));
  const doc = new DOMParser().parseFromString(html, "text/html");
  const net = (n: Element | null) => (n?.textContent ?? "").replace(/[\u00a0\u202f]/g, " ");
  const donnees = [...doc.querySelectorAll('script[type="application/ld+json"]')].map(
    (s) => JSON.parse(s.textContent!) as Record<string, unknown>,
  );
  return {
    html,
    doc,
    net,
    donnees,
    bloc: doc.querySelector("#challenges-en-ce-moment"),
    accroche: net(doc.querySelector(".aa-accroche")),
    miseAJour: doc.querySelector(".aa-maj time")!.getAttribute("datetime"),
  };
}

const ACCROCHE_ARRIVEE = "Dès votre arrivée, un premier challenge vous attend.";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubEnv("APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  base.lignes = [premiersPas(), challengeA()];
  base.panne = false;
  base.appels = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("le bloc « en ce moment », jour par jour", () => {
  it("15 mars : Premiers pas seul, jamais « pas de challenge »", async () => {
    const r = await rendre("2031-03-15T12:00:00Z");
    expect(r.net(r.bloc!.querySelector("h2"))).toBe(
      "En mars 2031, un challenge est ouvert chez Axion-IA.com : Premiers pas.",
    );
    expect(r.bloc!.querySelectorAll("article")).toHaveLength(1);
    expect(r.net(r.bloc)).not.toMatch(/pas de challenge|aucun challenge/i);
    expect(r.accroche).toBe(ACCROCHE_ARRIVEE);
  });

  it("15 juin : les deux, Premiers pas d'abord, avant la première section", async () => {
    const r = await rendre("2031-06-15T12:00:00Z");
    expect(r.net(r.bloc!.querySelector("h2"))).toBe(
      "En juin 2031, deux challenges sont ouverts chez Axion-IA.com : Premiers pas et Challenge A.",
    );
    const [pas, a] = [...r.bloc!.querySelectorAll("article")].map(r.net) as [string, string];
    for (const t of [
      "Pour vous, dès votre arrivée",
      "Premiers pas",
      "Vos 90 premiers jours d’apporteur",
      "Une prime pour vos premières Journées IA payées",
      "En plus de votre commission",
      "Le règlement est dans votre espace",
    ])
      expect(pas).toContain(t);
    expect(a).toContain("Challenge A");
    expect(a).toContain("Du 1ᵉʳ juin 2031 au 30 juin 2031");
    expect(a).toContain("Une prime s’ajoute à la commission, selon son règlement.");
    expect(r.net(r.bloc)).not.toMatch(/€|\bHT\b|111|\d+ Journées? IA/);
    expect(r.bloc!.nextElementSibling?.id).toBe("deroule");
    expect(r.bloc!.querySelector("a.aa-btn")?.getAttribute("href")).toBe(
      "/fr/appel/apporteur?depuis=aa-primes-challenges-mois",
    );
  });

  it("le 30 juin à 23 h 59 Challenge A est là ; à 0 h 01 il est parti, la page répond", async () => {
    const avant = await rendre("2031-06-30T21:59:00Z");
    expect(avant.net(avant.bloc)).toContain("Challenge A");
    const apres = await rendre("2031-06-30T22:01:00Z");
    expect(apres.net(apres.bloc)).not.toContain("Challenge A");
    expect(apres.net(apres.bloc!.querySelector("h2"))).toContain("En juillet 2031, un challenge");
    expect(apres.doc.querySelector("h1")).not.toBeNull();
  });

  it("challenge suspendu : Premiers pas seul", async () => {
    base.lignes = [premiersPas(), challengeA({ suspenduLe: jour("2031-06-10") })];
    const r = await rendre("2031-06-15T12:00:00Z");
    expect(r.bloc!.querySelectorAll("article")).toHaveLength(1);
    expect(r.net(r.bloc)).not.toContain("Challenge A");
  });

  it("Premiers pas illisible : pas de sa carte, l'accroche actuelle", async () => {
    base.lignes = [challengeA()];
    const r = await rendre("2031-06-15T12:00:00Z");
    expect(r.bloc!.querySelectorAll("article")).toHaveLength(1);
    expect(r.accroche).toBe((await texteBrut()).accroche);
  });

  it("base en panne : la page tient, sans bloc", async () => {
    base.panne = true;
    const r = await rendre("2031-06-15T12:00:00Z");
    expect(r.bloc).toBeNull();
    expect(r.accroche).toBe((await texteBrut()).accroche);
    expect(r.miseAJour).toBe((await texteBrut()).misAJour);
    expect(r.doc.querySelector("h1")).not.toBeNull();
  });

  it("réglage éteint : ni bloc ni nouvelle accroche, date du texte, challenges non lus", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED", "");
    const r = await rendre("2031-06-15T12:00:00Z");
    expect(r.bloc).toBeNull();
    expect(r.accroche).toBe((await texteBrut()).accroche);
    expect(r.miseAJour).toBe((await texteBrut()).misAJour);
    expect(base.appels).toBe(0);
  });
});

describe("la carte d'un challenge réservé", () => {
  const MENTION = "Réservé aux apporteurs qui ont fini Premiers pas.";
  const reserve = () => challengeA({ reserveApresId: "Premiers pas" });
  const carteDe = (r: Awaited<ReturnType<typeof rendre>>, titre: string) =>
    [...r.bloc!.querySelectorAll("article")].find(
      (a) => a.querySelector("h3")!.textContent === titre,
    )!;

  it("l'étiquette et la condition ; la phrase datée ne change pas, aucun montant", async () => {
    base.lignes = [premiersPas({ publieAt: jour("2030-12-01") }), reserve()];
    const r = await rendre("2031-06-15T12:00:00Z");
    const carte = carteDe(r, "Challenge A");
    expect(r.net(carte.querySelector(".aa-etq"))).toBe("Après vos 90 premiers jours");
    expect(r.net(carte)).toContain(MENTION);
    expect(r.net(r.bloc!.querySelector("h2"))).toBe(
      "En juin 2031, deux challenges sont ouverts chez Axion-IA.com : Premiers pas et Challenge A.",
    );
    expect(r.net(r.bloc)).not.toMatch(/€|\bHT\b|111|\d+ Journées? IA/);
  });

  it("durée illisible sur « Premiers pas » : pas de carte", async () => {
    base.lignes = [
      premiersPas({ publieAt: jour("2030-12-01"), dureeIndividuelleJours: null }),
      reserve(),
      ligne("Challenge B", "2031-06-01", "2031-06-30"),
    ];
    const r = await rendre("2031-06-15T12:00:00Z");
    expect(r.bloc!.querySelectorAll("article")).toHaveLength(1);
    expect(r.net(r.bloc)).not.toContain("Challenge A");
  });

  it("non réservé : la carte ne change pas", async () => {
    const r = await rendre("2031-06-15T12:00:00Z");
    const carte = carteDe(r, "Challenge A");
    expect(carte.querySelector(".aa-etq")).toBeNull();
    expect(r.net(carte)).not.toContain("Réservé");
    expect(carte.children).toHaveLength(3);
  });
});

describe("la date de mise à jour", () => {
  it("la plus récente du texte, du début affiché et du lendemain du dernier fini", () => {
    const texte = "2031-02-10";
    expect(dateDeMiseAJour({ texte, debuts: [], dernierFini: null })).toBe(texte);
    expect(dateDeMiseAJour({ texte, debuts: ["2031-06-01"], dernierFini: "2031-05-31" })).toBe(
      "2031-06-01",
    );
    expect(dateDeMiseAJour({ texte, debuts: ["2031-01-01"], dernierFini: "2031-02-28" })).toBe(
      "2031-03-01",
    );
    expect(dateDeMiseAJour({ texte, debuts: ["2031-01-01"], dernierFini: "2031-01-05" })).toBe(
      texte,
    );
  });

  it.each([
    ["2031-06-15T12:00:00Z", "2031-06-01"],
    ["2031-07-15T12:00:00Z", "2031-07-01"],
  ])("%s : la même dans la page, ses données et le plan du site (%s)", async (instant, attendu) => {
    const r = await rendre(instant);
    expect(r.miseAJour).toBe(attendu);
    expect(r.donnees.find((n) => n["@type"] === "WebPage")!["dateModified"]).toBe(attendu);
    const plan = await entreesPlan({
      ...etatReel(),
      ouvertes: [SLUG_CHALLENGES],
      lire: async () => ({ ...(await texteBrut()), publieLe: "2026-12-30" }),
    });
    expect(plan.map((e) => e.lastmod)).toEqual([attendu]);
  });
});

describe("données structurées et questions", () => {
  it("WebPage, BreadcrumbList, FAQPage, l'image ; ni Event, ni Offer, ni Product, ni JobPosting", async () => {
    const r = await rendre("2031-06-15T12:00:00Z");
    const types = r.donnees.map((n) => n["@type"]);
    expect(types).toEqual(expect.arrayContaining(["WebPage", "BreadcrumbList", "FAQPage"]));
    expect(types).toContain("ImageObject");
    expect(JSON.stringify(r.donnees)).not.toMatch(
      /"@type":"(Event|Offer|Product|JobPosting|AggregateOffer)"/,
    );
  });

  it("les questions voulues, sans mois, durée ni somme, identiques à l'écran et dans les données", async () => {
    const r = await rendre("2031-06-15T12:00:00Z");
    const questions = (await texteBrut()).questions;
    const titres = questions.map((q) => q.question);
    expect(titres).toEqual(
      expect.arrayContaining([
        "À quel challenge participe un nouvel apporteur ?",
        "Y a-t-il un challenge toute l'année ?",
        "Où lire les montants des primes ?",
      ]),
    );
    expect(titres).not.toContain("Où voir les dates et les règles d'un challenge en cours ?");
    for (const q of questions.filter((x) =>
      /nouvel apporteur|toute l'année|montants/.test(x.question),
    ))
      expect(q.reponse).not.toMatch(
        /€|\d|janvier|février|mars|avril|\bmai\b|juin|juillet|août|septembre|octobre|novembre|décembre|\bjours?\b|semaines?|\bmois\b/i,
      );
    const faq = r.donnees.find((n) => n["@type"] === "FAQPage")!["mainEntity"] as Array<{
      name: string;
      acceptedAnswer: { text: string };
    }>;
    expect(faq).toHaveLength(questions.length);
    const ecran = r.net(r.doc.body);
    for (const q of faq) {
      expect(ecran).toContain(q.name.replace(/[\u00a0\u202f]/g, " "));
      expect(ecran).toContain(q.acceptedAnswer.text.replace(/[\u00a0\u202f]/g, " "));
    }
  });

  it("le titre ne change pas et ne porte jamais de mois", async () => {
    expect((await texteBrut()).titre).toBe(
      "Primes et challenges d'apporteur d'affaires : les règles",
    );
  });
});

describe("les autres pages du guide", () => {
  it("ne lisent aucun challenge et n'ont pas le bloc", async () => {
    vi.setSystemTime(new Date("2031-06-15T12:00:00Z"));
    const slug = "combien-gagne-un-apporteur-d-affaires";
    const html = renderToStaticMarkup(
      await PageApporteurs({ page: (await lireContenu(slug))!, entree: entreeParSlug(slug)! }),
    );
    expect(html).not.toContain("challenges-en-ce-moment");
    expect(base.appels).toBe(0);
  });
});
