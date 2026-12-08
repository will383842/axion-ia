// La CARTE DE VISITE d'un apporteur en vrai PDF : deux pages (recto, verso), en deux formats.
// Module SERVEUR, appelé seulement par la route `supports/carte/pdf` ; jamais importé par une page ni un composant
// client. Il ne lit ni la base ni le dossier : tout vient du `ModeleCarte` (pur). QR VECTORIEL, logo en chemins.
//
// Géométrie (mm) : carte 85 × 55 + fond perdu 3 → face de 91 × 61 ; zone de sécurité 4,5 mm.
//  · « imprimeur » : 2 pages de 91 × 61, SANS traits de coupe (ils tomberaient dans le fond perdu).
//  · « planche » : 2 pages A4, 10 cartes jointives (2 × 5), zone utile x 20→190, y 11→286, traits de coupe dans
//    les marges seulement ; le fond perdu est rogné côté jointif. Planche symétrique : le verso s'aligne.

import {
  Defs,
  Document,
  Line,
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
import type { FormatCarte, ModeleCarte } from "./carte-visite";

const PT = 72 / 25.4;
const mm = (v: number): number => v * PT;

const CARTE = { l: 85, h: 55, fp: 3, sur: 4.5 } as const;
const FACE = { l: CARTE.l + 2 * CARTE.fp, h: CARTE.h + 2 * CARTE.fp } as const; // 91 × 61
const A4 = { l: 210, h: 297 } as const;
const GRILLE = { x: 20, y: 11, colonnes: 2, lignes: 5 } as const;

const F = { serif: "Fraunces", sans: "Manrope" } as const;

/** Les tailles de page, en points. */
export const TAILLE_IMPRIMEUR: [number, number] = [mm(FACE.l), mm(FACE.h)];
export const TAILLE_PLANCHE: [number, number] = [mm(A4.l), mm(A4.h)];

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

/** QR vectoriel : modules sombres fusionnés par plages d'une ligne, zone calme de 3 modules. */
function CodeQr({ url, cote, couleur }: { url: string; cote: number; couleur: string }) {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const calme = 3;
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
      {/* Arche : un quart d'anneau en bas à gauche, dans la couleur vive. */}
      <Path
        d={`M 0 ${H} L 0 ${H * 0.55} A ${H * 0.45} ${H * 0.45} 0 0 1 ${H * 0.45} ${H} Z`}
        fill={face === "recto" ? p.vif : p.clair}
        fillOpacity={face === "recto" ? 0.85 : 0.35}
      />
      <Rect x={0} y={0} width={W} height={mm(1.4)} fill={p.vif} />
    </Svg>
  );
}

function Recto({ m }: { m: ModeleCarte }) {
  const p = m.palette;
  const bord = mm(CARTE.fp + CARTE.sur);
  const pos = { position: "absolute" as const };
  return (
    <View style={{ width: mm(FACE.l), height: mm(FACE.h) }}>
      <Fond m={m} face="recto" />
      <View style={{ ...pos, left: bord, top: bord }}>
        <Logo variante="blanc" largeur={24} />
      </View>
      <View
        style={{
          ...pos,
          left: bord,
          top: mm(m.prenomLignes.length + m.nomLignes.length > 2 ? 20.5 : 24),
          width: mm(FACE.l) - 2 * bord,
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
        <Text style={{ fontFamily: F.sans, fontSize: 7, color: p.tendre, marginTop: 4 }}>
          {m.mention}
        </Text>
      </View>
      <View style={{ ...pos, right: bord, bottom: bord, alignItems: "flex-end" }}>
        {m.telephone ? (
          <Text style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 8, color: "#ffffff" }}>
            {m.telephone}
          </Text>
        ) : null}
        {m.email.lignes.map((l, i) => (
          <Text key={i} style={{ fontFamily: F.sans, fontSize: m.email.taille, color: "#ffffff" }}>
            {l}
          </Text>
        ))}
      </View>
    </View>
  );
}

function Verso({ m }: { m: ModeleCarte }) {
  const p = m.palette;
  const bord = mm(CARTE.fp + CARTE.sur);
  const pos = { position: "absolute" as const };
  const cote = 27;
  return (
    <View style={{ width: mm(FACE.l), height: mm(FACE.h) }}>
      <Fond m={m} face="verso" />
      <View style={{ ...pos, left: bord, top: bord, width: mm(40) }}>
        <Logo variante="couleur" largeur={26} />
        <Text
          style={{
            fontFamily: F.serif,
            fontWeight: "bold",
            fontSize: 11,
            color: p.nuit,
            marginTop: mm(5),
            lineHeight: 1.2,
          }}
        >
          {m.phrase}
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: "bold",
            fontSize: 8,
            color: p.vif,
            marginTop: mm(4),
          }}
        >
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

/** Une carte de la planche : la face complète, rognée côté jointif (le fond perdu reste aux bords extérieurs). */
function CellulePlanche({ m, face, c, r }: { m: ModeleCarte; face: Face; c: number; r: number }) {
  const g = c === 0 ? CARTE.fp : 0;
  const d = c === GRILLE.colonnes - 1 ? CARTE.fp : 0;
  const h = r === 0 ? CARTE.fp : 0;
  const b = r === GRILLE.lignes - 1 ? CARTE.fp : 0;
  const x = GRILLE.x + c * CARTE.l - g;
  const y = GRILLE.y + r * CARTE.h - h;
  return (
    <View
      style={{
        position: "absolute",
        left: mm(x),
        top: mm(y),
        width: mm(CARTE.l + g + d),
        height: mm(CARTE.h + h + b),
        overflow: "hidden",
      }}
    >
      <View style={{ position: "absolute", left: -mm(CARTE.fp - g), top: -mm(CARTE.fp - h) }}>
        <FaceCarte m={m} face={face} />
      </View>
    </View>
  );
}

/** Traits de coupe : dans les marges seulement, jamais sur le fond perdu. */
function TraitsDeCoupe() {
  const W = mm(A4.l);
  const H = mm(A4.h);
  const xs = Array.from({ length: GRILLE.colonnes + 1 }, (_, i) => mm(GRILLE.x + i * CARTE.l));
  const ys = Array.from({ length: GRILLE.lignes + 1 }, (_, i) => mm(GRILLE.y + i * CARTE.h));
  const haut = [mm(3), mm(GRILLE.y - CARTE.fp - 1.5)] as const;
  const bas = [mm(GRILLE.y + GRILLE.lignes * CARTE.h + CARTE.fp + 1.5), mm(A4.h - 3)] as const;
  const gauche = [mm(3), mm(GRILLE.x - CARTE.fp - 1.5)] as const;
  const droite = [mm(GRILLE.x + GRILLE.colonnes * CARTE.l + CARTE.fp + 1.5), mm(A4.l - 3)] as const;
  const t = { stroke: "#000000", strokeWidth: 0.4 };
  return (
    <Svg
      viewBox={`0 0 ${W} ${H}`}
      style={{ position: "absolute", left: 0, top: 0, width: W, height: H - 1 }}
    >
      {xs.map((x, i) => (
        <Line key={`h${i}`} x1={x} y1={haut[0]} x2={x} y2={haut[1]} {...t} />
      ))}
      {xs.map((x, i) => (
        <Line key={`b${i}`} x1={x} y1={bas[0]} x2={x} y2={bas[1]} {...t} />
      ))}
      {ys.map((y, i) => (
        <Line key={`g${i}`} x1={gauche[0]} y1={y} x2={gauche[1]} y2={y} {...t} />
      ))}
      {ys.map((y, i) => (
        <Line key={`d${i}`} x1={droite[0]} y1={y} x2={droite[1]} y2={y} {...t} />
      ))}
    </Svg>
  );
}

/** Métadonnées neutres : ni sujet, ni mots-clés, rien de la personne. */
const META = {
  title: LIBELLES_CARTE.titrePdf,
  author: LIBELLES_CARTE.auteurPdf,
  creator: LIBELLES_CARTE.auteurPdf,
} as const;

export function DocumentImprimeur({ modele }: { modele: ModeleCarte }) {
  return (
    <Document {...META}>
      {(["recto", "verso"] as const).map((face) => (
        <Page key={face} size={TAILLE_IMPRIMEUR} style={{ padding: 0 }}>
          <FaceCarte m={modele} face={face} />
        </Page>
      ))}
    </Document>
  );
}

export function DocumentPlanche({ modele }: { modele: ModeleCarte }) {
  return (
    <Document {...META}>
      {(["recto", "verso"] as const).map((face) => (
        <Page key={face} size={TAILLE_PLANCHE} style={{ padding: 0, backgroundColor: "#ffffff" }}>
          {Array.from({ length: GRILLE.lignes }, (_, r) =>
            Array.from({ length: GRILLE.colonnes }, (_, c) => (
              <CellulePlanche key={`${r}-${c}`} m={modele} face={face} c={c} r={r} />
            )),
          )}
          <TraitsDeCoupe />
        </Page>
      ))}
    </Document>
  );
}

export async function rendreCartePdf(modele: ModeleCarte, format: FormatCarte): Promise<Buffer> {
  return enBuffer(
    format === "imprimeur" ? (
      <DocumentImprimeur modele={modele} />
    ) : (
      <DocumentPlanche modele={modele} />
    ),
  );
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
