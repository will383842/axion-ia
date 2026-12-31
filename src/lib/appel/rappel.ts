/**
 * « On vous rappelle » : la demande de rappel laissée depuis la page de rendez-vous. Module PUR (ni base, ni Next) :
 * l'interrupteur, les noms de champs, la validation et le contenu du cookie de reprise.
 *
 * Pas d'adresse e-mail demandée : la fiche est donc enregistrée SANS adresse, et on n'en invente jamais une.
 */
import { lireTelephone } from "@/lib/telephone";

/** Éteint par défaut : seule la valeur exacte « true » allume. */
export function rappelActif(): boolean {
  return process.env.APPEL_RAPPEL_ACTIF === "true";
}

/** `details.unifiedType` de la demande : c'est lui qui la range dans la console sous « À rappeler ». */
export const TYPE_RAPPEL = "rappel";

/** Préfixés : le formulaire vit sur la page des créneaux, ses `id` ne doivent heurter aucun autre. */
export const CHAMPS_RAPPEL = {
  nom: "rappel_nom",
  entreprise: "rappel_entreprise",
  telephone: "rappel_telephone",
  moment: "rappel_moment",
} as const;
/** Sans signification, pour que le remplissage automatique ne le reconnaisse pas. */
export const LEURRE_RAPPEL = "rappel_reserve";
/** Ancien nom : encore lu, pour les pages ouvertes avant la mise en ligne. */
export const ANCIEN_LEURRE_RAPPEL = "rappel_website";
export const LOCALE_RAPPEL = "rappel_locale";
/** Erreur générale, sans champ : trop d'envois, panne. */
export const GENERAL_RAPPEL = "rappel_general";

export const NOM_MAX = 80;
export const ENTREPRISE_MAX = 120;
export const TELEPHONE_MAX = 33;

export const MOMENTS = [
  { valeur: "matin", libelle: "Matin" },
  { valeur: "midi", libelle: "Midi" },
  { valeur: "apres-midi", libelle: "Après-midi" },
] as const;
export type Moment = (typeof MOMENTS)[number]["valeur"];

export type Textes = Readonly<Record<string, string>>;

export interface DemandeRappel {
  readonly nom: string;
  readonly entreprise: string;
  /** Forme internationale (+33…). */
  readonly telephone: string;
  readonly moment: Moment;
}

export type Validation =
  | { readonly ok: true; readonly demande: DemandeRappel }
  | { readonly ok: false; readonly erreurs: Textes };

/** Une ligne de texte : caractères de contrôle et espaces multiples ramenés à une espace. */
function ligne(v: FormDataEntryValue | null): string {
  return typeof v === "string"
    ? v
        .replace(/\p{Cc}/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
    : "";
}

/** Préfixe réservé au stockage : une saisie qui le porte serait prise pour une valeur déjà protégée. */
const PREFIXE_RESERVE = /^enc:v/i;

export function validerRappel(fd: FormData): Validation {
  const erreurs: Record<string, string> = {};
  const nom = ligne(fd.get(CHAMPS_RAPPEL.nom));
  if (nom === "") erreurs[CHAMPS_RAPPEL.nom] = "Indiquez votre nom.";
  else if (PREFIXE_RESERVE.test(nom)) erreurs[CHAMPS_RAPPEL.nom] = "Vérifiez votre nom.";
  else if (nom.length > NOM_MAX) erreurs[CHAMPS_RAPPEL.nom] = `${NOM_MAX} caractères au maximum.`;

  const entreprise = ligne(fd.get(CHAMPS_RAPPEL.entreprise));
  if (entreprise === "") erreurs[CHAMPS_RAPPEL.entreprise] = "Indiquez votre entreprise.";
  else if (PREFIXE_RESERVE.test(entreprise))
    erreurs[CHAMPS_RAPPEL.entreprise] = "Vérifiez le nom de votre entreprise.";
  else if (entreprise.length > ENTREPRISE_MAX)
    erreurs[CHAMPS_RAPPEL.entreprise] = `${ENTREPRISE_MAX} caractères au maximum.`;

  const tel = lireTelephone(ligne(fd.get(CHAMPS_RAPPEL.telephone)));
  if (!tel.ok) erreurs[CHAMPS_RAPPEL.telephone] = tel.motif;

  const choisi = ligne(fd.get(CHAMPS_RAPPEL.moment));
  const moment = MOMENTS.find((m) => m.valeur === choisi);
  if (!moment) erreurs[CHAMPS_RAPPEL.moment] = "Choisissez un moment.";

  if (!tel.ok || !moment || Object.keys(erreurs).length > 0) return { ok: false, erreurs };
  return { ok: true, demande: { nom, entreprise, telephone: tel.e164, moment: moment.valeur } };
}

/** Le message lisible dans la console : sans lui, la fiche n'affiche ni la carte « Message » ni le souhait de rappel. */
export function messageDuRappel(moment: Moment): string {
  const libelle = MOMENTS.find((m) => m.valeur === moment)?.libelle.toLowerCase() ?? moment;
  return `Demande de rappel depuis la page de rendez-vous. Moment préféré : ${libelle}.`;
}

/** Ce que la personne a tapé, à lui rendre. Seuls NOS champs, jamais le leurre, et bornés pour tenir dans un cookie. */
export function saisieDuRappel(fd: FormData): Textes {
  const out: Record<string, string> = {};
  for (const nom of Object.values(CHAMPS_RAPPEL)) {
    const v = ligne(fd.get(nom)).slice(0, ENTREPRISE_MAX);
    if (v !== "") out[nom] = v;
  }
  return out;
}

export interface RepriseRappel {
  readonly erreurs: Textes;
  readonly valeurs: Textes;
}

/** Contenu du cookie de reprise ; illisible ou d'une autre forme : ignoré, jamais une exception. */
export function lireRepriseRappel(brut: string | undefined): RepriseRappel | null {
  if (!brut) return null;
  try {
    const o = JSON.parse(brut) as { erreurs?: unknown; valeurs?: unknown } | null;
    if (!o || typeof o !== "object") return null;
    return { erreurs: chaines(o.erreurs), valeurs: chaines(o.valeurs) };
  } catch {
    return null;
  }
}

function chaines(v: unknown): Textes {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(
    Object.entries(v).filter((x): x is [string, string] => typeof x[1] === "string"),
  );
}

/** `__Host-` : lié à l'origine, HTTPS exigé. Deux minutes, le temps d'une redirection. */
export const COOKIE_RAPPEL = "__Host-axion-rappel";
export const COOKIE_RAPPEL_SECONDES = 120;

/** Posé au succès seulement : sans lui, `?envoye=1` ne suffit pas à afficher « C’est noté ». */
export const COOKIE_RAPPEL_ENVOYE = "__Host-axion-rappel-envoye";
export const COOKIE_RAPPEL_ENVOYE_SECONDES = 1_800;
