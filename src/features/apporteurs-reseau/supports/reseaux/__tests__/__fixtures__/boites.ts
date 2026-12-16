import type { CSSProperties, ReactElement, ReactNode } from "react";
import { hauteurLogo } from "../../rendu/briques";
import { logoOfficiel } from "../../rendu/logo";
import { mesureursManrope } from "../../rendu/rendu";

export interface Boite {
  x: number;
  y: number;
  l: number;
  h: number;
  /** Corps du texte (px du fichier), pour le prénom et l'étiquette. */
  taille?: number;
}
export type BoitesGabarit = Record<
  "prenom" | "etiquette" | "logo" | "cachet" | "photo",
  Boite | undefined
>;

type El = ReactElement<{ style?: CSSProperties; children?: ReactNode; src?: string }>;

function parcourir(n: ReactNode, f: (e: El) => void): void {
  if (!n || typeof n !== "object") return;
  if (Array.isArray(n)) return n.forEach((c) => parcourir(c, f));
  const e = n as El;
  f(e);
  parcourir(e.props?.children, f);
}
const texteDe = (n: ReactNode): string =>
  typeof n === "string"
    ? n
    : Array.isArray(n)
      ? n.map(texteDe).join("")
      : n && typeof n === "object"
        ? texteDe((n as El).props?.children)
        : "";
const num = (v: unknown): number => (typeof v === "number" ? v : Number.NaN);

/** Les boîtes (en px du fichier) du prénom, de l'étiquette, du logo et du cachet, lues dans l'arbre du gabarit. */
export async function boitesDe(arbre: ReactElement): Promise<BoitesGabarit> {
  const logo = await logoOfficiel();
  const m = await mesureursManrope();
  const r: BoitesGabarit = {
    prenom: undefined,
    etiquette: undefined,
    logo: undefined,
    cachet: undefined,
    photo: undefined,
  };
  parcourir(arbre, (e) => {
    const s = e.props?.style;
    if (!s || s.position !== "absolute") return;
    const [x, y] = [num(s.left), num(s.top)];
    if (Number.isNaN(x) || Number.isNaN(y)) return;
    if (e.props.src === logo) {
      const l = num(s.width);
      r.logo = { x, y, l, h: hauteurLogo(l) };
    } else if (s.flexDirection === "column" && texteDe(e.props.children).endsWith(",")) {
      const enfant = (e.props.children as El[])[0]!;
      const T = num(enfant.props.style?.fontSize);
      r.prenom = { x, y, l: m[800](texteDe(enfant), T, -0.045), h: T, taille: T };
    } else if (typeof s.transform === "string" && s.transform.endsWith("rotate(-2deg)")) {
      const t = num(s.fontSize);
      // La pilule porte sa largeur et sa hauteur exactes dans son style (une ou deux lignes).
      r.etiquette = {
        x,
        y,
        l: num(s.width),
        h: Number.isNaN(num(s.height)) ? t * 1.12 + t * 0.6 : num(s.height),
        taille: t,
      };
    } else if (
      s.overflow === "hidden" &&
      typeof s.borderRadius === "string" &&
      s.borderRadius.includes("px ")
    ) {
      r.photo = { x, y, l: num(s.width), h: num(s.height) };
    } else if (s.borderRadius === 999 && s.width === s.height) {
      const d = num(s.width);
      r.cachet = { x, y, l: d, h: d };
    }
  });
  return r;
}
