import type { ReactNode } from "react";

/** Mots à ne jamais couper en fin de ligne (maquette : `<span class="nw">`). */
const MOTIF = /(Axion-IA\.com|porte-parole|presse@axion-ia\.com|axion-ia\.com)/g;

/** Typographie française de la maquette : espace insécable avant « ? : ; ! » € », après « et ©, entre « € » et « HT ». */
const typo = (t: string): string =>
  t
    .replace(/ ([?:;!»€])/g, "\u00a0$1")
    .replace(/([«©]) /g, "$1\u00a0")
    .replace(/€ HT/g, "€\u00a0HT");

/** Texte dont la marque, le mot « porte-parole » et les adresses sont insécables, comme dans la maquette. */
export function Nw({ children }: { children: string }): ReactNode {
  return typo(children)
    .split(MOTIF)
    .map((m, i) =>
      i % 2 === 1 ? (
        <span key={i} className="nw">
          {m}
        </span>
      ) : (
        m
      ),
    );
}
