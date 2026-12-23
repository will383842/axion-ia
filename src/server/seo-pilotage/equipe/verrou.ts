/**
 * Verrous de l'équipe SEO dans `content_gen_config` (pas de migration). L'exclusion repose sur
 * l'unicité de `key` : `create` échoue (P2002) pour le second ; toute reprise est un
 * compare-and-swap sur `updatedAt` (une seule reprise gagne).
 *
 * - Verrou de SEMAINE (C.6, ancienne forme `{semaine}`) : `seo_equipe_passage:<semaine>`.
 * - Verrou de PASSAGE (P-autonomie-6, forme `{passage, type}`) : `seo_equipe_passage:<type>:<date>`
 *   plus un BAIL par type `seo_equipe_bail:<type>` : jamais deux passages du même type en même temps,
 *   même à cheval sur deux dates.
 * - BAIL de 3 h : s'applique à la forme `{passage, type}` et, sur l'ancienne forme `{semaine}`,
 *   au seul détenteur en mode secours. Un verrou de semaine pris par la routine ne se reprend
 *   JAMAIS par expiration (comme sur main). Seul le détenteur (même mode, même `run_id` s'il a été
 *   donné) conclut ; après une reprise par expiration, le `run_id` est exigé pour conclure.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

export const MODES_EQUIPE = ["routine", "secours"] as const;
export const ETATS_VERROU = ["pris", "fini", "echoue"] as const;
export type ModeEquipe = (typeof MODES_EQUIPE)[number];
export type EtatVerrou = (typeof ETATS_VERROU)[number];

export const RE_SEMAINE = /^\d{4}-S(0[1-9]|[1-4]\d|5[0-3])$/;
export const cleVerrou = (semaine: string) => `seo_equipe_passage:${semaine}`;

/** P-autonomie-6 : types de passage fermés, date du passage (AAAA-MM-JJ), bail de 3 h. */
export const TYPES_PASSAGE = ["hebdo", "medecin", "verificateur", "mensuel"] as const;
export type TypePassage = (typeof TYPES_PASSAGE)[number];
export const RE_PASSAGE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const BAIL_MS = 3 * 3_600_000;
export const cleVerrouPassage = (type: TypePassage, date: string) =>
  `seo_equipe_passage:${type}:${date}`;
export const cleBailType = (type: TypePassage) => `seo_equipe_bail:${type}`;
export const estTypePassage = (v: unknown): v is TypePassage =>
  (TYPES_PASSAGE as readonly unknown[]).includes(v);

type Config = Pick<PrismaClient["contentGenConfig"], "create" | "findUnique" | "updateMany">;

export type ResultatVerrou = { ok: true; etat: EtatVerrou } | { ok: false; message: string };

interface ValeurVerrou {
  mode: ModeEquipe;
  etat: EtatVerrou;
  depuis: string;
  /** Fin du bail (ISO). Absent (verrou posé avant P-autonomie-6) : `depuis` + 3 h. */
  bail?: string;
  /** `run_id` du détenteur, s'il l'a donné : seul lui conclut, même après une reprise. */
  detenteur?: string;
  /** Verrou de bail d'un type : le passage qui le tient. */
  passage?: string;
  /** Posé à une reprise par expiration : la conclusion exige alors le `run_id` du nouveau détenteur. */
  repris?: true;
}

function lire(v: unknown): ValeurVerrou | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  if (!(MODES_EQUIPE as readonly unknown[]).includes(o["mode"])) return null;
  if (!(ETATS_VERROU as readonly unknown[]).includes(o["etat"])) return null;
  return {
    mode: o["mode"] as ModeEquipe,
    etat: o["etat"] as EtatVerrou,
    depuis: String(o["depuis"] ?? ""),
    ...(typeof o["bail"] === "string" ? { bail: o["bail"] } : {}),
    ...(typeof o["detenteur"] === "string" ? { detenteur: o["detenteur"] } : {}),
    ...(typeof o["passage"] === "string" ? { passage: o["passage"] } : {}),
    ...(o["repris"] === true ? { repris: true as const } : {}),
  };
}

/** « 2026-12-07 à 10:47 » (UTC). */
function quand(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "date inconnue";
  const s = d.toISOString();
  return `${s.slice(0, 10)} à ${s.slice(11, 16)} UTC`;
}

/**
 * Bail expiré ? Fin lue dans `bail`, sinon `depuis` + 3 h. Date illisible ⇒ NON expiré : on ne
 * reprend jamais un verrou dont on ne sait pas l'âge (jamais deux passages en même temps).
 */
export function bailExpire(v: ValeurVerrou, maintenant: Date): boolean {
  const fin = v.bail ? Date.parse(v.bail) : Date.parse(v.depuis) + BAIL_MS;
  return Number.isFinite(fin) && maintenant.getTime() >= fin;
}

const refus = (libelle: string, v: ValeurVerrou): ResultatVerrou => ({
  ok: false,
  message:
    v.etat === "fini"
      ? `${libelle} déjà traitée par ${v.mode}, le ${quand(v.depuis)}.`
      : `${libelle} déjà prise par ${v.mode}, le ${quand(v.depuis)}${
          v.etat === "pris"
            ? ` (bail jusqu'au ${quand(v.bail ?? new Date(Date.parse(v.depuis) + BAIL_MS).toISOString())})`
            : ""
        }.`,
});

interface Pose {
  key: string;
  /** « Semaine 2026-S50 », « Passage hebdo du 2026-12-16 »… */
  libelle: string;
  mode: ModeEquipe;
  etat: EtatVerrou;
  detenteur?: string | undefined;
  passage?: string | undefined;
  /** Bail de type : un verrou « fini » se reprend (le type est de nouveau libre). */
  repriseSiFini?: boolean;
  /**
   * Forme `{passage, type}` : le `run_id` est obligatoire et la conclusion exige le MÊME `run_id`
   * que le détenteur (pas de tolérance « sans run_id » : cette forme n'a pas d'ancien appelant).
   */
  detenteurStrict?: boolean;
  /** Le bail de 3 h s'applique à tout verrou « pris » (forme `{passage, type}`). */
  bailPourTous?: boolean;
}

async function poser(config: Config, e: Pose, maintenant: Date): Promise<ResultatVerrou> {
  const { key, libelle } = e;
  const valeur: ValeurVerrou = {
    mode: e.mode,
    etat: e.etat,
    depuis: maintenant.toISOString(),
    ...(e.etat === "pris" ? { bail: new Date(maintenant.getTime() + BAIL_MS).toISOString() } : {}),
    ...(e.detenteur ? { detenteur: e.detenteur } : {}),
    ...(e.passage ? { passage: e.passage } : {}),
  };

  if (e.etat === "pris") {
    try {
      await config.create({
        data: { key, value: valeur as never, description: "Verrou de passage de l'équipe SEO" },
      });
      return { ok: true, etat: "pris" };
    } catch (err) {
      if ((err as { code?: string }).code !== "P2002") throw err;
    }
    const ligne = await config.findUnique({ where: { key } });
    const actuel = lire(ligne?.value);
    if (!ligne || !actuel) return { ok: false, message: `Verrou illisible : ${libelle}.` };
    // Bail : forme {passage, type}, ou détenteur en mode secours. Jamais pour un verrou de routine
    // de l'ancienne forme. Sans run_id, une reprise par expiration serait inconclusible : refus.
    const expire =
      actuel.etat === "pris" &&
      (e.bailPourTous === true || actuel.mode === "secours") &&
      bailExpire(actuel, maintenant);
    if (expire && e.detenteur === undefined) return refus(libelle, actuel);
    const reprenable =
      actuel.etat === "echoue" || (actuel.etat === "fini" && e.repriseSiFini === true) || expire;
    if (!reprenable) return refus(libelle, actuel);
    // Reprise (échec, bail expiré) : une seule reprise gagne (compare-and-swap). Seule une reprise par
    // EXPIRATION marque la valeur « reprise » (une reprise après échec reste concluable sans run_id) : l'ancien détenteur ne conclut plus sur le verrou du nouveau.
    const r = await config.updateMany({
      where: { key, updatedAt: ligne.updatedAt },
      data: { value: { ...valeur, ...(expire ? { repris: true } : {}) } as never },
    });
    if (r.count === 1) return { ok: true, etat: "pris" };
    const apres = lire((await config.findUnique({ where: { key } }))?.value);
    return apres ? refus(libelle, apres) : { ok: false, message: "Verrou en conflit." };
  }

  // fini / echoue : seul le détenteur du verrou `pris` peut conclure (même mode ; même run_id si les
  // deux en portent un — un passage dont le bail a été repris ne conclut plus à la place du nouveau).
  const ligne = await config.findUnique({ where: { key } });
  const actuel = lire(ligne?.value);
  if (!ligne || !actuel) return { ok: false, message: `Aucun verrou : ${libelle}.` };
  if (
    actuel.etat !== "pris" ||
    actuel.mode !== e.mode ||
    // Verrou repris par expiration : run_id exigé et identique (même sur l'ancienne forme).
    // Détenteurs connus des deux côtés et différents : refus. Une conclusion SANS run_id (ancien
    // workflow, routine) reste acceptée, comme avant P-autonomie-6 (compatibilité ascendante).
    (e.detenteurStrict === true || actuel.repris === true
      ? e.detenteur === undefined || actuel.detenteur !== e.detenteur
      : actuel.detenteur !== undefined &&
        e.detenteur !== undefined &&
        actuel.detenteur !== e.detenteur)
  )
    return refus(libelle, actuel);
  const { bail: _bail, ...sansBail } = valeur;
  const r = await config.updateMany({
    where: { key, updatedAt: ligne.updatedAt },
    data: {
      value: {
        ...sansBail,
        depuis: actuel.depuis,
        ...(actuel.detenteur ? { detenteur: actuel.detenteur } : {}),
        ...(actuel.passage ? { passage: actuel.passage } : {}),
        ...(actuel.repris ? { repris: true } : {}),
      } as never,
    },
  });
  return r.count === 1 ? { ok: true, etat: e.etat } : { ok: false, message: "Verrou en conflit." };
}

/** Ancienne forme `{semaine}` : inchangée ; bail de 3 h seulement pour un détenteur en mode secours. */
export async function poserVerrou(
  config: Config,
  e: { semaine: string; mode: ModeEquipe; etat: EtatVerrou; detenteur?: string | undefined },
  maintenant: Date = new Date(),
): Promise<ResultatVerrou> {
  return poser(
    config,
    {
      key: cleVerrou(e.semaine),
      libelle: `Semaine ${e.semaine}`,
      mode: e.mode,
      etat: e.etat,
      detenteur: e.detenteur,
    },
    maintenant,
  );
}

/**
 * Forme `{passage, type}` (P-autonomie-6). Deux verrous : le BAIL du type (exclusion entre dates)
 * puis le verrou de la date (un passage fini ne se refait pas). Prise : bail d'abord, date ensuite,
 * bail rendu si la date est refusée. Conclusion : date d'abord, bail ensuite.
 */
export async function poserVerrouPassage(
  config: Config,
  e: {
    passage: string;
    type: TypePassage;
    mode: ModeEquipe;
    etat: EtatVerrou;
    detenteur?: string | undefined;
  },
  maintenant: Date = new Date(),
): Promise<ResultatVerrou> {
  const libelle = `Passage ${e.type} du ${e.passage}`;
  // Sans run_id, rien ne distinguerait un passage repris du nouveau détenteur : refus net.
  if (!e.detenteur) return { ok: false, message: `${libelle} : run_id requis.` };
  const date: Pose = {
    key: cleVerrouPassage(e.type, e.passage),
    libelle,
    mode: e.mode,
    etat: e.etat,
    detenteur: e.detenteur,
    detenteurStrict: true,
    bailPourTous: true,
  };
  const bail: Pose = {
    key: cleBailType(e.type),
    libelle: `Bail du type ${e.type}`,
    mode: e.mode,
    etat: e.etat,
    detenteur: e.detenteur,
    passage: e.passage,
    repriseSiFini: true,
    detenteurStrict: true,
    bailPourTous: true,
  };

  if (e.etat === "pris") {
    // Date déjà finie : refus sans toucher au bail.
    const dejaFini = lire((await config.findUnique({ where: { key: date.key } }))?.value);
    if (dejaFini?.etat === "fini") return refus(libelle, dejaFini);
    const b = await poser(config, bail, maintenant);
    if (!b.ok) return b;
    let d: ResultatVerrou;
    try {
      d = await poser(config, date, maintenant);
    } catch (err) {
      // Exception après la prise du bail : on le rend avant de relancer.
      await poser(config, { ...bail, etat: "echoue" }, maintenant).catch(() => undefined);
      throw err;
    }
    if (!d.ok) await poser(config, { ...bail, etat: "echoue" }, maintenant);
    return d;
  }

  const d = await poser(config, date, maintenant);
  if (!d.ok) return d;
  // Le bail n'est rendu que s'il est encore tenu par CE passage (une reprise l'a peut-être pris).
  const tenu = lire((await config.findUnique({ where: { key: bail.key } }))?.value);
  if (tenu?.etat === "pris" && tenu.passage === e.passage)
    await poser(config, { ...bail, etat: "fini" }, maintenant);
  return d;
}
