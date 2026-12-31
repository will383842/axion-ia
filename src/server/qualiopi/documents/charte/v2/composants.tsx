/**
 * Charte v2 (refonte 2027) — composants de style des PDF.
 *
 * Mêmes noms et mêmes propriétés que `charte/v1/composants.tsx` : un gabarit v2027 change d'import,
 * pas de structure. Ce qui change : A4 à marges de 18 mm, ivoire, logo officiel en en-tête sous un
 * filet brique, titres Manrope 800, encadrés sable ou pêche à liseré brique, total sur bandeau pêche,
 * pied paginé « Axion-IA.com · raison sociale · Page X / Y », aucun bleu.
 *
 * ⚠️ Aucun TEXTE n'est ajouté ni retiré par rapport à la v1 : en-tête, bandeaux SPÉCIMEN / ESSAI / COPIE
 * et lignes du pied (organisme, adresse, SIRET, NDA ou son absence, Qualiopi, contact) sont repris mot
 * pour mot. Seule la ligne de pagination change, et elle est dynamique (`render`), donc hors du texte
 * comparé par `texte-identique.ts`.
 *
 * Contraintes du moteur @react-pdf : ni dégradé, ni ombre, ni grille ; jamais de bordure d'un seul côté
 * sur un bloc arrondi (le liseré des encadrés est une bande pleine) ; colonnes en flex avec séparateurs
 * vides (pas de `gap`) ; aucun caractère hors des polices. Fonctions PURES (aucun hook) : les tests les
 * invoquent directement. NE PAS "use client".
 */

import React from "react";
import { Circle, Image, Page, Path, StyleSheet, Svg, View } from "@react-pdf/renderer";
import { Text } from "./texte";
import { SEGMENT_ESSAI } from "@/server/qualiopi/essai/numerotation";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import type { DataColumn } from "@/server/qualiopi/documents/base-layout";
import { CHARTE2_COULEURS as C } from "./couleurs";
import {
  CHARTE2_ESPACES as E,
  CHARTE2_PIED as P,
  CHARTE2_TYPO as T,
  LISERE_ENCADRE_PT,
  mm,
} from "./typo";
import { enregistrerPolicesV2 } from "./polices";
import { lireLogo, type VarianteLogo } from "./logo";

enregistrerPolicesV2();

const G = T.graisses;
/** Décor de couverture, au plus grand : haut d'un tiers de l'A4 (842 pt). */
const LARGEUR_DECOR = 300;
const HAUTEUR_DECOR = 280;
const MARQUE_SANS_LOGO = "Axion-IA.com";

// ============================================================
// Styles
// ============================================================

const s = StyleSheet.create({
  page: {
    paddingTop: E.margeHaut,
    paddingHorizontal: E.margeCote,
    paddingBottom: E.basReserve,
    fontFamily: T.police,
    fontSize: T.corps.taille,
    lineHeight: T.corps.interligne,
    fontWeight: G.normale,
    color: C.texte,
    backgroundColor: C.fond,
  },
  pageCouverture: {
    paddingTop: E.margeHaut * 2,
    paddingHorizontal: E.margeCote,
    paddingBottom: E.basReserve,
    fontFamily: T.police,
    fontSize: T.corps.taille,
    lineHeight: T.corps.interligne,
    fontWeight: G.normale,
    color: C.mochaTexte,
    backgroundColor: C.mocha,
  },
  entete: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingBottom: 6,
    borderBottomWidth: E.filetEntete,
    borderBottomColor: C.brique,
    marginBottom: 10,
  },
  enteteGauche: { flex: 1, paddingRight: 12 },
  enteteDroite: { width: 200 },
  logo: { height: E.hauteurLogo },
  marqueTexte: {
    fontSize: 16,
    fontWeight: G.extra,
    letterSpacing: -0.3,
    color: C.texte,
  },
  organisme: {
    fontSize: T.legende.taille,
    lineHeight: T.pied.interligne,
    color: C.doux,
    marginTop: 4,
  },
  enteteSurTitre: {
    fontSize: T.surTitre.taille,
    fontWeight: G.grasse,
    letterSpacing: T.surTitre.interlettrage,
    textTransform: "uppercase",
    color: C.briqueProfonde,
    textAlign: "right",
  },
  enteteDoc: {
    fontSize: T.libelle.taille,
    fontWeight: G.moyenne,
    color: C.doux,
    textAlign: "right",
    marginTop: 2,
  },
  filigrane: {
    position: "absolute",
    top: "40%",
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: 72,
    fontWeight: G.extra,
    color: C.doux,
    opacity: 0.14,
    transform: "rotate(-24deg)",
  },
  filigraneMarque: {
    position: "absolute",
    top: "40%",
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: 68,
    fontWeight: G.extra,
    color: C.brique,
    opacity: 0.14,
    transform: "rotate(-24deg)",
  },
  avis: {
    backgroundColor: C.peche,
    borderWidth: 0.85,
    borderColor: C.brique,
    borderRadius: E.rayonCarte,
    paddingVertical: E.carteV,
    paddingHorizontal: E.carteH,
    marginBottom: E.ecartBlocs,
  },
  avisTitre: {
    fontSize: T.libelle.taille,
    fontWeight: G.extra,
    color: C.briqueProfonde,
    marginBottom: 2,
  },
  avisTexte: { fontSize: T.libelle.taille, color: C.texte },

  pied: {
    position: "absolute",
    bottom: P.bas,
    left: E.margeCote,
    right: E.margeCote,
    borderTopWidth: P.filet,
    borderTopColor: C.sableProfond,
    paddingTop: P.espaceHaut,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  piedIdentite: { flex: 1, paddingRight: 12 },
  piedOrg: {
    fontSize: T.pied.taille,
    lineHeight: T.pied.interligne,
    fontWeight: G.grasse,
    color: C.texte,
  },
  piedLigne: {
    fontSize: T.pied.taille,
    lineHeight: T.pied.interligne,
    color: C.doux,
    marginTop: P.espaceEntreLignes,
  },
  // ⚠️ `lineHeight: 0` est VOULU. Un `<Text render>` dont l'interligne est non nul (posé ici OU hérité de
  // la page) fait disparaître la pagination ET son conteneur fixe dans @react-pdf 4.x (mesuré : le même
  // texte statique s'imprime). Le texte reste tracé ; `composants.spec.tsx` lit le PDF rendu pour le garder.
  piedPage: {
    width: 190,
    textAlign: "right",
    fontSize: T.pied.taille,
    lineHeight: 0,
    fontWeight: G.grasse,
    color: C.texte,
  },
  piedOrgSombre: {
    fontSize: T.pied.taille,
    lineHeight: T.pied.interligne,
    fontWeight: G.grasse,
    color: C.mochaTexte,
  },
  piedLigneSombre: {
    fontSize: T.pied.taille,
    lineHeight: T.pied.interligne,
    color: C.sableProfond,
    marginTop: P.espaceEntreLignes,
  },
  piedPageSombre: {
    width: 190,
    textAlign: "right",
    fontSize: T.pied.taille,
    lineHeight: 0,
    fontWeight: G.grasse,
    color: C.mochaTexte,
  },

  surTitre: {
    fontSize: T.surTitre.taille,
    fontWeight: G.grasse,
    letterSpacing: T.surTitre.interlettrage,
    textTransform: "uppercase",
    color: C.briqueProfonde,
    marginBottom: 3,
  },
  titre1: {
    fontSize: T.titre1.taille,
    fontWeight: G.extra,
    lineHeight: T.titre1.interligne,
    letterSpacing: T.titre1.interlettrage,
    color: C.texte,
    marginBottom: 6,
  },
  titre2: {
    fontSize: T.titre2.taille,
    fontWeight: G.extra,
    letterSpacing: T.titre2.interlettrage,
    color: C.texte,
    marginTop: 6,
    marginBottom: 6,
  },
  titre3: { fontSize: T.titre3.taille, fontWeight: G.extra, color: C.texte, marginBottom: 4 },
  accent: {
    fontFamily: T.policeAccent,
    fontStyle: "italic",
    fontWeight: G.normale,
    color: C.brique,
  },
  chapo: {
    fontSize: T.corps.taille,
    fontWeight: G.moyenne,
    lineHeight: T.corps.interligne,
    color: C.texte,
    marginBottom: 10,
  },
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
  titreCarte: { fontSize: T.titre3.taille, fontWeight: G.extra, color: C.texte, marginBottom: 4 },
  tuile: {
    flex: 1,
    backgroundColor: C.sable,
    borderRadius: E.rayonCarte,
    paddingVertical: E.carteV,
    paddingHorizontal: E.carteH,
  },
  tuileLibelle: {
    fontSize: T.libelle.taille,
    fontWeight: G.grasse,
    color: C.doux,
    marginBottom: 2,
  },
  tuileValeur: { fontSize: T.titre3.taille, fontWeight: G.extra, color: C.texte },
  sombre: {
    backgroundColor: C.mocha,
    borderRadius: E.rayonCarte,
    paddingVertical: E.carteV,
    paddingHorizontal: E.carteH,
    marginBottom: E.ecartBlocs,
  },
  sombreTitre: {
    fontSize: T.titre3.taille,
    fontWeight: G.extra,
    color: C.sableProfond,
    marginBottom: 4,
  },
  sombreTexte: { fontSize: T.corps.taille, lineHeight: T.corps.interligne, color: C.mochaTexte },
  sombreLegende: { fontSize: T.legende.taille, color: C.sableProfond, marginTop: 4 },

  encadre: {
    flexDirection: "row",
    borderTopRightRadius: E.rayonCarte,
    borderBottomRightRadius: E.rayonCarte,
    marginBottom: E.ecartBlocs,
  },
  encadreSable: { backgroundColor: C.sable },
  encadrePeche: { backgroundColor: C.peche },
  encadreLisere: { width: LISERE_ENCADRE_PT, backgroundColor: C.brique },
  encadreCorps: {
    flex: 1,
    paddingVertical: E.carteV,
    paddingHorizontal: E.carteH,
  },
  encadreTitre: { fontSize: T.titre3.taille, fontWeight: G.extra, color: C.texte, marginBottom: 4 },
  encadreTexte: { fontSize: T.corps.taille, lineHeight: T.corps.interligne, color: C.texte },

  puceLigne: { flexDirection: "row", alignItems: "flex-start", marginBottom: 3 },
  puce: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.brique,
    marginTop: 5,
    marginRight: 8,
  },
  puceTexte: { flex: 1, fontSize: T.corps.taille, lineHeight: T.corps.interligne, color: C.texte },
  pastille: {
    alignSelf: "flex-start",
    backgroundColor: C.peche,
    borderRadius: E.rayonPastille,
    paddingVertical: 2,
    paddingHorizontal: 9,
  },
  pastilleTexte: { fontSize: T.legende.taille, fontWeight: G.grasse, color: C.briqueProfonde },
  champ: {
    flexDirection: "row",
    paddingVertical: 3,
    marginBottom: 2,
    borderBottomWidth: 0.6,
    borderBottomColor: C.sableProfond,
  },
  champLibelle: {
    width: 130,
    paddingRight: 8,
    fontSize: T.libelle.taille,
    fontWeight: G.grasse,
    color: C.doux,
  },
  champValeur: { flex: 1, fontSize: T.courant.taille, fontWeight: G.moyenne, color: C.texte },
  champManque: { flex: 1, fontSize: T.courant.taille, fontWeight: G.grasse, color: C.brique },

  tableau: { marginBottom: 12 },
  tableauEntete: {
    flexDirection: "row",
    paddingVertical: 4,
    paddingHorizontal: 4,
    borderBottomWidth: 1.1,
    borderBottomColor: C.texte,
    marginBottom: 2,
  },
  tableauEnteteCellule: { fontSize: T.libelle.taille, fontWeight: G.grasse, color: C.doux },
  tableauLigne: {
    flexDirection: "row",
    paddingVertical: 5,
    paddingHorizontal: 4,
    borderBottomWidth: 0.6,
    borderBottomColor: C.sableProfond,
  },
  tableauCellule: { fontSize: T.courant.taille, color: C.texte },
  separateurColonne: { width: 8 },

  totaux: { marginLeft: "auto", width: mm(78), marginTop: 8, marginBottom: 10 },
  totauxLigne: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  totauxLibelle: { fontSize: T.courant.taille, color: C.texte },
  totauxMontant: { fontSize: T.courant.taille, fontWeight: G.grasse, color: C.texte },
  totauxFinale: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: C.peche,
    borderWidth: 1.1,
    borderColor: C.brique,
    borderRadius: E.rayonTotal,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginTop: 4,
  },
  totauxFinaleLibelle: { fontSize: T.montantTotal.taille, fontWeight: G.extra, color: C.texte },
  totauxFinaleMontant: { fontSize: T.montantTotal.taille, fontWeight: G.extra, color: C.texte },

  signature: {
    backgroundColor: C.papier,
    borderWidth: 0.85,
    borderStyle: "dashed",
    borderColor: C.bordureForte,
    borderRadius: E.rayonCarte,
    paddingVertical: E.carteV,
    paddingHorizontal: E.carteH,
    marginTop: 16,
  },
  couvertureTitre: {
    fontSize: T.titreCouverture.taille,
    fontWeight: G.extra,
    lineHeight: T.titreCouverture.interligne,
    letterSpacing: T.titreCouverture.interlettrage,
    color: C.mochaTexte,
    marginTop: 40,
    marginBottom: 8,
  },
  couvertureSurTitre: {
    fontSize: T.surTitre.taille,
    fontWeight: G.grasse,
    letterSpacing: T.surTitre.interlettrage,
    textTransform: "uppercase",
    color: C.safran,
    marginTop: 40,
  },
  couvertureOrganisme: {
    fontSize: T.corps.taille,
    lineHeight: T.corps.interligne,
    fontWeight: G.moyenne,
    color: C.mochaTexte,
    marginTop: 6,
  },
  couvertureSousTitre: {
    fontSize: T.corps.taille,
    lineHeight: T.corps.interligne,
    fontWeight: G.moyenne,
    color: C.mochaTexte,
    marginBottom: 10,
  },
  couvertureNumero: { fontSize: T.libelle.taille, color: C.sableProfond, marginBottom: 14 },
  couvertureTrait: { width: 160, height: 11.2, marginTop: 10, marginBottom: 8 },
  // Le décor n'occupe que la place LAISSÉE LIBRE (base nulle) : jamais sous un texte, jamais de page en plus.
  couvertureDecorZone: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minHeight: 0,
    position: "relative",
    marginRight: -E.margeCote,
  },
  // Largeur = celle du dessin : il ne grossit jamais, il rapetisse si la place manque.
  couvertureDecor: { position: "absolute", top: 0, bottom: 0, right: 0, width: LARGEUR_DECOR },
});

// ============================================================
// Utilitaires locaux
// ============================================================

function joinDefined(parts: Array<string | null | undefined>, sep: string): string {
  return parts.filter((p): p is string => Boolean(p && p.trim())).join(sep);
}

/** `true` si le nœud est purement textuel : à envelopper dans un `<Text>` (sinon le texte est perdu). */
function estTextuel(node: React.ReactNode): boolean {
  if (typeof node === "string" || typeof node === "number") return true;
  if (Array.isArray(node)) return node.every((n) => estTextuel(n));
  return false;
}

function enTexte(node: React.ReactNode, style: (typeof s)[keyof typeof s]): React.ReactNode {
  return estTextuel(node) ? <Text style={style}>{node}</Text> : node;
}

// ============================================================
// En-tête, pied, page
// ============================================================

function Logo({ variante }: { variante: VarianteLogo }): React.ReactElement {
  const logo = lireLogo(variante);
  if (!logo) {
    return (
      <Text style={[s.marqueTexte, variante === "sombre" ? { color: C.mochaTexte } : {}]}>
        {MARQUE_SANS_LOGO}
      </Text>
    );
  }
  return (
    // eslint-disable-next-line jsx-a11y/alt-text -- <Image> de @react-pdf/renderer, pas un <img> DOM : pas d'attribut alt.
    <Image
      src={logo.src}
      style={{ height: E.hauteurLogo, width: E.hauteurLogo * logo.proportion }}
    />
  );
}

/** Lignes d'identité du pied : reprises à l'identique de la v1 (aucune mention n'est perdue). */
function lignesPied(identite: OrganismeIdentite): {
  organisme: string;
  identifiants: string;
  contact: string;
} {
  return {
    organisme: joinDefined(
      [identite.raisonSociale || "Axion-IA SAS", identite.adresseSiege],
      " — ",
    ),
    identifiants: joinDefined(
      [
        identite.siret ? `SIRET ${identite.siret}` : "",
        identite.nda
          ? `NDA ${identite.nda}`
          : "Déclaration d'activité non encore enregistrée (art. L.6351-1 C. trav.)",
        identite.qualiopi ? `Qualiopi ${identite.qualiopi}` : "",
      ],
      "  ·  ",
    ),
    contact: joinDefined([identite.email, identite.telephone, identite.site], "  ·  "),
  };
}

/** Texte de pagination du pied : « Axion-IA.com · raison sociale · Page X / Y ». */
export function textePagination(raisonSociale: string, page: number, total: number): string {
  return `${MARQUE_SANS_LOGO}  ·  ${raisonSociale || "Axion-IA SAS"}  ·  Page ${page} / ${total}`;
}

function Pied({
  identite,
  sombre = false,
}: {
  identite: OrganismeIdentite;
  sombre?: boolean;
}): React.ReactElement {
  const { organisme, identifiants, contact } = lignesPied(identite);
  return (
    <View style={s.pied} fixed>
      <View style={s.piedIdentite}>
        <Text style={sombre ? s.piedOrgSombre : s.piedOrg}>{organisme}</Text>
        {identifiants ? (
          <Text style={sombre ? s.piedLigneSombre : s.piedLigne}>{identifiants}</Text>
        ) : null}
        {contact ? <Text style={sombre ? s.piedLigneSombre : s.piedLigne}>{contact}</Text> : null}
      </View>
      <Text
        style={sombre ? s.piedPageSombre : s.piedPage}
        render={({ pageNumber, totalPages }) =>
          textePagination(identite.raisonSociale, pageNumber, totalPages)
        }
        fixed
      />
    </View>
  );
}

function Bandeaux({
  estCopie,
  estSpecimen,
  estEssai,
}: {
  estCopie: boolean;
  estSpecimen: boolean;
  estEssai: boolean;
}): React.ReactElement {
  return (
    <>
      {estEssai && (
        <Text style={s.filigraneMarque} fixed>
          ESSAI
        </Text>
      )}
      {estCopie && <Text style={s.filigrane}>COPIE</Text>}
      {estSpecimen && <Text style={s.filigraneMarque}>SPÉCIMEN</Text>}
    </>
  );
}

/** « de l'organisme » par défaut ; avec un nom, « de … » ou « d'… ». */
function de(nom: string | undefined): string {
  if (nom === undefined) return "de l'organisme";
  return /^[aeiouyhàâéèêîïôûù]/i.test(nom) ? `d'${nom}` : `de ${nom}`;
}

function Avis({
  estSpecimen,
  specimenMotif,
  estEssai,
  nomOrganisme,
}: {
  estSpecimen: boolean;
  specimenMotif?: string | undefined;
  estEssai: boolean;
  nomOrganisme?: string | undefined;
}): React.ReactElement {
  return (
    <>
      {estSpecimen && (
        <View style={s.avis}>
          <Text style={s.avisTitre}>SPÉCIMEN — sans valeur juridique</Text>
          <Text style={s.avisTexte}>
            {specimenMotif ??
              `Identité ${de(nomOrganisme)} incomplète : ce document ne peut pas être remis à un client ou un auditeur.`}
          </Text>
        </View>
      )}
      {estEssai && (
        <View style={s.avis}>
          <Text style={s.avisTitre}>ESSAI — pièce sans valeur</Text>
          <Text style={s.avisTexte}>
            Pièce d&apos;une session d&apos;essai interne : numéro hors suite légale, jamais remise
            à un client ou un auditeur comme pièce réelle.
          </Text>
        </View>
      )}
    </>
  );
}

export interface PageCharteProps {
  docTitle: string;
  docNumber: string;
  identite: OrganismeIdentite;
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;
  eyebrow?: string;
  /** Nom écrit à la place de « l'organisme » dans le bandeau d'identité incomplète. */
  nomOrganisme?: string;
  children: React.ReactNode;
}

/**
 * Page A4 courante de la charte v2. Mêmes propriétés que `PageCharte` (v1). `docNumber` est le
 * numéro SEUL, sans « N° » : l'en-tête l'ajoute.
 */
export function PageCharte({
  docTitle,
  docNumber,
  identite,
  estCopie = false,
  estSpecimen = false,
  specimenMotif,
  eyebrow = "Organisme de formation",
  nomOrganisme,
  children,
}: PageCharteProps): React.ReactElement {
  // Une pièce d'essai se reconnaît à son numéro (même détection que la v1 et `QualiopiPage`).
  const estEssai = docNumber.includes(SEGMENT_ESSAI);
  return (
    <Page size="A4" style={s.page}>
      <Bandeaux estCopie={estCopie} estSpecimen={estSpecimen} estEssai={estEssai} />
      <View style={s.entete} fixed>
        <View style={s.enteteGauche}>
          <Logo variante="clair" />
          <Text style={s.organisme}>{identite.raisonSociale || "Axion-IA SAS"}</Text>
        </View>
        <View style={s.enteteDroite}>
          {eyebrow ? <Text style={s.enteteSurTitre}>{eyebrow}</Text> : null}
          <Text style={s.enteteDoc}>
            {docNumber === "" ? docTitle : `${docTitle} N° ${docNumber}`}
          </Text>
        </View>
      </View>
      <Avis
        estSpecimen={estSpecimen}
        specimenMotif={specimenMotif}
        estEssai={estEssai}
        nomOrganisme={nomOrganisme}
      />
      {children}
      {Pied({ identite })}
    </Page>
  );
}

export interface PageCouvertureProps {
  docTitle: string;
  docNumber: string;
  identite: OrganismeIdentite;
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;
  eyebrow?: string;
  /** Phrase sous le titre, en clair sur mocha. Une phrase de plus qu'en v1 : ne la passer que si la pièce l'a déjà. */
  sousTitre?: string;
  /** Sous le sous-titre : blocs de la couverture (utiliser `BlocSombre`, pas `Chapo`, fond mocha). */
  children?: React.ReactNode;
}

/** Arche de la page Équipe : dôme en haut, petits arrondis en bas. */
function arche(x: number, y: number, largeur: number, hauteur: number): string {
  const r = largeur / 2;
  const c = 14;
  const bas = y + hauteur;
  return [
    `M ${x} ${y + r}`,
    `A ${r} ${r} 0 0 1 ${x + largeur} ${y + r}`,
    `L ${x + largeur} ${bas - c}`,
    `Q ${x + largeur} ${bas} ${x + largeur - c} ${bas}`,
    `L ${x + c} ${bas}`,
    `Q ${x} ${bas} ${x} ${bas - c}`,
    "Z",
  ].join(" ");
}

/** Arches et disque, coupés par le bord droit de la page. Aucun texte. */
function DecorCouverture(): React.ReactElement {
  return (
    <View style={s.couvertureDecorZone}>
      <View style={s.couvertureDecor}>
        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${LARGEUR_DECOR} ${HAUTEUR_DECOR}`}
          preserveAspectRatio="xMaxYMax meet"
        >
          <Circle cx={170} cy={72} r={54} fill={C.braise} />
          <Path d={arche(172, 40, 180, 236)} fill={C.pecheVive} stroke={C.mocha} strokeWidth={6} />
          <Path d={arche(86, 118, 112, 158)} fill={C.safran} stroke={C.mocha} strokeWidth={6} />
        </Svg>
      </View>
    </View>
  );
}

/** Le trait ondulé « à la main » du site (charte, détail D1), en braise. */
function TraitMain(): React.ReactElement {
  return (
    <Svg style={s.couvertureTrait} viewBox="0 0 200 14" preserveAspectRatio="none">
      <Path
        d="M3 9C25 2 40 13 62 7S100 3 120 8s48 5 77-3"
        fill="none"
        stroke={C.braise}
        strokeWidth={5}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Page de couverture : fond mocha, rectangle sombre officiel, titre en 800. Mêmes textes que la page courante. */
export function PageCouverture({
  docTitle,
  docNumber,
  identite,
  estCopie = false,
  estSpecimen = false,
  specimenMotif,
  eyebrow = "Organisme de formation",
  sousTitre,
  children,
}: PageCouvertureProps): React.ReactElement {
  const estEssai = docNumber.includes(SEGMENT_ESSAI);
  return (
    <Page size="A4" style={s.pageCouverture}>
      <Bandeaux estCopie={estCopie} estSpecimen={estSpecimen} estEssai={estEssai} />
      <Logo variante="sombre" />
      <Text style={s.couvertureOrganisme}>{identite.raisonSociale || "Axion-IA SAS"}</Text>
      {eyebrow ? <Text style={s.couvertureSurTitre}>{eyebrow}</Text> : null}
      <Text style={s.couvertureTitre}>{docTitle}</Text>
      {docNumber === "" ? null : (
        <Text style={s.couvertureNumero}>{`${docTitle} N° ${docNumber}`}</Text>
      )}
      <TraitMain />
      {sousTitre ? <Text style={s.couvertureSousTitre}>{sousTitre}</Text> : null}
      <Avis estSpecimen={estSpecimen} specimenMotif={specimenMotif} estEssai={estEssai} />
      {children}
      <DecorCouverture />
      {Pied({ identite, sombre: true })}
    </Page>
  );
}

// ============================================================
// Textes
// ============================================================

export function SurTitre({ children }: { children: React.ReactNode }): React.ReactElement {
  return <Text style={s.surTitre}>{children}</Text>;
}

/** Le mot mis en avant d'un titre : Fraunces italique, brique. Un seul par titre (charte). */
export function Accent({ children }: { children: React.ReactNode }): React.ReactElement {
  return <Text style={s.accent}>{children}</Text>;
}

export function Titre({
  niveau = 1,
  children,
}: {
  niveau?: 1 | 2 | 3;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <Text style={niveau === 1 ? s.titre1 : niveau === 2 ? s.titre2 : s.titre3}>{children}</Text>
  );
}

export function Chapo({ children }: { children: React.ReactNode }): React.ReactElement {
  return <Text style={s.chapo}>{children}</Text>;
}

// ============================================================
// Blocs
// ============================================================

export function Carte({
  titre,
  insecable = false,
  children,
}: {
  titre?: string;
  /** `true` : la carte ne se coupe pas entre deux pages. */
  insecable?: boolean;
  children?: React.ReactNode;
}): React.ReactElement {
  return (
    <View style={s.carte} wrap={!insecable}>
      {titre ? <Text style={s.titreCarte}>{titre}</Text> : null}
      {enTexte(children, s.texte)}
    </View>
  );
}

/** Petite tuile libellé / valeur sur sable ; `flex: 1` : à placer dans une rangée, séparées par un `<View>` vide. */
export function Tuile({
  libelle,
  valeur,
}: {
  libelle: string;
  valeur: string;
}): React.ReactElement {
  return (
    <View style={s.tuile} wrap={false}>
      <Text style={s.tuileLibelle}>{libelle}</Text>
      <Text style={s.tuileValeur}>{valeur}</Text>
    </View>
  );
}

export function BlocSombre({
  titre,
  legende,
  children,
}: {
  titre?: string;
  legende?: string;
  children?: React.ReactNode;
}): React.ReactElement {
  return (
    <View style={s.sombre} wrap={false}>
      {titre ? <Text style={s.sombreTitre}>{titre}</Text> : null}
      {enTexte(children, s.sombreTexte)}
      {legende ? <Text style={s.sombreLegende}>{legende}</Text> : null}
    </View>
  );
}

export type VarianteEncadre = "sable" | "peche";

/** Encadré sable (défaut) ou pêche, à liseré brique de 4 px à gauche, jamais coupé entre deux pages. */
export function Encadre({
  titre,
  variante = "sable",
  children,
}: {
  titre?: string | undefined;
  variante?: VarianteEncadre;
  children?: React.ReactNode;
}): React.ReactElement {
  return (
    <View style={[s.encadre, variante === "peche" ? s.encadrePeche : s.encadreSable]} wrap={false}>
      <View style={s.encadreLisere} />
      <View style={s.encadreCorps}>
        {titre ? <Text style={s.encadreTitre}>{titre}</Text> : null}
        {enTexte(children, s.encadreTexte)}
      </View>
    </View>
  );
}

/** Même nom que la v1 (`EncadreDoux`) : le « doux » de la v1 était bleu, celui-ci est sable. */
export function EncadreDoux({
  titre,
  children,
}: {
  titre?: string;
  children?: React.ReactNode;
}): React.ReactElement {
  return <Encadre titre={titre}>{children}</Encadre>;
}

/** Liste à puces : puce = rond brique de 4 pt. Chaque ligne reste d'un bloc. */
export function ListePuces({ items }: { items: string[] }): React.ReactElement {
  return (
    <View>
      {items.map((item, i) => (
        <View key={i} style={s.puceLigne} wrap={false}>
          <View style={s.puce} />
          <Text style={s.puceTexte}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

export function Pastille({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <View style={s.pastille}>
      <Text style={s.pastilleTexte}>{children}</Text>
    </View>
  );
}

/** Ligne libellé / valeur. Obligatoire et vide : « Non renseigné » (comme la v1), jamais masqué. */
export function LigneChamp({
  label,
  value,
  required = false,
}: {
  label: string;
  value: string;
  required?: boolean;
}): React.ReactElement {
  const manque = !value || !value.trim() || value.trim() === "—";
  return (
    <View style={s.champ}>
      <Text style={s.champLibelle}>{label}</Text>
      {manque && required ? (
        <Text style={s.champManque}>Non renseigné</Text>
      ) : (
        <Text style={s.champValeur}>{value}</Text>
      )}
    </View>
  );
}

// ============================================================
// Tableau
// ============================================================

export interface TableauProps {
  columns: DataColumn[];
  rows: Array<Record<string, React.ReactNode>>;
  /** Lignes vides à ajouter (émargement papier). Défaut 0. */
  emptyRows?: number;
  /** Hauteur minimale des lignes. */
  minRowHeight?: number;
  /**
   * Bloc qui ne doit pas quitter le tableau (les totaux) : il est rendu insécable avec les deux
   * dernières lignes. Absent : rendu inchangé.
   */
  suite?: React.ReactNode;
}

function alignement(c: DataColumn): "left" | "right" | "center" {
  return c.align ?? "left";
}

/** Même interface que `DataTable` et que le `Tableau` v1. En-tête à filet foncé, lignes à filet sable. */
export function Tableau({
  columns,
  rows,
  emptyRows = 0,
  minRowHeight,
  suite,
}: TableauProps): React.ReactElement {
  const ligne = minRowHeight ? [s.tableauLigne, { minHeight: minRowHeight }] : s.tableauLigne;

  const cellules = (donnees: (c: DataColumn) => React.ReactNode) =>
    columns.map((c, i) => (
      <React.Fragment key={c.key}>
        {i > 0 ? <View style={s.separateurColonne} /> : null}
        <View style={{ flex: c.flex ?? 1 }}>{donnees(c)}</View>
      </React.Fragment>
    ));

  const corps = rows.map((row, idx) => (
    <View key={idx} style={ligne} wrap={false}>
      {cellules((c) => {
        const v = row[c.key];
        return typeof v === "string" || typeof v === "number" ? (
          <Text style={[s.tableauCellule, { textAlign: alignement(c) }]}>{v}</Text>
        ) : (
          (v ?? <Text style={s.tableauCellule}> </Text>)
        );
      })}
    </View>
  ));
  const coupure = suite === undefined ? corps.length : Math.max(0, corps.length - 2);

  return (
    <View style={suite === undefined ? s.tableau : {}}>
      <View style={s.tableauEntete} wrap={false}>
        {cellules((c) => (
          <Text style={[s.tableauEnteteCellule, { textAlign: alignement(c) }]}>{c.header}</Text>
        ))}
      </View>
      {corps.slice(0, coupure)}
      {suite === undefined ? null : (
        <View wrap={false}>
          <View style={s.tableau}>{corps.slice(coupure)}</View>
          {suite}
        </View>
      )}
      {Array.from({ length: emptyRows }).map((_, idx) => (
        <View key={`vide-${idx}`} style={ligne} wrap={false}>
          {cellules(() => (
            <Text style={s.tableauCellule}> </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

// ============================================================
// Totaux et signature
// ============================================================

export interface LigneTotal {
  libelle: string;
  /** Montant DÉJÀ formaté par l'appelant. Ce composant n'effectue aucun calcul. */
  montant: string;
}

/** Carte de totaux : lignes reçues telles quelles ; la DERNIÈRE est posée sur un bandeau pêche, en 800. */
export function CarteTotaux({ lignes }: { lignes: LigneTotal[] }): React.ReactElement {
  const courantes = lignes.slice(0, -1);
  const derniere = lignes.length > 0 ? lignes[lignes.length - 1] : undefined;
  return (
    <View style={s.totaux} wrap={false}>
      {courantes.map((l, i) => (
        <View key={i} style={s.totauxLigne}>
          <Text style={s.totauxLibelle}>{l.libelle}</Text>
          <Text style={s.totauxMontant}>{l.montant}</Text>
        </View>
      ))}
      {derniere ? (
        <View style={s.totauxFinale}>
          <Text style={s.totauxFinaleLibelle}>{derniere.libelle}</Text>
          <Text style={s.totauxFinaleMontant}>{derniere.montant}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Cadre de signature : carte blanche en tirets, jamais coupée entre deux pages. */
export function BlocSignature({
  titre,
  children,
}: {
  titre: string;
  children?: React.ReactNode;
}): React.ReactElement {
  return (
    <View style={s.signature} wrap={false}>
      <Text style={s.titreCarte}>{titre}</Text>
      {children}
    </View>
  );
}
