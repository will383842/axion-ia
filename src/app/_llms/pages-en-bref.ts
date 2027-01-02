// Pages 2027 en ligne que `llms-full.txt` ne citait pas (audit SEO/GEO du
// 22/12/2026, point S4) : les pages « L'IA pour… », l'index des secteurs et cinq pages de
// référence (méthodologie, simulateur de gains, outils IA, transparence, charte éditoriale).
//
// 🔑 Chaque ligne porte le bloc « En bref » de sa page, IMPORTÉ de son contenu 2027 : rien n'est
// réécrit ici. Le titre du lien est lu lui aussi dans le contenu de la page (H1 ou fil d'Ariane).
//
// `llms.txt` est plafonné : il ne prend que l'index des secteurs.
//
// Deux filtres, sans toucher aux sources :
//  - la page n'est citée que si sa clé est à « nouvelle » dans l'interrupteur de la refonte
//    (le bloc « En bref » n'existe que dans la version 2027) ;
//  - une ligne qui porte un mot que ce canal ne sert pas (`propreLlms`) est omise : la page
//    reste servie par le site et par le plan du site.

import {
  EN_BREF as EN_BREF_AFFICHES,
  FIL as FIL_AFFICHES,
} from "@/app/[locale]/affiches-ia/_v2027/contenu-2027";
import {
  HERO as HERO_CATALOGUE,
  SOMMAIRE as SOMMAIRE_CATALOGUE,
} from "@/app/[locale]/catalogue/_v2027/contenu-2027";
import {
  CHEMIN as CHEMIN_CHARTE,
  EN_BREF as EN_BREF_CHARTE,
  FIL as FIL_CHARTE,
} from "@/app/[locale]/charte-editoriale/_v2027/contenu-2027";
import {
  CHEMIN as CHEMIN_METHODOLOGIE,
  EN_BREF as EN_BREF_METHODOLOGIE,
  FIL as FIL_METHODOLOGIE,
} from "@/app/[locale]/methodologie/_v2027/contenu-2027";
import { CHEMIN_POUR, PAGES_POUR } from "@/app/[locale]/pour/[public]/_v2027/contenu-2027";
import {
  CHEMIN as CHEMIN_ROI,
  EN_BREF as EN_BREF_ROI,
  FIL as FIL_ROI,
} from "@/app/[locale]/roi/_v2027/contenu-2027";
import { CHEMIN_SECTEURS, HUB as HUB_SECTEURS } from "@/app/[locale]/secteurs/_v2027/contenu-2027";
import {
  BREF_STACK_2027,
  PATH_STACK_2027,
  TITRE_STACK_2027,
} from "@/app/[locale]/stack-ia/_v2027/contenu-2027";
import {
  CHEMIN as CHEMIN_TRANSPARENCE,
  EN_BREF as EN_BREF_TRANSPARENCE,
  FIL as FIL_TRANSPARENCE,
} from "@/app/[locale]/transparence/_v2027/contenu-2027";
import { propreLlms } from "@/app/_llms/faits-communs";
import { CHEMIN_AFFICHES } from "@/content/affiches";
import { REFONTE } from "@/lib/refonte/pages";

interface PageEnBref {
  /** Clé de l'interrupteur de la refonte (`REFONTE.pages`). */
  readonly cle: string;
  /** Chemin FR sans préfixe de langue (« /roi »). */
  readonly chemin: string;
  readonly titre: string;
  /** Le bloc « En bref » de la page, tel que la page l'affiche. */
  readonly enBref: string;
}

/** Les espaces insécables de la typographie du site redeviennent des espaces simples (fichier texte). */
const texteSimple = (t: string): string => t.replace(/[\u00a0\u202f]/g, " ");

/** Dernier nom du fil d'Ariane : le nom de la page. */
const nomDuFil = (fil: ReadonlyArray<{ readonly nom: string }>): string =>
  fil[fil.length - 1]?.nom ?? "";

/** Les pages « L'IA pour… » puis l'index des secteurs. */
export const PAGES_PUBLICS_ET_SECTEURS: readonly PageEnBref[] = [
  ...PAGES_POUR.map((p) => ({
    cle: `pour-${p.slug}`,
    chemin: `${CHEMIN_POUR}/${p.slug}`,
    titre: `${p.h1.avant}${p.h1.accent}${p.h1.apres ?? ""}`,
    enBref: p.bref,
  })),
  {
    cle: "secteurs",
    chemin: CHEMIN_SECTEURS,
    titre: HUB_SECTEURS.h1Texte,
    enBref: HUB_SECTEURS.enBref,
  },
];

/** Le catalogue en ligne : servi tant que sa clé vaut « nouvelle » (même filtre que les autres lignes). */
export const PAGE_CATALOGUE_EN_BREF: PageEnBref = {
  cle: "catalogue",
  chemin: "/catalogue",
  titre: `${HERO_CATALOGUE.h1.avant}${HERO_CATALOGUE.h1.accent}`,
  enBref: SOMMAIRE_CATALOGUE.intro,
};

export const PAGE_AFFICHES_EN_BREF: PageEnBref = {
  cle: "affiches",
  chemin: CHEMIN_AFFICHES,
  titre: nomDuFil(FIL_AFFICHES),
  enBref: EN_BREF_AFFICHES,
};

/** Les pages de référence : catalogue, affiches, méthode, simulateur, outils, transparence, charte éditoriale. */
export const PAGES_REFERENCE_EN_BREF: readonly PageEnBref[] = [
  PAGE_CATALOGUE_EN_BREF,
  PAGE_AFFICHES_EN_BREF,
  {
    cle: "methodologie",
    chemin: CHEMIN_METHODOLOGIE,
    titre: nomDuFil(FIL_METHODOLOGIE),
    enBref: EN_BREF_METHODOLOGIE,
  },
  { cle: "simulateur", chemin: CHEMIN_ROI, titre: nomDuFil(FIL_ROI), enBref: EN_BREF_ROI },
  {
    cle: "stack-ia",
    chemin: PATH_STACK_2027,
    titre: TITRE_STACK_2027.replace(/\s*·\s*Axion-IA\.com$/, ""),
    enBref: BREF_STACK_2027,
  },
  {
    cle: "transparence",
    chemin: CHEMIN_TRANSPARENCE,
    titre: nomDuFil(FIL_TRANSPARENCE),
    enBref: EN_BREF_TRANSPARENCE,
  },
  {
    cle: "charte-editoriale",
    chemin: CHEMIN_CHARTE,
    titre: nomDuFil(FIL_CHARTE),
    enBref: EN_BREF_CHARTE,
  },
];

/** Vrai si la version 2027 de la page est celle que le site sert. */
function enLigne(cle: string): boolean {
  return (REFONTE.pages as Readonly<Record<string, string>>)[cle] === "nouvelle";
}

/** Les pages servies ici : en ligne, titrées, et dont le texte passe dans ce canal. */
export function pagesEnBrefServies(pages: readonly PageEnBref[]): PageEnBref[] {
  return pages.filter(
    (p) => enLigne(p.cle) && p.titre !== "" && propreLlms(`${p.titre} ${p.enBref}`),
  );
}

/** Une ligne par page, au format de la norme llms.txt : « - [titre](url): En bref ». */
export function lignesEnBrefLlms(pages: readonly PageEnBref[], siteUrl: string): string[] {
  return pagesEnBrefServies(pages).map(
    (p) => `- [${texteSimple(p.titre)}](${siteUrl}/fr${p.chemin}): ${texteSimple(p.enBref)}`,
  );
}
