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

function Fond({ m, face }: { m: ModeleCarte; face: Face }) {
  const p = m.palette;
  const W = mm(FACE.l);
  const H = mm(FACE.h);
  // Trame de points du recto (vectorielle) : un point tous les 5 mm.
  // Un seul tracé pour toute la trame (sous-chemins en cercles).
  let trame = "";
  if (face === "recto") {
    const r = 0.6;
    for (let y = mm(2.5); y < H; y += mm(5))
      for (let x = mm(2.5); x < W; x += mm(5))
        trame += `M ${x - r} ${y} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 Z `;
  }
  return (
    <Svg
      viewBox={`0 0 ${W} ${H}`}
      style={{ position: "absolute", left: 0, top: 0, width: W, height: H }}
    >
      <Defs>
        <LinearGradient id="fond" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={face === "recto" ? p.nuit : p.fond} />
          <Stop offset="1" stopColor={face === "recto" ? p.nuit : p.tendre} />
        </LinearGradient>
        <RadialGradient id="halo" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={p.sol} stopOpacity={face === "recto" ? 0.45 : 0.3} />
          <Stop offset="1" stopColor={p.sol} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={W} height={H} fill="url(#fond)" />
      <Rect x={W * 0.3} y={-H * 0.9} width={W * 1.2} height={H * 1.8} fill="url(#halo)" />
      {trame ? <Path d={trame} fill="#ffffff" fillOpacity={0.14} /> : null}
      {face === "verso" ? (
        <Path
          d={`M 0 ${H} L 0 ${H * 0.55} A ${H * 0.45} ${H * 0.45} 0 0 1 ${H * 0.45} ${H} Z`}
          fill={p.clair}
          fillOpacity={0.35}
        />
      ) : null}
      <Rect x={0} y={0} width={W} height={mm(1.4)} fill={p.vif} />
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

function Recto({ m }: { m: ModeleCarte }) {
  const p = m.palette;
  const bord = mm(CARTE.fp + CARTE.sur);
  const pos = { position: "absolute" as const };
  const long = m.prenomLignes.length + m.nomLignes.length > 2;
  const AR = { l: 26, h: 42 } as const;
  return (
    <View style={{ width: mm(FACE.l), height: mm(FACE.h) }}>
      <Fond m={m} face="recto" />
      {/* Logo officiel en pastille blanche. */}
      <View
        style={{
          ...pos,
          left: bord,
          top: bord,
          backgroundColor: "#ffffff",
          borderRadius: 12,
          paddingVertical: mm(1.4),
          paddingHorizontal: mm(2.6),
        }}
      >
        <Logo variante="couleur" largeur={18} />
      </View>
      <View
        style={{
          ...pos,
          left: bord,
          top: mm(long ? 21 : 24),
          width: mm(FACE.l) - 2 * bord - mm(AR.l + 4),
        }}
      >
        {m.prenomLignes.map((l, i) => (
          <Text
            key={i}
            style={{
              fontFamily: F.serif,
              fontWeight: "bold",
              fontSize: m.taillePrenom,
              color: "#ffffff",
              lineHeight: 1.05,
            }}
          >
            {txt(l)}
          </Text>
        ))}
        <Svg viewBox="0 0 48 6" style={{ width: mm(20), height: mm(2.5), marginTop: 2 }}>
          <Path d={TRAIT_ONDULE} stroke={p.sol} strokeWidth={1.4} fill="none" />
        </Svg>
        {m.nomLignes.map((l, i) => (
          <Text
            key={i}
            style={{
              fontFamily: F.sans,
              fontWeight: "bold",
              fontSize: m.tailleNom,
              color: p.solc,
              lineHeight: 1.1,
              marginTop: i === 0 ? 2 : 0,
            }}
          >
            {txt(l)}
          </Text>
        ))}
      </View>
      {/* Bandeau incliné, couleur safran, portant la mention. */}
      <View
        style={{
          ...pos,
          left: bord - mm(1),
          bottom: mm(CARTE.fp + 5.5),
          backgroundColor: p.sol,
          paddingVertical: 3,
          paddingHorizontal: 8,
          transform: "rotate(-4deg)",
        }}
      >
        <Text style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 7, color: p.nuit }}>
          {txt(m.mention)}
        </Text>
      </View>
      {/* Arche : sommet arrondi, bord ivoire ; l'initiale en serif italique (la carte reste sans photo). */}
      <View
        style={{
          ...pos,
          right: bord,
          top: mm(CARTE.fp + 5),
          width: mm(AR.l),
          height: mm(AR.h),
          borderTopLeftRadius: mm(AR.l / 2),
          borderTopRightRadius: mm(AR.l / 2),
          borderWidth: 1.6,
          borderColor: p.fond,
          backgroundColor: p.vif,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ fontFamily: F.serif, fontStyle: "italic", fontSize: 44, color: p.solc }}>
          {txt(m.initiale)}
        </Text>
      </View>
    </View>
  );
}

function Verso({ m }: { m: ModeleCarte }) {
  const p = m.palette;
  const bord = mm(CARTE.fp + CARTE.sur);
  const pos = { position: "absolute" as const };
  const cote = 27;
  const [premier = "", ...reste] = m.phrase.split(" ");
  const ligne = { flexDirection: "row" as const, alignItems: "center" as const, marginTop: 3 };
  return (
    <View style={{ width: mm(FACE.l), height: mm(FACE.h) }}>
      <Fond m={m} face="verso" />
      <View style={{ ...pos, left: bord, top: bord, width: mm(42) }}>
        <Text
          style={{
            fontFamily: F.serif,
            fontWeight: "bold",
            fontSize: 11,
            color: p.nuit,
            lineHeight: 1.2,
          }}
        >
          <Text
            style={{
              fontStyle: "italic",
              color: p.vif,
              textDecoration: "underline",
              textDecorationColor: p.clair,
            }}
          >
            {txt(premier)}
          </Text>
          {txt(` ${reste.join(" ")}`)}
        </Text>
      </View>
      <View style={{ ...pos, left: bord, top: mm(33), width: mm(46) }}>
        {m.telephone ? (
          <View style={ligne}>
            <Picto d={PICTO_TELEPHONE} couleur={p.vif} cote={3.4} />
            <Text
              style={{
                fontFamily: F.sans,
                fontWeight: "bold",
                fontSize: 8,
                color: p.nuit,
                marginLeft: 4,
              }}
            >
              {txt(m.telephone)}
            </Text>
          </View>
        ) : null}
        <View style={ligne}>
          <Picto d={PICTO_EMAIL} couleur={p.vif} cote={3.4} />
          <View style={{ marginLeft: 4 }}>
            {m.email.lignes.map((l, i) => (
              <Text key={i} style={{ fontFamily: F.sans, fontSize: m.email.taille, color: p.nuit }}>
                {txt(l)}
              </Text>
            ))}
          </View>
        </View>
      </View>
      <View style={{ ...pos, left: bord, bottom: bord }}>
        <Text style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 8, color: p.vif }}>
          {m.marque}
        </Text>
      </View>
      <View style={{ ...pos, right: bord, top: bord, width: mm(cote), alignItems: "center" }}>
        <CodeQr url={m.urlQr} cote={cote} couleur={p.nuit} />
        <View
          style={{
            marginTop: mm(1.5),
            backgroundColor: p.vif,
            borderRadius: 8,
            paddingVertical: 2,
            paddingHorizontal: 7,
          }}
        >
          <Text style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 7, color: "#ffffff" }}>
            {m.libelleQr}
          </Text>
        </View>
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
