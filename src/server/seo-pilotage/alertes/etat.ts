/**
 * États d'alerte du pilotage SEO (P-mesure-5). Module PUR : aucun accès base, réseau ni variable d'environnement.
 *
 * Chaque alerte (clé stable) a un état — « en cours » (nouvelle), « vue », « réglée », « fausse alerte » —
 * et un compteur de renvois. « Réglée » et « fausse » coupent les renvois ; si le problème revient après
 * « réglée » (disparu à un passage, puis redétecté), c'est une NOUVELLE alerte. Les fausses alertes sont
 * comptées (étalonnage mensuel). Stockage SANS migration : clé `ContentGenConfig` `seo:alertes:etats`.
 */
import type { Alerte } from "./detecteurs";

export const CLE_ETATS_ALERTES = "seo:alertes:etats";
export const ETATS_ALERTE = ["en_cours", "vue", "reglee", "fausse"] as const;
export type EtatAlerte = (typeof ETATS_ALERTE)[number];
/** États qu'un humain peut poser depuis la console. */
export const ETATS_MARQUABLES = ["vue", "reglee", "fausse"] as const;
export type EtatMarquable = (typeof ETATS_MARQUABLES)[number];

/** « Réglée » mais toujours détectée au bout de ce délai : l'alerte est rouverte. */
export const DELAI_REOUVERTURE_REGLEE_JOURS = 7;
/** Une entrée non détectée depuis ce délai est oubliée (borne la taille du document). */
export const DELAI_OUBLI_JOURS = 30;
const JOUR_MS = 86_400_000;
/** Longueur gardée pour le détail et l'action d'une alerte. */
export const DETAIL_MAX = 800;

export interface EtatUneAlerte {
  readonly etat: EtatAlerte;
  readonly premiereLe: string;
  readonly derniereLe: string;
  readonly renvois: number;
  /** Titre lisible de l'alerte (pour l'écran de la console). */
  readonly titre?: string;
  /** Détail de l'alerte (page et motif) et quoi faire, repris du détecteur (pour l'écran). */
  readonly quoi?: string;
  readonly action?: string;
  readonly marqueLe?: string;
  /** Close d'elle-même : un relevé suivant réussi ne la portait plus. */
  readonly closeeLe?: string;
  /** Vrai : l'alerte n'était plus détectée à un passage depuis qu'elle est « réglée ». */
  readonly disparue?: boolean;
}

export interface EtatsAlertes {
  readonly version: 1;
  readonly alertes: Readonly<Record<string, EtatUneAlerte>>;
  /** Total des fausses alertes déclarées (étalonnage). */
  readonly fausses: number;
}

export const ETAT_VIDE: EtatsAlertes = { version: 1, alertes: {}, fausses: 0 };

/** Lecture tolérante d'une valeur stockée : tout ce qui n'est pas reconnu devient « vide ». */
export function lireEtats(brut: unknown): EtatsAlertes {
  if (typeof brut !== "object" || brut === null) return ETAT_VIDE;
  const v = brut as { version?: unknown; alertes?: unknown; fausses?: unknown };
  if (v.version !== 1 || typeof v.alertes !== "object" || v.alertes === null) return ETAT_VIDE;
  const alertes: Record<string, EtatUneAlerte> = {};
  for (const [cle, e] of Object.entries(v.alertes as Record<string, unknown>)) {
    const x = e as Partial<EtatUneAlerte> | null;
    if (!x || !ETATS_ALERTE.includes(x.etat as EtatAlerte)) continue;
    if (typeof x.premiereLe !== "string" || typeof x.derniereLe !== "string") continue;
    alertes[cle] = {
      etat: x.etat as EtatAlerte,
      premiereLe: x.premiereLe,
      derniereLe: x.derniereLe,
      renvois: typeof x.renvois === "number" ? x.renvois : 0,
      ...(typeof x.titre === "string" ? { titre: x.titre.slice(0, 200) } : {}),
      ...(typeof x.quoi === "string" ? { quoi: x.quoi.slice(0, DETAIL_MAX) } : {}),
      ...(typeof x.action === "string" ? { action: x.action.slice(0, DETAIL_MAX) } : {}),
      ...(typeof x.marqueLe === "string" ? { marqueLe: x.marqueLe } : {}),
      ...(typeof x.closeeLe === "string" ? { closeeLe: x.closeeLe } : {}),
      ...(x.disparue === true ? { disparue: true } : {}),
    };
  }
  return { version: 1, alertes, fausses: typeof v.fausses === "number" ? v.fausses : 0 };
}

/**
 * Lecture STRICTE avant toute écriture : `null` si le document existe mais est illisible ou d'une version
 * inconnue (on ne l'écrase jamais). Une absence (`null`/`undefined` stocké) est un état vide légitime.
 */
export function lireEtatsSur(brut: unknown): EtatsAlertes | null {
  if (brut === null || brut === undefined) return ETAT_VIDE;
  if (typeof brut !== "object") return null;
  const v = brut as { version?: unknown; alertes?: unknown };
  if (v.version !== 1 || typeof v.alertes !== "object" || v.alertes === null) return null;
  return lireEtats(brut);
}

/**
 * Fusionne ce que le passage a calculé (`calcule`, parti de `lu`) avec l'état relu juste avant l'écriture
 * (`frais`) : un marquage humain posé entre-temps (`marqueLe` changé) est conservé, ainsi que le compteur
 * de fausses alertes, que seul le marquage modifie.
 */
export function fusionnerEtats(
  lu: EtatsAlertes,
  calcule: EtatsAlertes,
  frais: EtatsAlertes,
): EtatsAlertes {
  const alertes: Record<string, EtatUneAlerte> = { ...calcule.alertes };
  for (const [cle, f] of Object.entries(frais.alertes)) {
    const avant = lu.alertes[cle];
    const marqueDepuis = f.marqueLe !== undefined && f.marqueLe !== avant?.marqueLe;
    const c = alertes[cle];
    if (!c) {
      // Entrée apparue ou retirée par le passage : on garde la fraîche si elle a été marquée entre-temps.
      if (marqueDepuis || !avant) alertes[cle] = f;
      continue;
    }
    if (marqueDepuis) {
      const { disparue, ...reste } = f;
      alertes[cle] = {
        ...reste,
        derniereLe: c.derniereLe,
        renvois: c.renvois,
        ...(disparue ? { disparue: true } : {}),
      };
    }
  }
  return { version: 1, alertes, fausses: Math.max(calcule.fausses, frais.fausses) };
}

export function telegramGravesActif(env: Readonly<Record<string, string | undefined>>): boolean {
  return env["SEO_ALERTES_TELEGRAM_ENABLED"] === "true";
}

export interface ResultatEtats {
  /** Alertes à envoyer à ce passage (les autres sont tues). */
  readonly aEnvoyer: Alerte[];
  readonly etats: EtatsAlertes;
}

const textes = (a: Alerte): Pick<EtatUneAlerte, "titre" | "quoi" | "action"> => ({
  titre: a.titre,
  quoi: a.quoi.slice(0, DETAIL_MAX),
  action: a.action.slice(0, DETAIL_MAX),
});

const nouvelle = (iso: string, a: Alerte): EtatUneAlerte => ({
  etat: "en_cours",
  ...textes(a),
  premiereLe: iso,
  derniereLe: iso,
  renvois: 1,
});

/**
 * Applique les alertes détectées à ce passage. NE décide PAS de la fréquence d'envoi (l'anti-répétition de
 * 24 h reste dans Redis) : elle décide lesquelles ont le droit de partir et tient l'état à jour.
 *
 * `relue(cle)` dit que la source de cette alerte vient d'être relue en entier et avec succès : seule une
 * alerte « en cours » peut alors se clore. Sans preuve (relevé absent, en échec, partiel), rien ne se clôt.
 */
export function appliquerEtats(
  avant: EtatsAlertes,
  detectees: ReadonlyArray<Alerte>,
  maintenant: Date,
  relue: (cle: string) => boolean = () => false,
): ResultatEtats {
  const iso = maintenant.toISOString();
  const alertes: Record<string, EtatUneAlerte> = { ...avant.alertes };
  const aEnvoyer: Alerte[] = [];
  const presentes = new Set(detectees.map((a) => a.cle));

  // Entrées non détectées à ce passage : « réglée » devient « disparue » ; les anciennes sont oubliées.
  for (const [cle, e] of Object.entries(alertes)) {
    if (presentes.has(cle)) continue;
    if (e.etat === "en_cours" && !e.closeeLe && relue(cle)) alertes[cle] = { ...e, closeeLe: iso };
    if (e.etat === "reglee" && !e.disparue) alertes[cle] = { ...e, disparue: true };
    else if (maintenant.getTime() - Date.parse(e.derniereLe) > DELAI_OUBLI_JOURS * JOUR_MS) {
      delete alertes[cle];
    }
  }

  for (const a of detectees) {
    const e = alertes[a.cle];
    if (!e) {
      alertes[a.cle] = nouvelle(iso, a);
      aEnvoyer.push(a);
      continue;
    }
    if (e.etat === "fausse") {
      alertes[a.cle] = { ...e, ...textes(a), derniereLe: iso };
      continue;
    }
    if (e.etat === "reglee") {
      const marque = e.marqueLe ? Date.parse(e.marqueLe) : Date.parse(e.derniereLe);
      const trop = maintenant.getTime() - marque > DELAI_REOUVERTURE_REGLEE_JOURS * JOUR_MS;
      if (e.disparue || trop) {
        alertes[a.cle] = nouvelle(iso, a);
        aEnvoyer.push(a);
      } else {
        alertes[a.cle] = { ...e, ...textes(a), derniereLe: iso };
      }
      continue;
    }
    // Une alerte close qui revient rouvre la même ligne (le nombre d'envois se cumule).
    const { closeeLe: _close, ...ouverte } = e;
    void _close;
    alertes[a.cle] = { ...ouverte, ...textes(a), derniereLe: iso, renvois: e.renvois + 1 };
    aEnvoyer.push(a);
  }
  return { aEnvoyer, etats: { ...avant, alertes } };
}

export type ResultatMarquage =
  | { readonly ok: true; readonly etats: EtatsAlertes }
  | { readonly ok: false; readonly etats: EtatsAlertes; readonly motif: "alerte_inconnue" };

/** Pose « vue », « réglée » ou « fausse » sur une alerte connue. « Fausse » compte une seule fois. */
export function marquerAlerte(
  avant: EtatsAlertes,
  cle: string,
  etat: EtatMarquable,
  maintenant: Date,
): ResultatMarquage {
  const e = avant.alertes[cle];
  if (!e) return { ok: false, etats: avant, motif: "alerte_inconnue" };
  const iso = maintenant.toISOString();
  const { disparue: _disparue, closeeLe: _close, ...reste } = e;
  void _disparue;
  void _close;
  const dejaFausse = e.etat === "fausse";
  return {
    ok: true,
    etats: {
      ...avant,
      fausses: etat === "fausse" && !dejaFausse ? avant.fausses + 1 : avant.fausses,
      alertes: { ...avant.alertes, [cle]: { ...reste, etat, marqueLe: iso } },
    },
  };
}
