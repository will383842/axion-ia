/**
 * Charte v3 — composants des documents de session (REFONTE-511) : règlement intérieur,
 * positionnement, organisation de l'action, feuille de présence, évaluation réalisée.
 *
 * Fichier neuf : il s'appuie sur `formation.tsx` sans le modifier (ses pièces sont en service).
 * Fonctions PURES. NE PAS "use client".
 */

import React from "react";
import { Document, View } from "@react-pdf/renderer";

import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { collectPdfText } from "../../collect-pdf-text";

import * as V3 from "./formation";
import { CHARTE3_COULEURS as C } from "./couleurs";
import { mm } from "./typo";

/** Espace insécable avant « : ; ? ! » et dans les guillemets. Les polices n'ont que U+00A0. */
export function nb(texte: string): string {
  return texte
    .replace(/[\u00a0\u202f\u2009]/g, " ")
    .replace(/ ([:;?!»])/g, "\u00a0$1")
    .replace(/« /g, "«\u00a0");
}

type Style = React.ComponentProps<typeof V3.T>["style"];

/** `V3.T` (jamais de césure) avec les espaces insécables. */
export function Txt({
  style,
  children,
  coupure = V3.coupeLesLiens,
}: {
  style?: Style;
  children: string;
  coupure?: (mot: string) => string[];
}): React.ReactElement {
  return (
    <V3.T {...(style ? { style } : {})} coupure={coupure}>
      {nb(children)}
    </V3.T>
  );
}

/** Titre de section discret, suivi de son contenu. `presence` : place exigée dessous. */
export function Titre({
  pastille,
  texte,
  fond = C.brique,
  presence = 60,
}: {
  pastille?: string;
  texte: string;
  fond?: string;
  presence?: number;
}): React.ReactElement {
  return (
    <V3.TitreSection
      {...(pastille !== undefined ? { pastille } : {})}
      debut={nb(texte)}
      fond={fond}
      presence={presence}
      petit
    />
  );
}

/** Petite case vide à cocher au stylo, libellé à droite. */
export function Case({ libelle }: { libelle: string }): React.ReactElement {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", marginBottom: 4 }} wrap={false}>
      <View
        style={{
          width: 11,
          height: 11,
          marginTop: 2,
          marginRight: 8,
          borderWidth: 1,
          borderColor: C.texte,
          borderRadius: 2,
          backgroundColor: C.papier,
        }}
      />
      <Txt style={[V3.styles.texte, { flex: 1, marginBottom: 0 }]}>{libelle}</Txt>
    </View>
  );
}

/**
 * Libellé puis trait (ou traits) sur lequel on écrit ; `valeur` préremplit la première ligne.
 * Sans libellé : le trait seul, sous une case à cocher (« Autre : »).
 */
export function ALigner({
  libelle,
  valeur,
  lignes = 1,
}: {
  libelle?: string;
  valeur?: string;
  lignes?: number;
}): React.ReactElement {
  return (
    <View style={{ marginBottom: 7 }} wrap={!V3.court(`${libelle ?? ""} ${valeur ?? ""}`)}>
      {libelle ? <Txt style={V3.styles.libelle}>{libelle}</Txt> : null}
      {valeur ? <Txt style={V3.styles.valeur}>{valeur}</Txt> : null}
      {Array.from({ length: valeur ? 0 : lignes }, (_, i) => (
        <View key={i} style={{ height: 17, borderBottomWidth: 0.85, borderBottomColor: C.doux }} />
      ))}
      {valeur ? (
        <View style={{ height: 3, borderBottomWidth: 0.85, borderBottomColor: C.doux }} />
      ) : null}
    </View>
  );
}

export interface Colonne {
  readonly entete: string;
  readonly flex: number;
  readonly centre?: boolean;
}

const BORD = { borderColor: C.texte, borderStyle: "solid" } as const;

function Rangee({
  colonnes,
  cellules,
  entete = false,
  hauteur,
  quadrille,
}: {
  colonnes: readonly Colonne[];
  cellules: readonly string[];
  entete?: boolean;
  hauteur?: number;
  quadrille: boolean;
}): React.ReactElement {
  return (
    <View
      style={{
        flexDirection: "row",
        ...(entete
          ? { backgroundColor: C.briqueProfonde }
          : { backgroundColor: C.papier, borderBottomWidth: 0.85, ...BORD }),
        ...(quadrille ? { borderLeftWidth: 0.85, ...BORD } : {}),
        ...(quadrille && entete ? { borderColor: C.briqueProfonde } : {}),
        ...(hauteur !== undefined && !entete ? { minHeight: hauteur } : {}),
      }}
      wrap={!V3.court(cellules.join(" "))}
    >
      {colonnes.map((col, i) => (
        <View
          key={i}
          style={{
            flex: col.flex,
            paddingVertical: 4,
            paddingHorizontal: 5,
            ...(quadrille ? { borderRightWidth: 0.85, ...BORD } : {}),
            ...(quadrille && entete ? { borderRightColor: C.papier } : {}),
          }}
        >
          <Txt
            coupure={coupeCellule}
            style={{
              fontSize: entete ? 8.5 : 9.5,
              lineHeight: 1.35,
              fontWeight: entete || i === 0 ? 800 : 400,
              color: entete ? C.papier : C.texte,
              textAlign: col.centre ? "center" : "left",
            }}
          >
            {cellules[i] ?? ""}
          </Txt>
        </View>
      ))}
    </View>
  );
}

/** Hauteur estimée d'une ligne (points), large : 9,5 pt, colonnes de la page entière. */
function hauteurEstimee(
  colonnes: readonly Colonne[],
  ligne: readonly string[],
  mini: number,
): number {
  const total = colonnes.reduce((n, c) => n + c.flex, 0);
  const rangs = colonnes.map((c, i) => {
    const signes = Math.max(6, Math.floor(((505 * c.flex) / total - 10) / 5.4));
    return Math.ceil((ligne[i] ?? "").length / signes);
  });
  return Math.max(mini, Math.max(1, ...rangs) * 13 + 10);
}

/** Hauteur au-delà de laquelle un bloc insécable ne tient plus sur une page. */
const BLOC_MAX = 620;
/** Hauteur visée d'un paquet de lignes. */
const PAQUET_MAX = 320;

/**
 * Un nom composé trop large pour sa case se coupe APRÈS ses traits d'union, sans en ajouter ; une
 * adresse, après un séparateur. Un mot ordinaire n'est jamais coupé.
 */
function coupeCellule(mot: string): string[] {
  if (mot.length > 14 && /-/.test(mot) && !/[@/]/.test(mot)) {
    return mot.split(/(?<=-)/).flatMap((m, i) => (i === 0 ? [m] : ["", m]));
  }
  return V3.coupeLesLiens(mot);
}

/**
 * Tableau en paquets : chaque paquet (l'en-tête et ses lignes) reste entier, l'en-tête revient donc
 * sur chaque page. ⛔ Pas d'en-tête `fixed` : répété dans plusieurs tableaux, il fait planter le
 * moteur PDF (« unsupported number ») sur les longues feuilles.
 */
export function Tableau({
  colonnes,
  lignes,
  paquet = 6,
  hauteur,
  quadrille = false,
  avant,
  apres,
  hauteurApres = 0,
  hauteurAvant = 0,
}: {
  colonnes: readonly Colonne[];
  lignes: ReadonlyArray<readonly string[]>;
  paquet?: number;
  hauteur?: number;
  /** Cases fermées sur les quatre côtés (pièce à signer, lisible en noir et blanc). */
  quadrille?: boolean;
  /** Titre et champs qui partent avec le premier paquet. */
  avant?: React.ReactNode;
  /** Bloc qui reste avec le dernier paquet (visas, certification). */
  apres?: React.ReactNode;
  /** Hauteurs estimées de `avant` et `apres` : trop grand, `apres` suit au lieu d'être collé. */
  hauteurAvant?: number;
  hauteurApres?: number;
}): React.ReactElement {
  // Un paquet se ferme à `paquet` lignes, ou avant s'il devient trop haut (noms longs).
  const paquets: Array<Array<readonly string[]>> = [];
  let haut = 0;
  for (const ligne of lignes) {
    const h = hauteurEstimee(colonnes, ligne, hauteur ?? 0);
    const courant = paquets.at(-1);
    if (!courant || courant.length >= paquet || haut + h > PAQUET_MAX) {
      paquets.push([ligne]);
      haut = h;
    } else {
      courant.push(ligne);
      haut += h;
    }
  }
  // Un dernier paquet d'une seule ligne est refondu : pas d'en-tête pour une ligne.
  if (paquets.length > 1 && paquets.at(-1)!.length === 1) {
    const dernier = paquets.pop()!;
    paquets.push([...paquets.pop()!, ...dernier]);
  }
  const entetes = colonnes.map((c) => c.entete);
  const tous = paquets.length > 0 ? paquets : [[]];
  // ⛔ Pas de bloc autour des paquets : un paquet insécable enfermé dans un bloc coupable se
  // tasse sur le pied de page au lieu de passer à la page suivante.
  return (
    <>
      {tous.map((p, i) => {
        const longue = p.some((l) => !V3.court(l.join(" ")));
        const dernier = i === tous.length - 1;
        const lignesHautes = p.reduce(
          (n, l) => n + hauteurEstimee(colonnes, l, hauteur ?? 0),
          20 + (i === 0 ? hauteurAvant : 0),
        );
        const colle = dernier && lignesHautes + hauteurApres <= BLOC_MAX;
        const bloc = (
          <View
            key={i}
            wrap={longue || lignesHautes > BLOC_MAX}
            style={colle ? { marginBottom: mm(3) } : {}}
          >
            {i === 0 ? avant : null}
            <Rangee colonnes={colonnes} cellules={entetes} entete quadrille={quadrille} />
            {p.map((ligne, j) => (
              <Rangee
                key={j}
                colonnes={colonnes}
                cellules={ligne}
                quadrille={quadrille}
                {...(hauteur !== undefined ? { hauteur } : {})}
              />
            ))}
            {colle ? apres : null}
          </View>
        );
        if (!dernier || colle) return bloc;
        return (
          <React.Fragment key={i}>
            {bloc}
            <View wrap={false} style={{ marginBottom: mm(3) }}>
              {apres}
            </View>
          </React.Fragment>
        );
      })}
    </>
  );
}

/** Cadre à signer : titre, mention « Lu et approuvé », nom, date ; assez haut pour signer. */
export function CadreSignature({
  titre,
  nom,
  mention,
}: {
  titre: string;
  nom: string;
  mention: string;
}): React.ReactElement {
  return (
    <View
      style={{
        flex: 1,
        minHeight: 100,
        padding: 10,
        borderWidth: 1,
        borderColor: C.texte,
        borderRadius: 8,
        backgroundColor: C.papier,
      }}
    >
      <Txt style={[V3.styles.texte, V3.styles.gras, { fontSize: 9.5 }]}>{titre}</Txt>
      <Txt style={V3.styles.libelle}>Lu et approuvé</Txt>
      <Txt style={[V3.styles.texte, { fontSize: 9.5 }]}>{nom}</Txt>
      <View style={{ flexGrow: 1 }} />
      <Txt style={V3.styles.libelle}>{mention}</Txt>
    </View>
  );
}

/** Texte d'un nœud (interpolations recollées), espaces insécables comprises. */
export function Corps({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: Style;
}): React.ReactElement {
  const texte = (Array.isArray(children) ? children : [children])
    .map((c) => (typeof c === "string" || typeof c === "number" ? String(c) : ""))
    .join("");
  return <Txt {...(style ? { style } : {})}>{texte}</Txt>;
}

/** Petite mention de bas de rubrique. */
export function Note({ children }: { children: React.ReactNode }): React.ReactElement {
  return <Corps style={V3.styles.note}>{children}</Corps>;
}

/**
 * Liste à puces et sa phrase d'introduction, jamais séparées. Courte, elle reste entière ; longue,
 * l'introduction garde les deux premiers points et les deux derniers restent ensemble.
 */
export function Liste({
  items,
  intro,
}: {
  items: readonly string[];
  intro?: React.ReactNode;
}): React.ReactElement {
  const textes = items.map(nb);
  if (textes.join("\n").length <= 1000) {
    return (
      <View wrap={false} style={{ marginBottom: 3 }}>
        {intro}
        <V3.Puces items={textes} />
      </View>
    );
  }
  return (
    <>
      <View wrap={false}>
        {intro}
        <V3.Puces items={textes.slice(0, 2)} />
      </View>
      <V3.Puces items={textes.slice(2, -2)} />
      <View wrap={false} style={{ marginBottom: 3 }}>
        <V3.Puces items={textes.slice(Math.max(2, textes.length - 2))} />
      </View>
    </>
  );
}

/**
 * Rubrique : titre et contenu. Courte, elle reste entière. Longue, ses éléments sont posés
 * directement dans la page : le titre garde alors son début (react-pdf ignore la place exigée
 * sous un titre enfermé dans un bloc).
 */
export function Rubrique({
  pastille,
  titre,
  fond = C.brique,
  children,
}: {
  pastille?: string;
  titre: string;
  fond?: string;
  children: React.ReactNode;
}): React.ReactElement {
  const entiere = collectPdfText(children).length <= 900;
  const tete = (
    <Titre
      {...(pastille !== undefined ? { pastille } : {})}
      texte={titre}
      fond={fond}
      presence={entiere ? 0 : 70}
    />
  );
  return entiere ? (
    <View style={{ marginBottom: mm(3.5) }} wrap={false}>
      {tete}
      {children}
    </View>
  ) : (
    <>
      {tete}
      {children}
      <View style={{ height: mm(3.5) }} />
    </>
  );
}

export interface PageSessionProps {
  docTitle: string;
  titre: V3.TitreBandeau;
  numero: string;
  identite: OrganismeIdentite;
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;
  hauteurBandeau?: number;
  children: React.ReactNode;
}

/** Document d'une pièce de session : bandeau, en-tête réduit, pied d'identité, filigranes. */
export function PieceSession({ children, ...page }: PageSessionProps): React.ReactElement {
  return <Document>{V3.PageFormation({ hauteurBandeau: 140, ...page, children })}</Document>;
}
