/**
 * Cadre des gabarits de formation en charte v2 (refonte 2027).
 *
 * Les gabarits livret, règlement, émargement, organisation de l'action, fiche d'adaptation,
 * autorisation de captation et supports sont écrits sur `base-layout` (`QualiopiPage`, `DocSection`,
 * `FieldRow`…). Ce module rend ces mêmes noms, avec les MÊMES propriétés, sur la charte v2 : le gabarit
 * v2027 change d'import, pas de structure, donc pas de texte. Seul le cadre de page change (en-tête à
 * logo officiel, pied paginé « Axion-IA.com · raison sociale · Page X / Y » : l'adresse, le SIRET, le
 * NDA et le contact y restent, une seule fois, dans le pied).
 *
 * ⛔ `base-layout.tsx` et `charte/v1` ne sont pas modifiés. La zone de signature est celle de
 * `base-layout` (preuves de signature apposées, tirées de la base) : elle ne porte aucun bleu et sa
 * refonte attend la bascule (PB).
 *
 * Fonctions PURES (aucun hook) : `collect-pdf-text` les invoque directement. NE PAS "use client".
 */

import React from "react";
import { StyleSheet, View } from "@react-pdf/renderer";
import { Text } from "../../charte/v2/texte";
import {
  CHARTE2_COULEURS as C,
  CHARTE2_TYPO as T,
  Encadre,
  ListePuces,
  Tableau,
  Titre,
} from "../../charte/v2";
import { GardeTitre } from "../../charte/v2/garde-titre";
import { LigneChamp, PageCharte, type PageCharteProps } from "./page-2027";
import { SANS_COUPURE } from "../../charte/v2/texte";
import {
  pdfStyles as stylesActuels,
  SignatureZone as SignatureZoneActuelle,
  type DataColumn,
} from "@/server/qualiopi/documents/base-layout";

export { assainirEspacesPdf } from "@/server/qualiopi/documents/base-layout";
export type { PreuvesParPartie } from "@/server/qualiopi/documents/base-layout";
export type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";

/**
 * La zone de signatures de `base-layout` (partagée avec les pièces émises, non modifiée), reprise
 * pour la v2027 : aucun mot coupé (« confirma-tion »), et les cadres l'un sous l'autre dès qu'une
 * signature est apposée, pour que l'empreinte (64 caractères) tienne entière dans son cadre.
 */
export function SignatureZone(
  props: React.ComponentProps<typeof SignatureZoneActuelle>,
): React.ReactElement {
  const empiles = props.parties.some((p) => p.signature);
  return adapterSignatures(SignatureZoneActuelle(props), empiles) as React.ReactElement;
}

function adapterSignatures(noeud: React.ReactNode, empiles: boolean): React.ReactNode {
  if (Array.isArray(noeud)) return React.Children.map(noeud, (n) => adapterSignatures(n, empiles));
  if (!React.isValidElement(noeud)) return noeud;
  const element = noeud as React.ReactElement<Record<string, unknown>>;
  if (typeof element.type === "function") {
    const rendu = (element.type as (p: unknown) => React.ReactNode)(element.props);
    return adapterSignatures(rendu, empiles);
  }
  const style = element.props["style"];
  const ajout: Record<string, unknown> = {};
  if ((element.type as unknown) === "TEXT") ajout["hyphenationCallback"] = SANS_COUPURE;
  if (empiles && style === stylesActuels.signatureZone) {
    ajout["style"] = [style, local.signaturesEmpilees];
  }
  if (empiles && style === stylesActuels.signatureBox) {
    ajout["style"] = [style, local.signatureEmpilee];
  }
  const enfants = element.props["children"] as React.ReactNode;
  return React.cloneElement(element, ajout, adapterSignatures(enfants, empiles));
}

const local = StyleSheet.create({
  signaturesEmpilees: { flexDirection: "column", gap: 8 },
  signatureEmpilee: { flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
  colonne: { width: 8 },
  entete: {
    flexDirection: "row",
    paddingVertical: 3,
    paddingHorizontal: 4,
    borderBottomWidth: 1.1,
    borderBottomColor: C.texte,
  },
  enteteCellule: {
    fontSize: T.libelle.taille,
    fontWeight: T.graisses.grasse,
    color: C.doux,
  },
  ligne: {
    flexDirection: "row",
    paddingVertical: 1,
    paddingHorizontal: 4,
    borderBottomWidth: 0.6,
    borderBottomColor: C.sableProfond,
  },
  cellule: { fontSize: T.courant.taille, color: C.texte },
  section: { marginBottom: 2 },
  paragraph: {
    fontSize: T.corps.taille,
    lineHeight: T.corps.interligne,
    color: C.texte,
    marginBottom: 4,
  },
  legalNote: {
    fontSize: T.legende.taille,
    lineHeight: T.corps.interligne,
    color: C.doux,
    fontStyle: "italic",
    marginTop: 10,
  },
  avis: {
    backgroundColor: C.peche,
    borderWidth: 0.85,
    borderColor: C.brique,
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 11,
    marginBottom: 8,
  },
  avisTitre: {
    fontSize: T.libelle.taille,
    fontWeight: T.graisses.extra,
    color: C.briqueProfonde,
    marginBottom: 2,
  },
  avisTexte: { fontSize: T.libelle.taille, color: C.texte },
});

/** Styles que les gabarits lisaient dans `pdfStyles` (base-layout), rendus en charte v2. */
export const pdfStyles = {
  paragraph: local.paragraph,
  legalNote: local.legalNote,
  specimenBanner: local.avis,
  specimenBannerTitle: local.avisTitre,
  specimenBannerText: local.avisTexte,
} as const;

export type QualiopiPageProps = PageCharteProps & {
  /** Feuillet suivant d'une même pièce : pas de second grand titre. */
  suite?: boolean;
};

/** Page A4 de la charte v2 (mêmes propriétés que `QualiopiPage`). */
export function QualiopiPage({ suite = false, ...props }: QualiopiPageProps): React.ReactElement {
  return PageCharte({ ...props, titreEnPage: !suite });
}

interface TableauDense {
  columns: DataColumn[];
  rows: Array<Record<string, React.ReactNode>>;
}

/** Le tableau de la charte, lignes resserrées (mêmes tailles) : une annexe tient avec son titre. */
function TableauResserre({ columns, rows }: TableauDense): React.ReactElement {
  const cellules = (
    contenu: (c: DataColumn) => React.ReactNode,
    style: typeof local.cellule | typeof local.enteteCellule,
  ) =>
    columns.map((c, i) => (
      <React.Fragment key={c.key}>
        {i > 0 ? <View style={local.colonne} /> : null}
        <View style={{ flex: c.flex ?? 1 }}>
          <Text style={[style, { textAlign: c.align ?? "left" }]}>{contenu(c)}</Text>
        </View>
      </React.Fragment>
    ));
  return (
    <View>
      <View style={local.entete} wrap={false}>
        {cellules((c) => c.header, local.enteteCellule)}
      </View>
      {rows.map((row, i) => (
        <View key={i} style={local.ligne} wrap={false}>
          {cellules((c) => row[c.key], local.cellule)}
        </View>
      ))}
    </View>
  );
}

/** Au-delà, un tableau d'annexe peut dépasser une page : il reste sécable. */
const LIGNES_D_ANNEXE_MAX = 16;

/** Un tableau de cette taille, titre compris, tient toujours dans une page. */
const LIGNES_COURTES_MAX = 6;

/** Hauteur, en lignes de texte, au-delà de laquelle un tableau et son titre peuvent dépasser la page. */
const HAUTEUR_INSECABLE_MAX = 36;

/** Largeur utile d'une page en caractères de cellule (10 pt), arrondie au plus juste. */
const CARACTERES_PAR_LARGEUR = 85;

function longueur(noeud: React.ReactNode): number {
  if (typeof noeud === "string" || typeof noeud === "number") return String(noeud).length;
  if (Array.isArray(noeud)) return noeud.reduce<number>((n, e) => n + longueur(e), 0);
  if (!React.isValidElement<{ children?: React.ReactNode }>(noeud)) return 0;
  return longueur(noeud.props.children);
}

/** Hauteur estimée d'un tableau : par ligne, la cellule la plus haute selon la largeur de sa colonne. */
function hauteurEstimee({ columns, rows }: TableauDense): number {
  const total = columns.reduce((n, c) => n + (c.flex ?? 1), 0);
  return rows.reduce<number>((somme, row) => {
    const lignes = columns.map((c) => {
      const parLigne = Math.max(1, (CARACTERES_PAR_LARGEUR * (c.flex ?? 1)) / total);
      return Math.max(1, Math.ceil(longueur(row[c.key]) / parLigne));
    });
    return somme + Math.max(1, ...lignes);
  }, 0);
}

function aUnTableau(children: React.ReactNode, lignesMax: number): boolean {
  return React.Children.toArray(children).some((enfant) => {
    const rows = React.isValidElement<{ rows?: unknown[] }>(enfant) ? enfant.props.rows : null;
    return Array.isArray(rows) && rows.length <= lignesMax;
  });
}

/** `true` si les tableaux de la section, cellules comprises, tiennent à coup sûr sur une page. */
function tableauxBas(children: React.ReactNode): boolean {
  return (
    React.Children.toArray(children).reduce<number>((n, enfant) => {
      if (!React.isValidElement<TableauDense>(enfant) || !enfant.props.rows) return n;
      return n + hauteurEstimee(enfant.props);
    }, 0) <= HAUTEUR_INSECABLE_MAX
  );
}

/** Section : titre de niveau 2 puis contenu. */
export function DocSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.ReactElement {
  // Un tableau court ne quitte pas son titre ; en annexe, plus long, ses lignes sont resserrées.
  const annexe = /^Annexe /.test(title) && aUnTableau(children, LIGNES_D_ANNEXE_MAX);
  const bas = tableauxBas(children);
  if (!annexe && bas && aUnTableau(children, LIGNES_COURTES_MAX)) {
    return (
      <View wrap={false}>
        <Titre niveau={2}>{title}</Titre>
        {children}
        <View style={local.section} />
      </View>
    );
  }
  if (annexe) {
    const resserre = React.Children.map(children, (enfant) =>
      React.isValidElement<TableauDense>(enfant) && enfant.props.rows ? (
        <TableauResserre {...enfant.props} />
      ) : (
        enfant
      ),
    );
    // Cellules longues : l'annexe se coupe entre deux lignes du tableau, sans rien perdre.
    return bas ? (
      <View wrap={false}>
        <Titre niveau={2}>{title}</Titre>
        {resserre}
      </View>
    ) : (
      <>
        {/* Jamais une ligne seule sous le titre : l'annexe garde au moins quelques lignes avec lui. */}
        <GardeTitre hauteur={220} />
        <Titre niveau={2}>{title}</Titre>
        {resserre}
      </>
    );
  }
  return (
    <>
      {/* Titre jamais seul en bas de page ; avant des signatures, il emporte aussi leur cadre. */}
      <GardeTitre hauteur={/signature/i.test(title) ? 170 : 100} />
      <Titre niveau={2}>{title}</Titre>
      {children}
      <View style={local.section} />
    </>
  );
}

/** Ligne libellé / valeur. */
export function FieldRow({
  label,
  value,
  required = false,
}: {
  label: string;
  value: string;
  required?: boolean;
}): React.ReactElement {
  return <LigneChamp dense air={1} label={label} value={value} required={required} />;
}

/** Comme `FieldRow`, au réglage serré : pièce qui gagnerait une page avec plus d'air. */
export function FieldRowSerre({
  label,
  value,
  required = false,
}: {
  label: string;
  value: string;
  required?: boolean;
}): React.ReactElement {
  return <LigneChamp dense air={0} label={label} value={value} required={required} />;
}

/** Ligne du numéro de déclaration d'activité, omise tant que le numéro n'existe pas. */
export function NdaFieldRow({
  label = "NDA",
  nda,
}: {
  label?: string;
  nda: string;
}): React.ReactElement | null {
  const numero = typeof nda === "string" ? nda.trim() : "";
  if (numero === "") return null;
  return <LigneChamp label={label} value={numero} />;
}

/** Liste à puces (la puce est dessinée, elle n'est plus un caractère du texte). */
export function BulletList({ items }: { items: string[] }): React.ReactElement {
  return <ListePuces items={items} />;
}

/** Tableau de données (même interface que `DataTable`). */
export function DataTable(props: {
  columns: DataColumn[];
  rows: Array<Record<string, React.ReactNode>>;
  emptyRows?: number;
  minRowHeight?: number;
}): React.ReactElement {
  return <Tableau {...props} />;
}

/** Encart de mention (sable) : même contenu que `LegalCallout`, sans variante colorée. */
export function LegalCallout({
  title,
  children,
}: {
  variant?: "info" | "warning" | "success" | "legal";
  title?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return <Encadre titre={title}>{children}</Encadre>;
}
