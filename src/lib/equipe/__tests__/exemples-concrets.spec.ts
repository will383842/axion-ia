import { describe, expect, it } from "vitest";
import {
  EXEMPLES_CONCRETS,
  listeExemples,
  reponseFaqExemples,
  tirerExemples,
} from "../exemples-concrets";
import { FORMULATIONS_INTERDITES } from "../regles";
import { reponseCourte } from "../reponse-courte";

/** Mots et formes que le catalogue n'a jamais le droit de porter (contrôlés par les tests). */
const MOTS_INTERDITS_EXEMPLES: ReadonlyArray<RegExp> = [
  /\bAxion-IA\b(?!\.com)/,
  /\bmembre/i,
  /indépendant/i,
  new RegExp(`depuis ${"2023"}`, "i"),
  /généré par (l'|une )?IA/i,
  /Grenoble/i,
  /\bprix\b/i,
  /\b\d{1,2} ?h ?[-–] ?\d{1,2} ?h\b/,
  /gratuit|offert|payant|un an/i,
  /chiffre d'affaires/i,
];

const slugs = Array.from({ length: 20 }, (_, i) => `collab-${i}-ville-${i * 7}`);

describe("catalogue d'exemples concrets", () => {
  it("au moins 40 exemples, ids uniques, 6 thèmes ou plus, mots-clés présents", () => {
    expect(EXEMPLES_CONCRETS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(EXEMPLES_CONCRETS.map((x) => x.id)).size).toBe(EXEMPLES_CONCRETS.length);
    expect(new Set(EXEMPLES_CONCRETS.map((x) => x.theme)).size).toBeGreaterThanOrEqual(6);
    for (const x of EXEMPLES_CONCRETS) expect(x.motsCles.length).toBeGreaterThan(0);
  });
  it("couvre les exemples imposés", () => {
    const texte = JSON.stringify(EXEMPLES_CONCRETS).toLowerCase();
    for (const m of [
      "disponible en continu",
      "appels d'offres",
      "tableaux excel",
      "source de vérité unique",
      "bases de connaissances".replace("bases", "base"),
      "recrutement",
      "devis",
      "traduction",
    ]) {
      expect(texte).toContain(m);
    }
  });
  it("aucun terme interdit", () => {
    const texte = EXEMPLES_CONCRETS.map(
      (x) => `${x.libelle} ${x.benefice} ${x.motsCles.join(" ")}`,
    ).join("\n");
    for (const re of MOTS_INTERDITS_EXEMPLES) expect(texte).not.toMatch(re);
    expect(reponseFaqExemples("camille-lyon")).not.toMatch(/gratuit|offert|payant|un an/i);
  });
});

describe("tirage par slug", () => {
  it("stable pour un slug, 4 à 6 exemples distincts", () => {
    for (const s of slugs) {
      const a = tirerExemples(s);
      expect(tirerExemples(s)).toEqual(a);
      expect(a.length).toBeGreaterThanOrEqual(4);
      expect(a.length).toBeLessThanOrEqual(6);
      expect(new Set(a.map((x) => x.id)).size).toBe(a.length);
    }
  });
  it("varie entre 20 slugs", () => {
    const jeux = new Set(
      slugs.map((s) =>
        tirerExemples(s)
          .map((x) => x.id)
          .join("|"),
      ),
    );
    expect(jeux.size).toBeGreaterThanOrEqual(15);
    const premiers = new Set(slugs.map((s) => tirerExemples(s)[0]!.id));
    expect(premiers.size).toBeGreaterThanOrEqual(4);
  });
});

describe("réponse courte", () => {
  const f = {
    nom: "Camille",
    accord: "f" as const,
    ville: "Lyon",
    departement: "69",
    slug: "camille-lyon",
  };
  it("ordre du discours : Journée IA, puis solutions concrètes, formation en dernier ; aucun remboursement", () => {
    const t = reponseCourte(f, { secteurs: [] });
    expect(t).toMatch(
      /^Camille aide les dirigeants de Lyon et du Rhône à mettre l'IA au travail.*Tout commence par la Journée IA/,
    );
    const dernierExemple = Math.max(
      ...listeExemples(f.slug, 3)
        .split(/, | et /)
        .map((e) => t.lastIndexOf(e)),
    );
    expect(t.indexOf("Journée IA")).toBeLessThan(
      t.indexOf(listeExemples(f.slug, 3).split(/, | et /)[0]!),
    );
    // la phrase sur la formation, quand les bornes la permettent, vient après le dernier exemple
    if (t.includes("formation")) expect(t.indexOf("formation")).toBeGreaterThan(dernierExemple);
    expect(t.length).toBeGreaterThanOrEqual(280);
    expect(t.length).toBeLessThanOrEqual(450);
    expect(t).not.toMatch(/rembours|seuil/i);
    expect(t).not.toMatch(/\bje forme\b/i);
    for (const re of MOTS_INTERDITS_EXEMPLES) expect(t).not.toMatch(re);
  });
  it("FAQ : Journée IA avant les exemples, formation après le dernier, aucun remboursement", () => {
    const t = reponseFaqExemples(f.slug);
    const exemples = tirerExemples(f.slug);
    const dernier = t.lastIndexOf(exemples[exemples.length - 1]!.libelle.slice(1));
    expect(t.indexOf("Journée IA")).toBeLessThan(t.indexOf(exemples[0]!.libelle.slice(1)));
    expect(t.indexOf("formation")).toBeGreaterThan(dernier);
    expect(t).not.toMatch(/rembours|seuil/i);
  });
  it("garde au moins un secteur de la personne et reste sous 450 caractères, même au pire cas", () => {
    const villeLongue = "Saint-Rémy-lès-Chevreuse-en-Haute-Provence-sur-Mer";
    for (const slug of slugs) {
      const t = reponseCourte(
        { ...f, ville: villeLongue, departement: "78", slug },
        {
          secteurs: [
            { nom: "Artisanat du bâtiment (plomberie, électricité, menuiserie)" },
            { nom: "Commerce de gros et négoce" },
            { nom: "Transport et logistique" },
          ] as never,
        },
      );
      expect(t.length).toBeLessThanOrEqual(450);
      expect(t).toMatch(/connaît notamment l'artisanat du bâtiment/);
      const sans = reponseCourte(
        { ...f, ville: villeLongue, departement: "78", slug },
        { secteurs: [] },
      );
      expect(sans.length).toBeLessThanOrEqual(450);
    }
  });
  it("varie d'un slug à l'autre", () => {
    const textes = new Set(slugs.map((slug) => reponseCourte({ ...f, slug }, { secteurs: [] })));
    expect(textes.size).toBeGreaterThanOrEqual(8);
  });
});

describe("règles de fiche", () => {
  it("catalogue et FAQ passent les formulations interdites des fiches", () => {
    const t =
      EXEMPLES_CONCRETS.map((x) => `${x.libelle} ${x.benefice}`).join(" ") +
      reponseFaqExemples("camille-lyon");
    expect(t).not.toMatch(/€|\d\s*%|%|\$/);
    expect(t).not.toMatch(/commission|prime|challenge|palier|taux|tarif|freelance|vérifi/i);
    for (const re of FORMULATIONS_INTERDITES) expect(t).not.toMatch(re);
  });
});
