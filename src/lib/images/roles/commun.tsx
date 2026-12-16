/** Pièces communes des gabarits de rôle : types, colonne titre, visuel. Que du flex. */
import type { ReactElement, ReactNode } from "react";

import { rapportContraste } from "../contraste";
import {
  ENCRE,
  IVOIRE,
  LIBELLE_RUBRIQUE,
  NOM_MARQUE,
  TOUCHES,
  TOUCHE_PAR_RUBRIQUE,
  type NomTouche,
  type Rubrique,
} from "../charte";
import type { Geometrie } from "../formats";
import type { DonneesRole, Role, Visuel } from "../regles";
import {
  FONDS,
  Motif,
  Pastille,
  Photo,
  TitreAccent,
  flex,
  motifPour,
  tailleTitre,
  type FondCadre,
} from "../socle";

export interface Contexte {
  geo: Geometrie;
  /** Logo officiel (data URI). */
  logoSrc: string;
  /** Photos préparées, par chemin de la banque. */
  photos: Record<string, string>;
}

export interface Gabarit<R extends Role> {
  fond(d: DonneesRole<R>): FondCadre;
  /** Chemins de photos à préparer avant le rendu. */
  photos(d: DonneesRole<R>): string[];
  /** Arbre prêt pour Satori (contenu de `Cadre`). */
  arbre(d: DonneesRole<R>, ctx: Contexte): ReactElement;
  /** Texte alternatif : dit ce qu'on voit, écrit toujours « Axion-IA.com ». */
  alt(d: DonneesRole<R>): string;
}

export const toucheDe = (rubrique: Rubrique | undefined): NomTouche =>
  TOUCHE_PAR_RUBRIQUE[rubrique ?? "generale"];
/** Plaquette : toutes les cartes sont sur le panneau encre. */
export const estSombre = (_fond: FondCadre): boolean => true;

/** Texte lisible (≥ 4,5:1) sur un fond : encre ou ivoire, le meilleur des deux. */
export const texteSur = (fond: string): string =>
  rapportContraste(ENCRE, fond) >= rapportContraste(IVOIRE, fond) ? ENCRE : IVOIRE;

export const couleurAccent = (touche: NomTouche, fond: FondCadre): string =>
  estSombre(fond) ? TOUCHES[touche].surSombre : TOUCHES[touche].surIvoire;

export function libelleRubrique(rubrique: Rubrique | undefined): string | null {
  return LIBELLE_RUBRIQUE[rubrique ?? "generale"];
}

/** Photos à préparer d'un visuel. */
export const photosDeVisuel = (v: Visuel): string[] => (v?.type === "photo" ? [v.src] : []);

/** Visuel d'un rôle : la photo de la banque ou, à défaut, le motif (varié selon `graine`). */
export function visuelDe(
  v: Visuel,
  ctx: Contexte,
  o: {
    touche: NomTouche;
    sombre: boolean;
    graine: string;
    motifParDefaut?: Parameters<typeof Motif>[0]["motif"] | undefined;
  },
): ReactElement {
  const { l, h } = ctx.geo.visuel;
  if (v?.type === "photo" && ctx.photos[v.src]) {
    return <Photo src={ctx.photos[v.src]!} alt={v.alt} l={l} h={h} position="50% 30%" />;
  }
  const motif = v?.type === "motif" ? v.motif : (o.motifParDefaut ?? motifPour(o.graine));
  return <Motif motif={motif} l={l} h={h} touche={o.touche} sombre={o.sombre} />;
}

export interface ColonneProps {
  geo: Geometrie;
  fond: FondCadre;
  touche: NomTouche;
  titre: string;
  accent?: string | undefined;
  sousTitre?: string | undefined;
  kicker?: string | null | undefined;
  /** Ligne ajoutée sous le sous-titre (auteur, lieu…). */
  ligne?: string | undefined;
  /** Hauteur déjà prise par un bloc posé au-dessus de la colonne (px). */
  reserveHaut?: number | undefined;
}

/** Colonne standard (plaquette) : titre (un mot d'accent), pastille inclinée SOUS le titre, sous-titre. */
export function Colonne({
  geo,
  fond,
  touche,
  titre,
  accent,
  sousTitre,
  kicker,
  ligne,
  reserveHaut = 0,
}: ColonneProps): ReactElement {
  const { e, texte } = geo;
  const c = FONDS[fond];
  const tKicker = Math.round(27 * e);
  const tSous = Math.round(30 * e);
  const lignesSous = sousTitre ? Math.ceil((sousTitre.length * tSous * 0.56) / texte.l) : 0;
  const reserve =
    Math.round(60 * e) +
    (kicker ? Math.round(tKicker * 2.8) : 0) +
    (lignesSous ? Math.round(lignesSous * tSous * 1.3 + 20 * e) : 0) +
    (ligne ? Math.round(40 * e) : 0) +
    reserveHaut;
  const taille = tailleTitre(
    titre,
    texte.l,
    texte.h - reserve,
    Math.round(84 * e),
    Math.round(40 * e),
  );
  const t = TOUCHES[touche];
  return (
    <div style={flex({ flexDirection: "column", width: texte.l })}>
      <TitreAccent
        texte={titre}
        accent={accent}
        taille={taille}
        couleur={c.texte}
        couleurAccent={couleurAccent(touche, fond)}
        largeur={texte.l}
      />
      {kicker ? (
        <div style={flex({ marginTop: Math.round(26 * e) })}>
          <Pastille
            texte={kicker}
            fond={t.aplat}
            couleur={texteSur(t.aplat)}
            taille={tKicker}
            angle={-2.5}
          />
        </div>
      ) : null}
      {sousTitre ? (
        <div
          style={flex({
            marginTop: Math.round(20 * e),
            width: texte.l,
            fontWeight: 700,
            fontSize: tSous,
            lineHeight: 1.25,
            color: c.doux,
          })}
        >
          {sousTitre}
        </div>
      ) : null}
      {ligne ? (
        <div
          style={flex({
            marginTop: Math.round(14 * e),
            fontWeight: 700,
            fontSize: Math.round(26 * e),
            color: c.doux,
          })}
        >
          {ligne}
        </div>
      ) : null}
    </div>
  );
}

/** Alt standard : le titre, ce qu'on voit, et la marque. */
export function altStandard(
  titre: string,
  v: Visuel,
  nomMotifFr = "Illustration aux couleurs de la charte",
): string {
  const vu = v?.type === "photo" ? v.alt : nomMotifFr;
  return `${titre}. ${vu}, ${NOM_MARQUE}.`;
}

export type { ReactNode };
