// Alertes Telegram (salon Clients) d'une demande venue de la page d'un collaborateur :
//  1. à la reprise par Axion-IA.com, selon son motif : `echeance` (la fenêtre de suivi interne, 240 minutes ouvrées,
//     est écoulée sans rappel), `email_non_remis` (l'e-mail à la personne a rebondi ou échoué avant la fin de la
//     fenêtre) ou `garde_echue` (l'heure limite de l'offre de priorité est passée) ;
//  2. si Axion-IA.com n'a toujours pas recontacté la personne 2 heures ouvrées après la reprise (phase « alerte »).
//  Motif `sans_fenetre` (demande sans fenêtre de rappel, reprise datée de la réception) : pas d'étape 1, seulement 2.
// En plus de la pastille console. Une fois chacune : la clé d'idempotence est dans `alerter` (Redis, 7 jours),
// libérée si l'envoi échoue (reprise au passage suivant) ; on ne regarde que les reprises des 5 derniers jours.
// JAMAIS bloquant : toute erreur est avalée, mais signalée à Sentry (nom d'étape + nom d'erreur, rien d'autre).
// Si l'envoi Telegram échoue sur 3 passages de suite : trace Sentry + signalement « Incidents » (suivi-echecs-alertes).
// Aucune coordonnée : prénom de la personne, entreprise, lien.
// Appelé par le worker (`demandes-reprise`) après `passerRepriseDemandes` ; sans `server-only`.
import { alerterDemandeNonRappelee } from "@/features/apporteurs-reseau/alerte-telegram";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { adminPath } from "@/lib/admin-path";
import { etatRappel, type LigneRappel, type MotifReprise } from "@/lib/equipe/etat-rappel";
import { SITE_URL } from "@/lib/site-url";
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { cloreEchecsAlertes, suivreEchecsAlertes, type IssueAlerte } from "./suivi-echecs-alertes";

const LOT = 200;
// 5 jours civils : la seconde alerte (120 min ouvrées après la reprise) peut tomber 88 h plus tard après un
// long week-end férié (jeudi 24/12 18 h → lundi 28/12 10 h). La clé Redis dure 7 jours : aucun doublon.
const FENETRE_REPRISES_MS = 5 * 86_400_000;
// ⛔ JAMAIS `appel_echu` : les alertes du régime appel sont celles de `alertes-appel.ts` (clés `appel-uN:<id>`). Verrouillé
// par `alertes-appel-motifs.spec.ts`.
export const MOTIFS_ALERTES = ["echeance", "email_non_remis", "sans_fenetre"];
// `sans_fenetre` : reprise datée de la réception, pas d'échéance de la fenêtre interne : on saute l'étape `reprise`.

type Db = Pick<typeof prisma, "teamMemberDemande" | "submission" | "teamMember">;

export interface ResultatAlertes {
  reprise: number;
  nonRecontacte: number;
}

export async function passerAlertesDemandes(
  maintenant: Date,
  db: Db = prisma,
  alerter: typeof alerterDemandeNonRappelee = alerterDemandeNonRappelee,
  suivre: typeof suivreEchecsAlertes = suivreEchecsAlertes,
  clore: typeof cloreEchecsAlertes = cloreEchecsAlertes,
): Promise<ResultatAlertes> {
  const resultat: ResultatAlertes = { reprise: 0, nonRecontacte: 0 };
  const issues: IssueAlerte[] = [];
  try {
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.fenetreRappel, db as typeof prisma))) {
      // Passage éteint : un incident en cours est clos en silence (pas de « rétabli » trompeur au rallumage).
      try {
        await clore();
      } catch (e) {
        signalerErreurReseau("demandes-alertes : clôture de l'état d'échec", e);
      }
      return resultat;
    }
    const lignes = await db.teamMemberDemande.findMany({
      where: {
        repriseAt: { gte: new Date(maintenant.getTime() - FENETRE_REPRISES_MS), lte: maintenant },
        repriseMotif: { in: MOTIFS_ALERTES },
        rappelPersonneAt: null,
        rappelAxionAt: null,
        calendlyEventId: null,
        issue: "en_cours",
      },
      select: {
        id: true,
        submissionId: true,
        memberId: true,
        informe: true,
        creeAt: true,
        transmiseAt: true,
        fenetreRappelFinAt: true,
        rappelPersonneAt: true,
        repriseAt: true,
        repriseMotif: true,
        rappelAxionAt: true,
        rappelAxionIssue: true,
        relance1At: true,
        relance2At: true,
        relancesMotif: true,
        calendlyEventId: true,
        issue: true,
        regime: true,
        appelPrisAt: true,
        appelJusquAt: true,
        appelEtat: true,
        gardeJusquAt: true,
      },
      orderBy: { repriseAt: "asc" },
      take: LOT,
    });
    if (lignes.length === 0) return resultat;

    const [subs, membres] = await Promise.all([
      db.submission.findMany({
        where: { id: { in: lignes.map((l) => l.submissionId) } },
        select: { id: true, companyName: true },
      }),
      db.teamMember.findMany({
        where: { id: { in: [...new Set(lignes.map((l) => l.memberId))] } },
        select: { id: true, firstName: true },
      }),
    ]);
    const parSub = new Map(subs.map((s) => [s.id, s]));
    const parMembre = new Map(membres.map((m) => [m.id, m]));

    for (const l of lignes) {
      if (l.repriseMotif === "appel_echu") continue;
      try {
        const ligne: LigneRappel = {
          informe: l.informe,
          creeAt: l.creeAt,
          transmiseAt: l.transmiseAt,
          fenetreRappelFinAt: l.fenetreRappelFinAt,
          rappelPersonneAt: l.rappelPersonneAt,
          repriseAt: l.repriseAt,
          repriseMotif: l.repriseMotif as MotifReprise | null,
          rappelAxionAt: l.rappelAxionAt,
          rappelAxionIssue: l.rappelAxionIssue as LigneRappel["rappelAxionIssue"],
          relance1At: l.relance1At,
          relance2At: l.relance2At,
          relancesMotif: l.relancesMotif,
          calendlyEventId: l.calendlyEventId,
          issue: l.issue,
          regime: l.regime,
          appelPrisAt: l.appelPrisAt,
          appelJusquAt: l.appelJusquAt,
          appelEtat: l.appelEtat,
          gardeJusquAt: l.gardeJusquAt,
        };
        const phase = etatRappel(ligne, { emailNonRemis: false, prenom: "" }, maintenant).phase;
        if (phase !== "axion_maintenant" && phase !== "alerte") continue;
        const base = {
          demandeId: l.id,
          prenomPersonne: parMembre.get(l.memberId)?.firstName?.trim() || "la personne",
          entreprise: parSub.get(l.submissionId)?.companyName?.trim() || "l'entreprise",
          lienConsole: `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `collaborateurs/demandes/${l.id}`)}`,
        };
        if (l.repriseMotif !== "sans_fenetre") {
          const s1 = await alerter({
            ...base,
            etape: "reprise",
            motif: l.repriseMotif === "email_non_remis" ? "email_non_remis" : "echeance",
          });
          issues.push(s1);
          if (s1 === "envoye") resultat.reprise += 1;
        }
        if (phase === "alerte") {
          const s2 = await alerter({ ...base, etape: "non_recontacte" });
          issues.push(s2);
          if (s2 === "envoye") resultat.nonRecontacte += 1;
        }
      } catch (e) {
        // Jamais bloquant : la ligne sera revue au passage suivant. Signalée sans donnée personnelle.
        issues.push("echec");
        signalerErreurReseau("demandes-alertes : ligne", e);
      }
    }
  } catch (e) {
    // Jamais bloquant. Table ou colonne absente (worker en avance sur la migration) : sans bruit.
    const code = (e as { code?: unknown } | null)?.code;
    if (code !== "P2021" && code !== "P2022") signalerErreurReseau("demandes-alertes : passage", e);
  }
  try {
    await suivre(issues);
  } catch (e) {
    signalerErreurReseau("demandes-alertes : suivi des échecs", e);
  }
  return resultat;
}
