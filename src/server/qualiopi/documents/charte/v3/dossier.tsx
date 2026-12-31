/**
 * Charte v3, « dossier » — les pièces annexes au dessin accepté (REFONTE-513) : kits financeurs,
 * mandat, relevé, autorisation, contrats des intervenants, fiches, registres et procédures.
 *
 * MÊME interface que `base-layout` (page, section, champ, tableau, puces, encart, signatures) :
 * un gabarit change d'import, pas un mot de son texte. La page, les titres numérotés et la carte de
 * signatures sont ceux du contrat-cadre (`contrat.tsx`), sans les modifier.
 *
 * Fonctions PURES (aucun hook) : les tests les invoquent. NE PAS "use client".
 */

import React from "react";
import { StyleSheet, Text, View } from "@react-pdf/renderer";
import {
  SignatureZone as ZoneSignatures,
  type DataColumn,
} from "@/server/qualiopi/documents/base-layout";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { collectPdfText } from "@/server/qualiopi/documents/collect-pdf-text";
import { CHARTE3_COULEURS as C } from "./couleurs";
import { Carte, CarteSignatures, PageContrat, TitreNumerote } from "./contrat";
import { mm } from "./typo";

const CORPS = 10.5;
/** Au-delà, un bloc n'est plus insécable : plus haut que la page, il serait rogné. */
const SEUIL = 800;
const SEUIL_LIGNE = 500;

/** Longueur imprimée estimée : un retour à la ligne vaut une ligne perdue. */
function poids(texte: string | undefined): number {
  if (!texte) return 0;
  return texte.length + 60 * (texte.split("\n").length - 1);
}
const court = (noeud: React.ReactNode): boolean => poids(collectPdfText(noeud)) <= SEUIL;

export const pdfStyles = StyleSheet.create({
  paragraph: { fontSize: CORPS, lineHeight: 1.42, color: C.texte, marginBottom: mm(1.8) },
  legalNote: { fontSize: 9, lineHeight: 1.45, color: C.doux, marginBottom: mm(1.8) },
  section: { marginBottom: mm(3) },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 800,
    letterSpacing: -0.3,
    color: C.texte,
    marginBottom: mm(1.8),
    lineHeight: 1.25,
  },
});

const s = StyleSheet.create({
  champ: {
    flexDirection: "row",
    paddingVertical: mm(0.6),
    borderBottomWidth: 0.6,
    borderBottomColor: C.filet,
  },
  champColonne: { paddingVertical: mm(0.6), borderBottomWidth: 0.6, borderBottomColor: C.filet },
  champLibelle: { width: "36%", paddingRight: 8, fontSize: 9, fontWeight: 600, color: C.doux },
  champLibelleSeul: { fontSize: 9, fontWeight: 600, color: C.doux },
  champValeur: { flex: 1, fontSize: CORPS, fontWeight: 700, color: C.texte, lineHeight: 1.35 },
  champValeurSeule: { fontSize: CORPS, fontWeight: 700, color: C.texte, lineHeight: 1.4 },
  champManquant: { flex: 1, fontSize: CORPS, fontStyle: "italic", color: C.brique },

  tableTete: {
    flexDirection: "row",
    backgroundColor: C.briqueProfonde,
    borderRadius: mm(2.5),
    paddingVertical: mm(1.6),
    paddingHorizontal: mm(2.6),
  },
  tableTeteTexte: { fontWeight: 700, color: C.papier, paddingRight: 6 },
  tableLigne: {
    flexDirection: "row",
    paddingVertical: mm(1.4),
    paddingHorizontal: mm(2.6),
    borderBottomWidth: 0.6,
    borderBottomColor: C.filet,
  },
  tableCellule: { color: C.texte, paddingRight: 6, lineHeight: 1.35 },

  puceLigne: { flexDirection: "row", marginBottom: mm(1.1), paddingLeft: mm(1) },
  puce: { width: mm(2.1), height: mm(2.1), borderRadius: mm(1.05), marginTop: 5 },
  puceTexte: { flex: 1, marginLeft: mm(2.6), fontSize: CORPS, lineHeight: 1.42, color: C.texte },

  encartTitre: { fontSize: CORPS, fontWeight: 800, color: C.texte, marginBottom: mm(1) },
  encartTexte: { fontSize: CORPS, lineHeight: 1.42, color: C.texte },
});

// ============================================================
// Champs
// ============================================================

export function FieldRow({
  label,
  value,
  required = false,
}: {
  label: string;
  value: string;
  required?: boolean;
}): React.ReactElement {
  const manque = required && (!value || !value.trim() || value.trim() === "—");
  // Un texte libre long passe sous son libellé et se coupe d'une page à l'autre.
  if (!manque && poids(value) > 250) {
    return (
      <View style={s.champColonne}>
        <Text style={s.champLibelleSeul} minPresenceAhead={30}>
          {label}
        </Text>
        <Text style={s.champValeurSeule}>{value}</Text>
      </View>
    );
  }
  return (
    <View style={s.champ} wrap={false}>
      <Text style={s.champLibelle}>{label}</Text>
      {manque ? (
        <Text style={s.champManquant}>Non renseigné</Text>
      ) : (
        <Text style={s.champValeur}>{value}</Text>
      )}
    </View>
  );
}

/** Ligne « numéro de déclaration d'activité », omise tant que le numéro n'existe pas. */
export function NdaFieldRow({
  label = "NDA",
  nda,
}: {
  label?: string;
  nda: string;
}): React.ReactElement | null {
  const numero = typeof nda === "string" ? nda.trim() : "";
  return numero === "" ? null : <FieldRow label={label} value={numero} />;
}

// ============================================================
// Tableau, puces, encarts
// ============================================================

export function DataTable({
  columns,
  rows,
}: {
  columns: DataColumn[];
  rows: Array<Record<string, string>>;
}): React.ReactElement {
  const corps = columns.length > 5 ? 8.5 : columns.length > 3 ? 9.5 : CORPS;
  const colonne = (c: DataColumn) => ({ flex: c.flex ?? 1 });
  return (
    <View style={{ marginBottom: mm(2) }}>
      <View style={s.tableTete} wrap={false} minPresenceAhead={40}>
        {columns.map((c) => (
          <View key={c.key} style={colonne(c)}>
            <Text style={[s.tableTeteTexte, { fontSize: corps, textAlign: c.align ?? "left" }]}>
              {c.header}
            </Text>
          </View>
        ))}
      </View>
      {rows.map((ligne, i) => (
        <View
          key={i}
          style={s.tableLigne}
          wrap={poids(Object.values(ligne).join(" ")) > SEUIL_LIGNE}
        >
          {columns.map((c, j) => (
            <View key={c.key} style={colonne(c)}>
              <Text
                style={[
                  s.tableCellule,
                  { fontSize: corps, textAlign: c.align ?? "left" },
                  ...(j === 0 ? [{ fontWeight: 700 as const }] : []),
                ]}
              >
                {ligne[c.key] ?? ""}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function BulletList({
  items,
  variant = "default",
}: {
  items: string[];
  variant?: "default" | "check" | "objective";
}): React.ReactElement {
  const couleur =
    variant === "objective" ? C.framboise : variant === "check" ? "#1c5b38" : C.brique;
  return (
    <View style={{ marginBottom: mm(1) }}>
      {items.map((item, i) => (
        <View key={i} style={s.puceLigne} wrap={poids(item) > SEUIL_LIGNE}>
          <View style={[s.puce, { backgroundColor: couleur }]} />
          <Text style={s.puceTexte}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

export function LegalCallout({
  variant = "legal",
  title,
  children,
}: {
  variant?: "info" | "warning" | "success" | "legal";
  title?: string;
  children: React.ReactNode;
}): React.ReactElement {
  const teinte =
    variant === "warning"
      ? ({ teinte: "peche" } as const)
      : variant === "info"
        ? ({ teinte: "rose" } as const)
        : variant === "success"
          ? ({ teinte: "anis" } as const)
          : {};
  const texte = React.Children.toArray(children).every((e) => typeof e !== "object");
  return (
    <Carte
      {...teinte}
      insecable={court(children)}
      style={{ marginTop: mm(1), marginBottom: mm(3) }}
    >
      {title ? <Text style={s.encartTitre}>{title}</Text> : null}
      {texte ? <Text style={s.encartTexte}>{children}</Text> : children}
    </Carte>
  );
}

// ============================================================
// Sections et signatures
// ============================================================

type ProprietesSignatures = React.ComponentProps<typeof ZoneSignatures> & {
  /** Posé par `DocSection`, qui porte déjà la carte et son titre. */
  nu?: boolean;
};

export function SignatureZone({ nu = false, ...props }: ProprietesSignatures): React.ReactElement {
  const zone = <ZoneSignatures {...props} />;
  return nu ? (
    zone
  ) : (
    <CarteSignatures titre="" rang={1}>
      {zone}
    </CarteSignatures>
  );
}

/** Numéro en tête de titre : il choisit la teinte du galet. */
function rang(titre: string): number {
  const n = /^(\d+)/.exec(titre);
  return n ? Number(n[1]) - 1 : 0;
}

export function DocSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.ReactElement {
  const enfants = React.Children.toArray(children);
  const signe = enfants.some((e) => React.isValidElement(e) && e.type === SignatureZone);
  if (signe) {
    // Titre, mentions et cadres tiennent ensemble : la carte ne se coupe pas.
    return (
      <View style={pdfStyles.section} wrap={false}>
        <CarteSignatures titre={title} rang={rang(title)}>
          {enfants.map((e) =>
            React.isValidElement(e) && e.type === SignatureZone
              ? React.cloneElement(e as React.ReactElement<ProprietesSignatures>, { nu: true })
              : e,
          )}
        </CarteSignatures>
      </View>
    );
  }
  const titre = <TitreNumerote titre={title} rang={rang(title)} />;
  if (court([title, children])) {
    return (
      <View style={pdfStyles.section} wrap={false}>
        {titre}
        {children}
      </View>
    );
  }
  // Le titre reste avec le premier bloc, quand celui-ci est assez court pour ne pas être rogné.
  const [premier, ...suite] = enfants;
  const lie = premier !== undefined && court(premier);
  return (
    <View style={pdfStyles.section}>
      {lie ? (
        <View wrap={false}>
          {titre}
          {premier}
        </View>
      ) : (
        <>
          {titre}
          {premier}
        </>
      )}
      {suite}
    </View>
  );
}

// ============================================================
// Page
// ============================================================

/** Espace insécable devant « : », « ; », « ! », « ? », « » » et après « « ». */
export function espacesFines(texte: string): string {
  return texte.replace(/ ([:;!?»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
}

/** Chaînes et nombres voisins recollés : à leur frontière, react-pdf coupait avec un trait d'union. */
function recoller(enfants: React.ReactNode[]): React.ReactNode[] {
  const sortie: React.ReactNode[] = [];
  for (const e of enfants) {
    const dernier = sortie.at(-1);
    if ((typeof e === "string" || typeof e === "number") && typeof dernier === "string") {
      sortie[sortie.length - 1] = `${dernier}${e}`;
    } else sortie.push(typeof e === "number" ? String(e) : e);
  }
  return sortie;
}

function insecables(noeud: React.ReactNode): React.ReactNode {
  if (typeof noeud === "string") return espacesFines(noeud);
  if (Array.isArray(noeud)) return React.Children.map(noeud, insecables);
  if (!React.isValidElement(noeud)) return noeud;
  const element = noeud as React.ReactElement<Record<string, unknown>>;
  if (element.type === React.Fragment) {
    return (
      <React.Fragment key={element.key}>
        {insecables(element.props["children"] as React.ReactNode)}
      </React.Fragment>
    );
  }
  if (typeof element.type === "function") {
    const rendu = insecables((element.type as (p: unknown) => React.ReactNode)(element.props));
    return element.key === null ? (
      rendu
    ) : (
      <React.Fragment key={element.key}>{rendu}</React.Fragment>
    );
  }
  const enfants = element.props["children"] as React.ReactNode;
  if (enfants === undefined) return element;
  return React.cloneElement(
    element,
    {},
    ...(Array.isArray(enfants) ? recoller(enfants).map(insecables) : [insecables(enfants)]),
  );
}

export interface PageDossierProps {
  docTitle: string;
  docNumber: string;
  identite: OrganismeIdentite;
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;
  /** Ligne ajoutée sous le numéro (ex. « Employeur — … »). */
  sousTitre?: string;
  /** Bandeau bas : la pièce gagne la place d'une dizaine de lignes. */
  compact?: boolean;
  children: React.ReactNode;
}

const CARACTERES_PAR_LIGNE_DE_TITRE = 25;

export function QualiopiPage({
  docTitle,
  docNumber,
  identite,
  estCopie = false,
  estSpecimen = false,
  specimenMotif,
  sousTitre,
  compact = false,
  children,
}: PageDossierProps): React.ReactElement {
  // Le dernier mot du titre passe en Fraunces italique, comme sur les maquettes.
  const coupe = docTitle.lastIndexOf(" ");
  const titre = coupe < 0 ? docTitle : docTitle.slice(0, coupe);
  const mot = coupe < 0 ? undefined : docTitle.slice(coupe + 1);
  const sousTitres = sousTitre === undefined ? [docNumber] : [docNumber, sousTitre];
  const lignes = Math.max(1, Math.ceil(docTitle.length / CARACTERES_PAR_LIGNE_DE_TITRE));
  // Une ligne blanche sépare le titre du numéro : les jambages se touchaient.
  const affiches = compact ? sousTitres : ["\u00a0", ...sousTitres];
  const hauteur = compact
    ? Math.max(30, 17 + lignes * 8.8 + 7)
    : Math.max(48, 27 + lignes * 8.8 + affiches.length * 4.2);
  return (
    <PageContrat
      titre={titre}
      {...(mot === undefined ? {} : { mot, motEnLigne: true })}
      sousTitres={affiches.map(espacesFines)}
      hauteur={hauteur}
      tailleTitre={compact ? 19 : 22}
      compact={compact}
      rappel={[docTitle, docNumber]}
      docNumber={docNumber}
      identite={identite}
      estCopie={estCopie}
      estSpecimen={estSpecimen}
      {...(specimenMotif === undefined ? {} : { specimenMotif })}
    >
      {insecables(children)}
    </PageContrat>
  );
}
