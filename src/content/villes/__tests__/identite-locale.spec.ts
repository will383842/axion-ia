/**
 * Repères d'identité locale (champ optionnel `identite` des fiches) : garde-fous de
 * docs/villes/CONSIGNES.md et IDENTITE.md, sur les fiches enregistrées ET celles en attente.
 */
import { describe, expect, it } from "vitest";

import { FICHES_LOCALES } from "@/content/villes/fiches-locales";
import { FICHES_EN_ATTENTE } from "@/content/villes/fiches-locales/en-attente";
import { villePasseLaPorte } from "@/content/villes/qualite-indexation";
import { VILLES_INDEXEES } from "@/content/villes/villes-indexees";

const AVEC = Object.values({ ...FICHES_LOCALES, ...FICHES_EN_ATTENTE }).filter((f) => f.identite);
/** Fiches enregistrées portant des repères : elles sont indexées et passent la porte. */
const ENREGISTREES_AVEC = Object.values(FICHES_LOCALES).filter((f) => f.identite);
/** Les vingt villes de l'intégration du 2026-12-03 ; Grenoble (ville du siège, fiche à part) en est exclue. */
const FICHES_NOUVELLES =
  Object.values(FICHES_EN_ATTENTE).length +
  ENREGISTREES_AVEC.filter((f) => f.slug !== "grenoble").length;

/** Interdit sur toute fiche sauf celle de Grenoble, dont c'est la page. */
const NOM_SIEGE = /grenoble/i;

const INTERDITS: ReadonlyArray<RegExp> = [
  /garanti/i,
  /cabinet/i,
  /g[ée]n[ée]r[ée] par (l['’])?ia/i,
  /nimes-aeroport/i,
  /nos consultants/i,
  /\bprix\b/i,
  /frais/i,
  /temps de (trajet|d[ée]placement)/i,
];

describe("identité locale des fiches", () => {
  it("les nouvelles villes (vingt au moins) portent des repères, au moins deux paragraphes chacune", () => {
    expect(FICHES_NOUVELLES).toBeGreaterThanOrEqual(20); // plancher : le nombre de fiches à repères croît avec les lots
    const slugs = AVEC.map((f) => f.slug);
    expect(slugs.length).toBeGreaterThanOrEqual(20);
    for (const f of AVEC) expect(f.identite!.paragraphes.length, f.slug).toBeGreaterThanOrEqual(2);
  });

  it("chaque paragraphe a des sources https et une date de consultation récente", () => {
    for (const f of AVEC) {
      expect(f.identite!.consulteLe >= "2026-11-01", f.slug).toBe(true);
      for (const p of f.identite!.paragraphes) {
        expect(p.sources.length, f.slug).toBeGreaterThanOrEqual(1);
        for (const u of p.sources) expect(new URL(u).protocol, `${f.slug} ${u}`).toBe("https:");
      }
    }
  });

  it("aucun mot interdit, aucun milliers sans espace insécable", () => {
    for (const f of AVEC) {
      for (const { texte } of f.identite!.paragraphes) {
        for (const re of f.slug === "grenoble" ? INTERDITS : [NOM_SIEGE, ...INTERDITS])
          expect(re.test(texte), `${f.slug} : ${re}`).toBe(false);
        expect(/\d \d{3}(?!\d)/.test(texte), `${f.slug} : espace simple dans un nombre`).toBe(
          false,
        );
      }
    }
  });

  it("aucun paragraphe n'est repris à l'identique sur une autre ville", () => {
    const vus = new Map<string, string>();
    for (const f of AVEC)
      for (const { texte } of f.identite!.paragraphes) {
        expect(vus.has(texte), `${f.slug} / ${vus.get(texte)}`).toBe(false);
        vus.set(texte, f.slug);
      }
  });
});

describe("fiches en attente : elles ne sont pas indexées", () => {
  it("aucune fiche en attente n'est dans FICHES_LOCALES ni dans la liste des villes indexées", () => {
    for (const slug of Object.keys(FICHES_EN_ATTENTE)) {
      expect(slug in FICHES_LOCALES, slug).toBe(false);
      expect(VILLES_INDEXEES.has(slug), slug).toBe(false);
    }
  });

  it("chaque fiche enregistrée parmi les vingt nouvelles passe la porte de qualité", () => {
    expect(ENREGISTREES_AVEC.length).toBeGreaterThan(0);
    for (const { slug } of ENREGISTREES_AVEC) {
      expect(villePasseLaPorte(slug), slug).toBe(true);
      expect(VILLES_INDEXEES.has(slug), slug).toBe(true);
    }
  });
});
