/**
 * Correction n°2 de la règle de titre unique (PR-1) : chaîne 2027 → porte (B11), publication,
 * mot-clé jugé par B11.
 */
import { describe, expect, it } from "vitest";
import { titrePageAvecVille } from "@/lib/blog/titre-page-ville";
import { contenuPorteDepuisEntree } from "../chaine/branchement/porte-adaptateur";
import type { EntreePorte } from "../chaine/contrat-porte";
import { controlerHabillage } from "../porte-qualite/criteres/habillage";
import { choisirMetaTitre } from "../shared/titre-unique";
import { META_LENGTH } from "../shared/meta-length";
import { LONGUEUR_TITRE } from "../shared/titre-unique";
import { META_TITRE_MAX, META_TITRE_MIN } from "../equipe/edition-seo";
import {
  META_TITRE_MAX_SANS_MARQUE,
  META_TITRE_MIN as MIN_MAJ,
} from "../quality/file-maj-articles";
import { controlerSeoAvantPublication } from "../quality/seo-avant-publication";

const H1 = "Réduire vos délais de paiement clients grâce à l'automatisation";
const entree = (metaTitle: string | undefined): EntreePorte => ({
  contenuId: "c1",
  titre: H1,
  ...(metaTitle === undefined ? {} : { metaTitreBrief: metaTitle }),
  metaDescription: "Une méta-description complète.",
  corps: `<p>Réponse directe.</p><h2>Section</h2><p>Texte.</p>`,
  dossierPreuves: [],
  brief: { requetePrincipale: "délais de paiement", intention: "information" },
  reecrituresFaites: 0,
});

const raisonsMeta = (metaTitle: string | undefined) => {
  const c = contenuPorteDepuisEntree(entree(metaTitle), "blog_article", new Date(0))!;
  return controlerHabillage(c).filter((r) => /titre de la page|metaTitle/i.test(r));
};

describe("1. chaîne 2027 : la porte reçoit le metaTitle", () => {
  it("metaTitle valide : B11 ne le dit plus « à rédiger »", () => {
    const c = contenuPorteDepuisEntree(
      entree("Réduire vos délais de paiement clients"),
      "blog_article",
      new Date(0),
    )!;
    expect(c.champsSupplementaires.metaTitle).toBe("Réduire vos délais de paiement clients");
    expect(raisonsMeta("Réduire vos délais de paiement clients")).toEqual([]);
  });
  it("metaTitle absent : B11 retient « à rédiger »", () => {
    expect(raisonsMeta(undefined).join(" ")).toMatch(/à rédiger/);
  });
  it("metaTitle fort ou promesse du brief : retenu (doctrine), tel quel", () => {
    for (const mt of [
      "Facturation : 3 heures rendues chaque semaine",
      "Devis plus rapides, clients mieux servis",
    ]) {
      const c = choisirMetaTitre({ brief: mt, question: H1, motCle: "facturation devis" });
      if (c.defauts.length === 0 && c.metaTitle) expect(c.metaTitle).toBe(mt);
      else expect(c.source).not.toBe("brief");
    }
    const ok = choisirMetaTitre({
      brief: "Réduire vos délais de paiement clients",
      question: H1,
      motCle: "délais de paiement",
    });
    expect(ok).toMatchObject({
      source: "brief",
      metaTitle: "Réduire vos délais de paiement clients",
    });
  });
});

describe("3. metaTitle vide jamais publié", () => {
  it("titrePageAvecVille : un metaTitle vide ou blanc retombe sur le H1", () => {
    expect(titrePageAvecVille({ metaTitle: "", title: "Mon H1", nomVille: null })).toBe("Mon H1");
    expect(titrePageAvecVille({ metaTitle: "  ", title: "Mon H1", nomVille: null })).toBe("Mon H1");
  });
});

describe("4. mot-clé de B11 : seulement les types à vrai mot-clé", () => {
  const contenu = (type: string) => {
    const c = contenuPorteDepuisEntree(
      entree("Réduire vos délais de paiement clients"),
      type,
      new Date(0),
    )!;
    return controlerHabillage({ ...c, motCle: "comment relancer" });
  };
  it("qa_derived : pas de mot_cle_loin", () => {
    expect(contenu("qa_derived").join(" ")).not.toMatch(/mot-clé principal/);
  });
  it("blog_article : mot-clé jugé", () => {
    expect(contenu("blog_article").join(" ")).toMatch(/mot-clé principal/);
  });
});

describe("8. bornes uniques", () => {
  it("edition-seo et file-maj reprennent LONGUEUR_TITRE", () => {
    expect([META_TITRE_MIN, META_TITRE_MAX]).toEqual([
      LONGUEUR_TITRE.metaTitle.min,
      LONGUEUR_TITRE.metaTitle.max,
    ]);
    expect([MIN_MAJ, META_TITRE_MAX_SANS_MARQUE]).toEqual([
      LONGUEUR_TITRE.metaTitle.min,
      LONGUEUR_TITRE.metaTitle.max,
    ]);
    expect(META_LENGTH.metaTitle.max).toBe(LONGUEUR_TITRE.metaTitle.max);
  });
});

describe("9. refresh exempté du 38-45", () => {
  const base = {
    contentType: "blog_article",
    metaTitle: "Court",
    metaDescription: "",
    bodyHtml: "<p>x</p>",
    motCle: null,
  };
  it("création : longueur refusée ; refresh : exempté", () => {
    const codes = (e: object) => controlerSeoAvantPublication({ ...base, ...e }).map((x) => x.code);
    expect(codes({})).toContain("meta-titre-longueur");
    expect(codes({ miseAJour: true })).not.toContain("meta-titre-longueur");
  });
});
