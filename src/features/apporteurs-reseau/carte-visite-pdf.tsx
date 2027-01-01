// La CARTE DE VISITE d'un apporteur en vrai PDF, UNE SEULE carte, en trois fichiers :
// `recto` (1 page), `verso` (1 page), `complet` (2 pages). Module SERVEUR, appelé seulement par la route
// `supports/carte/pdf`. Il ne lit ni la base ni le dossier : tout vient du `ModeleCarte` (pur).
// Qualité d'impression : tout est VECTORIEL (texte en polices incorporées, logo en chemins, QR en rectangles,
// jamais d'image matricielle). Géométrie (mm) : carte 85 × 55 + fond perdu 1,5 mm par côté → page de 88 × 58 (gabarit Vistaprint, 300 dpi), le fond
// déborde jusqu'au bord de la page ; zone de sécurité Vistaprint 82 × 52 (3 mm du bord de la page) : texte et QR restent à
// 4,5 mm du bord de la carte, soit 6 mm du bord de la page ; AUCUN trait de coupe.
// Limite connue : react-pdf sort du RVB.

import { existsSync } from "node:fs";
import { join } from "node:path";

import {
  Circle,
  Defs,
  Document,
  Font,
  G,
  LinearGradient,
  Page,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import QRCode from "qrcode";

import { enBuffer, txt } from "@/features/conformite-rgpd/registre-pdf";
import { CONSULTATION, ENREGISTREMENT, enTeteContentDisposition } from "@/lib/content-disposition";

import { LIBELLES_CARTE, NOMS_FICHIERS_CARTE } from "./carte-visite-libelles";
import { lireLogo } from "./carte-visite-logo";
import { PICTO_EMAIL, PICTO_TELEPHONE, TRAIT_ONDULE } from "./carte-visite-pictos";
import type { FormatCarte, ModeleCarte } from "./carte-visite";
import { choisirPoliceNom } from "./supports/police-nom/choisir";
import { poserBoitesImpression, type BoitesPdf } from "./supports/boites-impression";

const PT = 72 / 25.4;
const mm = (v: number): number => v * PT;

/** Carte 85 × 55 + fond perdu 1,5 mm par côté : la page fait 88 × 58. Toutes les cotes « c… » sont celles de la maquette (origine = coin de la carte). */
const CARTE = { l: 85, h: 55, fp: 1.5 } as const;
const FACE = { l: CARTE.l + 2 * CARTE.fp, h: CARTE.h + 2 * CARTE.fp } as const; // 88 × 58
const W = mm(FACE.l);
const H = mm(FACE.h);
/** x ou y de la carte (mm) → points sur la page. */
const cx = (v: number): number => mm(v + CARTE.fp);

// Manrope 800 (ExtraBold) n'est pas dans le registre partagé : famille propre à la carte, avec repli sur « Manrope ».
const MANROPE = "ManropeCarte";
const FICHIER = (nom: string): string => join(process.cwd(), "public", "fonts", nom);
let policesPretes = false;
function enregistrerPolices(): string {
  if (policesPretes) return MANROPE;
  const xb = FICHIER("Manrope-ExtraBold.ttf");
  const b = FICHIER("Manrope-Bold.ttf");
  const r = FICHIER("Manrope-Regular.ttf");
  if (existsSync(xb) && existsSync(b) && existsSync(r)) {
    Font.register({
      family: MANROPE,
      fonts: [
        { src: r, fontWeight: 400 },
        { src: b, fontWeight: 700 },
        { src: xb, fontWeight: 800 },
      ],
    });
    policesPretes = true;
    return MANROPE;
  }
  return "Manrope";
}

/** La police complète, enregistrée au premier nom qui la demande. */
const COMPLETE = "ManropeCarteComplete";
let completePrete = false;
function enregistrerComplete(police: Buffer): void {
  if (completePrete) return;
  const src = `data:font/ttf;base64,${police.toString("base64")}`;
  Font.register({ family: COMPLETE, fonts: [{ src, fontWeight: 800 }] });
  completePrete = true;
}

/** La carte telle qu'elle s'écrit : `nomComplet` quand son nom demande la police complète. */
type CarteEcrite = ModeleCarte & { readonly nomComplet?: boolean };

/** La règle commune (`supports/police-nom`) : nom courant inchangé, jamais de signe faux. */
async function ecrireNom(m: ModeleCarte): Promise<CarteEcrite> {
  const choix = await choisirPoliceNom([...m.prenomLignes, ...m.nomLignes].join(" "), 800);
  // NFC : un accent saisi à part redevient une seule lettre, même dans la police du dépôt.
  const nfc = (l: string[]): string[] => l.map((x) => x.normalize("NFC"));
  if (!choix.complete) {
    const prenomLignes = nfc(m.prenomLignes);
    const initiale = ([...(prenomLignes[0] ?? "")][0] ?? "").toLocaleUpperCase("fr-FR");
    return { ...m, prenomLignes, nomLignes: nfc(m.nomLignes), initiale };
  }
  enregistrerComplete(choix.police);
  const lignes = async (l: string[]): Promise<string[]> =>
    choix.nom
      ? (await Promise.all(l.map(async (x) => (await choisirPoliceNom(x, 800)).nom))).filter(
          Boolean,
        )
      : [];
  const prenomLignes = await lignes(m.prenomLignes);
  return {
    ...m,
    nomComplet: true,
    prenomLignes,
    nomLignes: await lignes(m.nomLignes),
    initiale: ([...(prenomLignes[0] ?? "")][0] ?? "").toLocaleUpperCase("fr-FR"),
  };
}

const F = {
  serif: "Fraunces",
  get sans(): string {
    return policesPretes ? MANROPE : "Manrope";
  },
};
const COULEUR_PAPIER = "#f7f3ea"; // ivoire de la maquette (texte clair, bord de l'arche, picto)

/** La taille de page (88 × 58 mm), en points. */
export const TAILLE_PAGE: [number, number] = [W, H];

type Face = "recto" | "verso";

/** « rgba(217,123,176,.8) » → couleur + opacité (react-pdf n'accepte pas rgba dans un Stop). */
function rgba(v: string): { c: string; o: number } {
  const m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(v.replace(/\s+/g, ""));
  if (!m) return { c: v, o: 1 };
  const h = (n: string) => Number(n).toString(16).padStart(2, "0");
  return { c: `#${h(m[1] ?? "0")}${h(m[2] ?? "0")}${h(m[3] ?? "0")}`, o: Number(m[4]) };
}

/** Sommet en demi-cercle, pied droit : l'arche (x, y, l, h en points). */
function archePath(x: number, y: number, l: number, h: number): string {
  const r = l / 2;
  return `M ${x} ${y + h} L ${x} ${y + r} A ${r} ${r} 0 0 1 ${x + l} ${y + r} L ${x + l} ${y + h} Z`;
}

/** Dégradé linéaire CSS d'angle `deg` sur la boîte (x, y, l, h) : extrémités en coordonnées utilisateur. */
function degrade(deg: number, x: number, y: number, l: number, h: number) {
  const a = (deg * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const demi = (Math.abs(l * dx) + Math.abs(h * dy)) / 2;
  const mx = x + l / 2;
  const my = y + h / 2;
  return { x1: mx - dx * demi, y1: my - dy * demi, x2: mx + dx * demi, y2: my + dy * demi };
}

function Logo({ variante, largeur }: { variante: "blanc" | "couleur"; largeur: number }) {
  const logo = lireLogo(variante);
  if (!logo) return null;
  const [x, y, w, h] = logo.viewBox;
  return (
    <Svg
      viewBox={`${x} ${y} ${w} ${h}`}
      style={{ width: mm(largeur), height: mm(largeur) * (h / w) }}
    >
      {logo.chemins.map((c, i) => (
        <Path key={i} d={c.d} fill={c.fill} fillRule="evenodd" />
      ))}
    </Svg>
  );
}

/** QR vectoriel : modules sombres fusionnés par plages d'une ligne ; `calme` = 2 modules de silence + le liseré blanc de la boîte. */
function CodeQr({ url, cote, couleur }: { url: string; cote: number; couleur: string }) {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const calme = 2;
  const total = n + 2 * calme;
  const rects: { x: number; y: number; w: number }[] = [];
  for (let y = 0; y < n; y++) {
    let debut = -1;
    for (let x = 0; x <= n; x++) {
      const noir = x < n && qr.modules.get(x, y) === 1;
      if (noir && debut < 0) debut = x;
      if (!noir && debut >= 0) {
        rects.push({ x: debut + calme, y: y + calme, w: x - debut });
        debut = -1;
      }
    }
  }
  return (
    <Svg viewBox={`0 0 ${total} ${total}`} style={{ width: mm(cote), height: mm(cote) }}>
      <Rect x={0} y={0} width={total} height={total} fill="#ffffff" />
      {rects.map((r, i) => (
        <Rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={couleur} />
      ))}
    </Svg>
  );
}

/** Ombre portée floue, rendue en couches translucides (react-pdf n'a pas de flou) : `dessin(grossi)` trace la forme grossie de `grossi` mm. */
function Ombre({
  couleur,
  opacite,
  decalage,
  etalement,
  flou,
  dessin,
}: {
  couleur: string;
  opacite: number;
  decalage: number;
  etalement: number;
  flou: number;
  dessin: (grossi: number, fill: string, opacite: number) => React.ReactElement;
}) {
  const couches = 14;
  return (
    <G transform={`translate(0 ${mm(decalage)})`}>
      {Array.from({ length: couches }, (_, i) => {
        const g = etalement + flou / 2 - (i / (couches - 1)) * flou;
        return <G key={i}>{dessin(g, couleur, opacite / couches)}</G>;
      })}
    </G>
  );
}

/** Ellipse = cercle de gradient écrasé verticalement de `ry/rx` autour de son centre. */
const ellipse = (ccx: number, ccy: number, k: number): string =>
  `translate(${ccx} ${ccy}) scale(1 ${k}) translate(${-ccx} ${-ccy})`;

function FondRecto({ m }: { m: ModeleCarte }) {
  const p = m.palette;
  const halo = rgba(p.halo);
  const brique = rgba("rgba(178,63,22,.85)");
  const lin = degrade(160, 0, 0, W, H);
  const lin2 = degrade(170, cx(57.8), cx(21.8), mm(21.4), mm(36.2));
  // Trame de points : un point tous les 2 mm sur toute la page (une seule forme).
  let trame = "";
  const r = mm(0.3);
  for (let y = mm(1); y < H; y += mm(2))
    for (let x = mm(1); x < W; x += mm(2))
      trame += `M ${x - r} ${y} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 Z `;
  const AX = cx(57);
  const AY = cx(21);
  const AL = mm(23);
  const AH = H - AY;
  return (
    <Svg
      viewBox={`0 0 ${W} ${H}`}
      style={{ position: "absolute", left: 0, top: 0, width: W, height: H }}
    >
      <Defs>
        <LinearGradient id="fond" gradientUnits="userSpaceOnUse" {...lin}>
          <Stop offset="0.35" stopColor="#14100e" />
          <Stop offset="1" stopColor={p.nuit} />
        </LinearGradient>
        <RadialGradient
          id="halo"
          gradientUnits="userSpaceOnUse"
          cx={mm(-3.64)}
          cy={mm(67.1)}
          r={mm(70)}
          gradientTransform={ellipse(mm(-3.64), mm(67.1), mm(52) / mm(70))}
        >
          <Stop offset="0" stopColor={halo.c} stopOpacity={halo.o} />
          <Stop offset="0.72" stopColor={halo.c} stopOpacity={0} />
          <Stop offset="1" stopColor={halo.c} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient
          id="briq"
          gradientUnits="userSpaceOnUse"
          cx={mm(94.64)}
          cy={mm(-3.66)}
          r={mm(58)}
          gradientTransform={ellipse(mm(94.64), mm(-3.66), mm(44) / mm(58))}
        >
          <Stop offset="0" stopColor={brique.c} stopOpacity={brique.o} />
          <Stop offset="0.7" stopColor={brique.c} stopOpacity={0} />
          <Stop offset="1" stopColor={brique.c} stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id="arche" gradientUnits="userSpaceOnUse" {...lin2}>
          <Stop offset="0" stopColor={p.tendre} />
          <Stop offset="1" stopColor={p.sol} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={W} height={H} fill="url(#fond)" />
      <Rect x={0} y={0} width={W} height={H} fill="url(#halo)" />
      <Rect x={0} y={0} width={W} height={H} fill="url(#briq)" />
      <Path d={trame} fill="#ffffff" fillOpacity={0.08} />
      {/* Arche : ombre, bord ivoire de 0,8 mm (pas de bord au pied), dégradé tendre → sol. */}
      <Ombre
        couleur="#000000"
        opacite={0.55}
        decalage={3}
        etalement={-2}
        flou={5}
        dessin={(g, fill, o) => (
          <Path
            d={archePath(AX - mm(g), AY - mm(g), AL + mm(2 * g), AH + mm(g))}
            fill={fill}
            fillOpacity={o}
          />
        )}
      />
      <Path d={archePath(AX, AY, AL, AH)} fill={COULEUR_PAPIER} />
      <Path
        d={archePath(AX + mm(0.8), AY + mm(0.8), AL - mm(1.6), AH - mm(0.8))}
        fill="url(#arche)"
      />
      {/* Deux bulles : pleine (safran) et anneau (clair). */}
      <Circle cx={cx(56.7)} cy={cx(14.8)} r={mm(1.8)} fill={p.sol} />
      <Circle
        cx={cx(78.5)}
        cy={cx(12)}
        r={mm(2.7)}
        fill="none"
        stroke={p.clair}
        strokeWidth={mm(0.6)}
      />
    </Svg>
  );
}

function FondVerso({ m }: { m: ModeleCarte }) {
  const p = m.palette;
  return (
    <Svg
      viewBox={`0 0 ${W} ${H}`}
      style={{ position: "absolute", left: 0, top: 0, width: W, height: H }}
    >
      <Defs>
        <LinearGradient id="fond" x1="0" y1="0" x2="0" y2="0">
          <Stop offset="0" stopColor={p.fond} />
          <Stop offset="1" stopColor={p.fond} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={W} height={H} fill="url(#fond)" />
      {/* Tache : arche de 31 × 45 mm en teinte « tendre », qui déborde en bas. */}
      <Path d={archePath(cx(51.5), cx(13), mm(31), H - cx(13))} fill={p.tendre} />
    </Svg>
  );
}

function Picto({ d, couleur, cote }: { d: string; couleur: string; cote: number }) {
  return (
    <Svg viewBox="0 0 24 24" style={{ width: mm(cote), height: mm(cote) }}>
      <Path d={d} fill={couleur} />
    </Svg>
  );
}

/** Rond de couleur de 4,4 mm portant un picto de 2,6 mm. */
function PictoRond({ d, couleur }: { d: string; couleur: string }) {
  return (
    <View
      style={{
        width: mm(4.4),
        height: mm(4.4),
        borderRadius: mm(2.2),
        backgroundColor: couleur,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Picto d={d} couleur={COULEUR_PAPIER} cote={2.6} />
    </View>
  );
}

/** Trait ondulé de la maquette (viewBox 100 × 12, étiré sur la boîte donnée). */
function Trait({
  largeur,
  hauteur,
  couleur,
  epaisseur,
  style,
}: {
  largeur: number;
  hauteur: number;
  couleur: string;
  epaisseur: number;
  style: Record<string, number | string>;
}) {
  return (
    <Svg
      viewBox="0 0 100 12"
      preserveAspectRatio="none"
      style={{ position: "absolute", width: mm(largeur), height: mm(hauteur), ...style }}
    >
      <Path
        d={TRAIT_ONDULE}
        stroke={couleur}
        strokeWidth={epaisseur}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

function Recto({ m }: { m: CarteEcrite }) {
  const p = m.palette;
  const pos = { position: "absolute" as const };
  const policeNom = m.nomComplet ? COMPLETE : F.sans;
  return (
    <View style={{ width: W, height: H }}>
      <FondRecto m={m} />
      {/* Logo officiel : 25 mm de large, sa pastille blanche est dans le dessin. */}
      <View style={{ ...pos, left: cx(5.2), top: cx(5.2) }}>
        <Logo variante="couleur" largeur={25} />
      </View>
      {/* Initiale en serif italique dans l'arche (la carte reste sans photo). */}
      <View
        style={{
          ...pos,
          left: cx(57.8),
          top: cx(21.8) + mm(2),
          width: mm(21.4),
          alignItems: "center",
        }}
      >
        {m.initiale ? (
          <Text
            style={{
              // Fraunces n'a que le latin courant : l'initiale suit la police du nom.
              ...(m.nomComplet
                ? { fontFamily: COMPLETE, fontWeight: 800 as const }
                : { fontFamily: F.serif, fontStyle: "italic" as const }),
              fontSize: 46,
              lineHeight: 1,
              color: p.nuit,
            }}
          >
            {txt(m.initiale)}
          </Text>
        ) : null}
      </View>
      {/* Identité : prénom 22 pt et trait ondulé, nom 13 pt (9,5 pt si long). */}
      <View style={{ ...pos, left: cx(5.2), bottom: cx(13.2), width: mm(52) }}>
        <View style={{ position: "relative", alignSelf: "flex-start" }}>
          {m.prenomLignes.map((l, i) => (
            <Text
              key={i}
              style={{
                fontFamily: policeNom,
                fontWeight: 800,
                fontSize: m.taillePrenom,
                letterSpacing: -0.045 * m.taillePrenom,
                lineHeight: 0.95,
                color: COULEUR_PAPIER,
              }}
            >
              {txt(l)}
            </Text>
          ))}
          <Trait
            largeur={10}
            hauteur={2.2}
            couleur="#eb8560"
            epaisseur={3.2}
            style={{ left: mm(-1.25), bottom: mm(-3.4) }}
          />
        </View>
        {m.nomLignes.map((l, i) => (
          <Text
            key={i}
            style={{
              fontFamily: policeNom,
              fontWeight: 800,
              fontSize: m.tailleNom,
              letterSpacing: -0.03 * m.tailleNom,
              lineHeight: 1,
              color: p.solc,
              marginTop: i === 0 ? mm(3) : 0,
            }}
          >
            {txt(l)}
          </Text>
        ))}
      </View>
      {/* Pilule safran inclinée de 2°, portant la mention (ombre en deux couches). */}
      <View
        style={{
          ...pos,
          left: cx(4),
          bottom: cx(5.6),
          transform: "rotate(-2deg)",
        }}
      >
        <View
          style={{
            ...pos,
            left: 0,
            right: 0,
            top: mm(0.9),
            bottom: mm(-0.9),
            borderRadius: 40,
            backgroundColor: "#000000",
            opacity: 0.18,
          }}
        />
        <View
          style={{
            backgroundColor: p.sol,
            borderRadius: 40,
            paddingVertical: mm(1.2),
            paddingHorizontal: mm(2.6),
          }}
        >
          <Text
            style={{
              fontFamily: F.sans,
              fontWeight: 700,
              fontSize: 8,
              lineHeight: 1.15,
              color: "#14100e",
            }}
          >
            {txt(m.mention)}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** Largeur (mm) du mot « Transformez » en Fraunces italique 12,5 pt : sous-ligné par le trait orange. */
const LARGEUR_MOT_MM = 24.6;

function Verso({ m }: { m: ModeleCarte }) {
  const p = m.palette;
  const pos = { position: "absolute" as const };
  const cote = 26; // QR (zone de silence de 2 modules comprise) dans sa boîte blanche de 28 mm (liseré 1 mm)
  const [premier = "", ...reste] = m.phrase.split(" ");
  // « Transformez votre / entreprise / par l'IA » : coupes fixes, comme la maquette.
  const fin = reste.join(" ");
  const ligne2 = /^votre (.+?) (par .+)$/.exec(fin);
  const lignes = ligne2 ? [`votre`, ligne2[1] ?? "", ligne2[2] ?? ""] : [fin];
  const encre = "#1a1815";
  const gras = {
    fontFamily: F.sans,
    fontWeight: 800 as const,
    fontSize: 10.5,
    letterSpacing: -0.025 * 10.5,
    color: encre,
  };
  return (
    <View style={{ width: W, height: H }}>
      <FondVerso m={m} />
      {/* Phrase : « Transformez » en Fraunces italique 12,5 pt + trait orange. */}
      <View style={{ ...pos, left: cx(5.2), top: cx(5.2), width: mm(46.6) }}>
        <Text style={{ fontSize: 10.5, lineHeight: 1.1 }}>
          <Text style={{ fontFamily: F.serif, fontStyle: "italic", fontSize: 12.5, color: p.vif }}>
            {txt(premier)}
          </Text>
          <Text style={gras}>{txt(` ${lignes[0] ?? ""}`)}</Text>
        </Text>
        {lignes.slice(1).map((l, i) => (
          <Text key={i} style={{ ...gras, lineHeight: 1.1, marginTop: i === 0 ? mm(1) : 0 }}>
            {txt(l)}
          </Text>
        ))}
      </View>
      <Trait
        largeur={LARGEUR_MOT_MM}
        hauteur={1.8}
        couleur="#ff5a1f"
        epaisseur={3}
        style={{ left: cx(4.9), top: cx(10.3) }}
      />
      {/* Coordonnées : ronds de 4,4 mm, téléphone 9 pt (si renseigné), e-mail 8 pt. */}
      <View style={{ ...pos, left: cx(5.2), bottom: cx(11.2), width: mm(45.4) }}>
        {m.telephone ? (
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: mm(1.5) }}>
            <PictoRond d={PICTO_TELEPHONE} couleur={p.vif} />
            <Text
              style={{
                fontFamily: F.sans,
                fontWeight: 700,
                fontSize: 9,
                lineHeight: 1.15,
                color: encre,
                marginLeft: mm(1.7),
              }}
            >
              {txt(m.telephone)}
            </Text>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <PictoRond d={PICTO_EMAIL} couleur={p.vif} />
          <View style={{ marginLeft: mm(1.7) }}>
            {m.email.lignes.map((l, i) => (
              <Text
                key={i}
                style={{
                  fontFamily: F.sans,
                  fontWeight: 700,
                  fontSize: m.email.taille,
                  lineHeight: 1.15,
                  color: encre,
                }}
              >
                {txt(l)}
              </Text>
            ))}
          </View>
        </View>
      </View>
      {/* Adresse du site, toujours en brique de la marque. */}
      <View style={{ ...pos, left: cx(5.2), bottom: cx(5.8) }}>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: 800,
            fontSize: 8.5,
            letterSpacing: -0.01 * 8.5,
            lineHeight: 1.2,
            color: "#b23f16",
          }}
        >
          {m.marque}
        </Text>
      </View>
      {/* QR : boîte blanche de 28 mm, angles de 2,5 mm, ombre teintée ; pastille inclinée de 3° dessous. */}
      <Svg viewBox={`0 0 ${W} ${H}`} style={{ ...pos, left: 0, top: 0, width: W, height: H }}>
        <Ombre
          couleur={p.vif}
          opacite={0.65}
          decalage={2.5}
          etalement={-2}
          flou={4}
          dessin={(g, fill, o) => (
            <Rect
              x={cx(52.5) - mm(g)}
              y={cx(6) - mm(g)}
              width={mm(28 + 2 * g)}
              height={mm(28 + 2 * g)}
              rx={mm(2.5 + g)}
              fill={fill}
              fillOpacity={o}
            />
          )}
        />
        <Rect x={cx(52.5)} y={cx(6)} width={mm(28)} height={mm(28)} rx={mm(2.5)} fill="#ffffff" />
      </Svg>
      <View style={{ ...pos, left: cx(52.5) + mm(1), top: cx(6) + mm(1) }}>
        <CodeQr url={m.urlQr} cote={cote} couleur="#14100e" />
      </View>
      <View
        style={{
          ...pos,
          left: cx(52.5),
          top: cx(36.3),
          width: mm(26),
          backgroundColor: p.vif,
          borderRadius: 40,
          paddingVertical: mm(0.8),
          paddingHorizontal: mm(1),
          alignItems: "center",
          transform: "rotate(-3deg)",
        }}
      >
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: 800,
            fontSize: 8,
            lineHeight: 1.2,
            color: COULEUR_PAPIER,
          }}
        >
          {m.libelleQr}
        </Text>
      </View>
    </View>
  );
}

function FaceCarte({ m, face }: { m: CarteEcrite; face: Face }) {
  enregistrerPolices();
  return face === "recto" ? <Recto m={m} /> : <Verso m={m} />;
}

/** Métadonnées neutres : ni sujet, ni mots-clés, rien de la personne. */
const META = {
  title: LIBELLES_CARTE.titrePdf,
  author: LIBELLES_CARTE.auteurPdf,
  creator: LIBELLES_CARTE.auteurPdf,
} as const;

const FACES: Record<FormatCarte, readonly Face[]> = {
  recto: ["recto"],
  verso: ["verso"],
  complet: ["recto", "verso"],
};

export function DocumentCarte({ modele, format }: { modele: CarteEcrite; format: FormatCarte }) {
  return (
    <Document {...META}>
      {FACES[format].map((face) => (
        <Page key={face} size={TAILLE_PAGE} style={{ padding: 0 }}>
          <FaceCarte m={modele} face={face} />
        </Page>
      ))}
    </Document>
  );
}

export async function rendreCartePdf(
  modele: ModeleCarte,
  format: FormatCarte,
  /** « fini » : 85 × 55, à couper chez soi. */
  boites: BoitesPdf = "imprimeur",
): Promise<Buffer> {
  const ecrit = await ecrireNom(modele);
  const pdf = await enBuffer(<DocumentCarte modele={ecrit} format={format} />);
  return poserBoitesImpression(pdf, CARTE.fp, boites);
}

/** Réponse PDF : privée, non indexée, nom de fichier neutre. `dl=1` force l'enregistrement. */
export function reponseCartePdf(
  octets: Buffer,
  format: FormatCarte,
  telecharger: boolean,
): Response {
  return new Response(new Uint8Array(octets), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": enTeteContentDisposition(
        telecharger ? ENREGISTREMENT : CONSULTATION,
        NOMS_FICHIERS_CARTE[format],
      ),
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "Referrer-Policy": "same-origin",
    },
  });
}
