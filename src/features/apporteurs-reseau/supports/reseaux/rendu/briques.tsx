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

type Fond = "clair" | "fort" | "famille";

/**
 * Les DEUX couleurs de la famille (charte § 5.1) : « elle » = prune + or, « lui » = vert profond + anis. Les
 * jetons de la fiche n'en portent qu'une (`anneau`) : la seconde, les pâles et les fonds teintés vivent ici, en
 * hexadécimal (satori ne lit pas les variables CSS).
 */
export const FAMILLES = {
  collaboratrice: {
    base: "#8c1d5e",
    second: "#e5a419",
    claire: "#d97bb0",
    claireSecond: "#f2c867",
    pale: "#f6dcea",
    paleSecond: "#fbeccb",
    fond: "#fff3e6",
    nuit: "#2a0d22",
  },
  collaborateur: {
    base: "#1c5b38",
    second: "#bcc93c",
    claire: "#6fbf8c",
    claireSecond: "#d6df7a",
    pale: "#d9ecdf",
    paleSecond: "#eef2c4",
    fond: "#f7f9ee",
    nuit: "#0e2217",
  },
} as const;
/** Encre de la charte (texte posé sur l'or ou l'anis, jamais de blanc). */
const ENCRE = "#14100e";

export function famille(ctx: ContexteGabarit) {
  return FAMILLES[ctx.p.palette];
}

/** Couleur du texte : noir en mode contrôle, sinon le jeton selon le fond. */
export function couleurTexte(ctx: ContexteGabarit, fond: Fond): string {
  if (ctx.controle) return NOIR;
  return fond === "fort" ? ctx.jetons["texte-sur-fort"] : ctx.jetons.texte;
}

/** Fond de la racine : blanc pur en mode contrôle. */
export function couleurFond(ctx: ContexteGabarit, fond: Fond): string {
  if (ctx.controle) return BLANC;
  if (fond === "famille") return famille(ctx).fond;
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

// ── Décor de famille (charte § 5.1, D5 arches, D13 soleil, D18 pastilles) ─────────────────────────────────────
// Tout ce qui suit est du DÉCOR : il ne s'affiche jamais en mode contrôle (`Racine` masque le décor).

/** Arche (dôme en haut, coins droits en bas), posée librement : cadre de portrait ou forme de fond. */
export function Arche(
  x: number,
  y: number,
  l: number,
  h: number,
  couleur: string,
  extra: CSSProperties = {},
): ReactElement {
  return (
    <div
      style={{
        display: "flex",
        position: "absolute",
        left: x,
        top: y,
        width: l,
        height: h,
        borderRadius: `${l / 2}px ${l / 2}px 0 0`,
        background: couleur,
        ...extra,
      }}
    />
  );
}

/** Disque plein (pastille décorative, galet). */
export function Disque(
  x: number,
  y: number,
  d: number,
  couleur: string,
  extra: CSSProperties = {},
): ReactElement {
  return (
    <div
      style={{
        display: "flex",
        position: "absolute",
        left: x,
        top: y,
        width: d,
        height: d,
        borderRadius: 9999,
        background: couleur,
        ...extra,
      }}
    />
  );
}

/**
 * Soleil (D13) aux deux couleurs de la famille : halo de la couleur claire, couronne de la seconde, cœur pâle.
 * Trois disques concentriques plutôt qu'un dégradé radial : satori rogne le fond d'un dégradé à la hauteur du
 * fichier quand la boîte déborde par le haut (mesuré : coupure nette), les disques n'ont pas ce défaut.
 */
export function Soleil(ctx: ContexteGabarit, x: number, y: number, d: number): ReactElement {
  const f = famille(ctx);
  const centre = (diametre: number, couleur: string, opacite = 1) => (
    <div
      style={{
        display: "flex",
        position: "absolute",
        left: (d - diametre) / 2,
        top: (d - diametre) / 2,
        width: diametre,
        height: diametre,
        borderRadius: 9999,
        background: couleur,
        opacity: opacite,
      }}
    />
  );
  return (
    <div style={{ display: "flex", position: "absolute", left: x, top: y, width: d, height: d }}>
      {centre(d, f.claire, 0.35)}
      {centre(d * 0.78, f.second)}
      {centre(d * 0.5, f.claireSecond)}
      {centre(d * 0.26, f.paleSecond)}
    </div>
  );
}

/** Anneau bicolore autour d'un disque de `d` px (bordure extérieure `base`, intérieure `second`). */
export function DoubleAnneau(
  ctx: ContexteGabarit,
  x: number,
  y: number,
  d: number,
  exterieur: number,
  interieur: number,
  contenu: ReactNode,
): ReactElement {
  const f = famille(ctx);
  const c = d - 2 * (exterieur + interieur);
  return (
    <div
      style={{
        display: "flex",
        position: "absolute",
        left: x,
        top: y,
        width: d,
        height: d,
        borderRadius: 9999,
        background: f.base,
      }}
    >
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: exterieur,
          top: exterieur,
          width: d - 2 * exterieur,
          height: d - 2 * exterieur,
          borderRadius: 9999,
          background: f.second,
        }}
      />
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: exterieur + interieur,
          top: exterieur + interieur,
          width: c,
          height: c,
          borderRadius: 9999,
          overflow: "hidden",
          background: f.fond,
        }}
      >
        {contenu}
      </div>
    </div>
  );
}

/** Photo ronde (la photo publique, sinon rien) dans un double anneau, posée à (x, y) en diamètre `d`. */
export function PhotoRonde(
  ctx: ContexteGabarit,
  x: number,
  y: number,
  d: number,
  exterieur = 16,
  interieur = 10,
): ReactElement | null {
  if (ctx.controle || !ctx.photo) return null;
  const c = d - 2 * (exterieur + interieur);
  return DoubleAnneau(
    ctx,
    x,
    y,
    d,
    exterieur,
    interieur,
    <img
      alt=""
      src={ctx.photo}
      width={c}
      height={c}
      style={{ objectFit: "cover", borderRadius: 9999 }}
    />,
  );
}

/**
 * Étiquette « Collaboratrice Axion-IA.com à Lyon » : or (elle) ou anis (lui), texte encre. Le lieu n'y est
 * que s'il a été consenti (`p.lieu`, déjà filtré) : sinon le département, ou rien. En contrôle : texte noir.
 */
export function Etiquette(
  ctx: ContexteGabarit,
  tailleVoulue: number,
  largeurMax = Number.POSITIVE_INFINITY,
): ReactElement {
  const texte = `${mentionApporteur(ctx.p.accord)}${ctx.p.lieu ? ` ${ctx.p.lieu}` : ""}`;
  // Une seule ligne, jamais coupée : la taille descend jusqu'à ce que texte et marges tiennent dans `largeurMax`.
  const taille = Number.isFinite(largeurMax)
    ? ajusterTaille(texte, largeurMax - 1.4 * tailleVoulue, tailleVoulue, 22, "manrope-700")
    : tailleVoulue;
  return (
    <div
      style={{
        display: "flex",
        alignSelf: "flex-start",
        padding: `${Math.round(taille * 0.28)}px ${Math.round(taille * 0.7)}px`,
        borderRadius: 999,
        background: ctx.controle ? BLANC : famille(ctx).second,
      }}
    >
      <div style={ligne(taille, 700, ctx.controle ? NOIR : ENCRE, { whiteSpace: "nowrap" })}>
        {texte}
      </div>
    </div>
  );
}

/** 1 à 3 secteurs de la personne en pastilles pâles de la famille (une ligne, jamais coupées). */
export function Secteurs(
  ctx: ContexteGabarit,
  taille: number,
  largeurMax: number,
  max = 3,
): ReactElement | null {
  const f = famille(ctx);
  const k = LARGEURS_MOYENNES["manrope-700"];
  const choisis: string[] = [];
  let somme = 0;
  for (const s of ctx.p.secteurs.slice(0, max)) {
    const l = s.length * k * taille + 2 * taille * 0.8 + taille * 0.5;
    if (somme + l > largeurMax && choisis.length > 0) break;
    choisis.push(s);
    somme += l;
  }
  if (choisis.length === 0) return null;
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", gap: Math.round(taille * 0.5) }}>
      {choisis.map((s, i) => (
        <div
          key={s}
          style={{
            display: "flex",
            padding: `${Math.round(taille * 0.26)}px ${Math.round(taille * 0.8)}px`,
            borderRadius: 999,
            background: ctx.controle ? BLANC : i % 2 === 0 ? f.pale : f.paleSecond,
          }}
        >
          <div style={ligne(taille, 700, ctx.controle ? NOIR : ctx.jetons.texte)}>{s}</div>
        </div>
      ))}
    </div>
  );
}

/** Trait de feutre sous le prénom, en seconde couleur (D2). Décor : masqué en contrôle par `Racine`. */
export function Feutre(ctx: ContexteGabarit, x: number, y: number, l: number): ReactElement {
  return (
    <div
      style={{
        display: "flex",
        position: "absolute",
        left: x,
        top: y,
        width: l,
        height: 10,
        borderRadius: 9999,
        background: famille(ctx).second,
      }}
    />
  );
}

/** Photo en arche (dôme, D5) dans un double liseré aux deux couleurs de la famille : base dehors, seconde dedans. */
export function PhotoArche(
  ctx: ContexteGabarit,
  x: number,
  y: number,
  l: number,
  h: number,
  exterieur = 18,
  interieur = 12,
): ReactElement | null {
  if (ctx.controle || !ctx.photo) return null;
  const f = famille(ctx);
  const forme = (w: number) => `${w / 2}px ${w / 2}px 32px 32px`;
  const pas = exterieur + interieur;
  return (
    <div
      style={{
        display: "flex",
        position: "absolute",
        left: x,
        top: y,
        width: l,
        height: h,
        borderRadius: forme(l),
        background: f.base,
      }}
    >
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: exterieur,
          top: exterieur,
          width: l - 2 * exterieur,
          height: h - 2 * exterieur,
          borderRadius: forme(l - 2 * exterieur),
          background: f.second,
        }}
      />
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: pas,
          top: pas,
          width: l - 2 * pas,
          height: h - 2 * pas,
          borderRadius: forme(l - 2 * pas),
          overflow: "hidden",
        }}
      >
        <img
          alt=""
          src={ctx.photo}
          width={l - 2 * pas}
          height={h - 2 * pas}
          style={{ objectFit: "cover" }}
        />
      </div>
    </div>
  );
}
