// La CARTE DE VISITE d'un apporteur en vrai PDF, UNE SEULE carte, en trois fichiers :
// `recto` (1 page), `verso` (1 page), `complet` (2 pages). Module SERVEUR, appelé seulement par la route
// `supports/carte/pdf`. Il ne lit ni la base ni le dossier : tout vient du `ModeleCarte` (pur).
// Qualité d'impression : tout est VECTORIEL (texte en polices incorporées, logo en chemins, QR en rectangles,
// jamais d'image matricielle). Géométrie (mm) : carte 85 × 55 + fond perdu 3 → page de 91 × 61, le fond déborde
// jusqu'au bord de la page ; zone de sécurité 4,5 mm pour tout texte et le QR ; AUCUN trait de coupe.
// Limite connue : react-pdf sort du RVB ; la conversion en CMJN est faite par l'imprimeur.

import {
  Defs,
  Document,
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
import { COULEURS_CARTE } from "./carte-visite-palettes";
import type { FormatCarte, ModeleCarte } from "./carte-visite";

const PT = 72 / 25.4;
const mm = (v: number): number => v * PT;

const CARTE = { l: 85, h: 55, fp: 3, sur: 4.5 } as const;
const FACE = { l: CARTE.l + 2 * CARTE.fp, h: CARTE.h + 2 * CARTE.fp } as const; // 91 × 61

const F = { serif: "Fraunces", sans: "Manrope" } as const;

/** La taille de page (91 × 61 mm), en points. */
export const TAILLE_PAGE: [number, number] = [mm(FACE.l), mm(FACE.h)];

type Face = "recto" | "verso";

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

/** QR vectoriel : modules sombres fusionnés par plages d'une ligne, zone de silence de 4 modules, correction M. */
function CodeQr({ url, cote, couleur }: { url: string; cote: number; couleur: string }) {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const calme = 4;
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

/** « rgba(r,g,b,a) » → couleur hexadécimale + opacité (les dégradés SVG de react-pdf veulent les deux). */
function decomposer(c: string): { hex: string; a: number } {
  const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)/.exec(c);
  if (!m) return { hex: c, a: 1 };
  const h = [m[1], m[2], m[3]].map((v) => Number(v).toString(16).padStart(2, "0")).join("");
  return { hex: `#${h}`, a: m[4] === undefined ? 1 : Number(m[4]) };
}

const IVOIRE = COULEURS_CARTE.ivoire;
const ENCRE = COULEURS_CARTE.encre;

function Fond({ m, face }: { m: ModeleCarte; face: Face }) {
  const p = m.palette;
  const W = mm(FACE.l);
  const H = mm(FACE.h);
  const halo = decomposer(p.halo);
  // Trame de points du recto (vectorielle) : un point tous les 2 mm, rayon ~0,3 mm, blanc à 8 %.
  let trame = "";
  if (face === "recto") {
    const r = mm(0.3);
    for (let y = mm(1); y < H; y += mm(2))
      for (let x = mm(1); x < W; x += mm(2))
        trame += `M ${x - r} ${y} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 Z `;
  }
  // Ellipse de la maquette : centre (cx, cy) en mm dans le fond, demi-axes (rx, ry) en mm.
  const ellipse = (cx: number, cy: number, rx: number, ry: number, id: string) => (
    <Rect
      x={mm(cx - rx)}
      y={mm(cy - ry)}
      width={mm(2 * rx)}
      height={mm(2 * ry)}
      fill={`url(#${id})`}
    />
  );
  return (
    <Svg
      viewBox={`0 0 ${W} ${H}`}
      style={{ position: "absolute", left: 0, top: 0, width: W, height: H }}
    >
      <Defs>
        <LinearGradient id="fond" x1="0.33" y1="0.03" x2="0.67" y2="0.97">
          <Stop offset="0" stopColor={face === "recto" ? ENCRE : p.fond} />
          <Stop
            offset={face === "recto" ? 0.35 : 1}
            stopColor={face === "recto" ? ENCRE : p.fond}
          />
          <Stop offset="1" stopColor={face === "recto" ? p.nuit : p.fond} />
        </LinearGradient>
        <RadialGradient id="halo" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={halo.hex} stopOpacity={halo.a} />
          <Stop offset="0.72" stopColor={halo.hex} stopOpacity={0} />
          <Stop offset="1" stopColor={halo.hex} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="brique" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#b23f16" stopOpacity={0.85} />
          <Stop offset="0.7" stopColor="#b23f16" stopOpacity={0} />
          <Stop offset="1" stopColor="#b23f16" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={W} height={H} fill="url(#fond)" />
      {face === "recto" ? (
        <>
          {ellipse(-0.04 * FACE.l, 1.1 * FACE.h, 70, 52, "halo")}
          {ellipse(1.04 * FACE.l, -0.06 * FACE.h, 58, 44, "brique")}
          {trame ? <Path d={trame} fill="#ffffff" fillOpacity={0.08} /> : null}
        </>
      ) : null}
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

/** Arche (sommet en demi-cercle) de l × h mm, pleine, dégradé haut→bas ; bord ivoire optionnel (jamais en bas). */
function Arche({
  l,
  h,
  de,
  vers,
  bord,
  id,
}: {
  l: number;
  h: number;
  de: string;
  vers: string;
  bord?: string;
  id: string;
}) {
  const r = l / 2;
  const forme = (i: number) =>
    `M ${i} ${h} L ${i} ${r} A ${r - i} ${r - i} 0 0 1 ${l - i} ${r} L ${l - i} ${h}`;
  return (
    <Svg viewBox={`0 0 ${l} ${h}`} style={{ width: mm(l), height: mm(h) }}>
      <Defs>
        <LinearGradient id={id} x1="0.4" y1="0" x2="0.6" y2="1">
          <Stop offset="0" stopColor={de} />
          <Stop offset="1" stopColor={vers} />
        </LinearGradient>
      </Defs>
      <Path d={`${forme(0)} Z`} fill={`url(#${id})`} />
      {bord ? <Path d={forme(0.4)} stroke={bord} strokeWidth={0.8} fill="none" /> : null}
    </Svg>
  );
}

function Recto({ m }: { m: ModeleCarte }) {
  const p = m.palette;
  const fp = CARTE.fp;
  const pos = { position: "absolute" as const };
  const nom = m.nomLignes.filter(Boolean);
  const AR = { l: 23, h: 37 } as const;
  return (
    <View style={{ width: mm(FACE.l), height: mm(FACE.h) }}>
      <Fond m={m} face="recto" />
      {/* Logo officiel, blanc, directement sur le fond (sans pastille). */}
      <View style={{ ...pos, left: mm(fp + 4.5), top: mm(fp + 4.5) }}>
        <Logo variante="blanc" largeur={25} />
      </View>
      {/* Bulles. */}
      <View
        style={{
          ...pos,
          right: mm(fp + 26.5),
          top: mm(fp + 13),
          width: mm(3.6),
          height: mm(3.6),
          borderRadius: mm(1.8),
          backgroundColor: p.sol,
        }}
      />
      <View
        style={{
          ...pos,
          right: mm(fp + 3.5),
          top: mm(fp + 9),
          width: mm(6),
          height: mm(6),
          borderRadius: mm(3),
          borderWidth: mm(0.6),
          borderColor: p.clair,
        }}
      />
      {/* Arche : de pâle (tendre) à safran (sol), bord ivoire, jusqu'au bas de la page (fond perdu). */}
      <View style={{ ...pos, right: mm(fp + 5), bottom: 0 }}>
        <Arche l={AR.l} h={AR.h + fp} de={p.tendre} vers={p.sol} bord={IVOIRE} id="arche" />
        <View style={{ ...pos, left: 0, right: 0, top: mm(4), alignItems: "center" }}>
          <Text style={{ fontFamily: F.serif, fontStyle: "italic", fontSize: 46, color: p.nuit }}>
            {txt(m.initiale)}
          </Text>
        </View>
      </View>
      {/* Identité : prénom en gras serré, trait ondulé, nom. */}
      <View style={{ ...pos, left: mm(fp + 4.5), bottom: mm(fp + 12.2), width: mm(52) }}>
        {m.prenomLignes.map((l, i) => (
          <Text
            key={i}
            style={{
              fontFamily: F.sans,
              fontWeight: "bold",
              fontSize: m.taillePrenom,
              color: IVOIRE,
              letterSpacing: -0.045 * m.taillePrenom,
              lineHeight: 0.95,
            }}
          >
            {txt(l)}
          </Text>
        ))}
        <Svg viewBox="0 0 48 6" style={{ width: mm(10), height: mm(1.25), marginTop: mm(0.8) }}>
          <Path d={TRAIT_ONDULE} stroke={p.clair} strokeWidth={3.2} fill="none" />
        </Svg>
        {nom.map((l, i) => (
          <Text
            key={i}
            style={{
              fontFamily: F.sans,
              fontWeight: "bold",
              fontSize: m.tailleNom,
              color: p.solc,
              lineHeight: 1.1,
              marginTop: i === 0 ? mm(2) : 0,
            }}
          >
            {txt(l)}
          </Text>
        ))}
      </View>
      {/* Pilule safran inclinée portant la mention. */}
      <View
        style={{
          ...pos,
          left: mm(fp + 4),
          bottom: mm(fp + 4.6),
          backgroundColor: p.sol,
          borderRadius: mm(3),
          paddingVertical: mm(0.9),
          paddingHorizontal: mm(2.6),
          transform: "rotate(-2deg)",
        }}
      >
        <Text style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 8, color: ENCRE }}>
          {txt(m.mention)}
        </Text>
      </View>
    </View>
  );
}

function Verso({ m }: { m: ModeleCarte }) {
  const p = m.palette;
  const fp = CARTE.fp;
  const pos = { position: "absolute" as const };
  const cote = 21.6;
  const [premier = "", ...reste] = m.phrase.split(" ");
  const ligne = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    marginTop: mm(1.4),
  };
  const rond = {
    width: mm(4.4),
    height: mm(4.4),
    borderRadius: mm(2.2),
    backgroundColor: p.vif,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  };
  return (
    <View style={{ width: mm(FACE.l), height: mm(FACE.h) }}>
      <Fond m={m} face="verso" />
      {/* Tache : arche pâle derrière les coordonnées, jusqu'au bas de la page. */}
      <View style={{ ...pos, right: mm(fp + 2.5), bottom: 0 }}>
        <Arche l={31} h={45 + fp} de={p.tendre} vers={p.tendre} id="tache" />
      </View>
      <View style={{ ...pos, left: mm(fp + 4.5), top: mm(fp + 4.8), width: mm(47) }}>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: "bold",
            fontSize: 10.5,
            color: ENCRE,
            lineHeight: 1.25,
          }}
        >
          <Text style={{ fontFamily: F.serif, fontStyle: "italic", fontSize: 12.5, color: p.vif }}>
            {txt(premier)}
          </Text>
          {txt(` ${reste.join(" ")}`)}
        </Text>
        <Svg
          viewBox="0 0 48 6"
          style={{ ...pos, left: 0, top: mm(5.1), width: mm(21), height: mm(2.6) }}
        >
          <Path d={TRAIT_ONDULE} stroke="#ff5a1f" strokeWidth={1.6} fill="none" />
        </Svg>
      </View>
      <View style={{ ...pos, left: mm(fp + 4.5), bottom: mm(fp + 10.5) }}>
        {m.telephone ? (
          <View style={ligne}>
            <View style={rond}>
              <Picto d={PICTO_TELEPHONE} couleur="#ffffff" cote={2.6} />
            </View>
            <Text
              style={{
                fontFamily: F.sans,
                fontWeight: "bold",
                fontSize: 9,
                color: ENCRE,
                marginLeft: mm(1.6),
              }}
            >
              {txt(m.telephone)}
            </Text>
          </View>
        ) : null}
        <View style={ligne}>
          <View style={rond}>
            <Picto d={PICTO_EMAIL} couleur="#ffffff" cote={2.6} />
          </View>
          <View style={{ marginLeft: mm(1.6) }}>
            {m.email.lignes.map((l, i) => (
              <Text
                key={i}
                style={{
                  fontFamily: F.sans,
                  fontWeight: 500,
                  fontSize: m.email.taille,
                  color: ENCRE,
                }}
              >
                {txt(l)}
              </Text>
            ))}
          </View>
        </View>
      </View>
      <View style={{ ...pos, left: mm(fp + 4.5), bottom: mm(fp + 4.3) }}>
        <Text style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 8.5, color: "#b23f16" }}>
          {m.marque}
        </Text>
      </View>
      {/* QR : carte blanche arrondie de 26 mm, marge 2,2 mm. */}
      <View
        style={{
          ...pos,
          right: mm(fp + 6.5),
          top: mm(fp + 8),
          width: mm(26),
          height: mm(26),
          backgroundColor: "#ffffff",
          borderRadius: mm(2.5),
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <CodeQr url={m.urlQr} cote={cote} couleur={ENCRE} />
      </View>
      <View
        style={{
          ...pos,
          right: mm(fp + 6.5),
          top: mm(fp + 36.3),
          width: mm(26),
          backgroundColor: p.vif,
          borderRadius: mm(3),
          paddingVertical: mm(0.9),
          alignItems: "center",
          transform: "rotate(-3deg)",
        }}
      >
        <Text style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 8, color: IVOIRE }}>
          {m.libelleQr}
        </Text>
      </View>
    </View>
  );
}

function FaceCarte({ m, face }: { m: ModeleCarte; face: Face }) {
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

export function DocumentCarte({ modele, format }: { modele: ModeleCarte; format: FormatCarte }) {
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

export async function rendreCartePdf(modele: ModeleCarte, format: FormatCarte): Promise<Buffer> {
  return enBuffer(<DocumentCarte modele={modele} format={format} />);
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
