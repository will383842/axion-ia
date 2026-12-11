import { describe, expect, it } from "vitest";

import { badgeApporteurs } from "./badges-apporteurs";
import { buildAdminNav } from "@/lib/admin-nav";

const BASE = "/fr/p";
const c = { presentations: 3, pieces: 2, virements: 1 };

describe("pastilles du menu « Apporteurs d'affaires »", () => {
  it("présentations à traiter sur « Entreprises présentées »", () => {
    expect(badgeApporteurs(`${BASE}/apporteurs/entreprises`, BASE, c)).toEqual({
      count: 3,
      tone: "danger",
      label: "présentations à traiter",
    });
  });
  it("les rendez-vous proposés s'ajoutent à ce que le dirigeant a à traiter, rien d'autre", () => {
    expect(
      badgeApporteurs(`${BASE}/apporteurs/entreprises`, BASE, {
        ...c,
        presentations: 0,
        propositions: 2,
      }),
    ).toMatchObject({ count: 2, label: "présentations et rendez-vous proposés à traiter" });
  });
  it("pièces de vigilance déposées sur « Apporteurs signés »", () => {
    expect(badgeApporteurs(`${BASE}/apporteurs`, BASE, c)).toMatchObject({
      count: 2,
      label: "pièces de vigilance déposées",
    });
  });
  it("virements à faire sur « Commissions apporteurs »", () => {
    expect(badgeApporteurs(`${BASE}/apporteurs/commissions`, BASE, c)).toMatchObject({
      count: 1,
      label: "virements à faire",
    });
  });
  it("à zéro, ou sans compteurs : aucune pastille", () => {
    expect(
      badgeApporteurs(`${BASE}/apporteurs/entreprises`, BASE, {
        presentations: 0,
        pieces: 0,
        virements: 0,
      }),
    ).toBeNull();
    expect(badgeApporteurs(`${BASE}/apporteurs`, BASE, undefined)).toBeNull();
  });
  it("égalité exacte : un sous-écran ou une autre entrée ne capte rien", () => {
    expect(badgeApporteurs(`${BASE}/apporteurs/abc-123`, BASE, c)).toBeNull();
    expect(badgeApporteurs(`${BASE}/contacts/commercial`, BASE, c)).toBeNull();
  });
  it("les trois adresses existent bien dans le menu, groupe « apporteurs »", () => {
    const items = buildAdminNav("p");
    for (const suffixe of ["/apporteurs", "/apporteurs/entreprises", "/apporteurs/commissions"]) {
      const it = items.find((x) => x.href === `${BASE}${suffixe}`);
      expect(it?.group, suffixe).toBe("apporteurs");
    }
  });
});

describe("DS-20 : pastille « À appeler » sur Candidats (console V10 seulement)", () => {
  const base = { presentations: 0, pieces: 0, virements: 0 };
  it("allumé : le nombre de candidats à appeler sur l'entrée Candidats", () => {
    expect(badgeApporteurs(`${BASE}/contacts/commercial`, BASE, { ...base, aAppeler: 4 })).toEqual({
      count: 4,
      tone: "warn",
      label: "candidats à appeler",
    });
  });
  it("éteint : le compteur n'est pas lu (clé absente), aucune pastille sur Candidats", () => {
    expect(badgeApporteurs(`${BASE}/contacts/commercial`, BASE, base)).toBeNull();
  });
  it("à zéro ou absent : rien", () => {
    expect(badgeApporteurs(`${BASE}/contacts/commercial`, BASE, base)).toBeNull();
    expect(
      badgeApporteurs(`${BASE}/contacts/commercial`, BASE, { ...base, aAppeler: 0 }),
    ).toBeNull();
  });
  it("Argent (adresse des commissions) garde « virements à faire » = à verser", () => {
    expect(
      badgeApporteurs(`${BASE}/apporteurs/commissions`, BASE, { ...base, virements: 2 }),
    ).toMatchObject({ count: 2, label: "virements à faire" });
  });
  it("les autres pastilles sont inchangées allumé", () => {
    expect(badgeApporteurs(`${BASE}/apporteurs`, BASE, { ...base, pieces: 3 })).toMatchObject({
      count: 3,
      label: "pièces de vigilance déposées",
    });
  });
});
