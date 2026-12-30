// Des PDF aux mots jamais coupés au mauvais endroit, quel que soit l'ordre des rendus.
//
// Le défaut (fontkit 2.0.4, sous @react-pdf/renderer) : une police chargée garde UN objet par
// glyphe, avec les caractères du PREMIER appel. Or certains glyphes sont composés d'autres : « ; »
// contient la virgule, « … » le point, « É » le E. Embarquer « ; » dans un PDF charge donc la virgule
// SANS caractère, et elle reste ainsi. Ensuite, chaque virgule compte pour zéro caractère : le texte
// qui la suit se décale d'un rang et la ligne se coupe au milieu d'un mot (« autre c / lient »), pour
// TOUS les PDF du processus, jusqu'au redémarrage.
//
// Le remède : quand un appel nomme des caractères que l'objet gardé ne porte pas, rendre une variante
// du même glyphe (même dessin, même largeur) qui les porte. Rien d'autre ne change.
import { Font } from "@react-pdf/renderer";

type Glyphe = { codePoints: number[] };
type LireGlyphe = (id: number, caracteres?: number[]) => Glyphe | null;
type Police = { getGlyph: LireGlyphe; type?: string };
type SourcePolice = { data: Police | null; suitSesCaracteres?: boolean };
type Descripteur = Parameters<typeof Font.load>[0];

const FAIT = Symbol.for("axion.pdf.glyphes-justes");
type Marque = { [FAIT]?: true };

const pareils = (a: number[], b: number[]): boolean =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/** Rend la lecture des glyphes d'une police indépendante des appels précédents. */
export function corrigerPolice(police: Police & Marque): void {
  if (police[FAIT]) return;
  police[FAIT] = true;
  const lire = police.getGlyph.bind(police);
  const variantes = new Map<string, Glyphe>();
  police.getGlyph = (id, caracteres = []) => {
    const garde = lire(id, caracteres);
    if (!garde || caracteres.length === 0 || pareils(garde.codePoints, caracteres)) return garde;
    const cle = `${id}:${caracteres.join(",")}`;
    let variante = variantes.get(cle);
    if (!variante) {
      variante = Object.create(garde, {
        codePoints: { value: [...caracteres], enumerable: true },
        isMark: {
          value: caracteres.every((c) => /\p{M}/u.test(String.fromCodePoint(c))),
          enumerable: true,
        },
        isLigature: { value: caracteres.length > 1, enumerable: true },
      }) as Glyphe;
      variantes.set(cle, variante);
    }
    return variante;
  };
}

/**
 * À appeler juste avant CHAQUE rendu PDF (verrouillé par `glyphes-justes.spec.ts`). Sans effet au
 * deuxième appel. Chaque rendu attend le chargement de ses polices : elles sont corrigées à ce moment.
 */
export function garantirGlyphesJustes(): void {
  const magasin = Font as typeof Font & Marque;
  if (magasin[FAIT]) return;
  magasin[FAIT] = true;
  const charger = magasin.load;
  magasin.load = async (descripteur: Descripteur) => {
    await charger(descripteur);
    const source = magasin.getFont(descripteur) as unknown as SourcePolice | null | undefined;
    // Une seule correction par police : celles que `documents/fonts.ts` corrige déjà portent cette marque.
    if (!source?.data || source.suitSesCaracteres) return;
    // Les polices standard (Helvetica…) ne passent pas par fontkit : rien à corriger.
    if (source.data.type !== "STANDARD") corrigerPolice(source.data);
  };
}
