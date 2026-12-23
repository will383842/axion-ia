/**
 * Ouverture automatique des vagues : lecture des réglages et règle d'ouverture.
 *
 * Module PUR (ni prisma, ni `server-only`) : le site ET le worker l'importent.
 * État public = plancher du code (`publiee: true`) + ouvertures écrites en base, une ligne par vague, jamais
 * modifiée ni supprimée. En cas de doute : rien ne s'ouvre, rien ne se ferme.
 */
import { z } from "zod";

import type { Vague } from "./vagues-config";

export const PREFIXE_CLES_CAS_CONCRETS = "cas_concrets.";
export const CLE_OUVERTURE_AUTO = `${PREFIXE_CLES_CAS_CONCRETS}ouverture_auto`;
export const PREFIXE_CLE_VAGUE = `${PREFIXE_CLES_CAS_CONCRETS}vague.`;
export const CLE_CONTROLE = `${PREFIXE_CLES_CAS_CONCRETS}controle`;

export const cleVague = (nom: string): string => `${PREFIXE_CLE_VAGUE}${nom}`;

/** Une ligne de la table `Setting`. */
export interface LigneReglage {
  key: string;
  value: unknown;
}

export type ModeOuverture = "arret" | "essai" | "marche";

const schemaMode = z.object({ mode: z.enum(["arret", "essai", "marche"]) });

/** Absent, illisible ou inconnu = « arret ». */
export function lireMode(valeur: unknown): ModeOuverture {
  const lu = schemaMode.safeParse(valeur);
  return lu.success ? lu.data.mode : "arret";
}

const schemaJour = z.string().refine((s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
});
const schemaInstant = z.string().datetime({ offset: true });

/** Ce qu'on sait d'une vague ouverte en base. Un champ illisible vaut `null` : la vague reste ouverte. */
export interface Ouverture {
  date: string | null;
  ouverteLe: string | null;
}

function lireOuverture(valeur: unknown): Ouverture {
  const o =
    typeof valeur === "object" && valeur !== null ? (valeur as Record<string, unknown>) : {};
  const date = schemaJour.safeParse(o.date);
  const ouverteLe = schemaInstant.safeParse(o.ouverteLe);
  return {
    date: date.success ? date.data : null,
    ouverteLe: ouverteLe.success ? ouverteLe.data : null,
  };
}

/** Les lignes `cas_concrets.vague.<nom>`, par nom de vague. Tout le reste est ignoré. */
export function lireOuvertures(lignes: ReadonlyArray<LigneReglage>): Map<string, Ouverture> {
  return new Map(
    lignes
      .filter((l) => l.key.startsWith(PREFIXE_CLE_VAGUE))
      .map((l) => [l.key.slice(PREFIXE_CLE_VAGUE.length), lireOuverture(l.value)]),
  );
}

export type Journal = (message: string) => void;
const JOURNAL: Journal = (m) => console.error(`[cas-concrets] ${m}`);

/**
 * Plancher du code + ouvertures de la base. Seuls le NOM et la date d'une ligne comptent : jamais une liste de cas,
 * une ligne forgée ne peut donc rien ajouter à une vague. N'ouvre que la suite continue : un trou ou un nom inconnu
 * est ignoré et journalisé, jamais levé.
 */
export function fusionner(
  vagues: ReadonlyArray<Vague>,
  lignes: ReadonlyArray<LigneReglage>,
  journal: Journal = JOURNAL,
): ReadonlyArray<Vague> {
  const ouvertures = lireOuvertures(lignes);
  const noms = new Set(vagues.map((v) => v.nom));
  for (const nom of ouvertures.keys())
    if (!noms.has(nom)) journal(`ouverture ignorée, vague inconnue : ${nom}`);
  let trou: string | null = null;
  return vagues.map((v) => {
    const o = ouvertures.get(v.nom);
    const publiee = v.publiee || (o !== undefined && trou === null);
    if (!publiee) {
      if (o) journal(`ouverture ignorée : ${v.nom} est écrite alors que ${trou} ne l'est pas`);
      trou ??= v.nom;
      return v;
    }
    return { ...v, publiee, date: o?.date ?? v.date };
  });
}

/** Le résultat d'un contrôle des pages en ligne (`cas_concrets.controle`). */
export const schemaControle = z.object({
  debut: schemaInstant,
  fin: schemaInstant,
  sha: z.string().nullable(),
  vert: z.boolean(),
  derniereVague: z.string().nullable(),
  pages: z.number().int().nonnegative(),
  defauts: z.array(z.object({ url: z.string(), motif: z.string() })).max(50),
});
export type Controle = z.infer<typeof schemaControle>;

export function lireControle(valeur: unknown): Controle | null {
  const lu = schemaControle.safeParse(valeur);
  return lu.success ? lu.data : null;
}

const FORMAT_PARIS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

/** Jour (AAAA-MM-JJ) et heure (0-23) à Paris. */
export function aParis(instant: Date): { jour: string; heure: number } {
  const p = Object.fromEntries(FORMAT_PARIS.formatToParts(instant).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, heure: Number(p.hour) };
}

export const HEURE_DEBUT = 8;
export const HEURE_FIN = 18;
export const AGE_MAXIMAL_CONTROLE_MS = 3 * 60 * 60 * 1000;

/** Le premier jour où la prochaine vague peut s'ouvrir : sa date, au plus une vague par jour, jamais dans le passé. */
export function auPlusTot(vagues: ReadonlyArray<Vague>, maintenant: Date): string | null {
  const prochaine = vagues.find((v) => !v.publiee);
  if (!prochaine) return null;
  const { jour, heure } = aParis(maintenant);
  const lendemain = (j: string) =>
    new Date(Date.parse(`${j}T12:00:00Z`) + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const jours = [
    prochaine.date,
    heure >= HEURE_FIN ? lendemain(jour) : jour,
    ...vagues.filter((v) => v.publiee).map((v) => lendemain(v.date)),
  ];
  return jours.reduce((a, b) => (a > b ? a : b));
}

export interface EntreeProchaine {
  /** Valeur brute de `cas_concrets.ouverture_auto`. */
  mode: unknown;
  maintenant: Date;
  /** Le plancher du code (`VAGUES`). */
  vagues: ReadonlyArray<Vague>;
  /** Les lignes `cas_concrets.vague.*`. */
  lignes: ReadonlyArray<LigneReglage>;
  /** Valeur brute de `cas_concrets.controle`. */
  controle: unknown;
}

export type Decision = { ouvrir: string } | { attendre: string };

const attendre = (motif: string): Decision => ({ attendre: motif });

/** La règle d'ouverture : toutes les conditions sont requises. */
export function prochaineOuverture(e: EntreeProchaine): Decision {
  const mode = lireMode(e.mode);
  if (mode !== "marche")
    return attendre(
      mode === "essai" ? "mode essai : rien n'est écrit" : "ouvertures automatiques arrêtées",
    );
  const { jour, heure } = aParis(e.maintenant);
  if (heure < HEURE_DEBUT || heure >= HEURE_FIN)
    return attendre("hors des heures d'ouverture (08:00 à 18:00, heure de Paris)");

  const effectives = fusionner(e.vagues, e.lignes, () => {});
  const prochaine = effectives.find((v) => !v.publiee);
  if (!prochaine) return attendre("toutes les vagues sont ouvertes");
  if (prochaine.date > jour)
    return attendre(`${prochaine.nom} est prévue le ${prochaine.date}, pas avant`);

  const ouvertures = lireOuvertures(e.lignes);
  const ouverteCeJour =
    effectives.some((v) => v.publiee && v.date === jour) ||
    [...ouvertures.values()].some(
      (o) => o.date === jour || (o.ouverteLe && aParis(new Date(o.ouverteLe)).jour === jour),
    );
  if (ouverteCeJour) return attendre("une vague a déjà été ouverte aujourd'hui");

  const derniere = effectives.filter((v) => v.publiee).at(-1);
  const controle = lireControle(e.controle);
  if (!controle) return attendre("aucun contrôle des pages en ligne lisible");
  if (!controle.vert || controle.defauts.length > 0 || controle.pages === 0)
    return attendre("le dernier contrôle des pages en ligne n'est pas vert");
  const age = e.maintenant.getTime() - Date.parse(controle.fin);
  if (age < 0 || age > AGE_MAXIMAL_CONTROLE_MS)
    return attendre("le dernier contrôle des pages date de plus de 3 heures");
  if (derniere) {
    if (controle.derniereVague !== derniere.nom)
      return attendre(`le dernier contrôle ne couvre pas la ${derniere.nom}`);
    const ouverteLe = ouvertures.get(derniere.nom)?.ouverteLe;
    const avantOuverture = ouverteLe
      ? Date.parse(controle.debut) <= Date.parse(ouverteLe)
      : // Heure d'ouverture inconnue (plancher du code) : il faut un contrôle commencé après le jour d'ouverture.
        aParis(new Date(controle.debut)).jour <= derniere.date;
    if (avantOuverture)
      return attendre(`le dernier contrôle a commencé avant l'ouverture de la ${derniere.nom}`);
  }
  return { ouvrir: prochaine.nom };
}
