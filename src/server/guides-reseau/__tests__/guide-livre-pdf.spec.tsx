// @vitest-environment node
// L1 — moteur « livre » (schéma v2), INERTE : rendu RÉEL (@react-pdf) de la fixture complète, pagination stable sur
// les deux passes du sommaire, texte extrait propre, aucun réglage global de coupure de mots.
import { describe, it, expect } from "vitest";
import { readFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  lireLivre,
  empreinteLivre,
  jsonCanoniqueLivre,
  totalCaracteresLivre,
  textesLivre,
  livreDepuisV1,
  BORNES_LIVRE_V2,
  type ContenuLivre,
} from "../contenu-livre";
import {
  rendreLivrePdfDetail,
  cellulesMotif,
  octetsDuMotif,
  taillePoliceTitre,
  MOTIF,
} from "../guide-livre-pdf";
import { LIEN_CONTACT } from "../guide-pdf";
import { motInterditDans } from "../mots-interdits-guide";

const fixture = JSON.parse(
  readFileSync(join(__dirname, "fixtures", "guide-livre-v2.json"), "utf8"),
) as { sha256Texte: string; contenu: unknown };

const lu = lireLivre(fixture.contenu);
if (!lu.ok) throw new Error("fixture v2 invalide");
const livre: ContenuLivre = lu.livre;
const CODE = "gde-livre-essai-01";

function texteDuPdf(pdf: Buffer): string | null {
  if (spawnSync("pdftotext", ["-v"]).error) return null;
  const f = join(mkdtempSync(join(tmpdir(), "livre-")), "g.pdf");
  writeFileSync(f, pdf);
  return execFileSync("pdftotext", ["-layout", f, "-"]).toString("utf8");
}

describe("contenu livre v2 — forme, canonique, empreinte", () => {
  it("la fixture est valide, dense (28 000 caractères ou plus) et sans chiffres", () => {
    expect(totalCaracteresLivre(livre)).toBeGreaterThanOrEqual(BORNES_LIVRE_V2.totalCarMin);
    expect(totalCaracteresLivre(livre)).toBeLessThanOrEqual(BORNES_LIVRE_V2.totalCarMax);
    expect(livre.chiffres).toHaveLength(0);
    expect(textesLivre(livre).some((t) => /\d/.test(t.replace(/^2026$/, "")))).toBe(false);
  });

  it("l'empreinte de la fixture est celle du fichier (dérive = test rouge)", () => {
    expect(empreinteLivre(livre)).toBe(fixture.sha256Texte);
    expect(empreinteLivre(livre)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("JSON canonique stable : clés dans l'ordre du schéma, NFC", () => {
    const json = jsonCanoniqueLivre(livre);
    expect(json).toBe(jsonCanoniqueLivre(JSON.parse(JSON.stringify(livre)) as ContenuLivre));
    expect(Object.keys(JSON.parse(json))).toEqual([
      "schema",
      "titre",
      "sousTitre",
      "edition",
      "promesse",
      "pourQui",
      "resume",
      "chiffres",
      "diagnostic",
      "chapitres",
      "exemplesMetiers",
      "modeles",
      "checklist",
      "erreurs",
      "plan30",
      "faq",
      "glossaire",
      "conclusion",
    ]);
    const decompose = { ...livre, titre: "Automatiser vos dévis" };
    expect(jsonCanoniqueLivre(decompose)).toContain("dévis".normalize("NFC"));
  });

  it("schéma strict : clé inconnue, bornes et total refusés", () => {
    const brut = fixture.contenu as Record<string, unknown>;
    expect(lireLivre({ ...brut, extra: 1 }).ok).toBe(false);
    expect(lireLivre({ ...brut, schema: 1 }).ok).toBe(false);
    expect(lireLivre({ ...brut, titre: "x".repeat(91) }).ok).toBe(false);
    expect(lireLivre({ ...brut, chapitres: livre.chapitres.slice(0, 3) }).ok).toBe(false);
    expect(lireLivre({ ...brut, resume: livre.resume.slice(0, 2) }).ok).toBe(false);
    expect(lireLivre({ ...brut, edition: "26" }).ok).toBe(false);
    expect(lireLivre({ ...brut, conclusion: "a\nb" }).ok).toBe(false);
    // Total trop court : on vide la matière tout en gardant les bornes de forme.
    const court = {
      ...livre,
      chapitres: livre.chapitres.map((c) => ({ ...c, paragraphes: c.paragraphes.slice(0, 2) })),
    };
    expect(lireLivre(court).ok).toBe(false);
  });

  it("la fixture passe les règles de mots interdits (texte libre)", () => {
    expect(motInterditDans(textesLivre(livre))).toBeNull();
  });
});

describe("rendu du livre (fixture complète)", () => {
  it("12 à 20 pages, mêmes pages aux deux passes, sommaire renseigné", async () => {
    const t0 = Date.now();
    const r = await rendreLivrePdfDetail(livre, CODE);
    const duree = Date.now() - t0;
    expect(r.pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(r.pagesPasse2).toBeGreaterThanOrEqual(12);
    expect(r.pagesPasse2).toBeLessThanOrEqual(20);
    expect(r.pagesPasse1).toBe(r.pagesPasse2);
    // 2 passes de 20 pages au plus : bien en dessous du délai de rendu de la fabrique (60 s).
    expect(duree).toBeLessThan(60_000);
    // Chaque chapitre est noté, dans l'ordre, après la couverture.
    const pages = livre.chapitres.map((_, i) => r.numeros[`ch${i}`]);
    expect(pages.every((p) => typeof p === "number" && p >= 3)).toBe(true);
    expect([...pages].sort((a, b) => a! - b!)).toEqual(pages);
    expect(new Set(pages).size).toBe(pages.length);
    // Date de création fixe : rendu reproductible.
    const r2 = await rendreLivrePdfDetail(livre, CODE);
    expect(r2.pdf.equals(r.pdf)).toBe(true);
    expect(r.pdf.length).toBeLessThan(5 * 1024 * 1024);

    const brut = texteDuPdf(r.pdf);
    if (brut === null) return; // pdftotext absent : contrôles de texte ignorés
    const t = brut.replace(/\s+/g, " ");
    expect(t).not.toMatch(/Grenoble/i);
    expect(t).not.toContain("/reserver");
    expect(t).not.toMatch(/Aucun gain garanti/i);
    expect(t).not.toMatch(/€/);
    expect(t.replace(/\s/g, "").toLowerCase()).toContain("guidepratique·collectionaxion-ia.com");
    expect(t).toContain("Automatiser vos devis avec l'IA");
    expect(t).toContain("Partout en France");
    expect(t).toContain("Édition 2026");
    expect(t).toContain("Sommaire");
    expect(t).toContain("Faites le point");
    expect(t).toContain("Modèle à copier");
    expect(t).toContain("Pour aller plus loin");
    expect(t).toContain(LIEN_CONTACT);
    expect(t).toMatch(/Page \d+ \/ \d+/);
    // « En chiffres » absente quand le livre n'a pas de chiffres.
    expect(t).not.toContain("En chiffres");
    // Les 5 chapitres sont numérotés dans le texte.
    for (const n of ["01", "02", "03", "04", "05"]) expect(t).toContain(n);
    expect(r.pdf.toString("latin1")).toContain(LIEN_CONTACT);
  }, 120_000);

  it("« En chiffres » apparaît quand des chiffres existent", async () => {
    const avec: ContenuLivre = {
      ...livre,
      chiffres: [
        {
          ref: "ref-essai",
          valeur: "6 sur 10",
          libelle: "Valeur d'essai pour la page des chiffres",
          source: "Source d'essai",
          url: "https://www.insee.fr/",
          datePublication: "2025-06-01",
        },
      ],
    };
    const r = await rendreLivrePdfDetail(avec, CODE);
    expect(r.pagesPasse1).toBe(r.pagesPasse2);
    const brut = texteDuPdf(r.pdf);
    if (brut === null) return;
    expect(brut).toContain("En chiffres");
    expect(brut).toContain("6 sur 10");
  }, 120_000);

  it("un guide v1 mis en forme de livre se rend (sans pages vides inventées)", async () => {
    const v1 = {
      titre: "Le plan en trois étapes",
      sections: [
        {
          titre: "Pourquoi",
          paragraphes: ["Un premier paragraphe, avec é è à."],
          puces: ["Une puce", "Une autre"],
        },
        { titre: "Comment", paragraphes: ["Un second paragraphe."], puces: [] },
      ],
    };
    const l = livreDepuisV1(v1, "2026");
    expect(l.chapitres).toHaveLength(2);
    expect(l.chapitres[0]!.aRetenir).toEqual(["Une puce", "Une autre"]);
    const r = await rendreLivrePdfDetail(l, "gde-essai-01");
    // couverture + sommaire + 2 chapitres + 4e de couverture
    expect(r.pagesPasse2).toBe(5);
    expect(r.pagesPasse1).toBe(5);
  }, 60_000);
});

describe("couverture", () => {
  it("motif déterministe : 24 cellules, opacités de 0,15 à 0,6, deux couleurs", () => {
    const a = cellulesMotif(CODE);
    const b = cellulesMotif(CODE);
    expect(a).toEqual(b);
    expect(a).toHaveLength(MOTIF.colonnes * MOTIF.lignes);
    for (const c of a) {
      expect(c.opacite).toBeGreaterThanOrEqual(0.15);
      expect(c.opacite).toBeLessThanOrEqual(0.6);
      expect(["#faf8f3", "#e9a487"]).toContain(c.couleur);
      expect(c.d).toMatch(/^M /);
    }
    expect(cellulesMotif("un-autre-code")).not.toEqual(a);
    expect(octetsDuMotif(CODE, 100)).toHaveLength(100);
  });

  it("taille du titre adaptative : 54 / 44 / 36 pt", () => {
    expect(taillePoliceTitre("x".repeat(30))).toBe(54);
    expect(taillePoliceTitre("x".repeat(31))).toBe(44);
    expect(taillePoliceTitre("x".repeat(60))).toBe(44);
    expect(taillePoliceTitre("x".repeat(61))).toBe(36);
  });
});

describe("coupure des mots", () => {
  it("aucun réglage GLOBAL : la coupure est posée sur chaque texte, localement", () => {
    const source = readFileSync(join(__dirname, "..", "guide-livre-pdf.tsx"), "utf8");
    const global = ["register", "Hyphenation", "Callback"].join("");
    expect(source).not.toContain(global);
    expect(source).toContain("hyphenationCallback={SANS_COUPURE}");
    const contenu = readFileSync(join(__dirname, "..", "contenu-livre.ts"), "utf8");
    expect(contenu).not.toContain(global);
  });
});
