/**
 * P-dc-4, MODE RAPPORT : similarité de la page ENTIÈRE (hors en-tête, navigation et pied) entre les pages
 * d'un même service, en suites de 6 mots, noms de villes et nombres masqués. PUR : aucun effet sur le site,
 * ni noindex ni retrait du plan. L'activation est une fiche suite, après la décision « villes » (D10).
 */
export const SEUIL_PAGE = 0.3;
const TAILLE_SUITE = 6;

export interface PageVille {
  readonly service: string;
  /** Nom ou slug de la ville : masqué dans tous les textes comparés. */
  readonly ville: string;
  readonly html: string;
}

export function texteDePage(html: string): string {
  const main = /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(html)?.[1] ?? html;
  return main
    .replace(/<(script|style|nav|header|footer|svg|noscript|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const sansAccent = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function suites(texte: string, villes: ReadonlyArray<string>): Set<string> {
  let t = sansAccent(texte).replace(/-/g, " ");
  for (const v of villes) t = t.split(v).join(" x ");
  const mots = t
    .replace(/\d+/g, " n ")
    .split(/[^\p{L}'’]+/u)
    .filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + TAILLE_SUITE <= mots.length; i++)
    out.add(mots.slice(i, i + TAILLE_SUITE).join(" "));
  return out;
}

export interface Bascule {
  readonly ville: string;
  /** Plus forte part de suites communes avec une autre ville du même service (0 à 1). */
  readonly part: number;
  readonly avec: string;
}

export interface RapportService {
  readonly service: string;
  readonly pages: number;
  readonly basculent: ReadonlyArray<Bascule>;
  readonly partMediane: number;
}

export function rapportPageEntiere(pages: ReadonlyArray<PageVille>): {
  seuil: number;
  services: RapportService[];
} {
  // Les noms les plus longs d'abord : « saint denis » avant « denis ».
  const villes = [...new Set(pages.map((p) => sansAccent(p.ville).replace(/-/g, " ")))].sort(
    (a, b) => b.length - a.length,
  );
  const parService = new Map<string, Array<{ ville: string; s: Set<string> }>>();
  for (const p of pages) {
    const liste = parService.get(p.service) ?? [];
    liste.push({ ville: p.ville, s: suites(texteDePage(p.html), villes) });
    parService.set(p.service, liste);
  }
  const services = [...parService].map(([service, liste]) => {
    const pires = liste.map((a) => {
      let part = 0;
      let avec = "";
      for (const b of liste) {
        if (b === a || a.s.size === 0) continue;
        let communs = 0;
        for (const g of a.s) if (b.s.has(g)) communs++;
        if (communs / a.s.size > part) {
          part = communs / a.s.size;
          avec = b.ville;
        }
      }
      return { ville: a.ville, part, avec };
    });
    const triees = pires.map((p) => p.part).sort((a, b) => a - b);
    return {
      service,
      pages: liste.length,
      basculent: pires.filter((p) => p.part > SEUIL_PAGE).sort((a, b) => b.part - a.part),
      partMediane: triees[Math.floor(triees.length / 2)] ?? 0,
    };
  });
  return { seuil: SEUIL_PAGE, services };
}
