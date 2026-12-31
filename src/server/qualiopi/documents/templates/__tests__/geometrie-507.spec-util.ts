/** REFONTE-507 — mesurer la mise en page d'un PDF réel : positions des textes, page par page. */
import React from "react";

import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";

export const mm = (v: number): number => (v * 72) / 25.4;
export const LARGEUR_PAGE = 595.28;
export const HAUTEUR_PAGE = 841.89;

export interface Texte {
  str: string;
  /** Bord gauche, et ligne de base comptée depuis le HAUT de la page. */
  x: number;
  y: number;
  l: number;
  corps: number;
}

export interface Rendu {
  buffer: Buffer;
  pages: Texte[][];
  /** Messages « can't wrap » de react-pdf : un bloc insécable trop haut est rogné. */
  alertes: string[];
}

export async function rendre(composant: unknown, props: object): Promise<Rendu> {
  const alertes: string[] = [];
  const avertir = console.warn;
  console.warn = (...a: unknown[]) => {
    alertes.push(a.join(" "));
  };
  let buffer: Buffer;
  try {
    buffer = (
      await renderPdfToBuffer(React.createElement(composant as React.ComponentType<object>, props))
    ).buffer;
  } finally {
    console.warn = avertir;
  }
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const pages: Texte[][] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const textes: Texte[] = [];
    for (const item of (await (await pdf.getPage(p)).getTextContent()).items) {
      if (!("str" in item) || item.str.trim() === "") continue;
      const [, , , d, e, f] = item.transform as number[];
      textes.push({
        str: item.str,
        x: e!,
        y: HAUTEUR_PAGE - f!,
        l: item.width,
        corps: Math.abs(d!),
      });
    }
    pages.push(textes);
  }
  return { buffer, pages, alertes: alertes.filter((a) => /can't wrap/i.test(a)) };
}

/** Une page lue ligne à ligne : les morceaux de même ligne de base, de gauche à droite. */
export function lignes(page: Texte[]): Texte[] {
  const tri = [...page].sort((a, b) => a.y - b.y || a.x - b.x);
  const sortie: Texte[][] = [];
  for (const t of tri) {
    const ligne = sortie.find(
      (l) =>
        Math.abs(l[0]!.y - t.y) < 2 &&
        // Deux colonnes côte à côte ne forment pas une ligne.
        l.some((m) => t.x - (m.x + m.l) < 9 && m.x - (t.x + t.l) < 9),
    );
    if (ligne) ligne.push(t);
    else sortie.push([t]);
  }
  return sortie.map((l) => {
    const m = l.sort((a, b) => a.x - b.x);
    const fin = Math.max(...m.map((t) => t.x + t.l));
    return { ...m[0]!, str: m.map((t) => t.str).join(""), l: fin - m[0]!.x };
  });
}

/** Deux textes d'une même page qui s'impriment l'un sur l'autre. */
export function chevauchements(page: Texte[]): string[] {
  const hors = page.filter((t) => t.corps < 40); // les filigranes traversent la page, c'est voulu
  const fautes: string[] = [];
  for (let i = 0; i < hors.length; i++) {
    for (let j = i + 1; j < hors.length; j++) {
      const a = hors[i]!;
      const b = hors[j]!;
      const dx = Math.min(a.x + a.l, b.x + b.l) - Math.max(a.x, b.x);
      const dy = Math.abs(a.y - b.y);
      if (dx > 1.5 && dy < 0.55 * Math.min(a.corps, b.corps)) fautes.push(`${a.str} / ${b.str}`);
    }
  }
  return fautes;
}

export function horsPage(page: Texte[]): string[] {
  return page
    .filter(
      (t) =>
        t.corps < 40 &&
        (t.x < 0 || t.x + t.l > LARGEUR_PAGE - mm(8) || t.y < 0 || t.y > HAUTEUR_PAGE - mm(3)),
    )
    .map((t) => t.str);
}

/**
 * Textes du CORPS descendus dans la zone du pied : sous la limite de la page (marge basse comptée
 * depuis le bas) alors qu'ils n'appartiennent pas au pied. `pied` : tout ce que le pied imprime.
 */
export function surLePied(page: Texte[], pied: string, margeBasse = mm(24)): string[] {
  const limite = HAUTEUR_PAGE - margeBasse + 1;
  const connu = pied.replace(/\s+/g, "");
  return page
    .filter((t) => t.corps < 40 && t.y > limite)
    .filter((t) => !connu.includes(t.str.replace(/Page\s*\d+\s*\/\s*\d+/, "").replace(/\s+/g, "")))
    .map((t) => t.str);
}
