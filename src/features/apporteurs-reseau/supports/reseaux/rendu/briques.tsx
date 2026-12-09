/* eslint-disable @next/next/no-img-element -- images satori (SVG), pas du HTML */
/**
 * Briques communes des gabarits (plan § 6.4). Des FONCTIONS appelées directement (`{Prenom(ctx, …)}`), pas des
 * composants : satori ne gère pas les hooks et le rendu reste déterministe. Positions absolues, en pixels du fichier.
 */
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { mentionApporteur } from "../../mention";
import { ACCROCHE_DEBUT, ACCROCHE_ACCENT, ACCROCHE_FIN } from "../textes/accroche";
import { LARGEURS_MOYENNES, type ClePolice } from "./polices";
import { RATIO_LOGO } from "./logo";
import type { ContexteGabarit } from "./contexte";
import type { Rect } from "../types";

export const NOIR = "#000000";
const BLANC = "#ffffff";
/** Halos de la palette (`--color-pep-*-light` de `globals.css`, que satori ne sait pas lire). */
const HALO = { collaboratrice: "#d97bb0", collaborateur: "#6fbf8c" } as const;

type Fond = "clair" | "fort";

/** Couleur du texte : noir en mode contrôle, sinon le jeton selon le fond. */
export function couleurTexte(ctx: ContexteGabarit, fond: Fond): string {
  if (ctx.controle) return NOIR;
  return fond === "fort" ? ctx.jetons["texte-sur-fort"] : ctx.jetons.texte;
}

/** Fond de la racine : blanc pur en mode contrôle. */
export function couleurFond(ctx: ContexteGabarit, fond: Fond): string {
  if (ctx.controle) return BLANC;
  return fond === "fort" ? ctx.jetons["fond-fort"] : ctx.jetons["fond-clair"];
}

/** Racine du visuel : `largeur × hauteur`, fond, décor puis zone utile. */
export function Racine(
  ctx: ContexteGabarit,
  fond: Fond,
  decor: ReactNode,
  utile: ReactNode,
): ReactElement {
  const { largeur, hauteur } = ctx.spec;
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width: largeur,
        height: hauteur,
        background: couleurFond(ctx, fond),
        overflow: "hidden",
        fontFamily: "Manrope",
      }}
    >
      {ctx.controle ? null : decor}
      {ZoneUtile(ctx.spec.zoneUtile, utile)}
    </div>
  );
}

/**
 * UN conteneur `data-zone="utile"` aux coordonnées EXACTES de la zone utile, `overflow: hidden` : tout texte
 * et le repère y vivent ; seuls les aplats, halos et arches (le décor) débordent.
 */
export function ZoneUtile(z: Rect, enfants: ReactNode, style: CSSProperties = {}): ReactElement {
  return (
    <div
      data-zone="utile"
      style={{
        display: "flex",
        flexDirection: "column",
        position: "absolute",
        left: z.x,
        top: z.y,
        width: z.l,
        height: z.h,
        overflow: "hidden",
        ...style,
      }}
    >
      {enfants}
    </div>
  );
}

/** Taille de texte qui tient en `largeurMax` : descend de 2 px en 2 px de `base` à `min` (pur). */
export function ajusterTaille(
  texte: string,
  largeurMax: number,
  base: number,
  min: number,
  police: ClePolice,
): number {
  const k = LARGEURS_MOYENNES[police];
  for (let t = base; t >= min; t -= 2) {
    if (texte.length * k * t <= largeurMax) return t;
  }
  return min;
}

/** Coupe au dernier mot entier + « … » pour tenir sur une ligne à `taille` (intitulé seulement). */
export function couperAuMot(
  texte: string,
  largeurMax: number,
  taille: number,
  police: ClePolice,
): string {
  const k = LARGEURS_MOYENNES[police];
  if (texte.length * k * taille <= largeurMax) return texte;
  const mots = texte.split(" ");
  while (mots.length > 1) {
    mots.pop();
    const essai = `${mots.join(" ")}…`;
    if (essai.length * k * taille <= largeurMax) return essai;
  }
  return `${(mots[0] ?? "").slice(0, Math.max(1, Math.floor(largeurMax / (k * taille)) - 1))}…`;
}

const ligne = (
  taille: number,
  poids: 500 | 700 | 800,
  couleur: string,
  extra: CSSProperties = {},
): CSSProperties => ({
  display: "flex",
  fontSize: taille,
  fontWeight: poids,
  color: couleur,
  lineHeight: 1.1,
  ...extra,
});

/** Prénom : Manrope 800. Réduit jusqu'à `min`, puis passe sur 2 lignes (jamais coupé). */
export function Prenom(
  ctx: ContexteGabarit,
  fond: Fond,
  largeurMax: number,
  base: number,
  min = Math.round(base * 0.6),
): ReactElement {
  const taille = ajusterTaille(ctx.p.nom, largeurMax, base, min, "manrope-800");
  return (
    <div style={ligne(taille, 800, couleurTexte(ctx, fond), { flexWrap: "wrap" })}>{ctx.p.nom}</div>
  );
}

/** « Collaboratrice Axion-IA.com » / « Collaborateur Axion-IA.com » : Manrope 700, jamais coupé. */
export function Mention(ctx: ContexteGabarit, fond: Fond, taille: number): ReactElement {
  return (
    <div style={ligne(taille, 700, couleurTexte(ctx, fond))}>{mentionApporteur(ctx.p.accord)}</div>
  );
}

/** « L'IA utile aux entreprises » : « utile » en Fraunces italique, couleur d'accent. [À VALIDER par Will] */
export function Accroche(ctx: ContexteGabarit, fond: Fond, taille: number): ReactElement {
  const accent = ctx.controle
    ? NOIR
    : fond === "fort"
      ? ctx.jetons["anneau-sur-fort"]
      : ctx.jetons.accent;
  return (
    <div style={ligne(taille, 500, couleurTexte(ctx, fond))}>
      {ACCROCHE_DEBUT}
      <span
        style={{
          fontFamily: "Fraunces",
          fontStyle: "italic",
          fontWeight: 400,
          color: accent,
          marginLeft: 12,
          marginRight: 12,
        }}
      >
        {ACCROCHE_ACCENT}
      </span>
      {ACCROCHE_FIN}
    </div>
  );
}

/** Lieu : `lieuCourt`, Manrope 500, précédé d'un point d'accent. `null` sans lieu. */
export function Lieu(ctx: ContexteGabarit, fond: Fond, taille: number): ReactElement | null {
  if (!ctx.p.lieuCourt) return null;
  const accent = ctx.controle
    ? NOIR
    : fond === "fort"
      ? ctx.jetons["anneau-sur-fort"]
      : ctx.jetons.accent;
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      <div
        style={{
          display: "flex",
          width: taille * 0.4,
          height: taille * 0.4,
          borderRadius: 999,
          background: accent,
          marginRight: taille * 0.4,
        }}
      />
      <div style={ligne(taille, 500, couleurTexte(ctx, fond))}>{ctx.p.lieuCourt}</div>
    </div>
  );
}

/** Lien court sur une pastille `accent-doux` (blanc en contrôle : le texte seul compte). */
export function LienCourt(ctx: ContexteGabarit, taille: number): ReactElement {
  return (
    <div
      style={{
        display: "flex",
        alignSelf: "flex-start",
        padding: `${Math.round(taille * 0.3)}px ${Math.round(taille * 0.6)}px`,
        borderRadius: 999,
        background: ctx.controle ? BLANC : ctx.jetons["accent-doux"],
      }}
    >
      <div style={ligne(taille, 700, ctx.controle ? NOIR : ctx.jetons["accent-fort"])}>
        {ctx.p.urlCourte}
      </div>
    </div>
  );
}

/**
 * Marque : logo officiel (jamais recoloré ; hauteur ≥ 56 px, posé sur ivoire, blanc, sable ou mocha seulement) ou
 * « Axion-IA.com » écrit. En mode contrôle, le logo devient un rectangle noir de même taille.
 */
export function Marque(
  ctx: ContexteGabarit,
  fond: Fond,
  genre: "logo" | "texte",
  taille: number,
): ReactElement {
  if (genre === "texte") {
    return <div style={ligne(taille, 700, couleurTexte(ctx, fond))}>Axion-IA.com</div>;
  }
  const hauteur = Math.max(56, taille);
  const largeur = Math.round(hauteur * RATIO_LOGO);
  if (ctx.controle) {
    return <div style={{ display: "flex", width: largeur, height: hauteur, background: NOIR }} />;
  }
  return <img alt="" src={ctx.logo} width={largeur} height={hauteur} />;
}

/** Aplat d'appoint (un seul au plus) ou halo de la palette, positionné librement (décor : jamais en contrôle). */
export function Halo(ctx: ContexteGabarit, x: number, y: number, diametre: number): ReactElement {
  return (
    <div
      style={{
        display: "flex",
        position: "absolute",
        left: x,
        top: y,
        width: diametre,
        height: diametre,
        borderRadius: 9999,
        background: HALO[ctx.p.palette],
        opacity: 0.35,
      }}
    />
  );
}

/** Photo plein cadre (décor : masquée en contrôle). */
export function Photo(ctx: ContexteGabarit, r: Rect, rond = false): ReactElement | null {
  if (ctx.controle || !ctx.photo) return null;
  return (
    <img
      alt=""
      src={ctx.photo}
      width={r.l}
      height={r.h}
      style={{
        position: "absolute",
        left: r.x,
        top: r.y,
        objectFit: "cover",
        borderRadius: rond ? 9999 : 0,
      }}
    />
  );
}
