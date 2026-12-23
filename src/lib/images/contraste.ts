/**
 * Rapport de contraste WCAG 2.x, et lecture des paires texte / fond d'une image.
 * Seuil des images : 4,5:1 pour TOUT texte (même gros), sans exception.
 */
import type { ReactNode } from "react";

export const SEUIL_CONTRASTE = 4.5;

function canal(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function hexVersRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6);
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
}

export function luminance(hex: string): number {
  const [r, v, b] = hexVersRgb(hex);
  return 0.2126 * canal(r) + 0.7152 * canal(v) + 0.0722 * canal(b);
}

/** Rapport de contraste (1 à 21) entre deux couleurs hexadécimales. */
export function rapportContraste(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Teinte (0-360) d'une couleur hexadécimale ; le bleu occupe 170° à 260° (§ 6, jamais de bleu). */
export function teinte(hex: string): number {
  const [r, g, b] = hexVersRgb(hex).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  const t = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (t * 60 + 360) % 360;
}
export const saturation = (hex: string): number => {
  const [r, g, b] = hexVersRgb(hex).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  return max === 0 ? 0 : (max - Math.min(r, g, b)) / max;
};
export const estBleu = (hex: string): boolean => {
  const t = teinte(hex);
  return saturation(hex) > 0.12 && t >= 170 && t <= 260;
};

// ───────────── lecture d'un arbre React (avant rastérisation) ─────────────

interface Noeud {
  type?: unknown;
  props?: { children?: ReactNode; style?: Record<string, unknown>; [cle: string]: unknown };
}
const estNoeud = (n: unknown): n is Noeud => typeof n === "object" && n !== null && "props" in n;

const HEX = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g;
export const hexDe = (valeur: unknown): string[] =>
  typeof valeur === "string" ? (valeur.match(HEX) ?? []) : [];

/** Déplie les composants fonction (comme Satori) : `<Cadre />` devient les `div` qu'il rend. */
export function deplier(noeud: ReactNode): ReactNode {
  if (Array.isArray(noeud)) return noeud.map(deplier);
  if (!estNoeud(noeud)) return noeud;
  if (typeof noeud.type === "function") {
    return deplier((noeud.type as (props: unknown) => ReactNode)(noeud.props));
  }
  const enfants = noeud.props?.children;
  const copie: Noeud = {
    ...(noeud as Noeud),
    props: {
      ...(noeud as Noeud).props,
      children: enfants === undefined ? undefined : deplier(enfants),
    },
  };
  return copie as ReactNode;
}

function marcher(
  plat: ReactNode,
  visite: (noeud: Noeud, ancetres: Noeud[]) => void,
  ancetres: Noeud[],
) {
  if (Array.isArray(plat)) return plat.forEach((n) => marcher(n, visite, ancetres));
  if (!estNoeud(plat)) return;
  visite(plat, ancetres);
  marcher(plat.props?.children, visite, [...ancetres, plat]);
}

/** Parcourt un arbre (éléments, fragments, composants) en donnant à chaque nœud la chaîne de ses ancêtres. */
export function parcourir(arbre: ReactNode, visite: (noeud: Noeud, ancetres: Noeud[]) => void) {
  marcher(deplier(arbre), visite, []);
}

/** Tous les textes affichés : chaînes enfants des nœuds, dans l'ordre. */
export function textesDeArbre(arbre: ReactNode): string[] {
  const sortie: string[] = [];
  const collecter = (n: ReactNode) => {
    if (typeof n === "string" || typeof n === "number") sortie.push(String(n));
    else if (Array.isArray(n)) n.forEach(collecter);
    else if (estNoeud(n)) collecter(n.props?.children);
  };
  collecter(deplier(arbre));
  return sortie.map((t) => t.trim()).filter(Boolean);
}

/** Tous les textes alternatifs (`alt`) des images de l'arbre. */
export function altsDeArbre(arbre: ReactNode): string[] {
  const sortie: string[] = [];
  parcourir(arbre, (n) => {
    const alt = n.props?.alt;
    if (typeof alt === "string") sortie.push(alt);
  });
  return sortie;
}

export interface PaireTexte {
  texte: string;
  couleur: string;
  fond: string;
  rapport: number;
}

/**
 * Pour chaque texte, couleur du texte (la plus proche ancêtre qui en déclare une) et fond (le plus
 * proche ancêtre qui déclare un fond uni ou dégradé). Un dégradé compte au pire de ses arrêts.
 */
export function pairesDepuisArbre(arbre: ReactNode): PaireTexte[] {
  const paires: PaireTexte[] = [];
  parcourir(arbre, (noeud, ancetres) => {
    const enfants = noeud.props?.children;
    const textes = (Array.isArray(enfants) ? enfants : [enfants]).filter(
      (c): c is string | number => typeof c === "string" || typeof c === "number",
    );
    if (!textes.length || !String(textes.join("")).trim()) return;
    const chaine = [...ancetres, noeud].reverse();
    const couleur = chaine.map((n) => hexDe(n.props?.style?.color)[0]).find(Boolean);
    const fonds = chaine
      .map((n) => [...hexDe(n.props?.style?.background), ...hexDe(n.props?.style?.backgroundColor)])
      .find((l) => l.length);
    if (!couleur || !fonds) {
      paires.push({
        texte: textes.join(""),
        couleur: couleur ?? "?",
        fond: fonds?.[0] ?? "?",
        rapport: 0,
      });
      return;
    }
    const rapport = Math.min(...fonds.map((f) => rapportContraste(couleur, f)));
    paires.push({ texte: textes.join(""), couleur, fond: fonds.join("→"), rapport });
  });
  return paires;
}
