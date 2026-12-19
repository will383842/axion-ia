/**
 * L'équipe note un appel au client : écriture d'UNE ligne du journal des appels (`team_member_demande_appels`).
 *
 * Branché sur la fiche de la demande en console (bloc « Appel »), derrière l'interrupteur `equipe.console_appels`. Ordre fixe, tenu par `enregistrerAppel` et `corrigerLigne` :
 *   1. session et rôle (administrateur) ; 2. interrupteur relu (`equipe.console_appels`, éteint par défaut, injecté) ; 3. validation ;
 *   4. transaction (verrou de la demande, conflit, double envoi, écriture) ; 5. trace sans donnée personnelle ;
 *   6. opposition (APRÈS la transaction) ; 7. rafraîchissement (injecté).
 *
 * Écrit : une ligne `auteur = societe`, `controle = coherent`, note et personne jointe chiffrées par `parole-appel.ts`.
 * N'écrit JAMAIS de prolongation, de réservation (`appel_*`) ni de commission. Aucun `delete` ni `deleteMany`.
 * Une colonne absente (P2021/P2022) est un refus avec message, jamais un faux succès.
 */
import { z } from "zod";
import { randomUUID } from "node:crypto";

import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { enregistrerOppositionPourAdresse } from "@/server/email/opposition";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { ParoleAppelTropLongue, preparerParolesAppel } from "./parole-appel";

export const MAX_RESUME = 500;
export const MOYENS_REPONSE = ["telephone", "visio", "en_personne", "ecrit"] as const;
export const MOYENS_SANS_REPONSE = ["telephone", "sms", "email", "numero_faux"] as const;
export const SOUHAITS = ["rendez_vous", "rappel", "documentation", "opposition", "rien"] as const;
export const MOTIFS_RIEN = [
  "pas_budget",
  "pas_moment",
  "deja_equipe",
  "pas_interesse",
  "autre",
] as const;
/** Une ligne dont le contrôle est ouvert ne se corrige pas : la personne qui la contrôle la tient. Constante partagée avec `examen-appel.ts`. */
export const CONTROLE_EN_EXAMEN = "doute";
const JOURS_MAX_RAPPEL = 366;

export type CodeRefus =
  | "acces_refuse"
  | "interrupteur_eteint"
  | "saisie_invalide"
  | "deja_enregistre"
  | "conflit"
  | "date_invalide"
  | "motif_manquant"
  | "confirmation_manquante"
  | "introuvable"
  | "deja_corrige"
  | "examen_en_cours"
  | "examen_clos"
  | "colonne_absente"
  | "demande_effacee"
  | "ligne_non_corrigeable"
  | "correction_opposition";

export const MESSAGES_REFUS: Readonly<Record<CodeRefus | "erreur", string>> = {
  acces_refuse: "Accès réservé aux administrateurs.",
  interrupteur_eteint: "La saisie des appels n'est pas ouverte pour le moment.",
  saisie_invalide: "L'appel n'a pas été enregistré. Vérifiez les champs du formulaire.",
  deja_enregistre: "Cet appel est déjà enregistré.",
  conflit:
    "Le journal a changé pendant votre saisie. Rien n'a été écrit : relisez-le, votre texte est gardé.",
  date_invalide: "La date de rappel n'est pas valable. Choisissez aujourd'hui ou un jour à venir.",
  motif_manquant: "Il manque ce que souhaite le client, ou la raison s'il ne veut rien.",
  confirmation_manquante: "Cochez la case pour confirmer que la personne ne sera plus contactée.",
  introuvable: "Cette demande est introuvable.",
  deja_corrige: "Cet appel a déjà été corrigé.",
  examen_en_cours:
    "Un appel de cette demande est en cours d'examen : la correction attendra la fin de l'examen.",
  examen_clos: "Cet appel a été examiné : il ne se corrige plus.",
  colonne_absente:
    "L'enregistrement des appels n'est pas encore disponible. Rien n'a été écrit : réessayez plus tard.",
  demande_effacee:
    "Cette demande a été effacée à la demande de la personne : aucun appel ne peut y être noté.",
  ligne_non_corrigeable:
    "Cette ligne n'a pas été écrite par Axion-IA.com : elle ne peut pas être corrigée ici.",
  correction_opposition:
    "Une correction ne peut pas poser un refus d'être contacté. Notez un nouvel appel avec ce souhait.",
  erreur: "L'appel n'a pas été enregistré. Votre texte est gardé : réessayez.",
};
export const MESSAGE_OPPOSITION_ECHEC =
  "Appel enregistré, mais l'opposition n'a pas pu être posée.";

export type Resultat =
  | { ok: true; message: string; ligneId: string; oppositionEchec?: true }
  | {
      ok: false;
      code: CodeRefus | "erreur";
      message: string;
      /** Refus « conflit » : la vraie dernière ligne du journal (vide = aucune), pour que l'écran se remette à jour. */
      derniereLigneId?: string | null;
    };

export interface Session {
  readonly userId: string;
  readonly role: string;
}

/** Le contrat d'entrée, déjà typé : le formulaire le remplit depuis `FormData` (voir l'action). */
const dateJour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const entreeSchema = z
  .object({
    demandeId: z.string().uuid(),
    cleEnvoi: z.string().uuid(),
    /** Identifiant de la dernière ligne vue par le formulaire ; vide = aucune ligne vue. */
    derniereLigneId: z.string().uuid().nullable(),
    resultat: z.enum(["parle", "sans_reponse"]),
    moyen: z.string(),
    souhait: z.enum(SOUHAITS).nullable(),
    motifRien: z.enum(MOTIFS_RIEN).nullable(),
    rappelLe: dateJour.nullable(),
    resume: z.string().nullable(),
    personneJointe: z.string().nullable().default(null),
    confirmeOpposition: z.boolean().default(false),
  })
  .strict();
export type EntreeAppel = z.infer<typeof entreeSchema>;

// --- accès base : une interface étroite, pour que les tests n'aient rien à simuler d'autre ---------------------------
export interface DbAppel {
  $transaction<T>(fn: (tx: TxAppel) => Promise<T>): Promise<T>;
  teamMemberEvent: { create(a: { data: Record<string, unknown> }): Promise<unknown> };
  teamMemberDemande: {
    findUnique(a: Record<string, unknown>): Promise<{
      campagneExclueAt: Date | null;
      campagneExclueMotif: string | null;
      submissionId: string;
    } | null>;
  };
  teamMemberDemandeAppel: {
    findFirst(a: Record<string, unknown>): Promise<{ id: string } | null>;
  };
  submission: {
    findUnique(a: Record<string, unknown>): Promise<{ contactEmail: string | null } | null>;
  };
}
export interface TxAppel {
  $queryRaw(...a: unknown[]): Promise<unknown>;
  teamMemberDemande: {
    findUnique(a: Record<string, unknown>): Promise<DemandeLue | null>;
    updateMany(a: Record<string, unknown>): Promise<{ count: number }>;
  };
  teamMemberDemandeAppel: {
    findFirst(a: Record<string, unknown>): Promise<Record<string, unknown> | null>;
    findUnique(a: Record<string, unknown>): Promise<LigneLue | null>;
    create(a: Record<string, unknown>): Promise<{ id: string }>;
  };
}
interface DemandeLue {
  id: string;
  memberId: string;
  apporteurId: string | null;
  rappelAxionAt: Date | null;
  rappelAxionIssue: string | null;
  issue: string;
  campagneExclueAt: Date | null;
  campagneExclueMotif: string | null;
  /** La ligne que la demande retient comme contact : celle qu'un examen peut viser. */
  appelContactId?: string | null;
}
interface LigneLue {
  id: string;
  demandeId: string;
  controle: string;
  controleAt: Date | null;
  auteur: string;
}

export interface Deps {
  readonly session: () => Promise<Session | null>;
  /** `equipe.console_appels` : éteint par défaut, et éteint aussi si la lecture échoue. */
  readonly interrupteur: () => Promise<boolean>;
  readonly db: DbAppel;
  readonly opposer: (adresse: string) => Promise<{ ok: boolean }>;
  readonly revalider: (chemins: readonly string[]) => void;
  readonly maintenant: () => Date;
}

export const interrupteurEteint = async (): Promise<boolean> => false;

/** Lit l'interrupteur de la console des appels ; une erreur de lecture vaut « éteint ». */
export const interrupteurConsoleAppels = async (): Promise<boolean> => {
  try {
    return (await interrupteurEquipeActif(CLES_EQUIPE.consoleAppels)) === true;
  } catch {
    return false;
  }
};

export function depsParDefaut(
  extra: Pick<Deps, "session" | "revalider"> & Partial<Pick<Deps, "interrupteur">>,
): Deps {
  return {
    interrupteur: interrupteurConsoleAppels,
    db: prisma as unknown as DbAppel,
    opposer: (a) => enregistrerOppositionPourAdresse(a),
    maintenant: () => new Date(),
    ...extra,
  };
}

/** Une clé d'envoi neuve, à rendre dans la page : le formulaire la renvoie telle quelle. */
export const nouvelleCleEnvoi = (): string => randomUUID();

class Refus extends Error {
  constructor(
    readonly code: CodeRefus,
    readonly derniereLigneId?: string | null,
  ) {
    super(code);
  }
}
const codePrisma = (e: unknown): unknown => (e as { code?: unknown } | null)?.code;
const colonneAbsente = (e: unknown) => codePrisma(e) === "P2021" || codePrisma(e) === "P2022";
const refus = (code: CodeRefus): Resultat => ({ ok: false, code, message: MESSAGES_REFUS[code] });

// --- dates (jour de Paris) -------------------------------------------------------------------------------------------
const jourParis = (d: Date): string =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);

/** Date de rappel : un vrai jour du calendrier, aujourd'hui ou plus tard, dans l'année. Midi UTC : même jour à Paris. */
export function lireDateRappel(jour: string, maintenant: Date): Date | null {
  const d = new Date(`${jour}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== jour) return null;
  const aujourdhui = new Date(`${jourParis(maintenant)}T12:00:00Z`).getTime();
  const ecart = Math.round((d.getTime() - aujourdhui) / 86_400_000);
  return ecart >= 0 && ecart <= JOURS_MAX_RAPPEL ? d : null;
}

const SUITE_TEXTE: Record<(typeof SOUHAITS)[number], string> = {
  rendez_vous: "souhaite un rendez-vous",
  rappel: "souhaite être rappelé",
  documentation: "souhaite recevoir de la documentation",
  opposition: "ne souhaite plus être contacté",
  rien: "ne souhaite rien pour l'instant",
};

export function messageSucces(e: EntreeAppel, rappel: Date | null): string {
  if (e.resultat === "parle") return `Appel enregistré. Le client ${SUITE_TEXTE[e.souhait!]}.`;
  const jour = rappel
    ? new Intl.DateTimeFormat("fr-FR", {
        timeZone: "Europe/Paris",
        day: "numeric",
        month: "long",
      }).format(rappel)
    : null;
  return jour ? `Essai enregistré. À rappeler le ${jour}.` : "Essai enregistré.";
}

type Verifiee = { ok: true; entree: EntreeAppel; rappel: Date | null } | { ok: false; r: Resultat };

/** Validation seule, sans base : les refus de saisie sortent AVANT toute écriture. */
export function verifierEntree(brut: unknown, maintenant: Date): Verifiee {
  const p = entreeSchema.safeParse(brut);
  if (!p.success) return { ok: false, r: refus("saisie_invalide") };
  // Le navigateur envoie un saut de ligne en deux caractères (CRLF) : on compte et on garde un seul.
  const e = { ...p.data, resume: p.data.resume?.replace(/\r\n?/g, "\n") ?? null };
  const moyens: readonly string[] = e.resultat === "parle" ? MOYENS_REPONSE : MOYENS_SANS_REPONSE;
  if (!moyens.includes(e.moyen)) return { ok: false, r: refus("saisie_invalide") };
  if ((e.resume?.trim().length ?? 0) > MAX_RESUME)
    return { ok: false, r: refus("saisie_invalide") };
  if (e.resultat === "sans_reponse" && (e.souhait !== null || e.motifRien !== null)) {
    return { ok: false, r: refus("saisie_invalide") };
  }
  if (e.resultat === "parle") {
    if (e.souhait === null) return { ok: false, r: refus("motif_manquant") };
    if (e.souhait === "rien" && e.motifRien === null)
      return { ok: false, r: refus("motif_manquant") };
    if (e.souhait !== "rien" && e.motifRien !== null)
      return { ok: false, r: refus("saisie_invalide") };
    if (e.souhait === "opposition" && !e.confirmeOpposition) {
      return { ok: false, r: refus("confirmation_manquante") };
    }
  }
  let rappel: Date | null = null;
  if (e.rappelLe !== null) {
    rappel = lireDateRappel(e.rappelLe, maintenant);
    if (rappel === null) return { ok: false, r: refus("date_invalide") };
  }
  return { ok: true, entree: e, rappel };
}

async function acces(d: Deps): Promise<{ s: Session } | { r: Resultat }> {
  const s = await d.session().catch(() => null);
  if (!s || (s.role !== "admin" && s.role !== "super_admin")) return { r: refus("acces_refuse") };
  let ouvert = false;
  try {
    ouvert = (await d.interrupteur()) === true;
  } catch {
    ouvert = false; // illisible = éteint
  }
  return ouvert ? { s } : { r: refus("interrupteur_eteint") };
}

function colonnesLigne(e: EntreeAppel, rappel: Date | null, s: Session, maintenant: Date) {
  const { personneJointe } = e;
  const note = e.resume;
  const paroles = preparerParolesAppel({ personneJointe, note });
  return {
    auteur: "societe",
    saisiPar: s.userId,
    nature: e.resultat === "parle" ? "contact" : "essai",
    faitAt: maintenant,
    moyen: e.moyen,
    personneJointe: paroles.personneJointe,
    note: paroles.note,
    suite: e.souhait,
    motifSansSuite: e.souhait === "rien" ? e.motifRien : null,
    suiteAt: rappel,
    cleEnvoi: e.cleEnvoi,
    controle: "coherent",
  };
}

async function trace(d: Deps, memberId: string, action: string, s: Session, details: object) {
  try {
    // Identifiants et codes fermés seulement : ni texte du résumé, ni nom, ni adresse.
    await d.db.teamMemberEvent.create({
      data: { memberId, action, actor: s.userId, details },
    });
  } catch {
    // La trace manque, l'appel est écrit : on ne le défait pas.
  }
}

export function cheminsARafraichir(demandeId: string, adminPath: (s: string) => string): string[] {
  return [adminPath("collaborateurs/demandes"), adminPath(`collaborateurs/demandes/${demandeId}`)];
}

/**
 * Pose l'opposition (adresse relue sur la demande) dès que le journal porte une ligne « opposition » : elle ne dépend
 * pas du motif de mise à l'écart de la demande. Faux au moindre doute : jamais un succès par défaut.
 */
export async function poserOpposition(d: Deps, demandeId: string): Promise<boolean> {
  try {
    const ligne = await d.db.teamMemberDemandeAppel.findFirst({
      where: { demandeId, suite: "opposition" },
      select: { id: true },
    });
    if (!ligne) return false;
    const dem = await d.db.teamMemberDemande.findUnique({
      where: { id: demandeId },
      select: { campagneExclueAt: true, campagneExclueMotif: true, submissionId: true },
    });
    if (!dem) return false;
    const sub = await d.db.submission.findUnique({
      where: { id: dem.submissionId },
      select: { contactEmail: true },
    });
    const adresse = sub?.contactEmail ? decryptPii(sub.contactEmail).trim() : "";
    if (!adresse.includes("@")) return false;
    return (await d.opposer(adresse)).ok === true;
  } catch {
    return false;
  }
}

/** Motif de mise à l'écart, en code fermé pour la trace : jamais une valeur libre. */
const motifFerme = (m: string | null): "opposition" | "effacement" | "autre" =>
  m === "opposition" || m === "effacement" ? m : "autre";

/** Les écritures communes à l'enregistrement et à la correction, dans la transaction ouverte. */
async function verrouiller(tx: TxAppel, demandeId: string): Promise<DemandeLue> {
  await tx.$queryRaw`SELECT id FROM team_member_demandes WHERE id = ${demandeId}::uuid FOR UPDATE`;
  const dem = await tx.teamMemberDemande.findUnique({
    where: { id: demandeId },
    select: {
      id: true,
      memberId: true,
      apporteurId: true,
      rappelAxionAt: true,
      rappelAxionIssue: true,
      issue: true,
      campagneExclueAt: true,
      campagneExclueMotif: true,
      appelContactId: true,
    },
  });
  if (!dem) throw new Refus("introuvable");
  // Une demande effacée à la demande de la personne ne reçoit plus aucune note.
  if (dem.campagneExclueMotif === "effacement") throw new Refus("demande_effacee");
  return dem;
}

/** Une clé d'envoi déjà écrite pour cette demande : le même envoi rejoué (testé AVANT le conflit, qui en serait la suite). */
async function verifierCle(tx: TxAppel, demandeId: string, cleEnvoi: string | null): Promise<void> {
  const deja = await tx.teamMemberDemandeAppel.findFirst({
    where: { demandeId, cleEnvoi },
    select: { id: true },
  });
  if (deja) throw new Refus("deja_enregistre");
}

async function creerLigne(
  tx: TxAppel,
  dem: DemandeLue,
  data: ReturnType<typeof colonnesLigne>,
  remplaceId: string | null,
  demandeId: string,
): Promise<string> {
  try {
    const l = await tx.teamMemberDemandeAppel.create({
      data: { demandeId, apporteurId: dem.apporteurId, remplaceId, ...data },
      select: { id: true },
    });
    return l.id;
  } catch (e) {
    if (codePrisma(e) === "P2002") {
      // La clé d'envoi OU la ligne déjà remplacée : on distingue sans lire la cible de l'erreur.
      throw new Refus(remplaceId !== null ? "deja_corrige" : "deja_enregistre");
    }
    throw e;
  }
}

function enRefus(e: unknown): Resultat {
  if (e instanceof Refus) {
    const r = refus(e.code);
    return e.derniereLigneId === undefined || r.ok
      ? r
      : { ...r, derniereLigneId: e.derniereLigneId };
  }
  if (e instanceof ParoleAppelTropLongue) return refus("saisie_invalide");
  if (colonneAbsente(e)) return refus("colonne_absente");
  // Journal technique : le seul code d'erreur (Prisma ou nom de classe), jamais le message ni une donnée.
  const code = codePrisma(e) ?? (e instanceof Error ? e.name : "inconnu");
  console.error("[appel-equipe] erreur inattendue", { code: String(code).slice(0, 40) });
  return { ok: false, code: "erreur", message: MESSAGES_REFUS.erreur };
}

export async function enregistrerAppel(
  brut: unknown,
  d: Deps,
  adminPath: (s: string) => string,
): Promise<Resultat> {
  const a = await acces(d);
  if ("r" in a) return a.r;
  const maintenant = d.maintenant();
  const v = verifierEntree(brut, maintenant);
  if (!v.ok) return v.r;
  const { entree: e, rappel } = v;

  let ligneId: string;
  let memberId: string;
  let motifAncien: string | null;
  try {
    const colonnes = colonnesLigne(e, rappel, a.s, maintenant);
    const sorti = await d.db.$transaction(async (tx) => {
      const dem = await verrouiller(tx, e.demandeId);
      await verifierCle(tx, e.demandeId, colonnes.cleEnvoi);
      const derniere = (await tx.teamMemberDemandeAppel.findFirst({
        where: { demandeId: e.demandeId },
        orderBy: [{ declareAt: "desc" }, { id: "desc" }],
        select: { id: true },
      })) as { id: string } | null;
      if ((derniere?.id ?? null) !== e.derniereLigneId)
        throw new Refus("conflit", derniere?.id ?? null);
      const id = await creerLigne(tx, dem, colonnes, null, e.demandeId);

      // Le rappel d'Axion-IA.com : posé une fois ; un second appel qui joint le client corrige « pas joint ».
      const issue = e.resultat === "parle" ? "joint" : "pas_joint";
      if (dem.rappelAxionAt === null) {
        await tx.teamMemberDemande.updateMany({
          where: { id: e.demandeId, rappelAxionAt: null },
          data: { rappelAxionAt: maintenant, rappelAxionPar: a.s.userId, rappelAxionIssue: issue },
        });
      } else if (issue === "joint" && dem.rappelAxionIssue === "pas_joint") {
        await tx.teamMemberDemande.updateMany({
          where: { id: e.demandeId, rappelAxionIssue: "pas_joint" },
          data: { rappelAxionIssue: "joint" },
        });
      }
      if (e.souhait === "rien") {
        await tx.teamMemberDemande.updateMany({
          where: { id: e.demandeId, issue: "en_cours" },
          data: { issue: "sans_suite", issueAt: maintenant },
        });
      }
      let motifAncien: ReturnType<typeof motifFerme> | null = null;
      if (e.souhait === "opposition") {
        if (dem.campagneExclueAt === null) {
          await tx.teamMemberDemande.updateMany({
            where: { id: e.demandeId, campagneExclueAt: null },
            data: {
              campagneExclueAt: maintenant,
              campagneExclueMotif: "opposition",
              campagneExcluePar: a.s.userId,
            },
          });
        } else if (dem.campagneExclueMotif === "equipe") {
          // Écartée par un geste de l'équipe : l'opposition prime et devient le motif (date et auteur gardés).
          await tx.teamMemberDemande.updateMany({
            where: { id: e.demandeId, campagneExclueMotif: "equipe" },
            data: { campagneExclueMotif: "opposition" },
          });
        } else {
          // Déjà écartée pour un autre motif : on le garde tel quel (jamais écrasé) et la trace le nomme.
          motifAncien = motifFerme(dem.campagneExclueMotif);
        }
      }
      return { id, memberId: dem.memberId, motifAncien };
    });
    ligneId = sorti.id;
    memberId = sorti.memberId;
    motifAncien = sorti.motifAncien;
  } catch (err) {
    return enRefus(err);
  }

  await trace(d, memberId, "demande.appel", a.s, {
    demandeId: e.demandeId,
    ligneId,
    nature: e.resultat === "parle" ? "contact" : "essai",
    moyen: e.moyen,
    suite: e.souhait,
    motif: e.motifRien,
    ...(motifAncien ? { motifExclusionAncien: motifAncien } : {}),
  });
  d.revalider(cheminsARafraichir(e.demandeId, adminPath));

  const message = messageSucces(e, rappel);
  if (e.souhait === "opposition" && !(await poserOpposition(d, e.demandeId))) {
    return { ok: true, message: MESSAGE_OPPOSITION_ECHEC, ligneId, oppositionEchec: true };
  }
  return { ok: true, message, ligneId };
}

/** « Réessayer » : repose l'opposition d'un appel déjà enregistré. Même ordre : session, rôle, interrupteur. */
export async function reessayerOpposition(
  demandeId: unknown,
  d: Deps,
  adminPath: (s: string) => string,
): Promise<Resultat & { ligneId?: string }> {
  const a = await acces(d);
  if ("r" in a) return a.r;
  const id = z.string().uuid().safeParse(demandeId);
  if (!id.success) return refus("saisie_invalide");
  if (!(await poserOpposition(d, id.data))) {
    return { ok: false, code: "erreur", message: MESSAGE_OPPOSITION_ECHEC };
  }
  d.revalider(cheminsARafraichir(id.data, adminPath));
  return { ok: true, message: "Opposition enregistrée.", ligneId: "" };
}

/**
 * Corriger une ligne : une NOUVELLE ligne qui porte `remplace_id`, l'ancienne reste. Aucune opposition n'est posée.
 * Si la ligne corrigée est la DERNIÈRE de la demande, l'état de rappel de la demande (joint / pas joint, et « rien »
 * = sans suite) est recalculé dans la même transaction ; sinon la demande n'est pas touchée. Une demande déjà écartée
 * (sans suite, ou sortie de la campagne) n'est jamais rouverte : rien n'y est modifié.
 */
export async function corrigerLigne(
  ligneId: unknown,
  brut: unknown,
  d: Deps,
  adminPath: (s: string) => string,
): Promise<Resultat> {
  const a = await acces(d);
  if ("r" in a) return a.r;
  const maintenant = d.maintenant();
  const idLigne = z.string().uuid().safeParse(ligneId);
  const v = verifierEntree(brut, maintenant);
  if (!idLigne.success) return refus("saisie_invalide");
  if (!v.ok) return v.r;
  const { entree: e, rappel } = v;
  if (e.souhait === "opposition") return refus("correction_opposition");

  let id: string;
  let memberId: string;
  try {
    const colonnes = colonnesLigne(e, rappel, a.s, maintenant);
    const sorti = await d.db.$transaction(async (tx) => {
      const dem = await verrouiller(tx, e.demandeId);
      const ancienne = await tx.teamMemberDemandeAppel.findUnique({
        where: { id: idLigne.data },
        select: { id: true, demandeId: true, controle: true, controleAt: true, auteur: true },
      });
      if (!ancienne || ancienne.demandeId !== e.demandeId) throw new Refus("introuvable");
      if (ancienne.auteur !== "societe") throw new Refus("ligne_non_corrigeable");
      if (ancienne.controle === CONTROLE_EN_EXAMEN) throw new Refus("examen_en_cours");
      // La ligne de contact de la demande est en examen : aucune correction n'est écrite pendant ce temps, quelle que
      // soit la ligne visée (relue sous le verrou de la demande).
      if (dem.appelContactId && dem.appelContactId !== idLigne.data) {
        const contact = await tx.teamMemberDemandeAppel.findUnique({
          where: { id: dem.appelContactId },
          select: { id: true, demandeId: true, controle: true, controleAt: true, auteur: true },
        });
        if (contact?.controle === CONTROLE_EN_EXAMEN) throw new Refus("examen_en_cours");
      }
      // Une ligne déjà examinée (non retenue, ou maintenue après examen) ne se corrige plus.
      if (ancienne.controle !== "coherent" || ancienne.controleAt != null)
        throw new Refus("examen_clos");
      const deja = await tx.teamMemberDemandeAppel.findFirst({
        where: { remplaceId: idLigne.data },
        select: { id: true },
      });
      if (deja) throw new Refus("deja_corrige");
      await verifierCle(tx, e.demandeId, colonnes.cleEnvoi);
      const derniere = (await tx.teamMemberDemandeAppel.findFirst({
        where: { demandeId: e.demandeId, auteur: "societe" },
        orderBy: [{ declareAt: "desc" }, { id: "desc" }],
        select: { id: true },
      })) as { id: string } | null;
      const nouvelle = await creerLigne(tx, dem, colonnes, idLigne.data, e.demandeId);
      const ecartee = dem.issue !== "en_cours" || dem.campagneExclueAt !== null;
      if (derniere?.id === idLigne.data && !ecartee) {
        const issue = e.resultat === "parle" ? "joint" : "pas_joint";
        await tx.teamMemberDemande.updateMany({
          where: { id: e.demandeId, issue: "en_cours", campagneExclueAt: null },
          data:
            dem.rappelAxionAt === null
              ? { rappelAxionAt: maintenant, rappelAxionPar: a.s.userId, rappelAxionIssue: issue }
              : { rappelAxionIssue: issue },
        });
        if (e.souhait === "rien") {
          await tx.teamMemberDemande.updateMany({
            where: { id: e.demandeId, issue: "en_cours" },
            data: { issue: "sans_suite", issueAt: maintenant },
          });
        }
      }
      return { id: nouvelle, memberId: dem.memberId };
    });
    id = sorti.id;
    memberId = sorti.memberId;
  } catch (err) {
    return enRefus(err);
  }
  await trace(d, memberId, "demande.appel_corrige", a.s, {
    demandeId: e.demandeId,
    ligneId: id,
    remplaceId: idLigne.data,
  });
  d.revalider(cheminsARafraichir(e.demandeId, adminPath));
  return { ok: true, message: "Correction enregistrée.", ligneId: id };
}
