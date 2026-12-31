/**
 * Cadre et blocs des pièces v2027 (REFONTE-438) : grand titre en page 1, signatures accompagnées,
 * cartes jamais laissées ouvertes, lignes resserrées.
 *
 * ⚠️ Posés ICI et non dans `charte/v2/composants.tsx` : ce fichier-là porte le dessin des devis v8 et
 * des factures v4 déjà émis (empreintes de `gabarit-empreinte.spec.ts`).
 *
 * Fonctions PURES (aucun hook). NE PAS "use client".
 */

import React from "react";
import { StyleSheet, View } from "@react-pdf/renderer";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { SEGMENT_ESSAI } from "@/server/qualiopi/essai/numerotation";
import { GardeTitre } from "../../charte/v2/garde-titre";
import { Text } from "../../charte/v2/texte";
import {
  CHARTE2_COULEURS as C,
  CHARTE2_ESPACES as E,
  CHARTE2_TYPO as T,
  PageCharte as PageSocle,
  type PageCharteProps as PageSocleProps,
} from "../../charte/v2";
import { piedSurUneLigne } from "./pied-2027";

const G = T.graisses;

/** Le slogan sur deux lignes, une phrase par ligne (couvertures, comme le devis). */
export const SURTITRE_PIECES = SLOGAN_AXION_COURT.replace(". ", ".\n");

const s = StyleSheet.create({
  // Colonne de droite de l'en-tête élargie : le slogan tient sur UNE ligne, l'en-tête ne grandit pas.
  enteteLarge: { width: 345 },
  blocTitre: { marginBottom: 4 },
  // Titre et numéro sur une ligne (le numéro passe dessous s'il ne tient pas), marges réduites.
  blocTitreCompact: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 0,
  },
  titre1: {
    fontSize: T.titre1.taille,
    fontWeight: G.extra,
    lineHeight: T.titre1.interligne,
    letterSpacing: T.titre1.interlettrage,
    color: C.texte,
    marginBottom: 6,
  },
  numeroTitre: { fontSize: T.corps.taille, fontWeight: G.moyenne, color: C.doux },
  texte: { fontSize: T.corps.taille, lineHeight: T.corps.interligne, color: C.texte },
  carte: {
    backgroundColor: C.papier,
    borderWidth: 0.85,
    borderColor: C.sableProfond,
    borderRadius: E.rayonCarte,
    paddingVertical: E.carteV,
    paddingHorizontal: E.carteH,
    marginBottom: E.ecartBlocs,
  },
  sansCadre: { marginBottom: E.ecartBlocs },
  // REFONTE-480 : trois niveaux d'aération des pièces d'une page (marges haute et basse égales).
  carteSerree: { paddingVertical: 2, marginBottom: 2 },
  carteMoyenne: { paddingVertical: 3, marginBottom: 3 },
  carteAeree: { paddingVertical: 6, marginBottom: 6 },
  titreCarte: { fontSize: T.titre3.taille, fontWeight: G.extra, color: C.texte, marginBottom: 4 },
  titreSerre: { marginBottom: 0 },
  titreMoyen: { marginBottom: 1 },
  titreAere: { marginBottom: 2 },
  champ: {
    flexDirection: "row",
    paddingVertical: 3,
    marginBottom: 2,
    borderBottomWidth: 0.6,
    borderBottomColor: C.sableProfond,
  },
  champSerre: { paddingVertical: 0.5, marginBottom: 0 },
  champMoyen: { paddingVertical: 0.75, marginBottom: 0 },
  champAere: { paddingVertical: 1.5, marginBottom: 0 },
  champLibelleEtroit: { width: 92 },
  champLibelle: {
    width: 130,
    paddingRight: 8,
    fontSize: T.libelle.taille,
    fontWeight: G.grasse,
    color: C.doux,
  },
  champValeur: { flex: 1, fontSize: T.courant.taille, fontWeight: G.moyenne, color: C.texte },
  champManque: { flex: 1, fontSize: T.courant.taille, fontWeight: G.grasse, color: C.brique },
});

/** Aération d'un bloc `dense` : 0 serré (cas long), 1 moyen, 2 aéré (cas courant). */
export type Air = 0 | 1 | 2;

const AIR_CARTE = [s.carteSerree, s.carteMoyenne, s.carteAeree] as const;
const AIR_TITRE = [s.titreSerre, s.titreMoyen, s.titreAere] as const;
const AIR_CHAMP = [s.champSerre, s.champMoyen, s.champAere] as const;

/** Longueur, en caractères, d'une valeur qui tient sur une ligne de champ. */
const CARACTERES_PAR_LIGNE = 60;

/**
 * Lignes EN PLUS qu'ajoutent des valeurs longues à une pièce courte (0 quand chacune tient sur une
 * ligne). Règle simple, essayée sur le PDF rendu par `aeration-2027.spec.tsx`.
 */
export function lignesEnPlus(valeurs: ReadonlyArray<string | undefined>): number {
  return valeurs.reduce<number>(
    (n, v) => n + Math.max(0, Math.ceil((v ?? "").length / CARACTERES_PAR_LIGNE) - 1),
    0,
  );
}

/** Aéré jusqu'à `seuils[0]` lignes en plus, moyen jusqu'à `seuils[1]`, serré au-delà. */
export function niveauAir(enPlus: number, seuils: readonly [number, number]): Air {
  if (enPlus <= seuils[0]) return 2;
  return enPlus <= seuils[1] ? 1 : 0;
}

/**
 * Ce qui s'écrit après le nom du document : « N° X » pour une référence, la mention seule sinon
 * (« Édité le … », « v01 »). L'espace après « N° » est insécable : jamais de « N° » en fin de ligne.
 */
export function libelleNumero(docNumber: string): string {
  const brut = docNumber.replace(/^N°\s*/, "").trim();
  if (brut === "") return "";
  return /^(?!v\d+$)[A-Z0-9][A-Z0-9-]*$/i.test(brut) ? `N°\u00a0${brut}` : brut;
}

/** Au-delà (en caractères imprimés), un bloc n'est pas retenu avec les signatures : il peut
 * dépasser la page, et un bloc insécable plus haut que la page serait tronqué. */
const VOLUME_MAX_RETENU = 2200;

/** Tous les textes portés par un nœud (propriétés comprises : lignes d'un tableau). */
function textesDe(noeud: unknown, sortie: string[] = []): string[] {
  if (typeof noeud === "string") sortie.push(noeud);
  else if (Array.isArray(noeud)) noeud.forEach((n) => textesDe(n, sortie));
  else if (noeud !== null && typeof noeud === "object") {
    const objet = (React.isValidElement(noeud) ? noeud.props : noeud) as Record<string, unknown>;
    // Les valeurs de style ne sont pas du texte imprimé.
    const valeurs = Object.entries(objet)
      .filter(([cle]) => cle !== "style")
      .map(([, v]) => v);
    valeurs.forEach((n) => textesDe(n, sortie));
  }
  return sortie;
}

/** `true` pour un bloc de signatures : titré « Signature(s) », à `parties`, ou des cadres nus. */
function estBlocSignatures(noeud: React.ReactNode): boolean {
  if (!React.isValidElement(noeud)) return false;
  const props = noeud.props as { title?: unknown; titre?: unknown; parties?: unknown };
  const titre = props.title ?? props.titre;
  if (typeof titre === "string") return /signatures$|^signature/i.test(titre.trim());
  if (Array.isArray(props.parties)) return true;
  // Cadres posés sans composant (grille d'évaluation) : le premier mot du bloc est « Signature ».
  const enfants = (noeud.props as { children?: React.ReactNode }).children;
  const premier = textesDe(enfants).find((t) => /\p{L}{3}/u.test(t));
  return (noeud.type as unknown) === "VIEW" && /^Signature/.test(premier ?? "");
}

/** `true` pour un bloc court sans titre (mention, encadré) : il ne suffit pas à accompagner. */
function estAppoint(noeud: React.ReactNode): boolean {
  if (!React.isValidElement(noeud)) return true;
  const props = noeud.props as { title?: unknown; titre?: unknown };
  return props.title === undefined && props.titre === undefined && volume(noeud) < 200;
}

function volume(noeud: React.ReactNode): number {
  return textesDe(noeud).join(" ").length;
}

/**
 * Les signatures ne restent jamais seules sur une page : le bloc qui les précède (et les mentions
 * courtes entre les deux) part avec elles, s'il est assez court pour tenir avec elles dans une page.
 */
export function signaturesAccompagnees(enfants: React.ReactNode): React.ReactNode {
  const blocs = React.Children.toArray(enfants);
  const i = blocs.findIndex(estBlocSignatures);
  if (i < 1) return enfants;
  let debut = i - 1;
  while (debut > 0 && estAppoint(blocs[debut])) debut -= 1;
  if (blocs.slice(debut, i).reduce<number>((n, b) => n + volume(b), 0) > VOLUME_MAX_RETENU) {
    return enfants;
  }
  return [
    ...blocs.slice(0, debut),
    <View key="signatures-accompagnees" wrap={false}>
      {blocs.slice(debut, i + 1)}
    </View>,
    ...blocs.slice(i + 1),
  ];
}

export type PageCharteProps = PageSocleProps & {
  /**
   * `true` (défaut) : le nom du document est posé en grand titre, le numéro dessous (style du titre
   * du devis v2027). `false` : feuillet suivant d'une même pièce, le rappel d'en-tête suffit.
   */
  titreEnPage?: boolean;
  /** `true` : titre et numéro sur une ligne, pour une pièce d'une page déjà pleine. */
  titreCompact?: boolean;
};

/**
 * En-tête des pièces (REFONTE-480) : « Organisme de formation » devient le slogan, sur une ligne.
 * La colonne de droite est élargie ICI, sur l'arbre rendu par le socle : `charte/v2/composants.tsx`
 * porte le dessin des devis et factures émis et ne bouge pas. `aeration-2027.spec.tsx` vérifie sur
 * le PDF rendu que le slogan n'est jamais coupé : un socle remanié le ferait rougir.
 */
function elargirEntete(page: React.ReactElement): React.ReactElement {
  type Noeud = React.ReactElement<{ children?: React.ReactNode; style?: unknown; fixed?: boolean }>;
  const socle = page as Noeud;
  const blocs = React.Children.toArray(socle.props.children) as Noeud[];
  const i = blocs.findIndex(
    (b) => React.isValidElement(b) && b.props.fixed === true && !!b.props.style,
  );
  if (i < 0) return page;
  const [gauche, droite] = React.Children.toArray(blocs[i]!.props.children) as Noeud[];
  const entete = React.cloneElement(
    blocs[i]!,
    {},
    gauche,
    React.cloneElement(droite!, { style: [droite!.props.style, s.enteteLarge] }),
  );
  return React.cloneElement(socle, {}, ...blocs.slice(0, i), entete, ...blocs.slice(i + 1));
}

/**
 * La page de la charte v2 (mêmes propriétés), pour une pièce v2027. `docNumber` peut porter « N° »
 * ou ne pas être un numéro (« Édité le … »).
 */
export function PageCharte({
  titreEnPage = true,
  titreCompact = false,
  children,
  ...props
}: PageCharteProps): React.ReactElement {
  const numero = libelleNumero(props.docNumber);
  const rappel = [props.docTitle, numero]
    .filter(Boolean)
    .join(numero.startsWith("N°") ? " " : " — ");
  // Le rappel d'en-tête est composé ici (espace insécable après « N° ») : le socle le reçoit tout fait.
  // ⚠️ La pièce d'essai se reconnaît à son numéro : il reste donc transmis quand il en est un.
  const essai = props.docNumber.includes(SEGMENT_ESSAI);
  const page = PageSocle({
    ...props,
    eyebrow: props.eyebrow ?? SLOGAN_AXION_COURT,
    // (pièce d'essai : retour à la ligne avant « N° », que le socle ajoute, pour le garder au numéro)
    docTitle: essai ? `${props.docTitle}\n` : rappel,
    docNumber: essai ? props.docNumber.replace(/^N°\s*/, "") : "",
    children: (
      <>
        {titreEnPage ? (
          <View style={titreCompact ? [s.blocTitre, s.blocTitreCompact] : s.blocTitre} wrap={false}>
            <Text style={s.titre1}>{props.docTitle}</Text>
            {numero ? <Text style={s.numeroTitre}>{numero}</Text> : null}
          </View>
        ) : null}
        {signaturesAccompagnees(children)}
      </>
    ),
  });
  return piedSurUneLigne(
    props.eyebrow === undefined ? elargirEntete(page) : page,
    props.identite.raisonSociale,
  );
}

/** Au-delà (en lignes estimées), un bloc ne tient pas à coup sûr sur une page. */
const LIGNES_PAR_PAGE = 40;

/** Hauteur estimée d'un contenu, en lignes de texte courant (large, pour ne jamais tronquer). */
function lignesEstimees(noeud: React.ReactNode): number {
  if (typeof noeud === "string") return Math.ceil(noeud.length / 85);
  if (Array.isArray(noeud)) return noeud.reduce<number>((n, e) => n + lignesEstimees(e), 0);
  if (!React.isValidElement(noeud)) return 0;
  const props = noeud.props as {
    children?: React.ReactNode;
    value?: unknown;
    items?: readonly unknown[];
    rows?: readonly unknown[];
    p?: unknown;
  };
  if (typeof props.value === "string") return 1 + Math.floor(props.value.length / 60);
  if (props.items) return props.items.reduce<number>((n, e) => n + lignesEstimees(String(e)), 0);
  if (props.rows) return props.rows.length + 1;
  // Clause composée à part (condition suspensive) : sa hauteur n'est pas lisible ici.
  if (props.p !== undefined) return LIGNES_PAR_PAGE + 1;
  return lignesEstimees(props.children);
}

/**
 * Un cadre coupé par un saut de page reste ouvert (@react-pdf retire les bords à la coupure) :
 * `true` = la carte tient sur une page, on ne la coupe pas ; `false` = trop longue, on la pose
 * sans cadre.
 */
export function tientSurUnePage(contenu: React.ReactNode): boolean {
  return lignesEstimees(contenu) <= LIGNES_PAR_PAGE;
}

export function Carte({
  titre,
  insecable = false,
  dense = false,
  cadreEntier = false,
  air = 2,
  children,
}: {
  /** Aération d'une carte `dense` (REFONTE-480). */
  air?: Air;
  titre?: string;
  /** `true` : la carte ne se coupe pas entre deux pages. */
  insecable?: boolean;
  /** `true` : jamais de cadre ouvert (cf. `tientSurUnePage`). Pièces v2027. */
  cadreEntier?: boolean;
  /** Marges internes resserrées (mêmes tailles de texte). */
  dense?: boolean;
  children?: React.ReactNode;
}): React.ReactElement {
  const entiere = insecable || (cadreEntier && tientSurUnePage(children));
  const cadre = cadreEntier && !entiere ? s.sansCadre : s.carte;
  return (
    <>
      {titre && !entiere ? <GardeTitre /> : null}
      <View style={dense ? [cadre, AIR_CARTE[air]] : cadre} wrap={!entiere}>
        {titre ? (
          <Text style={dense ? [s.titreCarte, AIR_TITRE[air]] : s.titreCarte}>{titre}</Text>
        ) : null}
        {typeof children === "string" ? <Text style={s.texte}>{children}</Text> : children}
      </View>
    </>
  );
}

/** Ligne libellé / valeur. Obligatoire et vide : « Non renseigné » (comme la v1), jamais masqué. */
export function LigneChamp({
  label,
  value,
  required = false,
  dense = false,
  air = 2,
  etroit = false,
}: {
  /** Libellé moins large : ligne posée dans une demi-carte. */
  etroit?: boolean;
  /** Aération d'une ligne `dense` (REFONTE-480). */
  air?: Air;
  label: string;
  value: string;
  required?: boolean;
  /** Lignes resserrées (mêmes tailles de texte) : pièces qui doivent tenir sur une page. */
  dense?: boolean;
}): React.ReactElement {
  const manque = !value || !value.trim() || value.trim() === "—";
  return (
    <View style={dense ? [s.champ, AIR_CHAMP[air]] : s.champ}>
      <Text style={etroit ? [s.champLibelle, s.champLibelleEtroit] : s.champLibelle}>{label}</Text>
      {manque && required ? (
        <Text style={s.champManque}>Non renseigné</Text>
      ) : (
        <Text style={s.champValeur}>{value}</Text>
      )}
    </View>
  );
}
