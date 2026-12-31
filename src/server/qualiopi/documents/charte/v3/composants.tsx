/**
 * Charte v3 — composants des pièces au nouveau dessin (devis, facture, avoir ; génériques pour
 * l'attestation et le certificat). Page ivoire avec bandeau brique, cartouches, cartes, tableau à
 * tête brique, total sur safran, pied au slogan. Ni bleu, ni ombre, ni capitales espacées.
 *
 * ⚠️ Les textes légaux (bandeaux SPÉCIMEN / ESSAI, pied) sont repris mot pour mot de la charte v2.
 * Fonctions PURES (aucun hook) : `composerPiece` et les tests les invoquent. NE PAS "use client".
 */

import React from "react";
import { Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { SEGMENT_ESSAI } from "@/server/qualiopi/essai/numerotation";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { pdfStyles, type DataColumn } from "@/server/qualiopi/documents/base-layout";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { QUALIOPI_BRAND_FONTS } from "@/server/qualiopi/brand/brand-tokens";
import { enregistrerPolicesV2 } from "../v2/polices";
import { Bandeau, BandeauReduit, type BandeauProps } from "./bandeau";
import { CHARTE3_COULEURS as C } from "./couleurs";
import { CHARTE3_MESURES as M, mm } from "./typo";

enregistrerPolicesV2();

export const s = StyleSheet.create({
  page: {
    paddingTop: M.margeHaut,
    paddingHorizontal: M.margeCote,
    paddingBottom: M.basReserve,
    fontFamily: QUALIOPI_BRAND_FONTS.sans,
    fontSize: 9.5,
    lineHeight: 1.4,
    color: C.texte,
    backgroundColor: C.fond,
  },
  reserveBandeau: { height: M.debutContenu - M.margeHaut },
  pied: {
    position: "absolute",
    bottom: M.piedBas,
    left: M.margeCote,
    right: M.margeCote,
    borderTopWidth: 0.85,
    borderTopColor: C.filet,
    paddingTop: mm(1.5),
  },
  // Les longues lignes du pied (adresse, numéro d'activité) prennent TOUTE la largeur ; seule la
  // dernière partage sa rangée avec la pagination (REFONTE-490 : pied plus bas que sa réserve).
  piedRangee: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  piedGauche: { flex: 1, paddingRight: 10 },
  piedSlogan: { fontSize: 8.5, fontWeight: 800, color: C.brique, lineHeight: 1.35 },
  piedLigne: { fontSize: 8, color: C.doux, lineHeight: 1.35 },
  // ⚠️ `lineHeight: 0` est VOULU : un `<Text render>` à interligne non nul disparaît (react-pdf 4).
  piedPage: {
    width: 175,
    textAlign: "right",
    fontSize: 8,
    fontWeight: 800,
    color: C.texte,
    lineHeight: 0,
    paddingBottom: 3,
  },
  filigrane: {
    position: "absolute",
    top: "42%",
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: 80,
    fontWeight: 800,
    color: C.doux,
    opacity: 0.16,
    transform: "rotate(-24deg)",
  },
  avis: {
    backgroundColor: C.pecheClaire,
    borderWidth: 0.85,
    borderColor: C.brique,
    borderRadius: M.rayonCarte,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  avisTitre: { fontSize: 9.5, fontWeight: 800, color: C.briqueProfonde },
  avisTexte: { fontSize: 9, color: C.texte },

  cartouches: { flexDirection: "row", marginBottom: mm(2) },
  cartouche: {
    flex: 1,
    backgroundColor: C.pecheClaire,
    borderRadius: M.rayonCarte,
    paddingVertical: mm(1.6),
    paddingHorizontal: mm(4),
  },
  cartoucheFort: { backgroundColor: C.framboise },
  cartoucheLibelle: { fontSize: 9, fontWeight: 700, color: C.texte },
  cartoucheValeur: { fontSize: 12, fontWeight: 800, letterSpacing: -0.2, color: C.texte },
  surFramboise: { color: C.papier },
  separateur: { width: mm(3.5) },

  carte: {
    backgroundColor: C.papier,
    borderWidth: 0.85,
    borderColor: C.filet,
    borderRadius: M.rayonBloc,
    paddingVertical: mm(2.2),
    paddingHorizontal: mm(5),
    marginBottom: mm(2),
  },
  carteSerree: { paddingVertical: mm(1.3), marginBottom: mm(1.3) },
  carteAnis: { backgroundColor: C.anis, borderColor: C.anis },
  cartePeche: { backgroundColor: C.pecheClaire, borderColor: C.pecheClaire },
  carteTitre: {
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: -0.2,
    color: C.texte,
    marginBottom: mm(1),
  },
  texte: { fontSize: 9.5, color: C.texte, lineHeight: 1.45 },

  titreSection: {
    fontSize: 14,
    fontWeight: 800,
    letterSpacing: -0.4,
    color: C.texte,
    marginTop: 0,
    marginBottom: mm(1.5),
    lineHeight: 1.25,
  },
  accent: {
    fontFamily: QUALIOPI_BRAND_FONTS.serif,
    fontStyle: "italic",
    fontWeight: 400,
    letterSpacing: 0,
    color: C.brique,
  },

  tableEntete: {
    flexDirection: "row",
    backgroundColor: C.briqueProfonde,
    borderRadius: mm(2.5),
    paddingVertical: mm(1.8),
    paddingHorizontal: mm(3),
  },
  tableEnteteCellule: { fontSize: 9, fontWeight: 700, color: C.papier },
  tableLigne: {
    flexDirection: "row",
    paddingVertical: mm(1),
    paddingHorizontal: mm(3),
    borderBottomWidth: 0.85,
    borderBottomColor: C.filet,
  },
  tableCellule: { fontSize: 10, color: C.texte },
  tableCelluleForte: { fontWeight: 700 },
  colonneGap: { width: 6 },

  totaux: { marginLeft: "auto", width: mm(86), marginTop: mm(1.4), marginBottom: mm(1.4) },
  totauxLigne: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: mm(4),
    paddingVertical: 1,
  },
  totauxLibelle: { fontSize: 10, color: C.texte },
  totauxMontant: { fontSize: 10, fontWeight: 800, color: C.texte },
  totauxFinal: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: C.safran,
    borderRadius: M.rayonCarte,
    paddingVertical: mm(1.8),
    paddingHorizontal: mm(4),
    marginTop: mm(1),
  },
  totauxFinalLibelle: { fontSize: 11.5, fontWeight: 800, color: C.texte },
  totauxFinalMontant: {
    fontSize: 19,
    fontWeight: 800,
    letterSpacing: -0.6,
    color: C.texte,
    lineHeight: 1.2,
  },

  accord: {
    backgroundColor: C.rose,
    borderRadius: M.rayonBloc,
    paddingVertical: mm(1.6),
    paddingHorizontal: mm(5),
  },

  // ── Zones de signature habillées (voir `habillerSignatures`) ──
  // Les cadres vont d'un bord à l'autre du bloc qui les porte (un seul écart, entre les deux).
  sigZone: { flexDirection: "row", marginTop: 0, columnGap: mm(3) },
  sigBox: {
    flex: 1,
    backgroundColor: C.papier,
    borderRadius: mm(3),
    paddingVertical: mm(2),
    paddingHorizontal: mm(3),
    minHeight: mm(16),
  },
  sigTitre: { fontSize: 9.5, fontWeight: 800, color: C.texte, marginBottom: 1 },
  sigNom: { fontSize: 9, color: C.texte, marginBottom: 1 },
  sigMention: { fontSize: 8, color: C.doux, marginTop: mm(1.5) },
});

// ============================================================
// Signatures : le composant commun, rhabillé
// ============================================================

/**
 * `SignatureZone` (base-layout) reste la SEULE source des textes et de la logique de preuve. Cette
 * fonction ne change que le style : cadres blancs, et aucun corps sous 8 pt.
 */
export function habillerSignatures(noeud: React.ReactNode): React.ReactNode {
  if (Array.isArray(noeud)) return React.Children.map(noeud, habillerSignatures);
  if (!React.isValidElement(noeud)) return noeud;
  const element = noeud as React.ReactElement<Record<string, unknown>>;
  if (typeof element.type === "function") {
    const composant = element.type as (props: unknown) => React.ReactNode;
    const rendu = habillerSignatures(composant(element.props));
    return element.key === null ? (
      rendu
    ) : (
      <React.Fragment key={element.key}>{rendu}</React.Fragment>
    );
  }
  const style = element.props["style"];
  const remplacements: ReadonlyArray<readonly [unknown, object]> = [
    [pdfStyles.signatureZone, s.sigZone],
    [pdfStyles.signatureBox, s.sigBox],
    [pdfStyles.signatureBoxTitle, s.sigTitre],
    [pdfStyles.signatureBoxName, s.sigNom],
    [pdfStyles.signatureBoxMention, s.sigMention],
  ];
  const remplace = remplacements.find(([origine]) => origine === style)?.[1];
  let nouveau: unknown = remplace ?? style;
  if (remplace === undefined && style !== undefined && !Array.isArray(style)) {
    const corps = (style as { fontSize?: number }).fontSize;
    if (corps !== undefined && corps < 8) nouveau = { ...(style as object), fontSize: 8 };
  }
  const enfants = element.props["children"] as React.ReactNode;
  return React.cloneElement(
    element,
    nouveau === undefined ? {} : { style: nouveau },
    ...(Array.isArray(enfants) ? enfants.map(habillerSignatures) : [habillerSignatures(enfants)]),
  );
}

// ============================================================
// Page, bandeaux d'état, pied
// ============================================================

function joinDefined(parts: Array<string | null | undefined>, sep: string): string {
  return parts.filter((p): p is string => Boolean(p && p.trim())).join(sep);
}

function lignesPied(identite: OrganismeIdentite): string[] {
  return [
    joinDefined([identite.raisonSociale || "Axion-IA SAS", identite.adresseSiege], " — "),
    joinDefined(
      [
        identite.siret ? `SIRET ${identite.siret}` : "",
        identite.nda
          ? `NDA ${identite.nda}`
          : "Déclaration d'activité non encore enregistrée (art. L.6351-1 C. trav.)",
        identite.qualiopi ? `Qualiopi ${identite.qualiopi}` : "",
      ],
      "  ·  ",
    ),
    joinDefined([identite.email, identite.telephone, identite.site], "  ·  "),
  ].filter((l) => l !== "");
}

export function textePagination(raisonSociale: string, page: number, total: number): string {
  return `Axion-IA.com  ·  ${raisonSociale || "Axion-IA SAS"}  ·  Page ${page} / ${total}`;
}

/** « de l'organisme » par défaut ; avec un nom, « de … » ou « d'… ». */
function de(nom: string | undefined): string {
  if (nom === undefined) return "de l'organisme";
  return /^[aeiouyhàâéèêîïôûù]/i.test(nom) ? `d'${nom}` : `de ${nom}`;
}

export interface PagePieceProps {
  bandeau: BandeauProps;
  /** « Devis N° AXI-… » : bandeau réduit des pages suivantes. */
  reference: string;
  docNumber: string;
  identite: OrganismeIdentite;
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;
  nomOrganisme?: string;
  children: React.ReactNode;
}

export function PagePiece({
  bandeau,
  reference,
  docNumber,
  identite,
  estCopie = false,
  estSpecimen = false,
  specimenMotif,
  nomOrganisme,
  children,
}: PagePieceProps): React.ReactElement {
  // Une pièce d'essai se reconnaît à son numéro (même détection que les chartes précédentes).
  const estEssai = docNumber.includes(SEGMENT_ESSAI);
  const pied = lignesPied(identite);
  return (
    <Page size="A4" style={s.page}>
      {BandeauReduit({ libelle: reference })}
      {Bandeau(bandeau)}
      <View style={s.reserveBandeau} />
      {estSpecimen ? (
        <View style={s.avis}>
          <Text style={s.avisTitre}>SPÉCIMEN — sans valeur juridique</Text>
          <Text style={s.avisTexte}>
            {specimenMotif ??
              `Identité ${de(nomOrganisme)} incomplète : ce document ne peut pas être remis à un client ou un auditeur.`}
          </Text>
        </View>
      ) : null}
      {estEssai ? (
        <View style={s.avis}>
          <Text style={s.avisTitre}>ESSAI — pièce sans valeur</Text>
          <Text style={s.avisTexte}>
            Pièce d&apos;une session d&apos;essai interne : numéro hors suite légale, jamais remise
            à un client ou un auditeur comme pièce réelle.
          </Text>
        </View>
      ) : null}
      {children}
      <View style={s.pied} fixed>
        <Text style={s.piedSlogan}>{SLOGAN_AXION_COURT}</Text>
        {pied.slice(0, -1).map((l, i) => (
          <Text key={i} style={s.piedLigne}>
            {l}
          </Text>
        ))}
        <View style={s.piedRangee}>
          <View style={s.piedGauche}>
            <Text style={s.piedLigne}>{pied.at(-1) ?? ""}</Text>
          </View>
          <Text
            style={s.piedPage}
            render={({ pageNumber, totalPages }) =>
              textePagination(identite.raisonSociale, pageNumber, totalPages)
            }
            fixed
          />
        </View>
      </View>
      {estEssai ? (
        <Text style={s.filigrane} fixed>
          ESSAI
        </Text>
      ) : null}
      {estCopie ? (
        <Text style={s.filigrane} fixed>
          COPIE
        </Text>
      ) : null}
      {estSpecimen ? (
        <Text style={s.filigrane} fixed>
          SPÉCIMEN
        </Text>
      ) : null}
    </Page>
  );
}

// ============================================================
// Blocs
// ============================================================

export interface CartoucheDonnee {
  libelle: string;
  valeur: string;
  /** Framboise : la date à retenir (validité, échéance). */
  fort?: boolean;
}

export function Cartouches({ items }: { items: CartoucheDonnee[] }): React.ReactElement {
  return (
    <View style={s.cartouches} wrap={false}>
      {items.map((c, i) => (
        <React.Fragment key={c.libelle}>
          {i > 0 ? <View style={s.separateur} /> : null}
          <View style={c.fort === true ? [s.cartouche, s.cartoucheFort] : s.cartouche}>
            <Text
              style={c.fort === true ? [s.cartoucheLibelle, s.surFramboise] : s.cartoucheLibelle}
            >
              {c.libelle}
            </Text>
            <Text style={c.fort === true ? [s.cartoucheValeur, s.surFramboise] : s.cartoucheValeur}>
              {c.valeur}
            </Text>
          </View>
        </React.Fragment>
      ))}
    </View>
  );
}

export function Carte({
  titre,
  teinte,
  insecable = false,
  serre = false,
  children,
}: {
  titre?: string;
  teinte?: "anis" | "peche";
  insecable?: boolean;
  /** Espacements resserrés (autofacture, REFONTE-500). Les corps de texte ne changent pas. */
  serre?: boolean;
  children?: React.ReactNode;
}): React.ReactElement {
  const style =
    teinte === "anis"
      ? [s.carte, s.carteAnis]
      : teinte === "peche"
        ? [s.carte, s.cartePeche]
        : s.carte;
  return (
    <View style={serre ? [style, s.carteSerree].flat() : style} wrap={!insecable}>
      {titre ? <Text style={s.carteTitre}>{titre}</Text> : null}
      {typeof children === "string" ? <Text style={s.texte}>{children}</Text> : children}
    </View>
  );
}

/** Titre de section : « Ce que nous ferons pour » + mot en Fraunces italique. */
export function TitreSection({ debut, mot }: { debut: string; mot?: string }): React.ReactElement {
  return (
    <Text style={s.titreSection} minPresenceAhead={60}>
      {mot === undefined ? debut : `${debut} `}
      {mot === undefined ? null : <Text style={s.accent}>{mot}</Text>}
    </Text>
  );
}

// ============================================================
// Tableau et totaux
// ============================================================

/** Largeur prudente de la colonne des désignations, en caractères. */
const CARACTERES_PAR_LIGNE_DESIGNATION = 34;

/** Lignes IMPRIMÉES estimées d'une désignation : les retours à la ligne comptent. */
export function lignesImprimees(designation: string): number {
  return designation
    .split("\n")
    .reduce((n, p) => n + Math.max(1, Math.ceil(p.length / CARACTERES_PAR_LIGNE_DESIGNATION)), 0);
}

const hauteurLigne = (designation: string): number => lignesImprimees(designation) * 14 + 8;

/** Hauteur (pt) qu'un bloc insécable peut prendre sous la tête du tableau, avec une marge. */
export const HAUTEUR_BLOC_MAX = 600;
const HAUTEUR_TOTAUX = 120;

/**
 * Dernières désignations gardées avec les totaux : deux, ou une si les deux ne tiennent pas sur une
 * page (un bloc insécable plus haut que la page est ROGNÉ). `hauteur` = lignes gardées + totaux.
 */
export function finDeTableau(designations: string[]): { gardees: number; hauteur: number } {
  const dernieres = designations.slice(-2).map(hauteurLigne);
  const somme = (h: number[]) => h.reduce((a, b) => a + b, 0) + HAUTEUR_TOTAUX;
  const gardees = somme(dernieres) <= HAUTEUR_BLOC_MAX ? dernieres.length : 1;
  return { gardees, hauteur: somme(dernieres.slice(dernieres.length - gardees)) };
}

/**
 * Tableau à tête brique. La tête est répétée sur chaque page, une ligne n'est jamais coupée, et
 * `suite` (les totaux) reste avec les deux dernières lignes (une seule si elles sont très hautes).
 */
export function Tableau({
  columns,
  rows,
  suite,
}: {
  columns: DataColumn[];
  rows: Array<Record<string, string>>;
  suite?: React.ReactNode;
}): React.ReactElement {
  const cellules = (rendre: (c: DataColumn, i: number) => React.ReactNode) =>
    columns.map((c, i) => (
      <React.Fragment key={c.key}>
        {i > 0 ? <View style={s.colonneGap} /> : null}
        <View style={{ flex: c.flex ?? 1 }}>{rendre(c, i)}</View>
      </React.Fragment>
    ));
  const corps = rows.map((row, idx) => (
    <View key={idx} style={s.tableLigne} wrap={false}>
      {cellules((c, i) => (
        <Text
          style={[
            s.tableCellule,
            { textAlign: c.align ?? "left" },
            ...(i === 0 || i === columns.length - 1 ? [s.tableCelluleForte] : []),
          ]}
        >
          {row[c.key] ?? ""}
        </Text>
      ))}
    </View>
  ));
  const premiere = columns[0]?.key ?? "";
  const coupure =
    suite === undefined
      ? corps.length
      : Math.max(0, corps.length - finDeTableau(rows.map((r) => r[premiere] ?? "")).gardees);
  return (
    <View>
      <View style={s.tableEntete} fixed wrap={false}>
        {cellules((c) => (
          <Text style={[s.tableEnteteCellule, { textAlign: c.align ?? "left" }]}>{c.header}</Text>
        ))}
      </View>
      {corps.slice(0, coupure)}
      {suite === undefined ? null : (
        <View wrap={false}>
          {corps.slice(coupure)}
          {suite}
        </View>
      )}
    </View>
  );
}

export interface LigneTotal {
  libelle: string;
  /** Montant DÉJÀ formaté par l'appelant. Aucun calcul ici. */
  montant: string;
}

/** Totaux à droite ; la DERNIÈRE ligne est posée sur le safran, en grand. */
export function Totaux({ lignes }: { lignes: LigneTotal[] }): React.ReactElement {
  const derniere = lignes.at(-1);
  return (
    <View style={s.totaux} wrap={false}>
      {lignes.slice(0, -1).map((l, i) => (
        <View key={i} style={s.totauxLigne}>
          <Text style={s.totauxLibelle}>{l.libelle}</Text>
          <Text style={s.totauxMontant}>{l.montant}</Text>
        </View>
      ))}
      {derniere ? (
        <View style={s.totauxFinal}>
          <Text style={s.totauxFinalLibelle}>{derniere.libelle}</Text>
          <Text style={s.totauxFinalMontant}>{derniere.montant}</Text>
        </View>
      ) : null}
    </View>
  );
}
