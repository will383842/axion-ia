import { JSDOM } from "jsdom";

export interface MotsParOrigine {
  /** Mots visibles portés par un élément `data-origine="personne"` (ou un de ses descendants). */
  personne: number;
  /** Tous les autres mots de `<main>` : textes communs, titres, boutons, liens, `alt`, `aria-label`. */
  commun: number;
  /** `personne / (personne + commun)`, 0 si la page est vide. */
  part: number;
}

const BALISES_NON_VISIBLES = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT"]);
const ATTRIBUTS_COMPTES = ["alt", "aria-label"] as const;

function compterMots(texte: string): number {
  return texte.split(/\s+/).filter((m) => /[\p{L}\p{N}]/u.test(m)).length;
}

function origineDe(el: Element | null): "personne" | "commun" {
  for (let n: Element | null = el; n; n = n.parentElement) {
    const o = n.getAttribute("data-origine");
    if (o !== null) return o === "personne" ? "personne" : "commun";
  }
  return "commun";
}

/**
 * Compte les mots visibles de `<main>` (et de lui seul) selon leur origine. Un mot est
 * « personne » si son élément porteur, ou un ancêtre, a `data-origine="personne"` (l'ancêtre
 * le plus proche décide). Les `alt` et `aria-label` comptent toujours en « commun ».
 */
export function compterMotsParOrigine(html: string): MotsParOrigine {
  const main = new JSDOM(html).window.document.querySelector("main");
  let personne = 0;
  let commun = 0;
  if (main) {
    const visiter = (noeud: Node): void => {
      if (noeud.nodeType === 3) {
        const mots = compterMots(noeud.textContent ?? "");
        if (origineDe(noeud.parentElement) === "personne") personne += mots;
        else commun += mots;
        return;
      }
      if (noeud.nodeType !== 1) return;
      const el = noeud as Element;
      if (BALISES_NON_VISIBLES.has(el.tagName)) return;
      for (const a of ATTRIBUTS_COMPTES) commun += compterMots(el.getAttribute(a) ?? "");
      el.childNodes.forEach(visiter);
    };
    main.childNodes.forEach(visiter);
  }
  const total = personne + commun;
  return { personne, commun, part: total === 0 ? 0 : personne / total };
}
