import type { CSSProperties, ReactElement, ReactNode } from "react";
import { hauteurLogo } from "../../rendu/briques";
import { logoOfficiel } from "../../rendu/logo";
import { mesureursManrope } from "../../rendu/rendu";

export interface Boite {
  x: number;
  y: number;
  l: number;
  h: number;
}
export type BoitesGabarit = Record<"prenom" | "etiquette" | "logo" | "cachet", Boite | undefined>;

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
      r.prenom = { x, y, l: m[800](texteDe(enfant), T, -0.045), h: T };
    } else if (typeof s.transform === "string" && s.transform.endsWith("rotate(-2deg)")) {
      const t = num(s.fontSize);
      r.etiquette = { x, y, l: m[700](texteDe(e), t, -0.02) + 1.4 * t, h: t * 1.12 + t * 0.6 };
    } else if (s.borderRadius === 999 && s.width === s.height) {
      const d = num(s.width);
      r.cachet = { x, y, l: d, h: d };
    }
  });
  return r;
}
