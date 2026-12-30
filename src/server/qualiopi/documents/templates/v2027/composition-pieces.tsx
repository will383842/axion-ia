/**
 * Composition des pièces comptables v2027 (devis, facture, avoir) : aucun mot coupé.
 *
 * Deux causes, les deux dans `@react-pdf` :
 *  1. la césure par défaut suit des motifs ANGLAIS (« eu-ropéenne ») ;
 *  2. une police chargée garde ses glyphes en mémoire entre deux rendus. Un glyphe créé par
 *     l'écriture d'un sous-ensemble (lettre présente seulement en italique, composant d'une lettre
 *     accentuée) reste SANS son caractère : toutes les coupures suivantes du paragraphe glissent
 *     alors d'un cran (« centrale e / uropéenne », « 10 d / u Code »).
 *
 * Correction LOCALE : aucun réglage global de césure, aucune police partagée touchée. Ces trois
 * pièces ont leurs propres familles (mêmes fichiers), dont tous les caractères sont chargés AVANT
 * le premier rendu, et chaque `Text` porte sa propre règle « ne pas couper ».
 *
 * NE PAS "use client".
 */

import React from "react";
import { Font } from "@react-pdf/renderer";
import fs from "node:fs";
import path from "node:path";
import { QUALIOPI_BRAND_FONTS } from "@/server/qualiopi/brand/brand-tokens";

const SUFFIXE = " pièces 2027";

interface Variante {
  readonly fichier: string;
  readonly fontWeight: number;
  readonly fontStyle?: "italic";
}

/**
 * ⚠️ Manrope et Inconsolata n'ont pas de fichier italique : leur « italique » est le même dessin
 * droit. Le déclarer créerait une deuxième police de même nom dans la pièce (cause 2) ; l'italique
 * est donc retiré du style, sans effet visible.
 */
const FAMILLES: ReadonlyArray<readonly [string, ReadonlyArray<Variante>]> = [
  [
    QUALIOPI_BRAND_FONTS.sans,
    [
      { fichier: "Manrope-Regular.ttf", fontWeight: 400 },
      { fichier: "Manrope-Medium.ttf", fontWeight: 500 },
      { fichier: "Manrope-Bold.ttf", fontWeight: 700 },
      { fichier: "Manrope-ExtraBold.ttf", fontWeight: 800 },
    ],
  ],
  [
    QUALIOPI_BRAND_FONTS.serif,
    [
      { fichier: "Fraunces-Regular.ttf", fontWeight: 400 },
      { fichier: "Fraunces-Bold.ttf", fontWeight: 700 },
      { fichier: "Fraunces-Italic.ttf", fontWeight: 400, fontStyle: "italic" },
    ],
  ],
  [
    QUALIOPI_BRAND_FONTS.mono,
    [
      { fichier: "Inconsolata-Regular.ttf", fontWeight: 400 },
      { fichier: "Inconsolata-Bold.ttf", fontWeight: 700 },
    ],
  ],
];

interface SourcePolice {
  load: () => Promise<void>;
  loadResultPromise: Promise<void> | null;
  data: { characterSet: number[]; glyphForCodePoint: (c: number) => unknown } | null;
}

/** Famille remplacée → famille propre aux pièces (seulement celles dont les fichiers existent). */
const remplacements = new Map<string, string>();
let prepare = false;

function preparerPolices(): void {
  if (prepare) return;
  prepare = true;
  for (const [famille, variantes] of FAMILLES) {
    const sources = variantes.map((v) => ({
      ...v,
      src: path.join(process.cwd(), "public", "fonts", v.fichier),
    }));
    // Fichier absent (poste sans les polices) : la pièce garde la famille commune et son repli.
    if (!sources.every((s) => fs.existsSync(s.src))) continue;
    const propre = `${famille}${SUFFIXE}`;
    Font.register({
      family: propre,
      fonts: sources.map(({ src, fontWeight, fontStyle }) => ({
        src,
        fontWeight,
        ...(fontStyle ? { fontStyle } : {}),
      })),
    });
    const enregistrees = Font.getRegisteredFonts()[propre] as unknown as {
      sources: SourcePolice[];
    };
    for (const source of enregistrees.sources) {
      // Chaque glyphe est créé avec SON caractère avant tout rendu ; `load()` rend cette promesse.
      source.loadResultPromise = source.load().then(() => {
        const police = source.data;
        for (const c of police?.characterSet ?? []) police?.glyphForCodePoint(c);
      });
      // Un échec de chargement reste porté par la promesse que le rendu attend.
      source.loadResultPromise.catch(() => undefined);
    }
    remplacements.set(famille, propre);
  }
}

/**
 * Au-delà, ce n'est plus un mot français mais un identifiant ou une adresse plus large que sa
 * colonne : on le passe à la ligne après un « @ », un point, une barre ou un tiret, chaque morceau
 * sur sa ligne. ⛔ Jamais par la césure du moteur, qui AJOUTE un « - » à la coupure (une adresse
 * e-mail ou une référence recopiée serait fausse). L'adresse du site n'est jamais coupée.
 */
const LARGEUR_LIGNE = 34;
/** Plus le corps est petit, plus la ligne tient de caractères (34 valent à 10 pt). */
const LARGEUR_MAX = 56;

/** Largeur approchée, en lettres courantes : capitales, « m », « w » et « @ » comptent plus. */
function largeur(texte: string): number {
  return [...texte].reduce((n, c) => n + (/[A-ZÀ-ÖØ-Þmw@%&]/.test(c) ? 1.3 : 1), 0);
}

function lignesDuMot(mot: string, max: number): string[] {
  const morceaux = mot.split(/(?<=[@./_-])/).flatMap((morceau) => {
    if (largeur(morceau) <= max) return [morceau];
    return morceau.match(new RegExp(`.{1,${Math.floor(max * 0.75)}}`, "g")) ?? [morceau];
  });
  const lignes: string[] = [];
  for (const morceau of morceaux) {
    const derniere = lignes.at(-1);
    if (derniere !== undefined && largeur(derniere + morceau) <= max) {
      lignes[lignes.length - 1] = derniere + morceau;
    } else lignes.push(morceau);
  }
  return lignes;
}

/** Le texte, avec un retour à la ligne dans chaque mot trop large. Aucun caractère ajouté d'autre. */
export function couperSansTiret(texte: string, max: number = LARGEUR_LIGNE): string {
  return texte
    .split(/(\s+)/)
    .map((mot) =>
      largeur(mot) <= max || mot.startsWith("http") ? mot : lignesDuMot(mot, max).join("\n"),
    )
    .join("");
}

/** Le moteur ne coupe aucun mot (sa césure suit des motifs anglais et ajoute un tiret). */
const motEntier = (mot: string): string[] => [mot];

type Style = Record<string, unknown>;

function adapterStyle(style: unknown): unknown {
  if (Array.isArray(style)) return style.map(adapterStyle);
  if (style === null || typeof style !== "object") return style;
  const sortie: Style = { ...(style as Style) };
  const famille = sortie["fontFamily"];
  if (sortie["fontStyle"] === "italic" && famille !== QUALIOPI_BRAND_FONTS.serif) {
    delete sortie["fontStyle"];
  }
  if (typeof famille === "string") {
    sortie["fontFamily"] = remplacements.get(famille) ?? famille;
  }
  return sortie;
}

/** Corps du texte, lu dans son style (le dernier l'emporte) ; 10,5 pt à défaut. */
function corps(style: unknown): number | undefined {
  if (Array.isArray(style))
    return style
      .map(corps)
      .filter((n) => n !== undefined)
      .at(-1);
  if (style === null || typeof style !== "object") return undefined;
  const taille = (style as Style)["fontSize"];
  return typeof taille === "number" ? taille : undefined;
}

/** Seuls les PETITS corps allongent la ligne ; un titre ou un filigrane n'est pas découpé plus tôt. */
function largeurPour(style: unknown): number {
  const taille = Math.min(10.5, Math.max(6, corps(style) ?? 10.5));
  return Math.min(LARGEUR_MAX, Math.round((LARGEUR_LIGNE * 10) / taille));
}

function adapter(noeud: React.ReactNode): React.ReactNode {
  if (Array.isArray(noeud)) return React.Children.map(noeud, adapter);
  if (!React.isValidElement(noeud)) return noeud;
  const element = noeud as React.ReactElement<Record<string, unknown>>;
  // Les composants de la charte sont des fonctions PURES (aucun hook) : on les déplie ici pour
  // atteindre chaque `Text`.
  if (typeof element.type === "function") {
    const composant = element.type as (props: unknown) => React.ReactNode;
    const rendu = adapter(composant(element.props));
    return element.key === null ? (
      rendu
    ) : (
      <React.Fragment key={element.key}>{rendu}</React.Fragment>
    );
  }
  const props: Record<string, unknown> = {};
  if (element.props["style"] !== undefined) props["style"] = adapterStyle(element.props["style"]);
  const estTexte = (element.type as unknown) === "TEXT";
  if (estTexte) props["hyphenationCallback"] = motEntier;
  const brut = element.props["children"] as React.ReactNode;
  const decouper = (n: React.ReactNode): React.ReactNode =>
    typeof n === "string" ? couperSansTiret(n, largeurPour(element.props["style"])) : n;
  const enfants = !estTexte ? brut : Array.isArray(brut) ? brut.map(decouper) : decouper(brut);
  return Array.isArray(enfants)
    ? React.cloneElement(element, props, ...enfants.map(adapter))
    : React.cloneElement(element, props, adapter(enfants));
}

/** À appliquer à l'arbre `<Document>` d'un devis, d'une facture ou d'un avoir v2027. */
export function composerPiece(
  document: React.ReactElement<Record<string, unknown>>,
): React.ReactElement {
  preparerPolices();
  return adapter(document) as React.ReactElement;
}
