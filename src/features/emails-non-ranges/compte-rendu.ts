// COMPTE RENDU DU RELEVÉ, affiché par l'écran : fonctions PURES. Des nombres et des dates, aucune donnée
// d'une personne. La lecture en base est dans `compte-rendu-lecture.ts`.

import { RAISONS_EXCLUSION, type Dossier, type RaisonExclusion } from "./categories";
import { DOSSIERS_NON_RANGES } from "./valeurs";

export type NombresParRaison = Partial<Record<RaisonExclusion, number>>;
/** Jour (heure de Paris, AAAA-MM-JJ) → nombres par raison. */
export type NombresParJour = Readonly<Record<string, NombresParRaison>>;

/** Dernier passage RÉUSSI sur un dossier de la boîte. (`type`, pas `interface` : enregistrable en JSON.) */
export type EtatDossier = {
  readonly passeLe: string;
  /** Tout ce qui est arrivé avant cette date a été examiné. */
  readonly curseur: string;
  /** `false` : Zoho avait plus de messages que la liste lue, la suite au passage suivant. */
  readonly complet: boolean;
  /** Le passage s'est arrêté à son plafond de lectures. */
  readonly plafond: boolean;
  /** Le curseur n'avance plus, ou les en-têtes ne se lisent plus depuis au moins deux passages : à regarder. */
  readonly bloque: boolean;
  /** Messages que Zoho n'a pas laissé lire pendant ce passage (repris au suivant). */
  readonly illisibles: number;
  /** Messages trop récents, laissés aux autres relevés jusqu'au passage suivant. */
  readonly enAttente: number;
};

export interface CompteRendu {
  readonly reception: EtatDossier | null;
  readonly spam: EtatDossier | null;
  readonly exclusions: Readonly<Record<string, Partial<Record<Dossier, NombresParRaison>>>>;
}

const JOUR_MS = 24 * 60 * 60 * 1000;
const FENETRE_JOURS = 30;
const RETARD_MS = 60 * 60 * 1000;

export function compteRenduVide(): CompteRendu {
  return { reception: null, spam: null, exclusions: {} };
}

const FORMAT_JOUR = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function jourDeParis(d: Date): string {
  return FORMAT_JOUR.format(d);
}

function objet(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
function nombre(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
}

function lireNombres(v: unknown): NombresParRaison {
  const o = objet(v);
  const sortie: NombresParRaison = {};
  for (const r of RAISONS_EXCLUSION) if (nombre(o[r]) > 0) sortie[r] = nombre(o[r]);
  return sortie;
}

function lireEtat(v: unknown): EtatDossier | null {
  const o = objet(v);
  const date = (x: unknown): string | null =>
    typeof x === "string" && Number.isFinite(Date.parse(x)) ? x : null;
  const passeLe = date(o["passeLe"]);
  const curseur = date(o["curseur"]);
  if (!passeLe || !curseur) return null;
  return {
    passeLe,
    curseur,
    complet: o["complet"] !== false,
    plafond: o["plafond"] === true,
    bloque: o["bloque"] === true,
    illisibles: nombre(o["illisibles"]),
    enAttente: nombre(o["enAttente"]),
  };
}

/** Lecture tolérante de la valeur enregistrée : ce qui est illisible est ignoré, jamais une erreur. */
export function lireCompteRendu(valeur: unknown): CompteRendu {
  const o = objet(valeur);
  const exclusions: Record<string, Partial<Record<Dossier, NombresParRaison>>> = {};
  for (const [jour, v] of Object.entries(objet(o["exclusions"]))) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) continue;
    const parDossier: Partial<Record<Dossier, NombresParRaison>> = {};
    for (const d of DOSSIERS_NON_RANGES) {
      const n = lireNombres(objet(v)[d]);
      if (Object.keys(n).length > 0) parDossier[d] = n;
    }
    if (Object.keys(parDossier).length > 0) exclusions[jour] = parDossier;
  }
  return { reception: lireEtat(o["reception"]), spam: lireEtat(o["spam"]), exclusions };
}

function premierJour(maintenant: Date): string {
  return jourDeParis(new Date(maintenant.getTime() - FENETRE_JOURS * JOUR_MS));
}

function additionner(a: NombresParRaison, b: NombresParRaison): NombresParRaison {
  const somme: NombresParRaison = {};
  for (const r of RAISONS_EXCLUSION) {
    const n = (a[r] ?? 0) + (b[r] ?? 0);
    if (n > 0) somme[r] = n;
  }
  return somme;
}

/** Retire les nombres d'un dossier, avant de le relire depuis le début : sinon ils seraient comptés deux fois. */
export function oublierExclusions(cr: CompteRendu, dossier: Dossier): CompteRendu {
  return {
    ...cr,
    exclusions: Object.fromEntries(
      Object.entries(cr.exclusions).map(([jour, { [dossier]: _oublie, ...reste }]) => [
        jour,
        reste,
      ]),
    ),
  };
}

/** Ajoute les exclusions d'un passage, rangées au jour de RÉCEPTION ; oublie les jours de plus de 30 jours. */
export function ajouterExclusions(
  cr: CompteRendu,
  dossier: Dossier,
  parJour: NombresParJour,
  maintenant: Date,
): CompteRendu {
  const exclusions = { ...cr.exclusions };
  for (const [jour, n] of Object.entries(parJour)) {
    exclusions[jour] = {
      ...exclusions[jour],
      [dossier]: additionner(exclusions[jour]?.[dossier] ?? {}, n),
    };
  }
  const debut = premierJour(maintenant);
  return {
    ...cr,
    exclusions: Object.fromEntries(Object.entries(exclusions).filter(([j]) => j >= debut)),
  };
}

/** Exclus des 30 derniers jours, par raison : ce que l'écran affiche avec « vérifier dans Zoho ». */
export function exclusionsTrenteJours(
  cr: CompteRendu,
  dossier: Dossier,
  maintenant: Date,
): NombresParRaison {
  const debut = premierJour(maintenant);
  return Object.entries(cr.exclusions)
    .filter(([jour]) => jour >= debut)
    .reduce<NombresParRaison>((s, [, v]) => additionner(s, v[dossier] ?? {}), {});
}

/** Aucun passage réussi depuis plus d'une heure (ou jamais) : l'écran alerte. */
export function releveEnRetard(cr: CompteRendu, dossier: Dossier, maintenant: Date): boolean {
  const etat = cr[dossier];
  return !etat || maintenant.getTime() - Date.parse(etat.passeLe) > RETARD_MS;
}
