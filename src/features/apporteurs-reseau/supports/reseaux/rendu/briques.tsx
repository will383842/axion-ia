/* eslint-disable @next/next/no-img-element -- images satori (SVG, PNG), pas du HTML */
/**
 * Briques de la SPEC v4.1 du kit réseaux (maquettes-v4/SPEC.md § 3), portées une à une depuis `generer.mjs` : mêmes
 * paramètres, mêmes pixels. Des FONCTIONS appelées directement (jamais des composants : pas de hooks sous satori).
 * Tout élément est `position: absolute` + `display: flex`, en pixels du fichier, origine en haut à gauche.
 * Ce que satori ne sait pas (textPath, radial-gradient à taille explicite, trame, filtres) passe par un `<svg>`
 * servi en `<img>` : resvg le dessine à l'identique.
 */
import type { CSSProperties, ReactElement, ReactNode } from "react";
import satori from "satori";
import { CONTOURS_DEPARTEMENTS } from "@/components/equipe/contours-departements";
import { OFFRE_MARQUE, SOCLE_MARQUE, accrocheDe } from "../textes/accroche";
import { couleursAffiche } from "../../affiche-journee-ia";
import type { PersonneKit } from "../types";
import type { ContexteGabarit } from "./contexte";
import type { Mesureur } from "./mesure";
import { RATIO_LOGO } from "./logo";
import { LARGEURS_MOYENNES, type ClePolice } from "./polices";

// ── Couleurs : VALEURS CALCULÉES des pages validées (SPEC § 2) ────────────────────────────────
/** Communes aux deux familles. */
export const SOCLE = {
  mocha: "#2a2520",
  encre: "#14100e",
  brique: "#b23f16",
  corail: "#eb8560",
  mandarine: "#ff8a4c",
  ivoire: "#faf8f3",
  ivoireChaud: "#f7f3ea",
  sable: "#f0e9da",
  texte: "#1a1815",
  nuit: "#2a2520",
} as const;

type RVBA = readonly [number, number, number, number];
export interface FamilleKit {
  /** Mot devant « Axion-IA.com » dans l'étiquette ; vide pour le kit sans page (aucun accord connu : « avec Axion-IA.com à Lyon »). */
  accord: "collaboratrice" | "collaborateur" | "";
  vif: string;
  solaire: string;
  tendre: string;
  hA: RVBA;
  hB: RVBA;
  hC: RVBA;
  hA2: RVBA;
}

const hexVersRvba = (hex: string, alpha: number): RVBA => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
  alpha,
];

/**
 * Les couleurs des bannières SONT celles de la famille de la personne (charte § 5.1) : on les LIT dans
 * `couleursAffiche` (la même fonction que l'image de partage et l'affiche), on n'en tient pas une 2e table.
 * ELLE : prune #8c1d5e + or #e5a419. LUI : vert profond #1c5b38 + anis #bcc93c. Accord non précisé : brique
 * #b23f16 + safran #ffb000. Clé = `PersonneKit.palette`.
 */
function famille(
  palette: PersonneKit["palette"],
  accord: FamilleKit["accord"],
  tendre: string,
): FamilleKit {
  const c = couleursAffiche(palette === "defaut" ? null : palette);
  const h = c.halos;
  const hA = hexVersRvba(h?.a ?? c.perso, palette === "collaborateur" ? 0.88 : 0.82);
  return {
    accord,
    vif: c.perso,
    solaire: c.clair,
    tendre,
    hA,
    hB: hexVersRvba(h?.b ?? c.clair, palette === "collaborateur" ? 0.3 : 0.34),
    hC: h
      ? hexVersRvba(h.c, palette === "collaborateur" ? 0.66 : 0.78)
      : hexVersRvba(SOCLE.mocha, 0.7),
    hA2: [hA[0], hA[1], hA[2], +(hA[3] * 0.55).toFixed(3)],
  };
}

export const FAMILLES_KIT: Readonly<Record<PersonneKit["palette"], FamilleKit>> = {
  /** Kit sans page : brique + safran sur mocha (aucun accord connu). */
  defaut: famille("defaut", "", "#ffcfb0"),
  collaboratrice: famille("collaboratrice", "collaboratrice", "#ffcfb0"),
  collaborateur: famille("collaborateur", "collaborateur", "#d4efb4"),
};

export const familleDe = (ctx: ContexteGabarit): FamilleKit => {
  const { palette, couleurs } = ctx.p;
  return couleurs === undefined
    ? FAMILLES_KIT[palette]
    : { ...FAMILLES_KIT[couleurs], accord: FAMILLES_KIT[palette].accord };
};

// ── Outils ────────────────────────────────────────────────────────────────────────────────────
const rgba = ([r, g, b, a]: RVBA): string => `rgba(${r},${g},${b},${+a.toFixed(3)})`;
/** `--sh` des pages : 0 22px 44px -26px rgba(26,24,21,.7), mis à l'échelle k du visuel. */
const OMBRE = (k = 1): string =>
  `0 ${Math.round(22 * k)}px ${Math.round(44 * k)}px -${Math.round(26 * k)}px rgba(26,24,21,.7)`;

/**
 * `transform` d'une rotation de `rot` degrés autour du centre `(cx, cy)` (coordonnées du fichier). Satori arrondit
 * les coefficients de sa matrice à 2 décimales (cos 3° → 1,00 ; sin 3° → 0,05) : le centre de l'élément dérive
 * alors de `Δ·c`, jusqu'à 7 px loin de l'angle haut gauche (cartes, étiquette, rubans décalés de plusieurs pixels
 * par rapport à Chromium, donc aux maquettes). Une translation PLACÉE AVANT la rotation absorbe exactement cet
 * écart : le centre retombe là où la maquette le met. Mesuré sur le SVG de satori.
 */
export function rotationExacte(rot: number, cx: number, cy: number): string {
  const r = (rot * Math.PI) / 180;
  const arrondi = (v: number) => Math.round(v * 100) / 100;
  const da = arrondi(Math.cos(r)) - Math.cos(r);
  const db = arrondi(Math.sin(r)) - Math.sin(r);
  const dx = -(da * cx - db * cy);
  const dy = -(db * cx + da * cy);
  return `translate(${dx.toFixed(3)}px, ${dy.toFixed(3)}px) rotate(${rot}deg)`;
}

const D = (style: CSSProperties, enfants?: ReactNode, key?: string): ReactElement => (
  <div key={key} style={{ display: "flex", ...style }}>
    {enfants}
  </div>
);
const abs = (
  x: number,
  y: number,
  w: number,
  h: number,
  extra: CSSProperties = {},
): CSSProperties => ({
  position: "absolute",
  left: x,
  top: y,
  width: w,
  height: h,
  ...extra,
});

/** Un `<svg>` en `<img>` (data URL) : satori le confie tel quel à resvg. */
function svgImg(svg: string, w: number, h: number, style: CSSProperties = {}): ReactElement {
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  return (
    <img
      alt=""
      src={src}
      width={w}
      height={h}
      style={{ width: w, height: h, objectFit: "contain", ...style }}
    />
  );
}
const svgAbs = (svg: string, x: number, y: number, w: number, h: number) =>
  svgImg(svg, w, h, { position: "absolute", left: x, top: y });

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

/** Réduit `taille` jusqu'à ce que `largeur(taille) ≤ largeurMax` : `T = floor(T × max / mesuré)`, plancher 0,6 T. */
function ajuster(taille: number, largeurMax: number, largeur: (t: number) => number): number {
  const l = largeur(taille);
  if (l <= largeurMax) return taille;
  return Math.max(Math.ceil(taille * 0.6), Math.floor((taille * largeurMax) / l));
}

/** Racine d'un visuel : `largeur × hauteur`, tout en `absolute` dedans. */
export function Racine(ctx: ContexteGabarit, enfants: ReactNode): ReactElement {
  const { largeur, hauteur } = ctx.spec;
  return D(
    {
      position: "relative",
      width: largeur,
      height: hauteur,
      overflow: "hidden",
      fontFamily: "Manrope",
      background: SOCLE.encre,
    },
    enfants,
  );
}

// ── 3.1 fondHeros ─────────────────────────────────────────────────────────────────────────────
export interface Lueur {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  c: string;
  stop?: number;
}
interface OptionsFond {
  base?: string;
  trame?: string;
  pas?: number;
  lueurs?: readonly Lueur[];
}

/** UN `<svg>` `W×H` : aplat, lueurs radiales (copie du `.vif.hero` des pages), trame de points. */
export function FondHeros(
  W: number,
  H: number,
  F: FamilleKit,
  { base = SOCLE.mocha, trame = "rgba(255,255,255,.075)", pas = 8, lueurs }: OptionsFond = {},
): ReactElement {
  const L: readonly Lueur[] = lueurs ?? [
    { cx: 0.9, cy: 0.24, rx: 0.46, ry: 0.62, c: rgba(F.hC) },
    { cx: 0, cy: 1.04, rx: 0.62, ry: 0.8, c: rgba(F.hA), stop: 0.74 },
    { cx: 0, cy: 0.18, rx: 0.34, ry: 0.5, c: rgba(F.hA2) },
    { cx: 0.46, cy: -0.1, rx: 0.38, ry: 0.44, c: rgba(F.hB) },
  ];
  const defs = L.map(
    (l, i) =>
      `<radialGradient id="g${i}"><stop offset="0" stop-color="${l.c}"/><stop offset="${l.stop ?? 0.72}" stop-color="${l.c.replace(/[\d.]+\)$/, "0)")}"/></radialGradient>`,
  ).join("");
  const ell = L.map(
    (l, i) =>
      `<ellipse cx="${l.cx * W}" cy="${l.cy * H}" rx="${l.rx * W}" ry="${l.ry * H}" fill="url(#g${i})"/>`,
  ).join("");
  const r = Math.max(1, pas / 8);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs}<pattern id="p" width="${pas}" height="${pas}" patternUnits="userSpaceOnUse"><circle cx="${pas / 2}" cy="${pas / 2}" r="${r}" fill="${trame}"/></pattern></defs><rect width="${W}" height="${H}" fill="${base}"/>${ell}<rect width="${W}" height="${H}" fill="url(#p)"/></svg>`;
  return svgAbs(svg, 0, 0, W, H);
}

// ── 3.2 prénom ────────────────────────────────────────────────────────────────────────────────
/** « Camille, » géant (ivoire, comme le h1 des pages) et son trait de feutre corail. */
export function Prenom(
  ctx: ContexteGabarit,
  x: number,
  y: number,
  taille: number,
  largeurMax = Number.POSITIVE_INFINITY,
): ReactElement {
  const texte = `${ctx.p.nom},`;
  const mesure = ctx.mesurer(800);
  const T = ajuster(taille, largeurMax, (t) => mesure(texte, t, -0.045));
  // Largeur EXACTE du texte (avance réelle, lettrage compris) : satori l'arrondit à l'entier supérieur, ce qui
  // allongeait le feutre (104 % de cette largeur) de plusieurs pixels par rapport à Chromium.
  const largeurTexte = mesure(texte, T, -0.045);
  const wFeutre = largeurTexte * 1.04;
  const hFeutre = T * 0.14;
  // Pixels explicites : `width="100%"` rendait le trait à l'échelle 1 (10 px) au lieu de l'échelle non uniforme de
  // Chromium (≈ 14 px d'épaisseur verticale, `preserveAspectRatio="none"`).
  const feutre = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${wFeutre} ${hFeutre}" width="${wFeutre}" height="${hFeutre}"><g transform="scale(${wFeutre / 300} ${hFeutre / 20})"><path d="M4 12C60 4 120 16 180 8s90 2 116 4" fill="none" stroke="${SOCLE.corail}" stroke-width="${Math.max(5, T * 0.052)}" stroke-linecap="round"/></g></svg>`;
  return D(
    { position: "absolute", left: x, top: y, flexDirection: "column", paddingBottom: T * 0.1 },
    [
      D(
        {
          fontFamily: "Manrope",
          fontWeight: 800,
          fontSize: T,
          lineHeight: 0.9,
          // Satori ne crène pas : le crénage de Chromium est rattrapé en le répartissant sur les lettres.
          letterSpacing: `${(-0.045 + mesure.crenage(texte) / [...texte].length) * T}px`,
          color: SOCLE.ivoire,
          whiteSpace: "nowrap",
          width: largeurTexte,
        },
        texte,
        "t",
      ),
      D(
        {
          position: "absolute",
          left: -largeurTexte * 0.02,
          width: wFeutre,
          bottom: -T * 0.04,
          height: hFeutre,
        },
        svgImg(feutre, wFeutre, hFeutre, { objectFit: "fill" }),
        "f",
      ),
    ],
  );
}

// ── 3.3 étiquette ─────────────────────────────────────────────────────────────────────────────
/**
 * « collaboratrice Axion-IA.com à Lyon » : pilule −2° (`.sous`), fond or / anis, texte `#1a1815`.
 * `deuxLignes` : « collaboratrice » / « Axion-IA.com à Lyon » (formats étroits : le texte garde sa taille).
 * La largeur ET la hauteur de la pilule sont écrites dans le style : les tests lisent les boîtes dans l'arbre.
 */
export function Etiquette(
  ctx: ContexteGabarit,
  x: number,
  y: number,
  taille: number,
  largeurMax = Number.POSITIVE_INFINITY,
  { deuxLignes = false, lignesMax = 2 }: { deuxLignes?: boolean; lignesMax?: 2 | 3 } = {},
): ReactElement {
  const F = familleDe(ctx);
  const mesure = ctx.mesurer(700);
  // Sans accord connu (kit sans page) : « avec Axion-IA.com à Lyon », jamais « Gaëlle, Axion-IA.com à Lyon ».
  const mot = F.accord || "avec";
  const lieu = ctx.p.lieu ? ` ${ctx.p.lieu}` : "";
  const court = ctx.p.lieuCourt ?? "";
  // Candidats, du plus court au plus haut : une ligne, deux lignes (accord / « Axion-IA.com à Lyon »), trois lignes
  // (accord / « Axion-IA.com » / lieu : le lieu long d'un département, « dans le Rhône »). On prend le premier qui
  // tient à la taille voulue : le texte garde sa taille plutôt que de rétrécir ; `deuxLignes` saute la première.
  // Repli quand rien ne tient avec le lieu complet (« dans les Alpes-de-Haute-Provence ») : le lieu court (« Alpes-de-
  // Haute-Provence », la ville seule) en ligne raccourcie ; en dernier recours, pas de lieu du tout.
  const candidats: string[][] = [];
  const ajouter = (fin: string, avecTrois: string | null) => {
    if (!deuxLignes) candidats.push([`${mot} ${fin}`]);
    candidats.push([mot, fin]);
    if (avecTrois && lignesMax >= 3) candidats.push([mot, "Axion-IA.com", avecTrois]);
  };
  ajouter(`Axion-IA.com${lieu}`, lieu ? lieu.trim() : null);
  if (court) candidats.push([mot, `Axion-IA.com · ${court}`]);
  if (lieu) ajouter("Axion-IA.com", null);
  const tient = (l: string[]) =>
    Math.max(...l.map((x) => mesure(x, taille, -0.02))) + 1.4 * taille <= largeurMax;
  const lignes = candidats.find(tient) ?? candidats.filter((c) => c.length <= lignesMax).at(-1)!;
  const plusLarge = (s: number) => Math.max(...lignes.map((l) => mesure(l, s, -0.02)));
  const t = ajuster(taille, largeurMax, (s) => plusLarge(s) + 1.4 * s);
  const w = plusLarge(t) + 1.4 * t;
  const h = t * 1.12 * lignes.length + t * 0.6;
  return D(
    {
      position: "absolute",
      left: x,
      top: y,
      flexDirection: "column",
      padding: `${t * 0.28}px ${t * 0.7}px ${t * 0.32}px`,
      width: w,
      height: h,
      borderRadius: lignes.length > 1 ? t * 0.9 : 999,
      background: F.solaire,
      color: SOCLE.texte,
      fontFamily: "Manrope",
      fontWeight: 700,
      fontSize: t,
      lineHeight: 1.12,
      whiteSpace: "nowrap",
      transform: rotationExacte(-2, x + w / 2, y + h / 2),
      boxShadow: OMBRE(),
    },
    lignes.map((l, i) =>
      D(
        {
          letterSpacing: `${(-0.02 + mesure.crenage(l) / [...l].length) * t}px`,
          whiteSpace: "nowrap",
        },
        l,
        `e${i}`,
      ),
    ),
  );
}

// ── 3.4 arche ─────────────────────────────────────────────────────────────────────────────────
/** Photo cadrée `cover`, ancrage 50 % `ancrageY`. */
export function Photo(
  src: string,
  w: number,
  h: number,
  ancrageY = 20,
  style: CSSProperties = {},
): ReactElement {
  return (
    <img
      alt=""
      src={src}
      width={w}
      height={h}
      style={{
        width: w,
        height: h,
        objectFit: "cover",
        objectPosition: `50% ${ancrageY}%`,
        ...style,
      }}
    />
  );
}

/**
 * Sans photo (kit « sans page » ou photo non fournie) : à la place de la photo, le monogramme de l'INITIALE du
 * prénom (aplat de la famille, lettre ivoire). Jamais un faux visage.
 */
export function Monogramme(ctx: ContexteGabarit, w: number, h: number): ReactElement {
  const initiale = Array.from(ctx.p.nom.trim())[0]?.toLocaleUpperCase("fr-FR") ?? "A";
  return D(
    {
      width: w,
      height: h,
      alignItems: "center",
      justifyContent: "center",
      background: familleDe(ctx).vif,
      color: SOCLE.ivoire,
      fontFamily: "Manrope",
      fontWeight: 800,
      fontSize: Math.round(Math.min(w, h) * 0.62),
      lineHeight: 1,
    },
    initiale,
  );
}

/** `.arche.plein` : sommet en demi-cercle, pieds arrondis 32 k. */
export function Arche(
  ctx: ContexteGabarit,
  x: number,
  y: number,
  w: number,
  h: number,
  k: number,
): ReactElement {
  const rb = Math.round(32 * k);
  return D(
    {
      ...abs(x, y, w, h),
      overflow: "hidden",
      borderRadius: `${w / 2}px ${w / 2}px ${rb}px ${rb}px`,
      boxShadow: OMBRE(k),
    },
    ctx.photo ? Photo(ctx.photo, w, h) : Monogramme(ctx, w, h),
  );
}

// ── 3.5 cachet ────────────────────────────────────────────────────────────────────────────────
/** Largeurs approchées des glyphes de Manrope 800 (em) pour répartir le texte du cachet (table de `generer.mjs`). */
const larg = (c: string): number =>
  " .·,:;'’".includes(c)
    ? 0.3
    : "iIl|j!".includes(c)
      ? 0.3
      : "frt-".includes(c)
        ? 0.42
        : "mwMW".includes(c)
          ? 0.86
          : /[A-Z]/.test(c)
            ? 0.7
            : 0.6;

/** Les cachets déjà dessinés (même taille, même angle, même ville : même image). */
const cachets = new Map<string, Promise<ReactElement>>();

/**
 * Cachet rond brique « Axion-IA.com · Lyon · » avec le A. Commun aux deux familles.
 *
 * Le texte circulaire est posé lettre par lettre (satori ne sait pas `textPath`), puis les lettres sont dessinées
 * dans leur PROPRE image, à l'origine, et collées sur le disque : mesuré, satori fait pivoter un texte autour d'un
 * centre de plus en plus faux à mesure qu'il s'éloigne de l'angle haut gauche du visuel (lettres entassées, de
 * travers dès x ≈ 800). À l'origine la rotation est exacte. Asynchrone : le rendu des lettres l'est.
 */
export function Cachet(
  ctx: ContexteGabarit,
  cx: number,
  cy: number,
  d: number,
  rot = -12,
  { texte = true }: { texte?: boolean } = {},
): Promise<ReactElement> {
  const lettres = texte ? `Axion-IA.com · ${ctx.p.lieuCourt ? `${ctx.p.lieuCourt} · ` : ""}` : "";
  const cle = `${lettres}|${d}|${rot}|${texte}`;
  let anneau = cachets.get(cle);
  if (!anneau) {
    anneau = dessinerCachet(ctx, lettres, d, rot, texte);
    cachets.set(cle, anneau);
  }
  return anneau.then((image) =>
    D(
      {
        ...abs(cx - d / 2, cy - d / 2, d, d),
        borderRadius: 999,
        boxShadow: `0 ${16 * (d / 104)}px ${30 * (d / 104)}px -${12 * (d / 104)}px rgba(30,6,0,.75)`,
      },
      image,
    ),
  );
}

async function dessinerCachet(
  ctx: ContexteGabarit,
  lettres: string,
  d: number,
  rot: number,
  texte: boolean,
): Promise<ReactElement> {
  const u = d / 104;
  const total = [...lettres].reduce((s, c) => s + larg(c), 0);
  const fs = 9.6 * u * 1.04;
  const rayon = 36 * u + fs * 0.36;
  let acc = 0;
  const spans = [...lettres].map((c, i) => {
    // Le cachet entier est penché de `rot` : l'angle de chaque lettre l'est aussi.
    const a = ((acc + larg(c) / 2) / total) * 360 - 90 + rot;
    acc += larg(c);
    const t = (a * Math.PI) / 180;
    const bw = fs * 1.2;
    return D(
      {
        position: "absolute",
        justifyContent: "center",
        alignItems: "center",
        left: d / 2 + rayon * Math.sin(t) - bw / 2,
        top: d / 2 - rayon * Math.cos(t) - bw / 2,
        width: bw,
        height: bw,
        fontFamily: "Manrope",
        fontWeight: 800,
        fontSize: fs,
        lineHeight: 1,
        color: "#ffffff",
        transform: `rotate(${a.toFixed(1)}deg)`,
      },
      c === " " ? "\u00a0" : c,
      `l${i}`,
    );
  });
  const centre = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 104" width="${d}" height="${d}"><circle cx="52" cy="52" r="52" fill="${SOCLE.brique}"/>${texte ? "" : `<circle cx="52" cy="52" r="44" fill="none" stroke="${SOCLE.ivoireChaud}" stroke-width="1.6" stroke-dasharray="2 4" stroke-linecap="round"/>`}<circle cx="52" cy="52" r="14" fill="${SOCLE.ivoireChaud}"/><path transform="rotate(${rot} 52 52)" d="M45 59 52 44l7 15M47.5 54.5h9" fill="none" stroke="${SOCLE.brique}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const calque = spans.length
    ? await satori(D({ position: "relative", width: d, height: d, fontFamily: "Manrope" }, spans), {
        width: d,
        height: d,
        fonts: ctx.polices,
      })
    : null;
  return D({ ...abs(0, 0, d, d) }, [
    svgAbs(centre, 0, 0, d, d),
    calque ? svgAbs(calque, 0, 0, d, d) : null,
  ]);
}

// ── 3.6 carte ville ───────────────────────────────────────────────────────────────────────────
/** Le contour du département de la personne, ou `null` (outre-mer, département inconnu : pas de carte). */
export function contourDe(ctx: ContexteGabarit) {
  const code = ctx.p.codeDep ?? null;
  return code ? (CONTOURS_DEPARTEMENTS[code] ?? null) : null;
}

/** Silhouette du département (or / anis) et point brique sur la ville. */
function silhouette(ctx: ContexteGabarit, w: number, h: number): ReactElement | null {
  const c = contourDe(ctx);
  if (!c) return null;
  const F = familleDe(ctx);
  const pt = ctx.p.pointVille;
  // Le `viewBox` a EXACTEMENT le rapport de la boîte (contour centré, marge 8) : satori étire une image SVG à sa
  // boîte sans respecter `preserveAspectRatio`, il ne doit donc rien y avoir à préserver.
  const pad = 8;
  const echelle = Math.min(w / (c.w + 2 * pad), h / (c.h + 2 * pad));
  const vbW = w / echelle;
  const vbH = h / echelle;
  const vbX = -pad - (vbW - (c.w + 2 * pad)) / 2;
  const vbY = -pad - (vbH - (c.h + 2 * pad)) / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="${w}" height="${h}"><path d="${c.p}" fill="${F.solaire}" stroke="${F.solaire}" stroke-width="3" stroke-linejoin="round"/>${pt ? `<circle cx="${pt.x}" cy="${pt.y}" r="11" fill="${SOCLE.brique}"/><circle cx="${pt.x}" cy="${pt.y}" r="4" fill="${SOCLE.ivoireChaud}"/>` : ""}</svg>`;
  return svgImg(svg, w, h);
}

/** `.t1` : fond `#faf8f3`, silhouette, « Lyon · 69 ». `null` sans contour : le décor se passe de la carte. */
export function CarteDep(
  ctx: ContexteGabarit,
  x: number,
  y: number,
  w: number,
  h: number,
  k: number,
  rot = 0,
  { label = true }: { label?: boolean } = {},
): ReactElement | null {
  const libelle = [ctx.p.lieuCourt, ctx.p.codeDep].filter(Boolean).join(" · ");
  const avecLabel = label && libelle !== "";
  const sil = silhouette(ctx, w - 28 * k, h - 28 * k - (avecLabel ? 30 * k : 0));
  if (!sil) return null;
  return D(
    {
      ...abs(x, y, w, h),
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      padding: 14 * k,
      borderRadius: 26 * k,
      background: SOCLE.ivoire,
      boxShadow: OMBRE(k),
      transform: rotationExacte(rot, x + w / 2, y + h / 2),
    },
    [
      sil,
      avecLabel
        ? D(
            {
              marginTop: 6 * k,
              fontFamily: "Manrope",
              fontWeight: 800,
              fontSize: 17 * k,
              color: SOCLE.texte,
              whiteSpace: "nowrap",
            },
            libelle,
            "lib",
          )
        : null,
    ],
  );
}

// ── 3.7 carte « ans de métier » ───────────────────────────────────────────────────────────────
/** `.t2` : carte brique « 12 / ans de métier ». Rien si `metier` est vide : le visuel prend sa variante sans métier. */
export function CarteMetier(
  ctx: ContexteGabarit,
  x: number,
  y: number,
  w: number,
  h: number,
  k: number,
  rot = 0,
): ReactElement | null {
  if (!ctx.p.metier) return null;
  return D(
    {
      ...abs(x, y, w, h),
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 26 * k,
      background: SOCLE.brique,
      color: "#ffffff",
      boxShadow: OMBRE(k),
      transform: rotationExacte(rot, x + w / 2, y + h / 2),
    },
    [
      D(
        {
          fontFamily: "Manrope",
          fontWeight: 800,
          fontSize: 88 * k,
          lineHeight: 0.85,
          letterSpacing: "-0.05em",
        },
        String(ctx.p.metier),
        "n",
      ),
      D(
        {
          marginTop: 8 * k,
          fontFamily: "Manrope",
          fontWeight: 700,
          fontSize: 17 * k,
          whiteSpace: "nowrap",
        },
        "ans de métier",
        "u",
      ),
    ],
  );
}

// ── 3.8 rubans ────────────────────────────────────────────────────────────────────────────────
/** Bande penchée, éléments séparés par des points ronds ; `decalage` la fait « continuer » hors champ. */
export function Ruban(
  x: number,
  y: number,
  w: number,
  h: number,
  rot: number,
  fond: string,
  couleur: string,
  items: readonly string[],
  taille: number,
  {
    decalage = 0,
    texte = true,
    mesure,
  }: { decalage?: number; texte?: boolean; mesure?: Mesureur } = {},
): ReactElement {
  const suite = texte
    ? [...items, ...items, ...items].flatMap((t, i) => [
        i
          ? D(
              {
                width: taille * 0.42,
                height: taille * 0.42,
                borderRadius: 999,
                background: couleur,
                marginLeft: taille * 0.9,
                marginRight: taille * 0.9,
                flexShrink: 0,
              },
              null,
              `p${i}`,
            )
          : null,
        // Satori ARRONDIT à l'entier supérieur la largeur d'un texte (« Partout en France » : 212 px au lieu de
        // 208,9) : sur un ruban de 7 à 12 éléments la dérive atteint 15 px. Largeur explicite = avance réelle.
        D(
          {
            flexShrink: 0,
            whiteSpace: "nowrap",
            ...(mesure
              ? {
                  width: mesure(t, taille),
                  letterSpacing: `${(mesure.crenage(t) / [...t].length) * taille}px`,
                }
              : {}),
          },
          t,
          `t${i}`,
        ),
      ])
    : null;
  return D(
    {
      ...abs(x, y, w, h),
      alignItems: "center",
      overflow: "hidden",
      background: fond,
      color: couleur,
      fontFamily: "Manrope",
      fontWeight: 800,
      fontSize: taille,
      lineHeight: 1,
      transform: rotationExacte(rot, x + w / 2, y + h / 2),
      boxShadow: OMBRE(),
    },
    D({ alignItems: "center", flexShrink: 0, marginLeft: -decalage }, suite),
  );
}

/** Ruban secteurs : fond or / anis. Secteurs de la personne (ou les offres seules), puis les offres. */
export function RubanSecteurs(
  ctx: ContexteGabarit,
  x: number,
  y: number,
  w: number,
  h: number,
  rot: number,
  taille: number,
  decalage = 0,
  texte = true,
): ReactElement {
  return Ruban(
    x,
    y,
    w,
    h,
    rot,
    familleDe(ctx).solaire,
    SOCLE.texte,
    [...ctx.p.secteurs, "Journée IA", "Formation", "Intégration"],
    taille,
    { decalage, texte, mesure: ctx.mesurer(800) },
  );
}
/** Ruban offre (LinkedIn, TikTok) : la société et ses offres passent avant les secteurs. */
export function RubanOffre(
  ctx: ContexteGabarit,
  x: number,
  y: number,
  w: number,
  h: number,
  rot: number,
  taille: number,
  decalage = 0,
): ReactElement {
  return Ruban(x, y, w, h, rot, familleDe(ctx).solaire, SOCLE.texte, OFFRE_MARQUE, taille, {
    decalage,
    mesure: ctx.mesurer(800),
  });
}
/** Ruban socle : brique, texte blanc. Dit la SOCIÉTÉ et le RÉSEAU NATIONAL. */
export function RubanSocle(
  ctx: ContexteGabarit,
  x: number,
  y: number,
  w: number,
  h: number,
  rot: number,
  taille: number,
  decalage = 0,
  texte = true,
): ReactElement {
  return Ruban(x, y, w, h, rot, SOCLE.brique, "#ffffff", SOCLE_MARQUE, taille, { decalage, texte });
}

// ── 3.9 anneaux ───────────────────────────────────────────────────────────────────────────────
/** Photo ronde à DOUBLE ANNEAU : or / anis (aplat) dehors, prune / vert dedans, liserés encre et ivoire chaud. */
export function Anneaux(ctx: ContexteGabarit, cx: number, cy: number, R: number): ReactElement {
  const F = familleDe(ctx);
  const u = R / 540;
  const rings = `<svg xmlns="http://www.w3.org/2000/svg" width="${2 * R}" height="${2 * R}" viewBox="0 0 1080 1080"><circle cx="540" cy="540" r="540" fill="${F.solaire}"/><circle cx="540" cy="540" r="504" fill="${SOCLE.encre}"/><circle cx="540" cy="540" r="494" fill="${F.vif}"/><circle cx="540" cy="540" r="460" fill="${SOCLE.ivoireChaud}"/></svg>`;
  const rp = 452 * u;
  return D({ ...abs(cx - R, cy - R, 2 * R, 2 * R), borderRadius: 999 }, [
    svgAbs(rings, 0, 0, 2 * R, 2 * R),
    D(
      { ...abs(R - rp, R - rp, 2 * rp, 2 * rp), overflow: "hidden", borderRadius: 999 },
      ctx.photo ? Photo(ctx.photo, 2 * rp, 2 * rp) : Monogramme(ctx, 2 * rp, 2 * rp),
      "ph",
    ),
  ]);
}

// ── 3.10 logo ─────────────────────────────────────────────────────────────────────────────────
export const hauteurLogo = (w: number): number => Math.round(w / RATIO_LOGO);

/** Le logo officiel (pilule blanche), fichier octet pour octet. Jamais pivoté, recoloré, ombré. */
export function Logo(ctx: ContexteGabarit, x: number, y: number, w: number): ReactElement {
  const h = hauteurLogo(w);
  return (
    <img
      alt=""
      src={ctx.logo}
      width={w}
      height={h}
      style={{ position: "absolute", left: x, top: y, width: w, height: h }}
    />
  );
}
/** Logo centré horizontalement sur `cx`, verticalement sur `cy`. */
export const LogoCentre = (ctx: ContexteGabarit, cx: number, cy: number, w: number) =>
  Logo(ctx, Math.round(cx - w / 2), Math.round(cy - hauteurLogo(w) / 2), w);

/** Photo ronde + logo en bas, dans le cercle (vue avatar). */
export function AnneauxLogo(ctx: ContexteGabarit, cx: number, cy: number, R: number): ReactElement {
  return D({ ...abs(0, 0, ctx.spec.largeur, ctx.spec.hauteur) }, [
    <div key="a" style={{ display: "flex" }}>
      {Anneaux(ctx, cx, cy, R)}
    </div>,
    <div key="l" style={{ display: "flex" }}>
      {LogoCentre(ctx, cx, cy + (392 * R) / 540, (560 * R) / 540)}
    </div>,
  ]);
}

// ── 3.11 pictos ───────────────────────────────────────────────────────────────────────────────
export type NomPicto = "secteurs" | "journee" | "contact" | "avis";

/** Symboles `ill-*` des pages, classes résolues en couleurs calculées. */
export function Picto(nom: NomPicto, F: FamilleKit, taille: number): ReactElement {
  const c = {
    fs: F.solaire,
    ft: SOCLE.brique,
    fm: SOCLE.mandarine,
    fb: "#ffffff",
    fd: F.tendre,
    fi: SOCLE.ivoireChaud,
  };
  const z = `fill="none" stroke="${SOCLE.nuit}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`;
  const zl = (e: number) => z.replace('stroke-width="3"', `stroke-width="${e}"`);
  const S: Record<NomPicto, string> = {
    secteurs: `<rect x="6" y="100" width="38" height="14" rx="3" fill="${c.ft}"/><rect x="48" y="100" width="38" height="14" rx="3" fill="${c.ft}"/><rect x="26" y="84" width="38" height="14" rx="3" fill="${c.fm}"/><path d="M24 62C24 38 40 22 60 22S96 38 96 62Z" fill="${c.fs}"/><rect x="14" y="62" width="92" height="10" rx="5" fill="${c.fs}"/><rect x="54" y="22" width="12" height="40" fill="${c.fb}"/><path d="M84 116 98 84l14 10Z" fill="#e9e3d6"/><path d="M104 88 112 70" ${zl(7)}/>`,
    journee: `<circle cx="60" cy="50" r="30" fill="${c.fs}"/><path d="M46 78h28v14a8 8 0 0 1-8 8H54a8 8 0 0 1-8-8Z" fill="${c.fi}"/><path d="M52 86h16" ${z}/><path d="M52 52 58 60 70 42" ${zl(5)}/><path d="M60 6v8M24 18l6 6M96 18l-6 6M8 50h8M104 50h8" fill="none" stroke="${SOCLE.corail}" stroke-width="4" stroke-linecap="round"/>`,
    contact: `<rect x="10" y="30" width="100" height="68" rx="12" fill="${c.fd}"/><path d="M12 36 60 72 108 36" ${z}/><circle cx="98" cy="28" r="17" fill="${c.fs}"/><path d="m90 28 6 6 11-12" ${zl(4)}/><path d="M4 58h12M0 72h10" fill="none" stroke="${SOCLE.corail}" stroke-width="3" stroke-linecap="round"/>`,
    avis: `<g transform="translate(60 60) scale(4.2) translate(-10 -10)"><path fill="${c.fs}" d="m10 1.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z"/></g><path d="M18 26 21 32 28 33 23 38 24 45 18 41 12 45 13 38 8 33 15 32Z" fill="${c.ft}"/><path d="M102 82 104.5 87 110 88 106 92 107 97.5 102 95 97 97.5 98 92 94 88 99.5 87Z" fill="${c.fm}"/>`,
  };
  return svgImg(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${taille}" height="${taille}">${S[nom]}</svg>`,
    taille,
    taille,
  );
}

// ── Texte ─────────────────────────────────────────────────────────────────────────────────────
export function Texte(
  x: number,
  y: number,
  w: number,
  style: CSSProperties,
  contenu: ReactNode,
): ReactElement {
  return D(
    { position: "absolute", left: x, top: y, width: w, fontFamily: "Manrope", ...style },
    contenu,
  );
}

/** L'accroche (étage 2) : celle du premier secteur de la page, sinon la générale. Sable, Manrope 700. */
export function Accroche(ctx: ContexteGabarit, x: number, y: number, w: number, taille: number) {
  return Texte(
    x,
    y,
    w,
    {
      fontWeight: 700,
      fontSize: taille,
      lineHeight: 1.18,
      color: SOCLE.sable,
      letterSpacing: "-0.01em",
    },
    accrocheDe(ctx.p.secteurs),
  );
}

// ── 3.12 Google : photo pleine, filet de famille, anneau du cercle ────────────────────────────
/** Filet de famille en pied d'image : liseré brique, liseré prune / vert, bande or / anis (les rubans, sans mot). */
export function FiletFamille(F: FamilleKit, W: number, H: number, h: number): ReactElement {
  const a = Math.round(h * 0.56);
  const b = Math.round(h * 0.26);
  const c = h - a - b;
  return D({ ...abs(0, H - h, W, h), flexDirection: "column" }, [
    D({ width: W, height: c, background: SOCLE.brique }, null, "c"),
    D({ width: W, height: b, background: F.vif }, null, "b"),
    D({ width: W, height: a, background: F.solaire }, null, "a"),
  ]);
}

/** Anneau de famille sur le bord du cercle où Google montre le logo : or / anis, liseré encre, prune / vert. */
export function AnneauCercle(F: FamilleKit, D_: number): ReactElement {
  const r = D_ / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${D_}" height="${D_}" viewBox="0 0 ${D_} ${D_}"><circle cx="${r}" cy="${r}" r="${r - 13}" fill="none" stroke="${F.solaire}" stroke-width="26"/><circle cx="${r}" cy="${r}" r="${r - 30}" fill="none" stroke="${SOCLE.encre}" stroke-width="6"/><circle cx="${r}" cy="${r}" r="${r - 43}" fill="none" stroke="${F.vif}" stroke-width="20"/></svg>`;
  return svgAbs(svg, 0, 0, D_, D_);
}

/** Anneau pointillé du centre des couvertures « À la une » (rond de 760 centré en 540, 960). */
export function AnneauPointille(couleur: string, opacite: number): ReactElement {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="760" viewBox="0 0 760 760"><circle cx="380" cy="380" r="350" fill="none" stroke="${couleur}" stroke-opacity="${opacite}" stroke-width="6" stroke-dasharray="2 22" stroke-linecap="round"/></svg>`;
  return svgAbs(svg, 160, 580, 760, 760);
}

export { OMBRE, D as Boite, abs as positionAbsolue, rgba as rgbaCss };
