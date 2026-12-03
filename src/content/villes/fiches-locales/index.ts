/** Fiches locales sourcées (lot 1 : dix villes ; lot 2 / S6-4 : sept villes de plus, puis dix autres ; lot 3 : six de plus ; lot 4 : neuf communes de plus ; lot 5 : neuf autres ; Grenoble, Rueil-Malmaison et Saint-Marcellin enregistrées le 2026-12-03 ; `en-attente.ts` est vide). Une ville sans fiche garde la page actuelle. */
import type { FicheLocale } from "./types";
import { FICHE_MARSEILLE } from "./marseille";
import { FICHE_LYON } from "./lyon";
import { FICHE_TOULOUSE } from "./toulouse";
import { FICHE_NICE } from "./nice";
import { FICHE_NANTES } from "./nantes";
import { FICHE_MONTPELLIER } from "./montpellier";
import { FICHE_STRASBOURG } from "./strasbourg";
import { FICHE_BORDEAUX } from "./bordeaux";
import { FICHE_LILLE } from "./lille";
import { FICHE_RENNES } from "./rennes";

import { FICHE_PARIS } from "./paris";
import { FICHE_SAINT_ETIENNE } from "./saint-etienne";
import { FICHE_VILLEURBANNE } from "./villeurbanne";
import { FICHE_DIJON } from "./dijon";
import { FICHE_TOULON } from "./toulon";
import { FICHE_REIMS } from "./reims";
import { FICHE_ANGERS } from "./angers";
import { FICHE_LE_HAVRE } from "./le-havre";
import { FICHE_AIX_EN_PROVENCE } from "./aix-en-provence";
import { FICHE_CLERMONT_FERRAND } from "./clermont-ferrand";
import { FICHE_BREST } from "./brest";
import { FICHE_TOURS } from "./tours";
import { FICHE_LIMOGES } from "./limoges";
import { FICHE_ROUEN } from "./rouen";
import { FICHE_CAEN } from "./caen";
import { FICHE_METZ } from "./metz";
import { FICHE_PERPIGNAN } from "./perpignan";
import { FICHE_MULHOUSE } from "./mulhouse";
import { FICHE_BESANCON } from "./besancon";
import { FICHE_NANCY } from "./nancy";
import { FICHE_BOULOGNE_BILLANCOURT } from "./boulogne-billancourt";
import { FICHE_MONTREUIL } from "./montreuil";
import { FICHE_ARGENTEUIL } from "./argenteuil";
import { FICHE_SAINT_DENIS } from "./saint-denis";
import { FICHE_ANNECY } from "./annecy";
import { FICHE_NIMES } from "./nimes";
import { FICHE_LE_MANS } from "./le-mans";
import { FICHE_AMIENS } from "./amiens";
import { FICHE_ORLEANS } from "./orleans";
import { FICHE_ASNIERES_SUR_SEINE } from "./asnieres-sur-seine";
import { FICHE_AUBERVILLIERS } from "./aubervilliers";
import { FICHE_AULNAY_SOUS_BOIS } from "./aulnay-sous-bois";
import { FICHE_AVIGNON } from "./avignon";
import { FICHE_COLOMBES } from "./colombes";
import { FICHE_COURBEVOIE } from "./courbevoie";
import { FICHE_DUNKERQUE } from "./dunkerque";
import { FICHE_ROMANS_SUR_ISERE } from "./romans-sur-isere";
import { FICHE_TOURCOING } from "./tourcoing";
import { FICHE_CANNES } from "./cannes";
import { FICHE_CRETEIL } from "./creteil";
import { FICHE_MONTELIMAR } from "./montelimar";
import { FICHE_NANTERRE } from "./nanterre";
import { FICHE_POITIERS } from "./poitiers";
import { FICHE_ROUBAIX } from "./roubaix";
import { FICHE_SAINT_CHAMOND } from "./saint-chamond";
import { FICHE_VERSAILLES } from "./versailles";
import { FICHE_VITRY_SUR_SEINE } from "./vitry-sur-seine";
import { FICHE_GRENOBLE } from "./grenoble";
import { FICHE_RUEIL_MALMAISON } from "./rueil-malmaison";
import { FICHE_SAINT_MARCELLIN } from "./saint-marcellin";

export const FICHES_LOCALES: Readonly<Record<string, FicheLocale>> = {
  marseille: FICHE_MARSEILLE,
  lyon: FICHE_LYON,
  toulouse: FICHE_TOULOUSE,
  nice: FICHE_NICE,
  nantes: FICHE_NANTES,
  montpellier: FICHE_MONTPELLIER,
  strasbourg: FICHE_STRASBOURG,
  bordeaux: FICHE_BORDEAUX,
  lille: FICHE_LILLE,
  rennes: FICHE_RENNES,
  paris: FICHE_PARIS,
  "saint-etienne": FICHE_SAINT_ETIENNE,
  villeurbanne: FICHE_VILLEURBANNE,
  dijon: FICHE_DIJON,
  toulon: FICHE_TOULON,
  reims: FICHE_REIMS,
  angers: FICHE_ANGERS,
  "le-havre": FICHE_LE_HAVRE,
  "aix-en-provence": FICHE_AIX_EN_PROVENCE,
  "clermont-ferrand": FICHE_CLERMONT_FERRAND,
  brest: FICHE_BREST,
  tours: FICHE_TOURS,
  limoges: FICHE_LIMOGES,
  rouen: FICHE_ROUEN,
  caen: FICHE_CAEN,
  metz: FICHE_METZ,
  perpignan: FICHE_PERPIGNAN,
  mulhouse: FICHE_MULHOUSE,
  besancon: FICHE_BESANCON,
  nancy: FICHE_NANCY,
  "boulogne-billancourt": FICHE_BOULOGNE_BILLANCOURT,
  montreuil: FICHE_MONTREUIL,
  argenteuil: FICHE_ARGENTEUIL,
  "saint-denis": FICHE_SAINT_DENIS,
  annecy: FICHE_ANNECY,
  nimes: FICHE_NIMES,
  "le-mans": FICHE_LE_MANS,
  amiens: FICHE_AMIENS,
  orleans: FICHE_ORLEANS,
  "asnieres-sur-seine": FICHE_ASNIERES_SUR_SEINE,
  aubervilliers: FICHE_AUBERVILLIERS,
  "aulnay-sous-bois": FICHE_AULNAY_SOUS_BOIS,
  avignon: FICHE_AVIGNON,
  colombes: FICHE_COLOMBES,
  courbevoie: FICHE_COURBEVOIE,
  dunkerque: FICHE_DUNKERQUE,
  "romans-sur-isere": FICHE_ROMANS_SUR_ISERE,
  tourcoing: FICHE_TOURCOING,
  cannes: FICHE_CANNES,
  creteil: FICHE_CRETEIL,
  montelimar: FICHE_MONTELIMAR,
  nanterre: FICHE_NANTERRE,
  poitiers: FICHE_POITIERS,
  roubaix: FICHE_ROUBAIX,
  "saint-chamond": FICHE_SAINT_CHAMOND,
  versailles: FICHE_VERSAILLES,
  "vitry-sur-seine": FICHE_VITRY_SUR_SEINE,
  grenoble: FICHE_GRENOBLE,
  "rueil-malmaison": FICHE_RUEIL_MALMAISON,
  "saint-marcellin": FICHE_SAINT_MARCELLIN,
};

export function ficheLocale(slug: string): FicheLocale | undefined {
  return FICHES_LOCALES[slug];
}

export type { FicheLocale } from "./types";
