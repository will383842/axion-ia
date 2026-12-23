/**
 * Hauteur du texte réservée avant l'arrivée de la police (fiche 77). Les nombres de lignes attendus ont été relevés dans
 * Chromium, police chargée, sur les vraies fiches.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import mesures from "../chasses-polices.json";
import {
  compterLignes,
  ECHELLES,
  geometrie,
  LARGEUR_BREF,
  LARGEUR_PARAGRAPHE,
  mots,
  placer,
  reserveDesLignes,
} from "../lignes-reservees";
import { decouperInsecables } from "../typographie";

const lire = (chemin: string) => readFileSync(join(process.cwd(), chemin), "utf8");
const resume = (texte: string) =>
  mots(decouperInsecables(texte).map((m) => ({ ...m, face: "manrope500" as const })));

/** Réserve du premier sélecteur demandé, à une largeur de page. */
function reserve(css: string, selecteur: string, page: number) {
  let lignes = 1;
  let largeur = "";
  for (const [, min, sel, regle] of css.matchAll(
    /@container fiche \(min-width:(\d+)px\)\{([^{]+)\{([^}]*)\}\}/g,
  )) {
    if (sel !== selecteur || Number(min) > page) continue;
    lignes = Number(/min-height:(\d+)lh/.exec(regle!)![1]);
    largeur = /max-width:([^;]+)/.exec(regle!)?.[1] ?? "";
  }
  return { lignes, largeur };
}

describe("hauteur réservée aux textes d'une page d'image", () => {
  const css = reserveDesLignes({
    titre: { avant: "Prendre de l'avance avant ses ", accent: "concurrents", apres: "" },
    bref: "À Toulon, le coaching individuel d'Axion-IA.com aide un praticien libéral. Le but : alléger la gestion de ses rendez-vous, sur son propre agenda.",
    paragraphes: ["Court.", "Une phrase bien plus longue. ".repeat(6).trim()],
  });

  it("réserve plus de lignes au téléphone étroit qu'au large, et autant qu'à l'écran", () => {
    expect(reserve(css, ".p27 .gf-bref", 390).lignes).toBe(4);
    expect(reserve(css, ".p27 .gf-bref", 320).lignes).toBeGreaterThanOrEqual(5);
    expect(reserve(css, ".p27 .gf-bref", 768).lignes).toBeLessThan(4);
    expect(reserve(css, "#hero-heading", 390).lignes).toBeGreaterThan(1);
  });

  it("ne réserve la hauteur des paragraphes qu'à l'ordinateur, où ils sont ouverts", () => {
    const p = ".p27 #description .gf-dedans>p:nth-of-type(2)";
    expect(reserve(css, p, 390).lignes).toBe(1);
    expect(reserve(css, p, 1440).lignes).toBeGreaterThan(2);
    expect(css).not.toContain("nth-of-type(1)");
    // Un paragraphe qui porte la marque a aussi des règles au téléphone : la largeur seule, jamais une hauteur.
    const marque = reserveDesLignes({
      titre: { avant: "Titre", accent: "", apres: "" },
      bref: "Court.",
      paragraphes: [
        "Dans un cabinet de conseil, avec Axion-IA.com, on regarde d'abord ce que fait chaque poste, puis un assistant prépare le tri. Vos équipes relisent avec Axion-IA.com chaque proposition.",
      ],
    });
    const etroites = [
      ...marque.matchAll(/min-width:(\d+)px\)\{\.p27 #desc[^{]*\{([^}]*)\}/g),
    ].filter(([, min]) => Number(min) < 1007);
    expect(etroites.length).toBeGreaterThan(0);
    for (const [, , regle] of etroites) expect(regle).toMatch(/^max-width:[\d.]+em$/);
  });

  it("le mot d'accent reste en place : les deux polices coupent le titre aux mêmes mots", () => {
    const morceaux = (
      face: "manrope800" | "repliGras",
      accent: "frauncesItalique400" | "repliItalique",
    ) =>
      mots([
        { texte: "Automatiser la publication de vos ", face, espacement: -0.04 },
        { texte: "contenus", face: accent, espacement: -0.01, marge: 0.04, bloque: true },
      ]);
    const vraie = morceaux("manrope800", "frauncesItalique400");
    const repli = morceaux("repliGras", "repliItalique");
    for (const page of [360, 390, 412, 1280, 1440]) {
      const large = geometrie(page).colonne / geometrie(page).titre;
      const p = placer(vraie, large, true, repli);
      expect(compterLignes(vraie, p.largeur ?? large)).toBe(p.lignes);
      expect(compterLignes(repli, p.largeur ?? large)).toBe(p.lignes);
    }
  });

  it("le titre ne tient pas à un cheveu : un navigateur qui mesure 2 % plus large garde ses lignes", () => {
    // « Factures à ressaisir : » n'avait que 0,7 px de reste à 390 px : quatre lignes au lieu de trois en CI.
    const titre = (
      face: "manrope800" | "repliGras",
      accent: "frauncesItalique400" | "repliItalique",
    ) =>
      mots([
        {
          texte: "Factures à ressaisir\u00a0: alléger la paperasse du ",
          face,
          espacement: -0.04,
        },
        { texte: "bureau", face: accent, espacement: -0.01, marge: 0.04, bloque: true },
      ]);
    const vraie = titre("manrope800", "frauncesItalique400");
    const repli = titre("repliGras", "repliItalique");
    for (const page of [320, 360, 375, 390, 412]) {
      const large = geometrie(page).colonne / geometrie(page).titre;
      const p = placer(vraie, large, true, repli);
      expect(p.lignes).toBe(3);
      for (const police of [vraie, repli])
        expect(compterLignes(police, p.largeur! / 1.02), `page de ${page} px`).toBe(3);
    }
  });

  it("ne contient que des règles, jamais le texte de la fiche", () => {
    expect(css).not.toMatch(/[<\\"']|Toulon/);
  });
});

describe("nom de marque jamais coupé, sans `<span>`", () => {
  it("aucune ligne ne finit au milieu d'« Axion-IA.com », à toutes les largeurs", () => {
    const texte = resume(
      "Pour maîtriser ses coûts, une entreprise peut confier des tâches répétitives à l'IA, avec l'accompagnement d'Axion-IA.com.",
    );
    const iMarque = texte.findIndex((m) => m.soude);
    expect(iMarque).toBeGreaterThan(0);
    let evitees = 0;
    for (let large = 12; large <= LARGEUR_BREF; large += 0.05) {
      const { largeur } = placer(texte, large, false);
      const coupee = (l: number) => {
        let debut = texte[0]!.debut;
        for (const [i, m] of texte.entries()) {
          if (i === 0 || m.fin - debut <= l) continue;
          if (i === iMarque + 1) return true;
          debut = m.debut;
        }
        return false;
      };
      if (coupee(large)) evitees++;
      expect(coupee(largeur ?? large)).toBe(false);
    }
    // Témoin : sans le réglage, la marque serait bien coupée à certaines largeurs.
    expect(evitees).toBeGreaterThan(0);
  });

  it("ne laisse pas un mot seul sur la dernière ligne quand il peut l'éviter", () => {
    const texte = resume("Une petite équipe relit chaque brouillon avant de le faire partir.");
    const plein = 0.999 * (texte.at(-2)!.fin - texte[0]!.debut) + 0.2;
    expect(compterLignes(texte, plein)).toBe(2);
    const p = placer(texte, plein, false);
    expect(p.lignes).toBe(2);
    expect(p.largeur).toBeLessThan(plein * 0.9);
  });
});

describe("accord avec les polices et les feuilles", () => {
  it("les largeurs de lettres viennent des fichiers de police actuels (sinon : mesurer-polices.py)", () => {
    for (const [fichier, empreinte] of Object.entries(mesures.empreintes))
      expect(
        createHash("sha256")
          .update(readFileSync(join(process.cwd(), fichier)))
          .digest("hex"),
      ).toBe(empreinte);
  });

  it("les tailles du calcul sont celles de la feuille", () => {
    const fiche = lire("public/refonte/pages/galerie-fiche.css");
    const socle = lire("public/refonte/socle-2027.css");
    expect(fiche).toContain("container: fiche / inline-size;");
    expect(fiche).toContain("font-size: clamp(1.875rem, 1.2rem + 2.9cqi, 2.5rem);");
    expect(fiche).toContain("font-size: clamp(2.375rem, 0.9rem + 2.3cqi, 3.25rem);");
    expect(fiche).toContain("gap: clamp(48px, 4.5cqi, 72px);");
    expect(fiche).toContain("grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);");
    expect(fiche).toMatch(
      new RegExp(`\\.gf-bref \\{[^}]*max-width: ${LARGEUR_BREF}em;[^}]*font-size: 1\\.1875rem;`),
    );
    expect(fiche).toMatch(/\.gf-bref \{\s*margin-top: 22px;\s*font-size: 1\.3125rem;/);
    expect(fiche).toMatch(new RegExp(`#droits > p \\{\\s*max-width: ${LARGEUR_PARAGRAPHE}em;`));
    expect(fiche).toMatch(
      new RegExp(`font-weight: 600 800;\\s*size-adjust: ${ECHELLES.repliGras! * 100}%;`),
    );
    expect(lire("src/app/globals.css")).toContain(
      `size-adjust: ${ECHELLES.repliItalique! * 100}%;`,
    );
    // Petit téléphone (moins de 380 px de page) : titre à 28 px, résumé à 17 px, des deux côtés.
    expect(fiche).toMatch(
      /@container fiche \(max-width: 379\.98px\) \{\s*\.p27 \.gf-intro \.p27-h \{\s*font-size: 1\.75rem;\s*\}\s*\.p27 \.gf-bref \{\s*font-size: 1\.0625rem;/,
    );
    for (const page of [320, 360, 379])
      expect(geometrie(page)).toMatchObject({ titre: 28, bref: 17 });
    for (const page of [380, 390]) expect(geometrie(page).bref).toBe(19);
    expect(geometrie(380).titre).toBeCloseTo(30.22);
    // Une largeur en `ch` change avec la police : elle ramènerait le saut.
    expect(fiche).not.toMatch(/max-width: \d+ch/);
    for (const l of ["1320px", "1400px", "1520px"]) expect(socle).toContain(`--container: ${l};`);
    for (const g of ["16px", "32px", "48px"]) expect(socle).toContain(`--gutter: ${g};`);
    expect(socle).toMatch(/\.p27-h \{[^}]*letter-spacing: -0\.04em;/);
    expect(socle).toMatch(/\.p27-acc \{[^}]*letter-spacing: -0\.01em;/);
    // Relevé à l'écran : colonne de 358 px à 390, de 551 px à 1 440.
    expect(geometrie(390).colonne).toBe(358);
    expect(geometrie(390).titre).toBeCloseTo(30.51);
    expect(Math.round(geometrie(1440).colonne)).toBe(551);
  });
});
