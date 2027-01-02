import "server-only";

/**
 * Ce que l'écran dessine par-dessus l'aperçu : nom, téléphone et QR de la personne, aux cotes et avec la
 * police du PDF (`assemblage.ts` ; sans téléphone : le nom à sa place). La longueur de chaque ligne est imposée
 * au dessin, pour que l'aperçu ait exactement la largeur du PDF.
 */
import fontkit from "@pdf-lib/fontkit";

import { urlCarte } from "../../carte-code";
import { nomFlyer, telephoneFlyer } from "../flyers-2027/modele";
import type { RectQr } from "../flyers-2027/rendu/qr";
import { choisirPoliceNom, type GraisseNom } from "../police-nom/choisir";
import { flyersA5Affichables } from "./disponibilite";
import {
  flyerA5,
  type CleFlyerA5,
  type FlyerA5,
  type FormatFlyerA5,
  type ZonesFace,
  type ZoneTexte,
} from "./modele";
import { modulesQr } from "./qr";

const PT_EN_MM = 25.4 / 72;

export interface LigneApercu {
  readonly texte: string;
  readonly x: number;
  readonly base: number;
  /** Corps et longueur en mm (unités du dessin). */
  readonly corps: number;
  readonly longueur: number;
  readonly graisse: GraisseNom;
}

export interface FaceApercu {
  readonly lignes: readonly LigneApercu[];
  /** Comme les lignes : en mm depuis le coin de la page avec fond perdu (cotes de `modele.ts`). */
  readonly qr: readonly RectQr[];
}

export interface FlyerA5PourVue {
  readonly cle: CleFlyerA5;
  readonly format: FormatFlyerA5;
  readonly page: FlyerA5["page"];
  /** Recto puis verso ; `null` : rien n'y est écrit. */
  readonly faces: readonly (FaceApercu | null)[];
  /** `false` : ni téléphone ni nom ne s'écrivent, donc pas de PDF. */
  readonly pdf: boolean;
}

interface Ecriture {
  readonly texte: string;
  readonly graisse: GraisseNom;
  /** La largeur (pt) du texte à un corps donné, comptée comme le PDF la compte (avances des glyphes). */
  readonly largeur: (corpsPt: number) => number;
}

async function ecriture(saisi: string, graisse: GraisseNom): Promise<Ecriture> {
  const choix = await choisirPoliceNom(saisi, graisse);
  const police = fontkit.create(choix.police);
  const avances = police.layout(choix.nom).glyphs.reduce((t, g) => t + g.advanceWidth, 0);
  return { texte: choix.nom, graisse, largeur: (c) => (avances * c) / police.unitsPerEm };
}

function ligne(e: Ecriture, zone: ZoneTexte): LigneApercu[] {
  if (!e.texte) return [];
  const pleine = e.largeur(zone.corpsPt) * PT_EN_MM;
  const reduction = Math.min(1, zone.largeur / pleine);
  return [
    {
      texte: e.texte,
      x: zone.x,
      base: zone.base,
      corps: zone.corpsPt * reduction * PT_EN_MM,
      longueur: pleine * reduction,
      graisse: e.graisse,
    },
  ];
}

/** `grande` : la ligne de la zone du téléphone ; `petite` : celle du nom, absente sans téléphone. */
const face = (
  zones: ZonesFace,
  grande: Ecriture,
  petite: Ecriture | null,
  url: string,
): FaceApercu => ({
  lignes: [...(petite ? ligne(petite, zones.nom) : []), ...ligne(grande, zones.telephone)],
  qr: modulesQr(url, zones.qr.cote).map((r) => ({
    ...r,
    x: zones.qr.x + r.x,
    y: zones.qr.haut + r.y,
  })),
});

/** Les flyers à remplir montrables à cette personne ; vide : éteint, rien de déposé ou stockage en panne. */
export async function lireFlyersA5PourVue(
  dossier: { prenom: string; nom: string; telephone: string | null },
  code: string,
): Promise<FlyerA5PourVue[]> {
  const cles = await flyersA5Affichables();
  if (cles.length === 0) return [];
  const saisiNom = nomFlyer(dossier.prenom, dossier.nom);
  const telephone = telephoneFlyer(dossier.telephone);
  // Comme le PDF : le téléphone en grand et le nom dessous ; sans téléphone, le nom seul à sa place.
  const grande = await ecriture(telephone ?? saisiNom, 800);
  const petite = telephone ? await ecriture(saisiNom, 700) : null;
  const url = urlCarte(code);
  return cles.map((cle) => {
    const f = flyerA5(cle)!;
    return {
      cle,
      format: f.format,
      page: f.page,
      faces: f.faces.map((z) => (z ? face(z, grande, petite, url) : null)),
      pdf: grande.texte !== "",
    };
  });
}
