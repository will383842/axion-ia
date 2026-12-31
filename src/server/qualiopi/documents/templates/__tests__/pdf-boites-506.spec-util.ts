/** Relecture géométrique d'un PDF (REFONTE-506) : boîtes d'encre, recouvrements, mots hors page. */
import { getDocumentProxy } from "unpdf";

export interface Boite {
  texte: string;
  page: number;
  x0: number;
  x1: number;
  /** Ligne de base, depuis le HAUT de la page. */
  base: number;
  corps: number;
}

export interface Relecture {
  boites: Boite[];
  pages: number;
  largeur: number;
  hauteur: number;
}

export async function relire(pdf: Buffer): Promise<Relecture> {
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const out: Boite[] = [];
  let largeur = 0;
  let hauteur = 0;
  for (let p = 1; p <= doc.numPages; p += 1) {
    const page = await doc.getPage(p);
    [, , largeur, hauteur] = page.view as [number, number, number, number];
    for (const item of (await page.getTextContent()).items) {
      if (!("str" in item) || item.str.trim() === "") continue;
      const [a, b, , , e, f] = item.transform as number[];
      // Filigranes (COPIE, SPÉCIMEN) : inclinés, ils recouvrent exprès.
      if (Math.abs(b!) > 0.01) continue;
      out.push({
        texte: item.str,
        page: p,
        x0: e!,
        x1: e! + item.width,
        base: hauteur - f!,
        corps: Math.abs(a!),
      });
    }
  }
  return { boites: out, pages: doc.numPages, largeur, hauteur };
}

/** Des chiffres n'ont pas de jambage (cachet « 14 » au-dessus de « heures »). */
const jambage = (t: Boite): number => (/^\d+$/.test(t.texte) ? 0 : 0.2);

/** Recouvrements (0,72 au-dessus, 0,2 sous la ligne de base). */
export function collisions({ boites }: Relecture): string[] {
  const out: string[] = [];
  for (let i = 0; i < boites.length; i += 1) {
    const a = boites[i]!;
    for (let j = i + 1; j < boites.length; j += 1) {
      const b = boites[j]!;
      if (a.page !== b.page) break;
      const l = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      const h =
        Math.min(a.base + jambage(a) * a.corps, b.base + jambage(b) * b.corps) -
        Math.max(a.base - 0.72 * a.corps, b.base - 0.72 * b.corps);
      if (l > 1 && h > 1) out.push(`p${a.page} « ${a.texte} » × « ${b.texte} »`);
    }
  }
  return out;
}

export function horsPage({ boites, largeur, hauteur }: Relecture): string[] {
  return boites
    .filter((t) => t.x0 < 0 || t.x1 > largeur - 10 || t.base > hauteur - 5 || t.base - t.corps < 0)
    .map((t) => `p${t.page} ${t.texte}`);
}

/**
 * « → » est ramené à « ' » : aucune police du projet n'a ce signe, react-pdf l'imprime ainsi.
 * Défaut antérieur à REFONTE-506, signalé au rapport, hors de ce lot (aucun texte changé ici).
 */
export const serre = (texte: string): string =>
  texte.normalize("NFKC").replace(/[’→]/g, "'").replace(/\s+/g, "");

/**
 * Texte du CORPS (sans en-tête réduit ni pied), sans espaces, dans l'ordre de dessin, avec la
 * page de chaque caractère.
 */
export function corps({ boites }: Relecture): { texte: string; pageDe: number[] } {
  let texte = "";
  const pageDe: number[] = [];
  for (const b of boites) {
    if (b.base > 778 || (b.page > 1 && b.base < 80)) continue;
    const t = serre(b.texte);
    texte += t;
    for (let i = 0; i < t.length; i += 1) pageDe.push(b.page);
  }
  return { texte, pageDe };
}

export function compter(dans: string, motif: string): number {
  let n = 0;
  for (let i = dans.indexOf(motif); i >= 0; i = dans.indexOf(motif, i + 1)) n += 1;
  return n;
}
