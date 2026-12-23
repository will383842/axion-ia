/**
 * Vérification v2027 : quatre écrans (valable, remplacé, annulé, introuvable), un seul H1, aucune couleur en dur,
 * jamais de vert ni de coche hors du document valable, page `noindex`.
 */
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../../../not-found", () => ({ default: () => null }));

import { metadata as metaIntrouvable, default as AttestationIntrouvable } from "../not-found";
import { metadata } from "../page";
import { Introuvable2027 } from "../_v2027/Introuvable";
import { Verification2027, type DonneesVerification } from "../_v2027/Verification";

const donnees = (statut: DonneesVerification["statut"]): DonneesVerification => ({
  statut,
  typeLabel: "Attestation de fin de formation",
  numero: "ATT-EXEMPLE-0001",
  emisLe: "12 mars 2027",
  copie: false,
  annuleLe: statut === "annule" ? "20 mars 2027" : null,
  annuleMotif: statut === "annule" ? "Motif d’exemple" : null,
  remplaceePar: statut === "valide" ? null : "ATT-EXEMPLE-0002",
  formation: { titre: "Formation exemple", date: "1 mars 2027" },
  stagiaire: "Prénom N.",
});
const sansStyle = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, "");
const rendu = (s: DonneesVerification["statut"]) =>
  sansStyle(renderToStaticMarkup(<Verification2027 d={donnees(s)} />));
const ecrans = {
  valide: rendu("valide"),
  remplace: rendu("remplace"),
  annule: rendu("annule"),
  introuvable: sansStyle(renderToStaticMarkup(<Introuvable2027 />)),
};
const ATTENDU = {
  valide: "Document authentique",
  remplace: "Document remplacé",
  annule: "Document annulé",
  introuvable: "Document introuvable",
} as const;
const COULEUR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/;

describe("vérification v2027", () => {
  it("chaque état a son message, et seulement le sien", () => {
    for (const [etat, html] of Object.entries(ecrans))
      for (const [autre, texte] of Object.entries(ATTENDU))
        expect(html.includes(texte), `${etat} / ${texte}`).toBe(etat === autre);
    expect(ecrans.annule).toContain('role="alert"');
    expect(ecrans.introuvable).not.toMatch(/faux/i);
  });

  it("un seul H1, puis des H2 : le statut est un titre", () => {
    for (const [etat, html] of Object.entries(ecrans)) {
      const niveaux = [...html.matchAll(/<h([1-6])[ >]/g)].map((m) => m[1]);
      expect(niveaux, etat).toEqual(["1", "2", "2"]);
      expect(html, etat).toContain("<h1>Vérification de <em>document</em></h1>");
    }
  });

  it("chaque écran a son illustration ; le vert reste réservé au document valable", () => {
    for (const [etat, html] of Object.entries(ecrans)) {
      expect(html.match(/class="us-scene"/g), etat).toHaveLength(1);
      expect(/--color-pep-vert/.test(html), etat).toBe(etat === "valide");
      expect(/class="(?:bande|tag) ok"/.test(html), etat).toBe(etat === "valide");
    }
  });

  it("aucune couleur en dur dans les sources ni dans le rendu ; aucun JavaScript client", () => {
    const dossier = resolve(__dirname, "../_v2027");
    for (const f of readdirSync(dossier)) {
      const src = readFileSync(resolve(dossier, f), "utf8");
      expect(src, f).not.toMatch(COULEUR);
      expect(src, f).not.toMatch(/["']use client["']/);
    }
    for (const [etat, html] of Object.entries(ecrans))
      for (const m of html.matchAll(/\b(?:fill|stroke|style|color)="([^"]*)"/g))
        expect(m[1], etat).not.toMatch(COULEUR);
  });

  it("les numéros de document ne se coupent pas ; une issue est proposée quand la pièce ne fait pas foi", () => {
    expect(ecrans.valide).toContain('<span class="nw">ATT-EXEMPLE-0001</span>');
    for (const etat of ["remplace", "annule", "introuvable"] as const)
      expect(ecrans[etat], etat).toMatch(/class="btn[^"]*"[^>]*href="\/fr\/contact"/);
  });

  it("noindex ; titre ≤ 60 signes marque comprise, description ≤ 150", () => {
    for (const m of [metadata, metaIntrouvable]) {
      expect(m.robots).toEqual({ index: false, follow: false });
      expect(`${String(m.title)} · Axion-IA.com`.length).toBeLessThanOrEqual(60);
      expect(m.alternates).toEqual({});
    }
    expect(metadata.description!.length).toBeLessThanOrEqual(150);
  });

  it("jeton inconnu : `not-found.tsx` rend l'état « introuvable »", async () => {
    expect(renderToStaticMarkup(await AttestationIntrouvable())).toContain("Document introuvable");
  });
});
