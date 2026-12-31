/**
 * Les conditions générales de vente en PDF, à partir du texte publié sur le site
 * (`getLegal("conditions-generales").fr`) : une seule source, jamais de copie.
 *
 * Dessin 2027 (bandeau brique, arches, Manrope et Fraunces). Les versions archivées d'avant ce
 * dessin gardent leur gabarit (`cgv-pdf-v1.tsx`). Aucune lecture de base ni JavaScript navigateur.
 *
 * ⚠️ N'inclut PAS la section « Déclaration d'activité » que la page publique lit au runtime
 * dans la base : le PDF doit se générer partout, y compris au build (base factice).
 */

import "server-only";

import React from "react";
import {
  Document,
  Page,
  Path,
  StyleSheet,
  Svg,
  Rect,
  Circle,
  Text,
  View,
  pdf,
} from "@react-pdf/renderer";

import { CGV_VERSION, CGV_VERSION_LIBELLE } from "@/content/cgv-version";
import { texteArchiveCgv, type TexteCgvFr } from "@/content/cgv-archives";
import { getLegal } from "@/content/legal";
import { COORDONNEES_PUBLIQUES, IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import {
  C,
  Logo,
  SANS,
  SANS_COUPURE,
  SERIF,
  defsDecor,
  enregistrerPolicesDecor,
  mm,
  portail,
  vague,
} from "@/lib/pdf/decor-2027";
import { produireCgvPdfV1 } from "./cgv-pdf-v1";

/** Première version de CGV rendue au dessin 2027 (date ISO ; le suffixe `-f` ne compte pas). */
export const PREMIERE_VERSION_AU_DESSIN_2027 = "2026-12-26";

const LARGEUR = 210;
const HAUT_BANDEAU = 52;

const s = StyleSheet.create({
  page: {
    paddingTop: mm(31),
    paddingBottom: mm(26),
    paddingHorizontal: mm(16),
    fontFamily: SANS,
    fontSize: 10.5,
    lineHeight: 1.44,
    color: C.texte,
    backgroundColor: C.fond,
  },
  // Première page : le contenu commence sous le grand bandeau (55 mm).
  reserve: { height: mm(24) },
  intro: {
    backgroundColor: C.pecheClaire,
    borderRadius: mm(4.5),
    paddingVertical: mm(4),
    paddingHorizontal: mm(5.5),
    marginBottom: mm(4.6),
  },
  titreTitre: {
    fontSize: 10,
    fontWeight: 800,
    color: C.framboise,
    marginBottom: mm(1.4),
  },
  article: { flexDirection: "row", alignItems: "center", marginBottom: mm(0.6) },
  pastilleArticle: {
    borderRadius: mm(3.5),
    paddingVertical: mm(1),
    paddingHorizontal: mm(3.2),
    fontSize: 9.5,
    fontWeight: 800,
    lineHeight: 1.25,
    marginRight: mm(3),
  },
  h2: { flex: 1, fontSize: 13, fontWeight: 800, letterSpacing: -0.3, lineHeight: 1.2 },
  ligne: { marginTop: mm(1.3) },
  numero: { fontWeight: 700, color: C.briqueProfonde },
  puce: { flexDirection: "row", marginTop: mm(1.3) },
  point: {
    width: mm(2.1),
    height: mm(2.1),
    borderRadius: mm(1.05),
    backgroundColor: C.vert,
    marginTop: mm(1.6),
    marginRight: mm(2.6),
  },
  terme: { fontWeight: 700 },
  alinea: { marginTop: mm(1.3), paddingLeft: mm(4) },
  section: { marginBottom: mm(4.6) },
  pied: {
    position: "absolute",
    bottom: mm(7),
    left: mm(16),
    right: mm(16),
    borderTopWidth: 0.85,
    borderTopColor: C.filet,
    paddingTop: mm(2),
    fontSize: 8,
    lineHeight: 1.45,
    color: C.doux,
  },
  piedRangee: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  // ⚠️ `lineHeight: 0` voulu : un `<Text render>` à interligne non nul disparaît (react-pdf 4).
  piedPage: {
    width: mm(70),
    textAlign: "right",
    fontWeight: 800,
    color: C.texte,
    lineHeight: 0,
    paddingBottom: 3,
  },
});

/** Espaces fines ramenées à l'espace insécable. */
function nettoyer(texte: string): string {
  return texte.replace(/[\u2007\u2009\u202F]/g, "\u00A0");
}

function lignes(texte: string): string[] {
  return nettoyer(texte)
    .split(/\n{1,}/)
    .map((l) => l.trim())
    .filter((l) => l !== "");
}

function T(props: React.ComponentProps<typeof Text>): React.ReactElement {
  return <Text hyphenationCallback={SANS_COUPURE} {...props} />;
}

const PASTILLES: ReadonlyArray<readonly [string, string]> = [
  [C.brique, C.papier],
  [C.framboise, C.papier],
  [C.vert, C.papier],
  [C.safran, C.texte],
  [C.prune, C.papier],
];

/** « TITRE I – CADRE · Article 1. Axion-IA » : le titre, le numéro d'article et l'intitulé. */
export function decouperTitre(titre: string): {
  partie: string | null;
  numero: string | null;
  intitule: string;
} {
  const net = nettoyer(titre);
  const i = net.indexOf(" · ");
  const partie = i < 0 ? null : net.slice(0, i);
  const reste = i < 0 ? net : net.slice(i + 3);
  const a = /^Article (\d+)\. (.*)$/.exec(reste);
  return a ? { partie, numero: a[1]!, intitule: a[2]! } : { partie, numero: null, intitule: reste };
}

function Ligne({ texte }: { texte: string }): React.ReactElement {
  if (texte.startsWith("• ")) {
    const corps = texte.slice(2);
    const i = corps.indexOf(" : ");
    const terme = i > 0 && i <= 80 ? corps.slice(0, i) : null;
    return (
      <View style={s.puce} wrap={corps.length > 600}>
        <View style={s.point} />
        <T style={{ flex: 1 }} orphans={2} widows={2}>
          {terme === null ? (
            corps
          ) : (
            <>
              <Text style={s.terme}>{terme}</Text>
              {corps.slice(i)}
            </>
          )}
        </T>
      </View>
    );
  }
  const n = /^(\d+\.\d+)(\s.*)$/.exec(texte);
  if (n) {
    return (
      <T style={s.ligne} orphans={2} widows={2}>
        <Text style={s.numero}>{n[1]}</Text>
        {n[2]}
      </T>
    );
  }
  return (
    <T style={/^\([a-z]\) /.test(texte) ? s.alinea : s.ligne} orphans={2} widows={2}>
      {texte}
    </T>
  );
}

function Section({
  titre,
  corps,
  entiere,
}: {
  titre: string;
  corps: string;
  entiere: boolean;
}): React.ReactElement {
  const t = decouperTitre(titre);
  const [premiere, ...suite] = lignes(corps);
  const teinte = PASTILLES[(Number(t.numero ?? 1) - 1) % PASTILLES.length]!;
  // Une dernière section courte (les annexes) reste entière : jamais une page de quelques lignes.
  return (
    <View style={s.section} wrap={!(entiere && corps.length < 2500)}>
      {/* Titre et première ligne indissociables : jamais de titre seul en bas de page. */}
      <View wrap={false}>
        {t.partie === null ? null : <T style={s.titreTitre}>{t.partie}</T>}
        <View style={s.article}>
          {t.numero === null ? null : (
            <T style={[s.pastilleArticle, { backgroundColor: teinte[0], color: teinte[1] }]}>
              {`Article ${t.numero}`}
            </T>
          )}
          <T style={s.h2}>{t.intitule}</T>
        </View>
        {premiere === undefined ? null : <Ligne texte={premiere} />}
      </View>
      {suite.map((l, i) => (
        <Ligne key={i} texte={l} />
      ))}
    </View>
  );
}

/** Numéro d'activité tel que le TEXTE publié le cite ; absent : la mention n'est pas écrite. */
export function numeroActivite(fr: TexteCgvFr): string | null {
  for (const sec of fr.sections) {
    const m = /sous le numéro (\d{11})\b/.exec(sec.body);
    if (m) return m[1]!;
  }
  return null;
}

function Pied({ libelle, nda }: { libelle: string; nda: string | null }): React.ReactElement {
  const i = IDENTITE_LEGALE;
  return (
    <View style={s.pied} fixed>
      <T>
        {`${i.legalName} — ${i.rue}, ${i.codePostal} ${i.ville}  ·  SIRET ${i.siret}` +
          (nda === null ? "" : `  ·  NDA ${nda}`)}
      </T>
      <T>{`${COORDONNEES_PUBLIQUES.contactEmail}  ·  https://axion-ia.com`}</T>
      <View style={s.piedRangee}>
        <T>{`Conditions générales de vente · Axion-IA · version du ${libelle}`}</T>
        <Text
          style={s.piedPage}
          render={({ pageNumber, totalPages }) =>
            `Axion-IA.com · ${i.legalName} · Page ${pageNumber}/${totalPages}`
          }
          fixed
        />
      </View>
    </View>
  );
}

/** En-tête des pages suivantes (sur la première, il est recouvert par le bandeau). */
function EnTeteSuite(): React.ReactElement {
  return (
    <View
      style={{ position: "absolute", top: 0, left: 0, width: mm(LARGEUR), height: mm(27) }}
      fixed
    >
      <Svg width={mm(LARGEUR)} height={mm(27)} viewBox="0 0 210 27">
        {defsDecor()}
        <Rect x={0} y={25} width={210} height={1.3} fill="url(#d7br)" />
        {portail(186, 25, 0.17, true)}
        {portail(171.5, 25, 0.12, false)}
      </Svg>
      <View style={{ position: "absolute", left: mm(16), top: mm(7) }}>
        <Logo largeur={mm(28)} />
      </View>
      <View style={{ position: "absolute", left: mm(49), top: mm(9), width: mm(105) }}>
        <T style={{ fontSize: 9.5, fontWeight: 800, lineHeight: 1.35 }}>
          Conditions générales de vente
        </T>
        <T style={{ fontSize: 8.5, fontWeight: 700, color: C.brique, lineHeight: 1.35 }}>
          {SLOGAN_AXION_COURT}
        </T>
      </View>
    </View>
  );
}

function Bandeau({ fr, version, libelle }: { fr: TexteCgvFr; version: string; libelle: string }) {
  return (
    <View
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: mm(LARGEUR),
        height: mm(HAUT_BANDEAU),
      }}
    >
      <Svg width={mm(LARGEUR)} height={mm(HAUT_BANDEAU)} viewBox={`0 0 210 ${HAUT_BANDEAU}`}>
        {defsDecor()}
        <Path
          d={`M0 0H210V${HAUT_BANDEAU}H14A14 14 0 0 1 0 ${HAUT_BANDEAU - 14}Z`}
          fill="url(#d7br)"
        />
        {portail(182, HAUT_BANDEAU, 0.38, true)}
        {portail(159, HAUT_BANDEAU, 0.25, false)}
        {vague(143, 12, C.safran)}
        <Circle cx={140} cy={22} r={2.2} fill={C.safran} />
        <Rect
          x={196.3}
          y={8.3}
          width={5.4}
          height={5.4}
          rx={1}
          fill={C.prune}
          stroke={C.clair}
          strokeWidth={0.7}
        />
      </Svg>
      <View
        style={{
          position: "absolute",
          left: mm(16),
          top: mm(8),
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        <Logo largeur={mm(35)} />
        <T
          style={{
            marginLeft: mm(5),
            width: mm(64),
            fontSize: 10,
            fontWeight: 700,
            lineHeight: 1.35,
            color: C.clair,
          }}
        >
          {SLOGAN_AXION_COURT}
        </T>
      </View>
      <View style={{ position: "absolute", left: mm(16), top: mm(29), width: mm(124) }}>
        <T
          style={{
            fontSize: 25,
            fontWeight: 800,
            letterSpacing: -1,
            lineHeight: 1.15,
            color: C.clair,
          }}
        >
          {nettoyer(fr.title)}
          {fr.titleEm ? (
            <>
              {" "}
              <Text
                style={{
                  fontFamily: SERIF,
                  fontStyle: "italic",
                  fontWeight: 400,
                  letterSpacing: 0,
                  color: C.jauneClair,
                }}
              >
                {nettoyer(fr.titleEm)}
              </Text>
            </>
          ) : null}
        </T>
        <T style={{ fontSize: 10, fontWeight: 700, color: C.clair, marginTop: mm(1.5) }}>
          {`Version du ${libelle} (${version})`}
        </T>
      </View>
    </View>
  );
}

let enMemoire: { version: string; pdf: Promise<Buffer> } | null = null;

/** Le texte ne change qu'au déploiement : un seul rendu par version et par processus. */
export function rendreCgvPdf(): Promise<Buffer> {
  if (enMemoire === null || enMemoire.version !== CGV_VERSION) {
    const pdf = produireCgvPdf(
      getLegal("conditions-generales").fr,
      CGV_VERSION,
      CGV_VERSION_LIBELLE,
    );
    // Un rendu raté ne doit pas rester en mémoire.
    pdf.catch(() => {
      enMemoire = null;
    });
    enMemoire = { version: CGV_VERSION, pdf };
  }
  return enMemoire.pdf;
}

/**
 * PDF d'une version ARCHIVÉE des CGV (texte exact sorti de vigueur), `null` si la version
 * n'est pas archivée : le texte d'alors n'est pas reconstituable. Gabarit de son époque.
 */
export async function rendreCgvPdfArchivee(version: string): Promise<Buffer | null> {
  const archive = texteArchiveCgv(version);
  if (archive === null) return null;
  const produire =
    version.slice(0, 10) < PREMIERE_VERSION_AU_DESSIN_2027 ? produireCgvPdfV1 : produireCgvPdf;
  return produire(archive.fr, version, archive.libelle);
}

export async function produireCgvPdf(
  fr: TexteCgvFr,
  version: string,
  libelle: string,
): Promise<Buffer> {
  enregistrerPolicesDecor();
  const nda = numeroActivite(fr);
  const doc = (
    <Document title={`${fr.title} ${fr.titleEm ?? ""}`.trim()} author="Axion-IA.com">
      <Page size="A4" style={s.page} wrap>
        <EnTeteSuite />
        <Bandeau fr={fr} version={version} libelle={libelle} />
        <View style={s.reserve} />
        <View style={s.intro}>
          {lignes(fr.intro).map((l, i) => (
            <T key={i}>{l}</T>
          ))}
        </View>
        {fr.sections.map((sec, i) => (
          <Section
            key={i}
            titre={sec.title}
            corps={sec.body}
            entiere={i === fr.sections.length - 1}
          />
        ))}
        <Pied libelle={libelle} nda={nda} />
      </Page>
    </Document>
  );
  const flux = await pdf(doc).toBuffer();
  return await new Promise<Buffer>((resolve, reject) => {
    const morceaux: Buffer[] = [];
    flux.on("data", (c: Buffer | Uint8Array) =>
      morceaux.push(Buffer.isBuffer(c) ? c : Buffer.from(c)),
    );
    flux.on("end", () => resolve(Buffer.concat(morceaux)));
    flux.on("error", reject);
  });
}
