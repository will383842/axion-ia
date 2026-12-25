/**
 * Envoi du résumé du jour des demandes (salon Clients, Telegram, SANS son). Le texte est dans `resume-du-jour-texte.ts`.
 *
 * Appelé par le passage `demandes-reprise` (toutes les 5 minutes), APRÈS les alertes d'appel. Aucun cron, aucune file,
 * aucune migration : la fenêtre (jours ouvrés, 9 h inclus à 12 h exclu, heure de Paris) décide si ce passage est le bon.
 * Après 12 h, rien n'est rattrapé : jamais de résumé d'un jour passé.
 *
 *  · Une seule clé par jour de Paris, `resume-demandes-<AAAA-MM-JJ>`, posée AVANT l'envoi par `alerterUrgent`
 *    (« en cours » 120 s, puis « envoyé » 7 jours) et libérée seulement sur échec certain. Trois passages = un envoi.
 *  · Échec d'envoi : compté EN BASE (`teamMemberEvent` `demande.resume_echec` {jour}). Au 3e échec, ou tout de suite si
 *    Telegram n'est pas configuré, le MÊME texte part par l'alerte e-mail interne existante (`alerte-demande-client`),
 *    une seule fois (jobId stable, relu dans EmailLog avant la mise en file).
 *  · Redis indisponible : même choix que `alertes-appel.ts` : rien n'est parti de manière vérifiable, donc on n'envoie
 *    que dans le premier passage de la fenêtre (9 h 00 à 9 h 04), ce qui fait un message et non un toutes les 5 minutes.
 *  · Rien du tout (aucune écriture, une seule lecture : l'interrupteur, en cache) si l'interrupteur de l'offre de priorité
 *    (`equipe.garde_demandes`, celui qui décide du régime des demandes) est éteint, même si une ligne `appel_v4` est ouverte.
 *  · Délai dépassé à l'envoi : résultat INCONNU (le message est peut-être parti), pas un échec : aucun second canal, la
 *    journée est marquée traitée. Seul un refus net du canal garde le repli par e-mail, qui marque aussi la journée traitée.
 *  · Lectures BORNÉES, par comptage côté base (une requête de totaux, une de cinq noms). Seule exception : le repérage
 *    des demandes de test, qui repose sur des champs chiffrés : au plus 2 000 lignes lues, 500 identifiants écartés.
 *  · Colonne ou table absente, ou toute erreur de lecture : sortie silencieuse avec un code (`erreur`), jamais bloquant.
 *
 * Aucune donnée personnelle : des totaux globaux (jamais par apporteur) ; seuls le nom de l'ENTREPRISE et le prénom du
 * collaborateur dont la page l'a reçue situent une demande « toujours pas appelée ». Jamais de nom, téléphone, e-mail
 * d'une personne cliente, ni de note libre. Demandes effacées, de test et doublons exclues. Sans `server-only`.
 */
import { alerterUrgent, type StatutUrgent } from "@/features/apporteurs-reseau/alerte-telegram";
import { REGIME_APPEL_V4 } from "@/features/apporteurs-reseau/option-appel";
import { adminPath } from "@/lib/admin-path";
import { destinataireAlertesClients } from "@/lib/destinataires-internes";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { formatParisDateTime } from "@/server/notifications/format";
import { enqueueEmail } from "@/server/queue/queues";

import { estSoumissionDeTest } from "./garde-test";
import { partiesParis } from "./qui-appelle";
import {
  cleResume,
  doitPartirResume,
  periodeResume,
  texteResumeDuJour,
  type DemandeNonAppelee,
  type DonneesResume,
} from "./resume-du-jour-texte";

export const ACTION_RESUME_ECHEC = "demande.resume_echec";
/** Nombre d'échecs d'envoi (comptés en base) après lequel l'e-mail interne de repli part. */
export const SEUIL_ECHECS_RESUME = 3;
/** Un envoi Telegram qui dépasse ce délai est compté comme un échec. */
export const DELAI_TELEGRAM_RESUME_MS = 10_000;
/** Redis indisponible : seul le premier passage de la fenêtre (9 h 00 à 9 h 04) peut envoyer. */
export const MINUTES_SANS_GARDE = 5;
/** Lignes lues au plus pour repérer les demandes de test, et identifiants écartés au plus. */
export const PLAFOND_REPERAGE_TEST = 2000;
export const PLAFOND_ECARTEES = 500;
const NOMS_LUS = 5;

export const jobIdRepliResume = (jour: string): string => `resume-demandes-repli-${jour}`;

type Db = Pick<
  typeof prisma,
  "$queryRaw" | "teamMemberDemande" | "teamMemberEvent" | "emailLog" | "siteSetting"
>;

export interface DependancesResume {
  alerter: typeof alerterUrgent;
  enfiler: typeof enqueueEmail;
  delaiTelegramMs: number;
}

export const DEPENDANCES_RESUME: DependancesResume = {
  alerter: alerterUrgent,
  enfiler: enqueueEmail,
  delaiTelegramMs: DELAI_TELEGRAM_RESUME_MS,
};

export type StatutResume =
  /** Pas un jour ouvré, ou hors de 9 h à 12 h : aucune lecture. */
  | "hors_fenetre"
  /** Interrupteur éteint : une lecture (l'interrupteur) au plus, aucune écriture, aucun envoi. */
  | "eteint"
  | "envoye"
  | "deja_envoye"
  | "en_cours"
  /** Redis indisponible et hors du premier passage : rien n'est parti. */
  | "sans_garde"
  | "echec"
  /** Délai dépassé à l'envoi : le message est peut-être parti. Aucun nouvel essai, aucun repli ce jour-là. */
  | "inconnu"
  /** Échec compté ; le repli par e-mail est parti (ou l'était déjà). */
  | "repli"
  /** Lecture impossible (colonne absente, base en erreur) : sortie silencieuse. */
  | "erreur";

export interface ResultatResume {
  statut: StatutResume;
}

// Mémoire du processus : le jour de Paris déjà traité (envoyé ou vu comme déjà envoyé). Évite de relire la base aux
// passages suivants. Perdue au redémarrage : au pire une lecture de plus, jamais un second envoi (la clé Redis tient).
let jourTraite: string | null = null;
/** Pour les tests. */
export function oublierJourTraite(): void {
  jourTraite = null;
}

const lienConsole = (sous: string): string =>
  `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", sous)}`;

const nomErreur = (e: unknown): string => (e instanceof Error ? e.name : "erreur");

function signaler(etape: string, e: unknown): void {
  // Nom d'étape et nom d'erreur seulement : aucune donnée personnelle.
  console.error(`[resume-du-jour] ${etape} non terminé (${nomErreur(e)})`);
}

/** Aucune écriture : une seule lecture, celle de l'interrupteur (en cache). Éteint = rien d'autre n'est lu. */
async function doitTravailler(db: Db): Promise<boolean> {
  return interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes, db as typeof prisma);
}

interface LigneTest {
  id: string;
  nom: string | null;
  email: string | null;
}

/**
 * Demandes de test à écarter. Nom et e-mail sont CHIFFRÉS : seul un déchiffrement en mémoire peut les repérer. Lecture
 * bornée ; jamais interpolés ni gardés : seuls les identifiants sortent.
 */
async function demandesDeTest(db: Db, debut: Date): Promise<string[]> {
  const lignes = await db.$queryRaw<LigneTest[]>`
    SELECT d.id::text AS id, s.contact_name AS nom, s.contact_email::text AS email
    FROM team_member_demandes d
    JOIN submissions s ON s.id = d.submission_id
    WHERE d.regime = ${REGIME_APPEL_V4}
      AND s.deleted_at IS NULL
      AND ((d.issue = 'en_cours' AND d.rappel_axion_at IS NULL AND d.calendly_event_id IS NULL)
           OR d.cree_at >= ${debut} OR d.reprise_at >= ${debut})
    ORDER BY d.cree_at DESC
    LIMIT ${PLAFOND_REPERAGE_TEST}`;
  return lignes
    .filter((l) => estSoumissionDeTest({ contactName: l.nom, contactEmail: l.email }))
    .map((l) => l.id)
    .slice(0, PLAFOND_ECARTEES);
}

interface Totaux {
  a_appeler: bigint | number;
  chez: bigint | number;
  fin_proche: Date | null;
  recues: bigint | number;
  appelees: bigint | number;
  essais: bigint | number;
  passees: bigint | number;
  non_appelees: bigint | number;
}

interface LigneNom {
  entreprise: string | null;
  prenom: string | null;
  depuis: Date | null;
}

/** Les données du résumé : comptage côté base, aucune ligne de personne relue. */
export async function lireDonneesResume(maintenant: Date, db: Db = prisma): Promise<DonneesResume> {
  const { debut, fin } = periodeResume(maintenant);
  const ecartees = await demandesDeTest(db, debut);
  const aucune = ecartees.length === 0;
  // Un tableau vide ne s'écrit pas en SQL typé : on passe un identifiant nul à la place (jamais présent).
  const exclues = aucune ? ["00000000-0000-0000-0000-000000000000"] : ecartees;

  const [t] = await db.$queryRaw<Totaux[]>`
    WITH l AS (
      SELECT d.*
      FROM team_member_demandes d
      JOIN submissions s ON s.id = d.submission_id
      WHERE d.regime = ${REGIME_APPEL_V4}
        AND s.deleted_at IS NULL
        AND d.id <> ALL(${exclues}::uuid[])
    ), o AS (
      SELECT * FROM l
      WHERE issue = 'en_cours' AND rappel_axion_at IS NULL AND calendly_event_id IS NULL
        -- Close parce qu'un autre apporteur a réservé l'entreprise : terminée, rien à appeler.
        AND appel_etat IS DISTINCT FROM 'close_autre'
        -- Attribuée à un apporteur par la console : terminée pour l'équipe.
        AND appel_etat IS DISTINCT FROM 'attribuee'
        AND appel_etat IS DISTINCT FROM 'forcee'
    )
    SELECT
      (SELECT count(*) FROM o WHERE reprise_at IS NOT NULL) AS a_appeler,
      (SELECT count(*) FROM o WHERE reprise_at IS NULL AND appel_etat IN ('option', 'essai')) AS chez,
      (SELECT min(appel_jusqu_at) FROM o
         WHERE reprise_at IS NULL AND appel_etat IN ('option', 'essai')) AS fin_proche,
      (SELECT count(*) FROM l
         WHERE issue <> 'doublon' AND cree_at >= ${debut} AND cree_at < ${fin}) AS recues,
      (SELECT count(DISTINCT a.demande_id) FROM team_member_demande_appels a
         WHERE a.demande_id IN (SELECT id FROM l WHERE issue <> 'doublon')
           AND a.nature = 'contact' AND a.auteur = 'apporteur'
           AND a.declare_at >= ${debut} AND a.declare_at < ${fin}
           AND NOT EXISTS (SELECT 1 FROM team_member_demande_appels r WHERE r.remplace_id = a.id)) AS appelees,
      (SELECT count(*) FROM o WHERE reprise_at IS NULL AND appel_etat = 'essai') AS essais,
      (SELECT count(*) FROM l
         WHERE issue <> 'doublon' AND reprise_at >= ${debut} AND reprise_at < ${fin}) AS passees,
      (SELECT count(*) FROM o d WHERE d.cree_at < ${fin} AND NOT EXISTS (
         SELECT 1 FROM team_member_demande_appels c
         WHERE c.demande_id = d.id AND c.nature = 'contact'
           AND NOT EXISTS (SELECT 1 FROM team_member_demande_appels r WHERE r.remplace_id = c.id))) AS non_appelees`;
  if (!t) throw new Error("totaux illisibles");

  const noms = await db.$queryRaw<LigneNom[]>`
    SELECT s.company_name AS entreprise, m.first_name AS prenom, d.cree_at AS depuis
    FROM team_member_demandes d
    JOIN submissions s ON s.id = d.submission_id
    LEFT JOIN team_members m ON m.id = d.member_id
    WHERE d.regime = ${REGIME_APPEL_V4}
      AND s.deleted_at IS NULL
      AND d.id <> ALL(${exclues}::uuid[])
      AND d.issue = 'en_cours' AND d.rappel_axion_at IS NULL AND d.calendly_event_id IS NULL
      AND d.cree_at < ${fin}
      AND NOT EXISTS (
        SELECT 1 FROM team_member_demande_appels c
        WHERE c.demande_id = d.id AND c.nature = 'contact'
          AND NOT EXISTS (SELECT 1 FROM team_member_demande_appels r WHERE r.remplace_id = c.id))
    ORDER BY d.cree_at ASC, d.id ASC
    LIMIT ${NOMS_LUS}`;

  const nonAppelees: DemandeNonAppelee[] = noms.map((n) => ({
    entreprise: n.entreprise ?? "",
    collaborateur: n.prenom,
    depuis: n.depuis,
  }));
  return {
    aAppeler: Number(t.a_appeler),
    chezCollaborateur: Number(t.chez),
    finLaPlusProche: t.fin_proche,
    recues: Number(t.recues),
    appeleesParCollaborateur: Number(t.appelees),
    essaisEnCours: Number(t.essais),
    passeesAAxion: Number(t.passees),
    nonAppelees,
    nonAppeleesTotal: Number(t.non_appelees),
    lienAAppeler: lienConsole("collaborateurs/demandes"),
    lienTout: lienConsole("collaborateurs/demandes"),
  };
}

/** « inconnu » : le délai est dépassé, on ne sait pas si le message est parti (ce n'est pas un échec). */
async function envoyerBorne(
  dep: DependancesResume,
  arg: Parameters<typeof alerterUrgent>[0],
): Promise<StatutUrgent | "inconnu"> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      dep.alerter(arg),
      new Promise<"inconnu">((resolve) => {
        minuteur = setTimeout(() => resolve("inconnu"), dep.delaiTelegramMs);
      }),
    ]);
  } catch {
    return "echec";
  } finally {
    if (minuteur) clearTimeout(minuteur);
  }
}

/** E-mail interne de repli : le MÊME texte, une seule fois par jour (jobId stable, relu dans EmailLog). */
async function envoyerRepli(
  db: Db,
  dep: DependancesResume,
  jour: string,
  texte: string,
): Promise<"parti" | "deja_parti" | "non_parti"> {
  const jobId = jobIdRepliResume(jour);
  const vu = await db.emailLog.findFirst({ where: { jobId }, select: { id: true } });
  if (vu) return "deja_parti";
  const r = await dep.enfiler(
    "alerte-demande-client",
    destinataireAlertesClients(),
    "fr",
    {
      canal: "resume-demandes",
      typeDemande: "Résumé du jour des demandes non parti sur Telegram",
      nom: "",
      collaborateur: "",
      recuLe: formatParisDateTime(new Date()),
      lignes: texte.split("\n").filter((x) => x.trim() !== ""),
      consoleUrl: lienConsole("collaborateurs/demandes"),
    },
    { jobId, entityType: "ResumeDemandes", entityId: jour, clientId: null },
  );
  return r.enqueued === true ? "parti" : "non_parti";
}

export async function passerResumeDuJour(
  maintenant: Date,
  db: Db = prisma,
  dep: DependancesResume = DEPENDANCES_RESUME,
): Promise<ResultatResume> {
  // Hors fenêtre : aucune lecture, aucune écriture.
  if (!doitPartirResume(maintenant)) return { statut: "hors_fenetre" };
  const jour = partiesParis(maintenant).jour;
  if (jourTraite === jour) return { statut: "deja_envoye" };
  try {
    if (!(await doitTravailler(db))) return { statut: "eteint" };

    let donnees: DonneesResume;
    try {
      donnees = await lireDonneesResume(maintenant, db);
    } catch (e) {
      // Colonne ou table absente (worker en avance sur la migration), base en erreur : sortie silencieuse.
      signaler("lecture", e);
      return { statut: "erreur" };
    }
    const texte = texteResumeDuJour(donnees, maintenant);

    const p = partiesParis(maintenant);
    const premierPassage = p.heure === 9 && p.minute < MINUTES_SANS_GARDE;
    const statut = await envoyerBorne(dep, {
      cle: cleResume(maintenant),
      texte,
      etape: "resume-demandes",
      groupe: "clients",
      silencieux: true,
      refuserSansGarde: !premierPassage,
    });

    if (statut === "envoye" || statut === "deja_envoye") {
      jourTraite = jour;
      return { statut };
    }
    if (statut === "inconnu") {
      // Peut-être parti : jamais le même résumé par un second canal. Code seul au journal, aucune donnée personnelle.
      jourTraite = jour;
      console.error("[resume-du-jour] envoi-inconnu delai-depasse");
      return { statut };
    }
    if (statut === "en_cours" || statut === "sans_garde") return { statut };

    // Échec : compté EN BASE. Au-delà du seuil on cesse d'écrire (le repli est parti ou part à ce passage).
    let echecs = await db.teamMemberEvent.count({
      where: { action: ACTION_RESUME_ECHEC, details: { path: ["jour"], equals: jour } },
    });
    if (statut === "echec" && echecs < SEUIL_ECHECS_RESUME) {
      await db.teamMemberEvent.create({
        data: { action: ACTION_RESUME_ECHEC, actor: "systeme", details: { jour } },
      });
      echecs += 1;
    }
    if (statut === "non_configure" || echecs >= SEUIL_ECHECS_RESUME) {
      const repli = await envoyerRepli(db, dep, jour, texte);
      if (repli !== "non_parti") {
        jourTraite = jour;
        return { statut: "repli" };
      }
    }
    return { statut: "echec" };
  } catch (e) {
    signaler("passage", e);
    return { statut: "erreur" };
  }
}
