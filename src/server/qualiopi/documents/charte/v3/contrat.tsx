/**
 * Charte v3 — composants des pièces CONTRACTUELLES au dessin accepté (conventions, contrat-cadre,
 * lettre de mission ; REFONTE-486) : bandeau à titre libre avec le slogan à côté du logo, en-tête
 * clair sur les pages suivantes, pied paginé, numéros d'article en galet, carte de signatures.
 * Fichier NOUVEAU : devis, factures, avoirs et attestations ne l'importent pas.
 *
 * Aucun texte de fond ici : les gabarits les passent en entrée. Fonctions PURES (aucun hook).
 * NE PAS "use client".
 */

import React from "react";
import {
  Circle,
  Defs,
  Image,
  LinearGradient,
  Page,
  Path,
  RadialGradient,
  Stop,
  StyleSheet,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import { SEGMENT_ESSAI } from "@/server/qualiopi/essai/numerotation";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { QUALIOPI_BRAND_FONTS } from "@/server/qualiopi/brand/brand-tokens";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { enregistrerPolicesV2 } from "../v2/polices";
import { lireLogo } from "../v2/logo";
import { habillerSignatures, s as base } from "./composants";
import { CHARTE3_COULEURS as C, FIN_DE_DEGRADE } from "./couleurs";
import { CHARTE3_MESURES as M, mm } from "./typo";

enregistrerPolicesV2();

/** `--color-pep-vert` (charte § 5) : le seul ton vif absent de `couleurs.ts`. */
const VERT = "#1c5b38";

/** Teintes des galets de numéro, dans l'ordre de la maquette : fond, chiffre. */
const GALETS: ReadonlyArray<readonly [string, string]> = [
  [C.brique, C.papier],
  [C.framboise, C.papier],
  [VERT, C.papier],
  [C.safran, C.texte],
  [C.prune, C.papier],
];

const CORPS = 10.5;

/** Un style react-pdf. */
type Style = NonNullable<Parameters<typeof StyleSheet.create>[0][string]>;

export const sc = StyleSheet.create({
  page: {
    paddingTop: mm(31),
    paddingHorizontal: M.margeCote,
    paddingBottom: mm(24),
    fontFamily: QUALIOPI_BRAND_FONTS.sans,
    fontSize: CORPS,
    lineHeight: 1.4,
    color: C.texte,
    backgroundColor: C.fond,
  },
  para: { fontSize: CORPS, lineHeight: 1.42, color: C.texte, marginBottom: mm(1.6) },
  gras: { fontWeight: 700 },
  fort: { fontWeight: 800 },
  mention: { fontSize: 9, lineHeight: 1.45, color: C.doux, marginBottom: mm(1.6) },

  pied: {
    position: "absolute",
    bottom: mm(6),
    left: M.margeCote,
    right: M.margeCote,
    borderTopWidth: 0.85,
    borderTopColor: C.filet,
    paddingTop: mm(1.5),
  },
  piedLigne: { fontSize: 8, color: C.doux, lineHeight: 1.35 },
  piedRangee: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  piedPage: {
    width: 200,
    textAlign: "right",
    fontSize: 8,
    fontWeight: 800,
    color: C.texte,
    // ⚠️ `lineHeight: 0` est VOULU : un `<Text render>` à interligne non nul disparaît.
    lineHeight: 0,
    paddingBottom: 3,
  },

  titre: { flexDirection: "row", alignItems: "center", marginBottom: mm(1.8) },
  galet: {
    height: mm(8),
    minWidth: mm(8),
    borderRadius: mm(4),
    alignItems: "center",
    justifyContent: "center",
    marginRight: mm(3),
    paddingHorizontal: 2,
  },
  galetLarge: { paddingHorizontal: mm(3.4) },
  galetTexte: { fontSize: 11, fontWeight: 800, lineHeight: 1.2 },
  h2: {
    fontSize: 14,
    fontWeight: 800,
    letterSpacing: -0.3,
    lineHeight: 1.2,
    color: C.texte,
    flex: 1,
  },
  accent: {
    fontFamily: QUALIOPI_BRAND_FONTS.serif,
    fontStyle: "italic",
    fontWeight: 400,
    letterSpacing: 0,
    color: C.brique,
  },

  carte: {
    backgroundColor: C.papier,
    borderWidth: 0.85,
    borderColor: C.filet,
    borderRadius: mm(4.5),
    paddingVertical: mm(3.4),
    paddingHorizontal: mm(5),
  },
  libelle: { fontSize: 8.5, fontWeight: 600, color: C.doux, lineHeight: 1.35 },
  valeur: { fontSize: 11, fontWeight: 700, color: C.texte, lineHeight: 1.32 },
  manquant: { fontSize: 11, fontStyle: "italic", color: C.brique, lineHeight: 1.32 },

  puceLigne: { flexDirection: "row", marginBottom: mm(1.2), paddingLeft: mm(1) },
  puce: { width: mm(2.1), height: mm(2.1), borderRadius: mm(1.05), marginTop: 5 },
  puceTexte: {
    flex: 1,
    marginLeft: mm(2.6),
    fontSize: CORPS,
    lineHeight: 1.42,
    color: C.texte,
  },

  signatures: {
    backgroundColor: C.rose,
    borderRadius: mm(5),
    paddingVertical: mm(4),
    paddingHorizontal: mm(6),
  },
  signaturesTitre: {
    fontFamily: QUALIOPI_BRAND_FONTS.serif,
    fontStyle: "italic",
    fontWeight: 400,
    fontSize: 17,
    color: C.framboise,
    lineHeight: 1.2,
  },
});

// ============================================================
// Formes du bandeau
// ============================================================

// Copie de `bandeau.tsx`, qui ne les exporte pas : ce fichier est une dépendance scellée du dessin
// des devis et factures (`gabarit-empreinte.spec.ts`), on n'y touche pas.

/** Arche : rectangle surmonté d'un demi-cercle (unités : mm du bandeau). */
function arche(cx: number, base: number, w: number, h: number): string {
  const r = w / 2;
  return `M${cx - r} ${base}V${base - h + r}A${r} ${r} 0 0 1 ${cx + r} ${base - h + r}V${base}Z`;
}

const COUCHES: ReadonlyArray<readonly [number, number, string]> = [
  [66, 112, "v3g1"],
  [53, 98, "v3g2"],
  [40, 84, "v3g3"],
  [27, 70, "v3g4"],
];

function portail(cx: number, base: number, e: number, soleil: boolean): React.ReactElement[] {
  const formes = COUCHES.map(([w, h, id], i) => (
    <Path
      key={`${cx}-${i}`}
      d={arche(cx, base, w * e, h * e)}
      fill={`url(#${id})`}
      stroke={C.clair}
      strokeWidth={0.9 * e}
    />
  ));
  if (soleil) {
    formes.push(
      <Circle key={`${cx}-s`} cx={cx} cy={base - 26 * e} r={9.5 * e} fill="url(#v3so)" />,
    );
  }
  return formes;
}

function degrade(id: string, haut: string, bas: string): React.ReactElement {
  return (
    <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor={haut} />
      <Stop offset="1" stopColor={bas} />
    </LinearGradient>
  );
}

function defs(): React.ReactElement {
  return (
    <Defs>
      <LinearGradient id="v3br" x1="0" y1="0" x2="0.6" y2="1">
        <Stop offset="0" stopColor={C.briqueProfonde} />
        <Stop offset="0.55" stopColor={C.brique} />
        <Stop offset="1" stopColor={FIN_DE_DEGRADE} />
      </LinearGradient>
      <RadialGradient id="v3so" cx="0.38" cy="0.36" r="0.68">
        <Stop offset="0" stopColor={C.jauneClair} />
        <Stop offset="0.38" stopColor={C.safran} />
        <Stop offset="1" stopColor={C.braise} />
      </RadialGradient>
      {degrade("v3g1", C.prune, C.framboise)}
      {degrade("v3g2", C.framboiseVif, C.framboise)}
      {degrade("v3g3", C.mandarine, C.braise)}
      {degrade("v3g4", C.pecheClaire, C.peche)}
    </Defs>
  );
}

function Logo(): React.ReactElement {
  const logo = lireLogo("clair");
  if (!logo) {
    return (
      <Text style={{ fontSize: 16, fontWeight: 800, color: C.clair, lineHeight: 1.2 }}>
        Axion-IA.com
      </Text>
    );
  }
  return (
    // eslint-disable-next-line jsx-a11y/alt-text -- <Image> de @react-pdf/renderer : pas d'attribut alt.
    <Image
      src={logo.src}
      style={{ width: M.logoLargeur, height: M.logoLargeur / logo.proportion }}
    />
  );
}

// ============================================================
// Césure
// ============================================================

/** Un mot ne se coupe jamais : ni « pro-fessionnelle », ni « Éti-enne ». */
const sansCoupure = (mot: string): string[] => [mot];

/** Pose `hyphenationCallback` sur chaque `Text`, sans toucher au réglage global des polices. */
export function sansCesure(noeud: React.ReactNode): React.ReactNode {
  if (Array.isArray(noeud)) return React.Children.map(noeud, sansCesure);
  if (!React.isValidElement(noeud)) return noeud;
  const element = noeud as React.ReactElement<Record<string, unknown>>;
  if (element.type === React.Fragment) {
    return <>{sansCesure(element.props["children"] as React.ReactNode)}</>;
  }
  if (typeof element.type === "function") {
    const composant = element.type as (props: unknown) => React.ReactNode;
    const rendu = sansCesure(composant(element.props));
    return element.key === null ? (
      rendu
    ) : (
      <React.Fragment key={element.key}>{rendu}</React.Fragment>
    );
  }
  const enfants = element.props["children"] as React.ReactNode;
  const props =
    (element.type as unknown) === (Text as unknown) ? { hyphenationCallback: sansCoupure } : {};
  if (enfants === undefined) return React.cloneElement(element, props);
  return React.cloneElement(
    element,
    props,
    ...(Array.isArray(enfants) ? enfants.map(sansCesure) : [sansCesure(enfants)]),
  );
}

// ============================================================
// Page
// ============================================================

export interface PageContratProps {
  /** Début du titre du bandeau, et le mot en Fraunces italique. */
  titre: string;
  mot?: string;
  /** `true` : le mot suit le titre sur la même ligne ; sinon il passe à la ligne. */
  motEnLigne?: boolean;
  /** Lignes sous le titre (numéro, précision). */
  sousTitres: string[];
  /** Hauteur du bandeau de la première page, en millimètres. */
  hauteur: number;
  tailleTitre?: number;
  /** Pièce qui doit tenir sur une page : bandeau bas, sous-titres sur une ligne. */
  compact?: boolean;
  /** Deux lignes de l'en-tête des pages suivantes. */
  rappel: readonly [string, string];
  docNumber: string;
  identite: OrganismeIdentite;
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;
  children: React.ReactNode;
}

function joindre(parts: Array<string | null | undefined>, sep: string): string {
  return parts.filter((p): p is string => Boolean(p && p.trim())).join(sep);
}

function lignesPied(identite: OrganismeIdentite): string[] {
  return [
    joindre([identite.raisonSociale || "Axion-IA SAS", identite.adresseSiege], " — "),
    joindre(
      [
        identite.siret ? `SIRET ${identite.siret}` : "",
        identite.nda
          ? `NDA ${identite.nda}`
          : "Déclaration d'activité non encore enregistrée (art. L.6351-1 C. trav.)",
        identite.qualiopi ? `Qualiopi ${identite.qualiopi}` : "",
      ],
      "  ·  ",
    ),
    joindre([identite.email, identite.telephone, identite.site], "  ·  "),
  ].filter((l) => l !== "");
}

function EnteteSuite({ rappel }: { rappel: readonly [string, string] }): React.ReactElement {
  const ligne = (texte: string, haut: number, style: Style) => (
    <Text
      style={{
        position: "absolute",
        left: mm(48),
        width: mm(110),
        top: mm(haut),
        lineHeight: 0,
        ...style,
      }}
      render={({ pageNumber }) => (pageNumber > 1 ? texte : "")}
      fixed
    />
  );
  return (
    <View style={{ position: "absolute", top: 0, left: 0, width: mm(210), height: mm(27) }} fixed>
      <Svg width={mm(210)} height={mm(27)} viewBox="0 0 210 27">
        {defs()}
        <Path d="M0 25H210V26.3H0Z" fill="url(#v3br)" />
        {portail(186, 25, 0.17, true)}
        {portail(171.5, 25, 0.12, false)}
      </Svg>
      <View style={{ position: "absolute", left: M.margeCote, top: mm(8) }}>
        <Logo />
      </View>
      {ligne(rappel[0], 11.5, { fontSize: 9.5, fontWeight: 800, color: C.texte })}
      {ligne(rappel[1], 15.7, { fontSize: 9.5, fontWeight: 800, color: C.texte })}
      {ligne(SLOGAN_AXION_COURT, 19.9, { fontSize: 8.5, fontWeight: 700, color: C.brique })}
    </View>
  );
}

function BandeauContrat({
  titre,
  mot,
  motEnLigne = false,
  sousTitres,
  hauteur,
  tailleTitre = 25,
  compact = false,
}: Pick<
  PageContratProps,
  "titre" | "mot" | "motEnLigne" | "sousTitres" | "tailleTitre" | "compact"
> & {
  hauteur: number;
}): React.ReactElement {
  const h = hauteur;
  // Coin arrondi ; petit sur un bandeau bas, sinon le filet de l'en-tête des pages suivantes,
  // peint dessous, paraît dans le coin.
  const r = compact ? 5 : 14;
  return (
    <View style={{ position: "absolute", top: 0, left: 0, width: mm(210), height: mm(h) }}>
      <Svg width={mm(210)} height={mm(h)} viewBox={`0 0 210 ${h}`}>
        {defs()}
        <Path d={`M0 0H210V${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}Z`} fill="url(#v3br)" />
        {portail(compact ? 195 : 180, h, compact ? 0.23 : 0.42, true)}
        {portail(compact ? 176 : 153, h, compact ? 0.14 : 0.27, false)}
        <Path
          d={compact ? "M140 9q5-5 10 0t10 0" : "M140 12q5-5 10 0t10 0"}
          fill="none"
          stroke={C.safran}
          strokeWidth={1}
          strokeLinecap="round"
        />
        <Circle cx={133} cy={compact ? 18 : 24} r={2} fill={C.safran} />
      </Svg>
      <View
        style={{
          position: "absolute",
          left: M.margeCote,
          top: mm(compact ? 3.5 : 6),
          width: mm(130),
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        <Logo />
        <Text
          style={{
            width: mm(72),
            marginLeft: mm(4),
            fontSize: 9.5,
            fontWeight: 700,
            color: C.clair,
            lineHeight: 1.35,
          }}
        >
          {SLOGAN_AXION_COURT}
        </Text>
      </View>
      <View
        style={{
          position: "absolute",
          left: M.margeCote,
          top: mm(compact ? 17 : 22),
          width: mm(compact ? 150 : 122),
        }}
      >
        <Text
          style={{
            fontSize: tailleTitre,
            fontWeight: 800,
            letterSpacing: -0.9,
            lineHeight: 1.12,
            color: C.clair,
          }}
        >
          {mot === undefined ? titre : `${titre}${motEnLigne ? " " : "\n"}`}
          {mot === undefined ? null : (
            <Text
              style={{
                fontFamily: QUALIOPI_BRAND_FONTS.serif,
                fontStyle: "italic",
                fontWeight: 400,
                letterSpacing: 0,
                color: C.jauneClair,
              }}
            >
              {mot}
            </Text>
          )}
        </Text>
        {(compact ? [sousTitres.join("   ·   ")] : sousTitres).map((l, i) => (
          <Text
            key={i}
            style={{
              fontSize: compact ? 8.5 : 9.5,
              fontWeight: 700,
              color: C.clair,
              lineHeight: 1.4,
            }}
          >
            {l}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function PageContrat(props: PageContratProps): React.ReactElement {
  const { docNumber, identite, estCopie, estSpecimen, specimenMotif, children } = props;
  const estEssai = docNumber.includes(SEGMENT_ESSAI);
  const lignes = lignesPied(identite);
  // Pièce d'une page : raison sociale, adresse et numéros sur une seule ligne.
  const pied = props.compact
    ? [joindre(lignes.slice(0, -1), "  ·  "), lignes.at(-1) ?? ""]
    : lignes;
  return (
    <Page size="A4" style={props.compact ? [sc.page, { paddingBottom: mm(19) }] : sc.page}>
      {EnteteSuite({ rappel: props.rappel })}
      {sansCesure(BandeauContrat(props))}
      <View style={{ height: mm(props.hauteur + 4) - mm(31) }} />
      {estSpecimen ? (
        <View style={base.avis}>
          <Text style={base.avisTitre}>SPÉCIMEN — sans valeur juridique</Text>
          <Text style={base.avisTexte}>
            {specimenMotif ??
              "Identité de l'organisme incomplète : ce document ne peut pas être remis à un client ou un auditeur."}
          </Text>
        </View>
      ) : null}
      {estEssai ? (
        <View style={base.avis}>
          <Text style={base.avisTitre}>ESSAI — pièce sans valeur</Text>
          <Text style={base.avisTexte}>
            Pièce d&apos;une session d&apos;essai interne : numéro hors suite légale, jamais remise
            à un client ou un auditeur comme pièce réelle.
          </Text>
        </View>
      ) : null}
      {sansCesure(children)}
      <View style={props.compact ? [sc.pied, { bottom: mm(5) }] : sc.pied} fixed>
        {pied.slice(0, -1).map((l, i) => (
          <Text key={i} style={sc.piedLigne}>
            {l}
          </Text>
        ))}
        <View style={sc.piedRangee}>
          <Text style={[sc.piedLigne, { flex: 1, paddingRight: 8 }]}>{pied.at(-1) ?? ""}</Text>
          <Text
            style={sc.piedPage}
            render={({ pageNumber, totalPages }) =>
              `Axion-IA.com  ·  ${identite.raisonSociale || "Axion-IA SAS"}  ·  Page ${pageNumber} / ${totalPages}`
            }
            fixed
          />
        </View>
      </View>
      {estEssai ? (
        <Text style={base.filigrane} fixed>
          ESSAI
        </Text>
      ) : null}
      {estCopie ? (
        <Text style={estSpecimen ? [base.filigrane, { top: "66%" }] : base.filigrane} fixed>
          COPIE
        </Text>
      ) : null}
      {estSpecimen ? (
        <Text style={base.filigrane} fixed>
          SPÉCIMEN
        </Text>
      ) : null}
    </Page>
  );
}

// ============================================================
// Titres
// ============================================================

/** « 5 bis. Condition » → `["5 bis", "Condition"]` ; « Article 1 — Les parties » → le repère et le titre. */
export function decouperTitre(complet: string): { repere: string | null; titre: string } {
  const n = /^(\d+(?: bis)?)\.\s+(.*)$/s.exec(complet);
  if (n) return { repere: n[1]!, titre: n[2]! };
  const a = /^((?:Article|Annexe) \d+) — (.*)$/s.exec(complet);
  if (a) return { repere: a[1]!, titre: a[2]! };
  return { repere: null, titre: complet };
}

/** Titre numéroté en galet ; `mot` : un mot du titre, mis en Fraunces italique. */
export function TitreNumerote({
  titre,
  rang = 0,
  mot,
  marge,
}: {
  titre: string;
  rang?: number;
  mot?: string;
  marge?: number;
}): React.ReactElement {
  const { repere, titre: reste } = decouperTitre(titre);
  const [fond, chiffre] = GALETS[rang % GALETS.length]!;
  const coupure = mot === undefined ? -1 : reste.indexOf(mot);
  const large = repere !== null && repere.length > 2;
  return (
    <View
      style={marge === undefined ? sc.titre : [sc.titre, { marginBottom: marge }]}
      minPresenceAhead={55}
      wrap={false}
    >
      {repere === null ? null : (
        <View
          style={
            large
              ? [sc.galet, sc.galetLarge, { backgroundColor: fond }]
              : [sc.galet, { backgroundColor: fond }]
          }
        >
          <Text style={[sc.galetTexte, { color: chiffre }]}>{repere}</Text>
        </View>
      )}
      <Text style={sc.h2}>
        {coupure < 0 || mot === undefined ? (
          reste
        ) : (
          <>
            {reste.slice(0, coupure)}
            <Text style={sc.accent}>{mot}</Text>
            {reste.slice(coupure + mot.length)}
          </>
        )}
      </Text>
    </View>
  );
}

// ============================================================
// Blocs
// ============================================================

export function Para({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: Style;
}): React.ReactElement {
  return <Text style={style === undefined ? sc.para : [sc.para, style]}>{children}</Text>;
}

export function Puces({
  items,
  couleur = C.brique,
}: {
  items: ReadonlyArray<React.ReactNode>;
  couleur?: string;
}): React.ReactElement {
  return (
    <View style={{ marginBottom: mm(1) }}>
      {items.map((item, i) => (
        <View key={i} style={sc.puceLigne} wrap={false}>
          <View style={[sc.puce, { backgroundColor: couleur }]} />
          <Text style={sc.puceTexte}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

/** Coche ronde (listes d'objectifs et de documents annexés). */
export function Coche({ couleur = VERT }: { couleur?: string }): React.ReactElement {
  return (
    <Svg width={mm(4.4)} height={mm(4.4)} viewBox="0 0 20 20">
      <Circle cx={10} cy={10} r={9.6} fill={couleur} />
      <Path
        d="M5.5 10.4l3 3 6-6.4"
        fill="none"
        stroke={C.papier}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ListeCochee({
  items,
  couleur,
}: {
  items: ReadonlyArray<React.ReactNode>;
  couleur?: string;
}): React.ReactElement {
  return (
    <View>
      {items.map((item, i) => (
        <View
          key={i}
          style={{ flexDirection: "row", marginTop: mm(1.2) }}
          wrap={typeof item === "string" && item.length > PUCE_LONGUE}
        >
          {/* Taille écrite : sans elle, un saut de page pouvait aplatir la coche (NaN au rendu). */}
          <View style={{ marginTop: 1, width: mm(4.4), height: mm(4.4) }}>
            <Coche {...(couleur === undefined ? {} : { couleur })} />
          </View>
          <Text style={{ flex: 1, marginLeft: mm(2.6), fontSize: CORPS, lineHeight: 1.4 }}>
            {item}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function Carte({
  teinte,
  insecable = false,
  style,
  children,
}: {
  teinte?: "peche" | "anis" | "rose" | "safran";
  insecable?: boolean;
  style?: Style;
  children: React.ReactNode;
}): React.ReactElement {
  const fond =
    teinte === "peche"
      ? C.pecheClaire
      : teinte === "anis"
        ? C.anis
        : teinte === "rose"
          ? C.rose
          : teinte === "safran"
            ? C.safran
            : null;
  const styles = [
    sc.carte,
    ...(fond === null ? [] : [{ backgroundColor: fond, borderColor: fond }]),
    ...(style === undefined ? [] : [style]),
  ];
  return (
    <View style={styles} wrap={!insecable}>
      {children}
    </View>
  );
}

/** Au-delà, un champ libre n'est plus une valeur mais un texte. */
const CHAMP_LONG = 250;
/** Au-delà, une puce cochée peut dépasser la place restante : elle devient sécable. */
const PUCE_LONGUE = 1_500;

/** Largeur d'une ligne d'objectif, en caractères (estimation prudente). */
const CARACTERES_PAR_OBJECTIF = 80;
/** Au-delà de ce nombre de caractères, une carte d'un seul tenant risquerait de dépasser la page. */
export const CARTE_INSECABLE = 2_500;

/**
 * REFONTE-507 — la carte « Objet » ne se coupe pas d'une page à l'autre : elle devient deux cartes
 * entières. Nombre d'objectifs que la première peut porter sous les parties, en `lignes` estimées ;
 * les suivants ouvrent la seconde. Au moins un.
 */
export function objectifsEnTete(objectifs: ReadonlyArray<string>, lignes: number): number {
  let total = 0;
  for (const [i, o] of objectifs.entries()) {
    total += Math.ceil(o.length / CARACTERES_PAR_OBJECTIF) + 0.25;
    if (total > lignes && i > 0) return i;
  }
  return objectifs.length;
}

/** Libellé au-dessus, valeur en gras. `required` et vide : « Non renseigné », dit en clair. */
export function Champ({
  label,
  value,
  required = false,
  largeur,
}: {
  label: string;
  value: string;
  required?: boolean;
  /** Part de la largeur de la grille (`"33%"`…) ; absente : toute la largeur. */
  largeur?: string;
}): React.ReactElement {
  const vide = value.trim() === "" || value.trim() === "—";
  // REFONTE-507 — un texte libre long prend toute la largeur et se coupe d'une page à l'autre : en
  // colonne et d'un seul tenant, il sortait de la page et se perdait.
  const long = value.length > CHAMP_LONG;
  return (
    <View
      style={{
        width: long ? "100%" : (largeur ?? "100%"),
        paddingRight: mm(3),
        marginBottom: mm(2),
      }}
      wrap={long}
    >
      <Text style={sc.libelle}>{label}</Text>
      {required && vide ? (
        <Text style={sc.manquant}>Non renseigné</Text>
      ) : (
        <Text style={sc.valeur}>{value}</Text>
      )}
    </View>
  );
}

export function Grille({ children }: { children: React.ReactNode }): React.ReactElement {
  return <View style={{ flexDirection: "row", flexWrap: "wrap" }}>{children}</View>;
}

/** Carte rose des signatures : jamais séparée de ses cadres (`wrap={false}`). */
export function CarteSignatures({
  titre,
  rang = 1,
  hauteurCadre = 34,
  compact = false,
  aCote,
  children,
}: {
  /** Texte posé sur la ligne du titre (« Fait à … »), pour gagner une ligne. */
  aCote?: string;
  titre: string;
  rang?: number;
  /** Carte sans décor, au plus près : pièce d'une page. */
  compact?: boolean;
  /** Hauteur minimale de chaque cadre, en millimètres. */
  hauteurCadre?: number;
  children: React.ReactNode;
}): React.ReactElement {
  const { repere, titre: reste } = decouperTitre(titre);
  const [fond, chiffre] = GALETS[rang % GALETS.length]!;
  return (
    <View
      style={compact ? [sc.signatures, { paddingVertical: mm(1.5) }] : sc.signatures}
      wrap={false}
    >
      <View style={{ position: "absolute", right: mm(8), top: mm(compact ? -1 : 2) }}>
        <Svg width={mm(26)} height={mm(12)} viewBox="0 0 56 26">
          {defs()}
          {portail(44, 26, 0.21, true)}
          {portail(27, 26, 0.15, false)}
          <Circle cx={9} cy={20} r={2.6} fill={C.safran} />
        </Svg>
      </View>
      <View style={[sc.titre, compact ? { marginBottom: 0 } : { minHeight: mm(9) }]}>
        {repere === null ? null : (
          <View style={[sc.galet, { backgroundColor: fond }]}>
            <Text style={[sc.galetTexte, { color: chiffre }]}>{repere}</Text>
          </View>
        )}
        <Text style={compact ? [sc.signaturesTitre, { fontSize: 13 }] : sc.signaturesTitre}>
          {reste}
        </Text>
        {aCote === undefined ? null : (
          <Text style={{ marginLeft: mm(6), fontSize: CORPS }}>{aCote}</Text>
        )}
      </View>
      {agrandirCadres(habillerSignatures(children), mm(hauteurCadre), compact)}
    </View>
  );
}

/** Hauteur du tracé sur une pièce d'une page, en points. */
const TRACE_SERRE = 16;

const DEBUT_EMPREINTE = "Empreinte : ";

/**
 * L'empreinte de 64 caractères est un seul « mot » : plus large que son cadre, elle en sortait.
 * Elle est coupée en lignes fixes, sans tiret ajouté (REFONTE-507).
 */
function couperEmpreinte(texte: string, parLigne: number): string {
  const empreinte = texte.slice(DEBUT_EMPREINTE.length);
  const morceaux = empreinte.match(new RegExp(`.{1,${parLigne}}`, "g")) ?? [];
  return `${DEBUT_EMPREINTE}${morceaux.join("\n")}`;
}

/** Cadres de signature plus hauts que ceux du devis (on signe aussi à la main), ou serrés. */
function agrandirCadres(
  noeud: React.ReactNode,
  hauteur: number,
  serre: boolean,
  parLigne = 32,
): React.ReactNode {
  if (Array.isArray(noeud)) {
    return React.Children.map(noeud, (n) => agrandirCadres(n, hauteur, serre, parLigne));
  }
  if (typeof noeud === "string" && noeud.startsWith(DEBUT_EMPREINTE)) {
    return couperEmpreinte(noeud, parLigne);
  }
  if (!React.isValidElement(noeud)) return noeud;
  const element = noeud as React.ReactElement<Record<string, unknown>>;
  const enfants = element.props["children"] as React.ReactNode;
  const style = element.props["style"];
  // Pièce d'une page, signée : le tracé est tenu plus bas, sans quoi la lettre en faisait deux.
  if (serre && element.type === Image) {
    return React.cloneElement(element, {
      style: [style, { height: TRACE_SERRE, marginBottom: 1 }],
    });
  }
  const nouveau =
    style === base.sigBox
      ? [base.sigBox, { minHeight: hauteur, ...(serre ? { paddingVertical: mm(1) } : {}) }]
      : serre && style === base.sigMention
        ? [base.sigMention, { marginTop: 0 }]
        : style;
  // Trois cadres côte à côte : 16 caractères par ligne ; deux : 32.
  const suite = style === base.sigZone ? (React.Children.count(enfants) >= 3 ? 16 : 32) : parLigne;
  return React.cloneElement(
    element,
    nouveau === undefined ? {} : { style: nouveau },
    ...(Array.isArray(enfants)
      ? enfants.map((n) => agrandirCadres(n, hauteur, serre, suite))
      : [agrandirCadres(enfants, hauteur, serre, suite)]),
  );
}
