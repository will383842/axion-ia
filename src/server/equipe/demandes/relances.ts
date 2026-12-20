// [E7b] Relances de l'entreprise après une demande faite depuis une page : J+2 puis J+7 ouvrés,
// puis plus rien. Elles partent au nom d'Axion-IA.com ; la personne de la page n'est jamais nommée.
//
// Passage planifié (jours ouvrés, 8 h UTC) lancé par le worker. Sans `server-only`, sans Next.
// Un marqueur (`relance1At`, `relance2At`) n'est posé QUE si la mise en file a réussi : sinon la
// relance est reprise au passage suivant. Un arrêt pose `relancesArreteesAt` et `relancesMotif`.

import type { MotifArret } from "@/lib/equipe/etat-rappel";
import { decryptPii } from "@/lib/pii-crypto";
import {
  ajouterJoursOuvresDemandes,
  estJourOuvreDemandes,
} from "@/lib/equipe/jours-ouvres-demandes";
import { prisma } from "@/lib/prisma";
import { estOpposee } from "@/server/email/opposition";
import { CLES_EQUIPE, lireInterrupteursEquipe } from "@/server/equipe/interrupteurs";
import { enqueueEmail } from "@/server/queue/queues";
import { ouvrirFenetresPages } from "./fenetre-page";

export const RELANCES_DEMANDE_PAGE = [
  { etape: "j2", joursOuvres: 2 },
  { etape: "j7", joursOuvres: 7 },
] as const;

const LOT = 200;
/**
 * Plafond d'ENVOIS par passage. Les arrêts n'y comptent pas, ni les lignes en erreur ou pas encore
 * échues. Au-delà, le passage s'arrête sans poser de marqueur : le passage suivant reprend, les
 * plus anciennes d'abord (tri `creeAt`, `id`).
 */
export const PLAFOND_ENVOIS_PAR_PASSAGE = 50;
/** Même valeur que `ENTITE_MESSAGE` (`src/lib/contact/accuse-attendu.ts`) : lien du journal d'envois. */
const ENTITE_SUBMISSION = "Submission";

type Db = Pick<typeof prisma, "teamMemberDemande" | "submission">;

export interface ResultatRelances {
  envoyees: number;
  arretees: number;
}

function recueLe(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  }).format(d);
}

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/**
 * Ligne `appel_v4` dont l'offre (heure limite à venir) ou l'option/essai (`appelJusquAt` à venir) est encore ouverte. Même ordre que
 * `etatRappel` : une reprise ou un contact de la personne la ferme ; une option ÉCHUE ne retient plus rien (exactement à l'heure = échu).
 */
function offreOuOptionOuverte(
  d: {
    regime?: string | null;
    appelEtat?: string | null;
    appelJusquAt?: Date | null;
    gardeJusquAt?: Date | null;
    repriseAt?: Date | null;
    rappelPersonneAt?: Date | null;
    rappelAxionIssue?: string | null;
  },
  maintenant: Date,
): boolean {
  // Même ordre qu'etatRappel : reprise, contact de la personne ou client joint par l'équipe passent avant.
  // « Pas joint » ne ferme rien : l'offre court toujours.
  if (
    d.regime !== "appel_v4" ||
    d.repriseAt ||
    d.rappelPersonneAt ||
    d.rappelAxionIssue === "joint"
  )
    return false;
  const t = maintenant.getTime();
  if (d.appelEtat === "option" || d.appelEtat === "essai") {
    return !!d.appelJusquAt && t < d.appelJusquAt.getTime();
  }
  return !d.appelEtat && !!d.gardeJusquAt && t < d.gardeJusquAt.getTime();
}

const JOUR_PARIS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Ligne `appel_v4` dont l'offre ou l'option vient de s'achever : la relance ne repart qu'à partir du premier jour ouvré (Paris)
 * APRÈS la fin de l'offre ou de l'option. Une reprise un vendredi soir repart le lundi.
 * Autres régimes : jamais retenue. Ne pose aucun arrêt.
 */
function repriseTropRecente(
  d: {
    regime?: string | null;
    appelEtat?: string | null;
    appelJusquAt?: Date | null;
    gardeJusquAt?: Date | null;
  },
  maintenant: Date,
): boolean {
  if (d.regime !== "appel_v4") return false;
  const fin =
    d.appelEtat === "option" || d.appelEtat === "essai"
      ? d.appelJusquAt
      : d.appelEtat
        ? null
        : d.gardeJusquAt;
  // Pas de fin connue, ou fin encore à venir (levée avant terme par l'équipe : l'ordre d'`etatRappel` s'applique) : rien à retenir.
  if (!fin || fin.getTime() > maintenant.getTime()) return false;
  const jourReprise = JOUR_PARIS.format(fin);
  return JOUR_PARIS.format(maintenant) < ajouterJoursOuvresDemandes(jourReprise, 1);
}

export async function passerRelancesDemandesPages(
  maintenant: Date,
  db: Db = prisma,
): Promise<ResultatRelances> {
  const resultat: ResultatRelances = { envoyees: 0, arretees: 0 };
  const jourOuvre = estJourOuvreDemandes(JOUR_PARIS.format(maintenant));
  // Journal sans donnée personnelle : une ligne par cause et par passage.
  let echecFileJournalise = false;
  let redisAbsentJournalise = false;
  // E9b : l'ouverture des fenêtres vient d'abord ; une erreur ici ne bloque jamais les relances.
  try {
    await ouvrirFenetresPages(maintenant);
  } catch (e) {
    console.error(
      "[equipe-fenetre] ouverture en échec :",
      (e as { code?: unknown })?.code ?? "erreur",
    );
  }
  try {
    const etat = (await lireInterrupteursEquipe([CLES_EQUIPE.relancesEntreprise]))[
      CLES_EQUIPE.relancesEntreprise
    ];
    // Interrupteur éteint : le passage sort sans lire la base. Les demandes reçues avant
    // l'allumage ne sont jamais relancées.
    if (!etat.actif || !etat.depuis) return resultat;

    // Parcours par pages jusqu'à épuisement : les demandes que personne n'a encore tenté d'appeler
    // restent dans le filtre (leurs arrêts doivent être enregistrés) et ne doivent pas occuper le
    // lot au détriment des suivantes. Pas de `cursor` + `skip` : une ligne arrêtée dans la page
    // précédente sort du filtre, et `skip: 1` sauterait alors une ligne valable. La page suivante
    // est une condition explicite sur (creeAt, id), après la dernière ligne lue.
    let dernier: { creeAt: Date; id: string } | undefined;
    for (;;) {
      const demandes = await db.teamMemberDemande.findMany({
        where: {
          relancesArreteesAt: null,
          relance2At: null,
          creeAt: { gte: etat.depuis },
          ...(dernier
            ? {
                OR: [
                  { creeAt: { gt: dernier.creeAt } },
                  { creeAt: dernier.creeAt, id: { gt: dernier.id } },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          submissionId: true,
          creeAt: true,
          relance1At: true,
          relance2At: true,
          rappelAxionAt: true,
          rappelAxionIssue: true,
          rappelPersonneAt: true,
          issue: true,
          calendlyEventId: true,
          regime: true,
          appelEtat: true,
          appelJusquAt: true,
          gardeJusquAt: true,
          repriseAt: true,
          repriseMotif: true,
        },
        orderBy: [{ creeAt: "asc" }, { id: "asc" }],
        take: LOT,
      });
      if (demandes.length === 0) break;
      const fin = demandes[demandes.length - 1]!;
      // Garde : la page doit finir strictement après la précédente dans l'ordre (creeAt, id).
      // Sinon le curseur n'avance pas (régression du filtre) : on s'arrête et on le trace, au lieu
      // de boucler sans fin dans le worker.
      if (
        dernier &&
        (fin.creeAt.getTime() < dernier.creeAt.getTime() ||
          (fin.creeAt.getTime() === dernier.creeAt.getTime() && fin.id <= dernier.id))
      ) {
        console.error("[relances-demandes-pages] curseur de pagination bloqué, passage interrompu");
        break;
      }
      dernier = { creeAt: fin.creeAt, id: fin.id };

      const subs = await db.submission.findMany({
        where: { id: { in: demandes.map((d) => d.submissionId) } },
        select: {
          id: true,
          status: true,
          deletedAt: true,
          contactEmail: true,
          submittedAt: true,
          details: true,
        },
      });
      const parId = new Map(subs.map((s) => [s.id, s]));

      for (const d of demandes) {
        const s = parId.get(d.submissionId);
        if (!s) continue;
        const suspendue = offreOuOptionOuverte(d, maintenant);
        const adresse = decryptPii(s.contactEmail) ?? "";
        const details = (s.details ?? {}) as Record<string, unknown>;

        let arret: MotifArret | null = null;
        if (d.calendlyEventId) arret = "visio";
        else if (d.rappelAxionIssue === "joint") arret = "joint";
        // L'apporteur a rappelé, ou la demande est close en console : plus de « on en parle ? ».
        else if (d.rappelPersonneAt) arret = "rappele";
        else if (d.issue && d.issue !== "en_cours") arret = "close";
        // Régime appel : demande attribuée par la console, ou close parce qu'un autre apporteur a réservé l'entreprise
        // (même lecture que `motifDeFin`, `etat-rappel.ts`) : plus aucune relance du client.
        else if (
          d.appelEtat === "close_autre" ||
          (d.regime === "appel_v4" && d.repriseMotif === "autre_declaration")
        )
          arret = "autre_apporteur";
        else if (
          d.regime === "appel_v4" &&
          (d.appelEtat === "attribuee" || d.appelEtat === "forcee")
        )
          arret = "attribuee";
        else if (details["reponduHorsCircuitAt"]) arret = "repondu_ailleurs";
        else if (s.status === "archived" || s.deletedAt) arret = "archivee";
        else if (adresse && (await estOpposee(adresse))) arret = "opposition";

        // Régime appel : tant qu'une offre ou une option est ouverte, seuls un contact déclaré, un client joint par
        // Axion-IA.com, un rendez-vous ou une opposition arrêtent ; le reste est sauté SANS arrêt (revu au passage suivant).
        // Le clic « Je prends » (`appelPrisAt`) n'est pas un contact : il n'arrête rien.
        if (suspendue && (!arret || !["visio", "joint", "rappele", "opposition"].includes(arret)))
          continue;
        if (arret) {
          const n = await db.teamMemberDemande.updateMany({
            where: { id: d.id, relancesArreteesAt: null },
            data: { relancesArreteesAt: maintenant, relancesMotif: arret },
          });
          if (n.count === 1) resultat.arretees += 1;
          continue;
        }
        // Jamais d'envoi un jour non ouvré (fériés français compris) : repris au premier jour ouvré. Les arrêts ci-dessus restent écrits.
        if (!jourOuvre) continue;
        // Personne n'a encore tenté d'appeler : pas de relance, ni marqueur ni motif ; réexaminée ensuite.
        if (!d.rappelAxionAt && !d.rappelPersonneAt) continue;
        if (!adresse) continue;
        // Régime appel : l'offre ou l'option vient de s'achever, la relance attend le premier jour ouvré suivant.
        if (repriseTropRecente(d, maintenant)) continue;

        const recue = s.submittedAt ?? d.creeAt;
        const [j2, j7] = RELANCES_DEMANDE_PAGE;
        let etape: "j2" | "j7" | null = null;
        if (!d.relance1At && ajouterJoursOuvresDemandes(recue, j2.joursOuvres) <= maintenant)
          etape = "j2";
        else if (
          d.relance1At &&
          !d.relance2At &&
          ajouterJoursOuvresDemandes(recue, j7.joursOuvres) <= maintenant &&
          // Premier appel tardif : j2 part tard ; j7 garde l'écart normal j2 → j7 depuis j2.
          ajouterJoursOuvresDemandes(d.relance1At, j7.joursOuvres - j2.joursOuvres) <= maintenant
        ) {
          etape = "j7";
        }
        if (!etape) continue;
        // Plafond atteint : on s'arrête sans marqueur, le passage suivant reprend ici.
        if (resultat.envoyees >= PLAFOND_ENVOIS_PAR_PASSAGE) return resultat;

        let r: { enqueued: boolean; garePourValidation?: boolean | undefined; retenu?: unknown };
        try {
          r = await enqueueEmail(
            "entreprise-demande-page-relance",
            adresse,
            "fr",
            { etape, submissionId: s.id, recueLe: recueLe(recue) },
            {
              jobId: `demande-page-relance-${etape}-${d.id}`,
              entityType: ENTITE_SUBMISSION,
              entityId: s.id,
            },
          );
        } catch (e) {
          // Pas de marqueur : la relance est reprise au passage suivant.
          if (!echecFileJournalise) {
            echecFileJournalise = true;
            console.error(
              "[relances-demandes-pages] mise en file en échec :",
              (e as { code?: unknown })?.code ?? "erreur",
            );
          }
          continue;
        }
        // Adresse retenue (rebond dur, mise à l'écart) : plus rien ne partira, on arrête les relances.
        if (!r.enqueued && !r.garePourValidation && r.retenu) {
          const n = await db.teamMemberDemande.updateMany({
            where: { id: d.id, relancesArreteesAt: null },
            data: { relancesArreteesAt: maintenant, relancesMotif: "retenu" },
          });
          if (n.count === 1) resultat.arretees += 1;
          continue;
        }
        // Rien n'est parti (Redis absent) : pas de marqueur, repris au passage suivant.
        if (!r.enqueued && !r.garePourValidation) {
          if (!redisAbsentJournalise) {
            redisAbsentJournalise = true;
            console.error("[relances-demandes-pages] file d'envoi indisponible (Redis absent)");
          }
          continue;
        }
        await db.teamMemberDemande.updateMany({
          where: { id: d.id },
          data: etape === "j2" ? { relance1At: maintenant } : { relance2At: maintenant },
        });
        resultat.envoyees += 1;
      }
      if (demandes.length < LOT) break;
    }
    return resultat;
  } catch (e) {
    if (codeAbsent(e)) return resultat;
    throw e;
  }
}
