/**
 * DS-20 — barre latérale de la console, groupe « Apporteurs d'affaires » en 7 entrées.
 * Éteint (option absente) : la barre est IDENTIQUE à celle d'avant le lot, caractère pour caractère
 * (référence figée avant la modification). Allumé : sept entrées au plus, dans l'ordre ; les autres
 * écrans du groupe restent dans le menu (⌘K, fil d'Ariane) mais ne sont plus rendus dans le rail.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { buildAdminNav, type AdminNavItem } from "@/lib/admin-nav";

const BASE = "/fr/p";
const AVANT = JSON.parse(
  readFileSync("src/lib/__tests__/__fixtures__/admin-nav-avant-ds20.json", "utf8"),
) as { simple: AdminNavItem[]; freelance: AdminNavItem[] };

const rail = (items: ReadonlyArray<AdminNavItem>) =>
  items.filter((i) => i.group === "apporteurs" && !i.parent).map((i) => i.label);

describe("éteint : la barre est identique au caractère près", () => {
  it("sans option, JSON identique à la référence d'avant DS-20", () => {
    expect(JSON.stringify(buildAdminNav("p"), null, 2) + "\n").toBe(
      JSON.stringify(AVANT.simple, null, 2) + "\n",
    );
    expect(JSON.stringify(buildAdminNav("p", { formateursFreelance: true }), null, 2) + "\n").toBe(
      JSON.stringify(AVANT.freelance, null, 2) + "\n",
    );
  });
  it("option explicitement absente (undefined) : même résultat", () => {
    expect(buildAdminNav("p", { apporteursV10: undefined })).toEqual(buildAdminNav("p"));
  });
  it("les entrées actuelles restent, Challenges apporteurs compris (comportement d'aujourd'hui)", () => {
    expect(rail(buildAdminNav("p"))).toEqual([
      "Candidats apporteurs",
      "Apporteurs",
      "Entreprises présentées",
      "Commissions apporteurs",
      "Relevés mensuels",
      "Challenges apporteurs",
      "Provenance des annonces",
      "Liens de campagne",
      "Trame d'échange",
    ]);
  });
});

describe("allumé : sept entrées, dans l'ordre", () => {
  const tout = { pilotage: true, retours: true, challenges: true };

  it("les sept, dans l'ordre de la maquette", () => {
    expect(rail(buildAdminNav("p", { apporteursV10: tout }))).toEqual([
      "À traiter",
      "Pilotage",
      "Candidats",
      "Apporteurs",
      "Entreprises présentées",
      "Argent",
      "Retours",
      "Challenges et primes",
    ]);
  });

  it("aucune adresse ne change : les entrées gardent leurs adresses actuelles", () => {
    const items = buildAdminNav("p", { apporteursV10: tout });
    const href = (l: string) =>
      items.find((i) => i.group === "apporteurs" && i.label === l && !i.parent)?.href;
    expect(href("Candidats")).toBe(`${BASE}/contacts/commercial`);
    expect(href("Apporteurs")).toBe(`${BASE}/apporteurs`);
    expect(href("Entreprises présentées")).toBe(`${BASE}/apporteurs/entreprises`);
    expect(href("Argent")).toBe(`${BASE}/apporteurs/commissions`);
    expect(href("Challenges et primes")).toBe(`${BASE}/apporteurs/challenges`);
    expect(href("À traiter")).toBe(`${BASE}/apporteurs/a-traiter`);
    expect(href("Pilotage")).toBe(`${BASE}/apporteurs/pilotage`);
    expect(href("Retours")).toBe(`${BASE}/apporteurs/retours`);
  });

  it("Pilotage seulement si son interrupteur est vrai", () => {
    expect(rail(buildAdminNav("p", { apporteursV10: { ...tout, pilotage: false } }))).not.toContain(
      "Pilotage",
    );
  });
  it("Retours seulement si son interrupteur est vrai", () => {
    expect(rail(buildAdminNav("p", { apporteursV10: { ...tout, retours: false } }))).not.toContain(
      "Retours",
    );
  });
  it("Challenges et primes masqué interrupteur éteint : aucune entrée, ni rail ni menu", () => {
    const items = buildAdminNav("p", { apporteursV10: { ...tout, challenges: false } });
    expect(rail(items)).toEqual([
      "À traiter",
      "Pilotage",
      "Candidats",
      "Apporteurs",
      "Entreprises présentées",
      "Argent",
      "Retours",
    ]);
    expect(items.some((i) => /challenge/i.test(i.label))).toBe(false);
    expect(items.some((i) => i.href.includes("/apporteurs/challenges"))).toBe(false);
  });
  it("tout éteint sauf le design : quatre entrées, jamais plus de sept", () => {
    const nu = buildAdminNav("p", {
      apporteursV10: { pilotage: false, retours: false, challenges: false },
    });
    expect(rail(nu)).toEqual([
      "À traiter",
      "Candidats",
      "Apporteurs",
      "Entreprises présentées",
      "Argent",
    ]);
    // Pilotage est faux en dur (sa page n'existe pas) : en service, le rail a sept entrées au plus.
    expect(
      rail(buildAdminNav("p", { apporteursV10: { ...tout, pilotage: false } })).length,
    ).toBeLessThanOrEqual(7);
  });

  it("les anciennes pages restent dans le menu (⌘K, fil d'Ariane), rattachées, hors du rail", () => {
    const items = buildAdminNav("p", { apporteursV10: tout });
    const cache = (suffixe: string) => items.find((i) => i.href === `${BASE}${suffixe}`);
    for (const [suffixe, parent] of [
      ["/apporteurs/releves", "/apporteurs/commissions"],
      ["/annonces", "/contacts/commercial"],
      ["/annonces/liens", "/contacts/commercial"],
    ] as const) {
      expect(cache(suffixe)?.group, suffixe).toBe("apporteurs");
      expect(cache(suffixe)?.parent, suffixe).toBe(`${BASE}${parent}`);
    }
    expect(items.find((i) => i.label === "Trame d'échange")?.parent).toBe(
      `${BASE}/contacts/commercial`,
    );
  });

  it("le reste du menu (hors groupe Apporteurs) est identique à celui d'avant", () => {
    const hors = (l: ReadonlyArray<AdminNavItem>) => l.filter((i) => i.group !== "apporteurs");
    expect(hors(buildAdminNav("p", { apporteursV10: tout }))).toEqual(hors(AVANT.simple));
  });

  it("rien de nominatif : aucune entrée ne porte de rôle ni de nom de personne", () => {
    for (const i of buildAdminNav("p", { apporteursV10: tout }).filter(
      (x) => x.group === "apporteurs",
    )) {
      expect(Object.keys(i).sort().join()).toMatch(/^(group|href|icon|label|navLevel|parent)/);
      expect(Object.keys(i)).not.toContain("roles");
    }
  });

  it("libellés : aucun texte interdit", () => {
    const textes = buildAdminNav("p", { apporteursV10: tout })
      .filter((i) => i.group === "apporteurs")
      .map((i) => i.label)
      .join(" | ");
    expect(textes).not.toMatch(/!|Grenoble|depuis 2023|il vous reste|Aucun gain garanti/i);
    expect(textes).not.toMatch(/Axion-IA(?!\.com)/);
  });
});
