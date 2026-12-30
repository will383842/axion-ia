/**
 * Liens des pages d'entrée du recrutement vers les guides. Lecture SYNCHRONE des interrupteurs : la page d'entrée n'est
 * pas asynchrone. Un guide fermé ne donne aucun lien, donc jamais de 404. Une page listée à tort (droit, date, cas)
 * fait échouer la construction dans `publication.ts`.
 */
import { chiffresPages } from "./chiffres";
import { FAMILLES_ALLUMEES, PAGES_APPORTEURS_ALLUMEES, PAGES_OUVERTES } from "./interrupteurs";
import { cheminPage } from "./liens";
import { NUMEROS_QUI_EXIGENT_LES_MONTANTS, entreeParSlug } from "./registre";

export interface LienEntree {
  href: string;
  libelle: string;
}

const COMMISSION: ReadonlyArray<readonly [string, string]> = [
  ["combien-gagne-un-apporteur-d-affaires", "Combien gagne un apporteur d’affaires\u00a0?"],
  ["simulateur-commission-apporteur-d-affaires", "Calculer un exemple de commission"],
];

const COMPRENDRE: ReadonlyArray<readonly [string, string]> = [
  ["comment-fonctionne-l-apport-d-affaires", "Comment fonctionne l’apport d’affaires\u00a0?"],
  ["qui-peut-devenir-apporteur-d-affaires", "Qui peut devenir apporteur d’affaires\u00a0?"],
  ["questions-apporteur-d-affaires", "Toutes les questions sur l’apport d’affaires"],
];

export interface EtatLiens {
  allumees: boolean;
  familles: Readonly<Record<string, boolean>>;
  ouvertes: ReadonlyArray<string>;
  montants: boolean;
}

const etatReel = (): EtatLiens => ({
  allumees: PAGES_APPORTEURS_ALLUMEES,
  familles: FAMILLES_ALLUMEES,
  ouvertes: PAGES_OUVERTES,
  montants: chiffresPages().affiches,
});

function ouverts(liste: ReadonlyArray<readonly [string, string]>, etat: EtatLiens): LienEntree[] {
  if (!etat.allumees) return [];
  return liste.flatMap(([slug, libelle]) => {
    const e = entreeParSlug(slug);
    if (!e || !etat.familles[e.famille] || !etat.ouvertes.includes(slug)) return [];
    if (!etat.montants && NUMEROS_QUI_EXIGENT_LES_MONTANTS.has(e.numero)) return [];
    return [{ href: cheminPage(slug), libelle }];
  });
}

export const liensCommission = (etat: EtatLiens = etatReel()) => ouverts(COMMISSION, etat);
export const liensComprendre = (etat: EtatLiens = etatReel()) => ouverts(COMPRENDRE, etat);
