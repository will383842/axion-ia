/**
 * OUTIL DE TEST (non importé par le code de production) — lots PDF de la refonte 2027.
 *
 * Compare le CORPS de deux pièces (actuelle et v2027) : le texte sans l'en-tête ni le pied de leurs
 * pages, puis, à part, les propriétés de chaque page (docTitle, docNumber, estCopie, estSpecimen…).
 * Le cadre retiré du texte ne doit pas masquer une dérive : un titre, un numéro ou un drapeau de page
 * qui changerait entre l'ancienne et la nouvelle pièce fait échouer le test.
 */

import React from "react";
import { expect } from "vitest";
import { collectPdfText } from "@/server/qualiopi/documents/collect-pdf-text";
import { QualiopiPage as QualiopiPageV1 } from "@/server/qualiopi/documents/base-layout";
import { PageCharte as PageCharteV1 } from "@/server/qualiopi/documents/charte/v1";
import { PageCharte as PageCharteV2 } from "@/server/qualiopi/documents/charte/v2";
import { QualiopiPage as QualiopiPageFactureV2 } from "../cadre-v2-facture";

const TYPES_PAGE: ReadonlySet<unknown> = new Set([
  QualiopiPageV1,
  PageCharteV1,
  PageCharteV2,
  QualiopiPageFactureV2,
]);

/** Propriétés de chaque page de la pièce (les composants-fonctions purs sont invoqués). */
export function proprietesDesPages(
  node: React.ReactNode,
  sortie: Record<string, unknown>[] = [],
): Record<string, unknown>[] {
  if (Array.isArray(node)) node.forEach((n) => proprietesDesPages(n, sortie));
  else if (React.isValidElement(node)) {
    const e = node as React.ReactElement<Record<string, unknown>>;
    if (TYPES_PAGE.has(e.type)) sortie.push({ type: e.type, ...e.props });
    else if (typeof e.type === "function") {
      proprietesDesPages((e.type as (p: unknown) => React.ReactNode)(e.props), sortie);
    } else proprietesDesPages(e.props.children as React.ReactNode, sortie);
  }
  return sortie;
}

/** Propriétés de page hors type de composant et enfants : ce qui doit rester égal d'une charte à l'autre. */
export function proprietesSansTypeNiEnfants(doc: React.ReactElement): Record<string, unknown>[] {
  return proprietesDesPages(doc).map(({ type: _t, children: _c, ...reste }) => reste);
}

const MARQUEUR = "§§CORPS§§";

/** Texte de la pièce sans l'en-tête ni le pied de ses pages ; la puce « • » (décor en v2) est retirée. */
export function texteCorps(doc: React.ReactElement): string {
  const pages = proprietesDesPages(doc);
  expect(pages.length, "au moins une page").toBeGreaterThanOrEqual(1);
  let texte = collectPdfText(doc);
  for (const { type, children: _enfants, ...props } of pages) {
    const cadre = collectPdfText(
      React.createElement(type as React.ComponentType<Record<string, unknown>>, props, MARQUEUR),
    );
    const [entete = "", pied = ""] = cadre.split(MARQUEUR);
    const debut = texte.indexOf(entete);
    expect(debut, "en-tête de page retrouvé").toBeGreaterThanOrEqual(0);
    texte = texte.slice(0, debut) + texte.slice(debut + entete.length);
    if (pied.trim() !== "") {
      const fin = texte.lastIndexOf(pied);
      expect(fin, "pied de page retrouvé").toBeGreaterThanOrEqual(0);
      texte = texte.slice(0, fin) + texte.slice(fin + pied.length);
    }
  }
  return texte.replace(/•/g, " ");
}
