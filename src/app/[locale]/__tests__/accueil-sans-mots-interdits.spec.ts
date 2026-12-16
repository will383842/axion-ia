// Décisions du dirigeant (13 et 16/12/2026) : le texte PUBLIC de l'accueil ne dit plus
// « Diagnostic IA », ne donne plus de durée de premier contact, ne cible plus « PME et TPE »,
// ne dit plus « outre-mer compris », « garanti » ni « offert ».
// Le test balaye les VALEURS de texte (pas les commentaires de code).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

import { CONTENU, OG_EYEBROW, OG_IMAGE_ALT } from "@/app/[locale]/_accueil/contenu";
import { EN_BREF_ACCUEIL } from "@/content/journee-ia-commun";
import { PREMIER_CONTACT } from "@/content/offre";

const INTERDITS: RegExp[] = [
  /Diagnostic IA/i,
  /\b45 ?min/i,
  /outre-mer/i,
  /PME et (les )?TPE/i,
  /garanti/i,
  /offert/i,
];

function chaines(valeur: unknown, sortie: string[] = []): string[] {
  if (typeof valeur === "string") sortie.push(valeur);
  else if (Array.isArray(valeur)) valeur.forEach((v) => chaines(v, sortie));
  else if (valeur && typeof valeur === "object") {
    // `id` = ancre technique (« faq-garantie »), jamais lue par le public.
    for (const [cle, v] of Object.entries(valeur)) if (cle !== "id") chaines(v, sortie);
  }
  return sortie;
}

/** Libellés JSX / attributs de `page.tsx` : on balaye les littéraux de chaîne entre guillemets. */
function litterauxDePage(): string[] {
  const src = readFileSync(join(process.cwd(), "src/app/[locale]/page.tsx"), "utf-8");
  return [...src.matchAll(/(?:label|title|aria-label|alt)="([^"]*)"/g)].map((m) => m[1] ?? "");
}

describe("accueil — aucune formule interdite dans le texte public", () => {
  const textes = [
    ...chaines(CONTENU),
    OG_EYEBROW,
    OG_IMAGE_ALT,
    EN_BREF_ACCUEIL,
    ...litterauxDePage(),
  ];

  it("le balayage porte sur un corpus non vide", () => {
    expect(textes.length).toBeGreaterThan(100);
    expect(litterauxDePage().length).toBeGreaterThan(0);
  });

  for (const motif of INTERDITS) {
    it(`aucun texte ne contient ${motif}`, () => {
      const fautifs = textes.filter((t) => motif.test(t));
      expect(fautifs).toEqual([]);
    });
  }

  it("le bloc « échange » lit le premier contact dans la source unique", () => {
    expect(CONTENU.deuxFacons.blocAppel.titre).toBe("Un échange gratuit et facultatif");
    expect(CONTENU.deuxFacons.blocAppel.accroche.toLowerCase()).toContain(
      PREMIER_CONTACT.toLowerCase(),
    );
  });

  it("le bouton de la barre mobile ne dit plus de durée", () => {
    expect(litterauxDePage()).toContain("Échanger, sans engagement");
  });
});
