/**
 * @vitest-environment node
 *
 * LOCAL-4 (4.3) : contenu propre à la personne sur sa page générique. Pur : aucun chiffre, au moins 4
 * tournures, 3 secteurs avec un usage, aucune phrase de plus de 8 mots commune avec la page du département,
 * et deux adresses du même département ne donnent pas le même texte.
 */
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { SECTOR_IA_OPPORTUNITIES } from "@/content/ville-tissu-data";
import {
  cleSecteurDepuisLibelle,
  type FicheDepartement as Fiche,
} from "@/server/equipe/fiche-departement/schema";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...r }: { href: unknown; children: ReactNode }) => (
    <a href={typeof href === "string" ? href : JSON.stringify(href)} {...r}>
      {children}
    </a>
  ),
}));

import {
  construireContenuGeneriqueLocal,
  LIBELLE_LIEN_DEPARTEMENT,
  NB_INTRODUCTIONS,
} from "@/lib/equipe/contenu-generique-local";
import { FicheDepartement, SectionGeneriqueLocale } from "../FicheDepartement";
import { phraseReponseDepartement, titreDepartement } from "@/lib/equipe/zone-departement";

const cles = SECTOR_IA_OPPORTUNITIES.slice(0, 6).map((s) => cleSecteurDepuisLibelle(s.labelFr));
const entree = (slug: string, prenom = "Alix", code = "38") => ({
  slug,
  prenom,
  code,
  clesSecteurs: cles,
});
const texte = (c: NonNullable<ReturnType<typeof construireContenuGeneriqueLocal>>) =>
  [c.titre, c.introduction, ...c.secteurs.flatMap((s) => [s.libelle, s.usage]), c.lienLibelle].join(
    " ",
  );

describe("contenu propre à la personne", () => {
  it("3 secteurs, chacun avec l'usage de SECTOR_IA_OPPORTUNITIES, lien « Les chiffres du département »", () => {
    const c = construireContenuGeneriqueLocal(entree("alix"))!;
    expect(c.secteurs).toHaveLength(3);
    for (const s of c.secteurs) {
      const ref = SECTOR_IA_OPPORTUNITIES.find((x) => x.labelFr === s.libelle)!;
      expect(s.usage).toBe(ref.opportunityFr);
    }
    expect(c.lienLibelle).toBe(LIBELLE_LIEN_DEPARTEMENT);
    expect(new Set(c.secteurs.map((s) => s.libelle)).size).toBe(3);
  });

  it("même adresse, même contenu (stable)", () => {
    expect(construireContenuGeneriqueLocal(entree("alix"))).toEqual(
      construireContenuGeneriqueLocal(entree("alix")),
    );
  });

  it("au moins 4 tournures d'introduction selon l'adresse", () => {
    expect(NB_INTRODUCTIONS).toBeGreaterThanOrEqual(4);
    const intros = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const c = construireContenuGeneriqueLocal(entree(`slug-${i}`, "Alix"))!;
      intros.add(c.introduction);
    }
    expect(intros.size).toBeGreaterThanOrEqual(4);
  });

  it("aucun chiffre, aucun mot interdit, « Axion-IA.com » en entier, prénom seul, aucun numéro de département", () => {
    for (let i = 0; i < 60; i++) {
      const t = texte(construireContenuGeneriqueLocal(entree(`s${i}`, "Camille", "2A"))!);
      expect(t).not.toMatch(/\d/);
      expect(t).not.toMatch(/apporteur|provisoire|spécialiste|specialiste|expert/i);
      expect(t.replace(/Axion-IA\.com/g, "")).not.toMatch(/Axion-IA/);
      expect(t).toContain("Camille");
    }
  });

  it("ne dit pas que la personne est spécialiste de ces secteurs", () => {
    for (let i = 0; i < 60; i++) {
      const c = construireContenuGeneriqueLocal(entree(`s${i}`))!;
      expect(c.introduction).not.toMatch(
        /spécialis|expert|connaît|maîtris|accompagne (les|des) (entreprises|secteurs)/i,
      );
    }
  });

  it("moins de 2 secteurs connus, département inconnu ou prénom vide : null", () => {
    expect(
      construireContenuGeneriqueLocal({ ...entree("a"), clesSecteurs: [cles[0]!, "inconnu"] }),
    ).toBeNull();
    expect(construireContenuGeneriqueLocal({ ...entree("a"), clesSecteurs: [] })).toBeNull();
    expect(construireContenuGeneriqueLocal({ ...entree("a"), code: "999" })).toBeNull();
    expect(construireContenuGeneriqueLocal({ ...entree("a"), prenom: " " })).toBeNull();
  });

  it("2 secteurs connus : 2 secteurs affichés", () => {
    const c = construireContenuGeneriqueLocal({ ...entree("a"), clesSecteurs: cles.slice(0, 2) })!;
    expect(c.secteurs).toHaveLength(2);
  });
});

const fiche: Fiche = {
  version: 1,
  code: "38",
  secteurs: cles.map((cle) => ({
    cle,
    preuve: {
      url: "https://www.insee.fr/fr/statistiques/1",
      organisme: "Insee",
      extrait: "extrait",
      consulteLe: "2026-12-01",
    },
  })),
  metiers: [],
  villes: [],
  chiffres: [],
} as unknown as Fiche;

function mots(t: string): string[] {
  return t
    .toLowerCase()
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .split(/[^a-zà-ÿ0-9'.-]+/i)
    .filter(Boolean);
}
/** Plus longue suite de mots commune (au-delà de 8 mots = une phrase recopiée). */
function suiteCommune(a: string[], b: string[]): number {
  let max = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      let k = 0;
      while (i + k < a.length && j + k < b.length && a[i + k] === b[j + k]) k++;
      if (k > max) max = k;
    }
  }
  return max;
}

describe("similarité avec la page du département", () => {
  it("aucune phrase de plus de 8 mots commune", () => {
    const dept = mots(
      [
        renderToStaticMarkup(<FicheDepartement fiche={fiche} />),
        titreDepartement("38"),
        phraseReponseDepartement("38", 0),
        phraseReponseDepartement("38", 1),
        phraseReponseDepartement("38", 5),
      ].join(" "),
    );
    for (let i = 0; i < 40; i++) {
      const c = construireContenuGeneriqueLocal(entree(`slug-${i}`, "Alix"))!;
      // L'usage d'un secteur est la phrase du catalogue : elle ne figure pas sur la page du département.
      const perso = mots([c.titre, c.introduction].join(" "));
      expect(suiteCommune(perso, dept)).toBeLessThanOrEqual(8);
      for (const s of c.secteurs) expect(suiteCommune(mots(s.usage), dept)).toBeLessThanOrEqual(8);
    }
  });

  it("deux adresses du même département ne donnent pas le même texte", () => {
    const vus = new Set<string>();
    for (const [slug, prenom] of [
      ["alix", "Alix"],
      ["bruno", "Bruno"],
      ["camille", "Camille"],
      ["dora", "Dora"],
    ] as const) {
      vus.add(texte(construireContenuGeneriqueLocal(entree(slug, prenom))!));
    }
    expect(vus.size).toBe(4);
    // Même prénom, adresses différentes : le texte diffère en général aussi (choix et ordre des secteurs).
    const memes = new Set<string>();
    for (let i = 0; i < 6; i++)
      memes.add(texte(construireContenuGeneriqueLocal(entree(`marie-${i}`, "Marie"))!));
    expect(memes.size).toBeGreaterThan(1);
  });
});

describe("rendu de la section", () => {
  it("serveur, lien vers le département, aucun chiffre", () => {
    const c = construireContenuGeneriqueLocal(entree("alix"))!;
    const html = renderToStaticMarkup(<SectionGeneriqueLocale contenu={c} code="38" />);
    expect(html).toContain("data-generique-locale");
    expect(html).toContain(LIBELLE_LIEN_DEPARTEMENT);
    expect(html).toContain("/implantations/[region]/departement/[code]");
    expect(html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'")).not.toMatch(/\d/);
  });
});
