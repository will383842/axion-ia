// [DEM-1i] File de rappel de la console : les demandes reçues depuis une page, triées par urgence.
//
// L'état de chaque carte se CALCULE (`etatRappel`) : rien n'est stocké. Les durées affichées sont
// celles d'Axion-IA.com (reste de la fenêtre offerte, durée de son tour). Aucun envoi, aucune
// alerte hors console.
import {
  clientAppeleNote,
  etatRappel,
  LIBELLES_MOTIF_ARRET,
  type LigneRappel,
  type MotifReprise,
} from "@/lib/equipe/etat-rappel";
import { libelleDureeOuvree } from "@/lib/equipe/libelles-duree";
import { minutesOuvreesEntre } from "@/lib/heures-ouvrees";
import { ajouterJoursOuvresDemandes, calendrierDemandes } from "@/lib/equipe/jours-ouvres-demandes";
import { prisma } from "@/lib/prisma";
import { hhMm, jjmm, LIBELLES_ISSUE, type IssueDemande } from "@/server/equipe/demandes/console";
import { JOB_ID_DEMANDE_VIA_PAGE } from "@/server/equipe/demandes/reprise";
import { lireTelephone } from "@/server/equipe/demandes/telephone-lisible";

type Db = Pick<
  typeof prisma,
  "teamMemberDemande" | "submission" | "teamMember" | "emailLog" | "apporteurAffectationForcee"
>;

export type PhaseCarte =
  "alerte" | "axion_maintenant" | "fenetre" | "relance" | "rappele" | "termine";
export type Picto = "triangle" | "telephone" | "horloge" | "enveloppe" | "coche" | "drapeau";
export type Ton = "destructive" | "warning" | "neutral" | "success";

export interface EntreeCarte {
  id: string;
  entreprise: string;
  prenom: string;
  lieu: string | null;
  recueAt: Date;
  rappelSouhaite: boolean;
  telephone: string | null;
  /** Le numéro existe mais n'a pas pu être lu : « Téléphone illisible », sans lien d'appel. */
  telephoneIllisible?: boolean;
  emailNonRemis: boolean;
  ligne: LigneRappel;
}

export interface CarteRappel {
  id: string;
  phase: PhaseCarte;
  ordre: number;
  picto: Picto;
  ton: Ton;
  etiquette: string;
  motif: string | null;
  /** Mesure d'Axion-IA.com seulement, ex. « en 1 h 20 ». */
  duree: string | null;
  entreprise: string;
  pageDe: string;
  recueLe: string;
  rappelSouhaite: boolean;
  telephone: string | null;
  telephoneIllisible: boolean;
  gestes: { reprendre: boolean; joint: boolean; pasJoint: boolean };
  tri: number;
  creeAt: Date;
}

const PRESENTATION: Record<PhaseCarte, { picto: Picto; ton: Ton }> = {
  alerte: { picto: "triangle", ton: "destructive" },
  axion_maintenant: { picto: "telephone", ton: "warning" },
  fenetre: { picto: "horloge", ton: "neutral" },
  relance: { picto: "enveloppe", ton: "neutral" },
  rappele: { picto: "coche", ton: "success" },
  termine: { picto: "drapeau", ton: "neutral" },
};

function parisJour(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
}

/** « demain » ou le nom du jour, pour une échéance qui n'est pas aujourd'hui. */
function jourRelatif(fin: Date, maintenant: Date): string | null {
  const jour = parisJour(fin);
  if (jour === parisJour(maintenant)) return null;
  if (jour === parisJour(new Date(maintenant.getTime() + 86_400_000))) return "demain";
  return new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "Europe/Paris" }).format(
    fin,
  );
}

function motifAxion(l: LigneRappel, e: EntreeCarte): string {
  if (l.regime === "appel_v4") {
    if (l.repriseMotif === "occupee_a_reception")
      return "Entreprise déjà suivie : demande rendue à l'équipe";
    if (l.appelPrisAt) return "Appel pas fait";
    return e.emailNonRemis ? `E-mail à ${e.prenom} non remis` : "Appel non pris";
  }
  if (l.regime && l.regime !== "garde_v3") return "Demande à traiter";
  if (l.repriseMotif === "appel_sans_offre") return "Demande à traiter";
  if (l.repriseMotif === "will") return "Repris en main par vous";
  if (l.repriseMotif === "sans_fenetre" || !l.fenetreRappelFinAt) {
    return `${e.prenom} n'a pas reçu les coordonnées`;
  }
  if (l.repriseMotif === "email_non_remis" || e.emailNonRemis)
    return `E-mail à ${e.prenom} non remis`;
  return `Fin de la fenêtre de ${e.prenom}`;
}

export function construireCarte(e: EntreeCarte, maintenant: Date): CarteRappel {
  const l = e.ligne;
  const s = etatRappel(l, { emailNonRemis: e.emailNonRemis, prenom: e.prenom }, maintenant);
  let etiquette = "";
  let motif: string | null = null;
  let duree: string | null = null;
  let gestes = { reprendre: false, joint: false, pasJoint: false };
  let tri = e.recueAt.getTime();

  switch (s.phase) {
    case "alerte":
      etiquette = `Client non recontacté depuis ${libelleDureeOuvree(s.minutesOuvreesTourAxion ?? 0)}`;
      motif = motifAxion(l, e);
      gestes = { reprendre: false, joint: true, pasJoint: true };
      tri = (s.debutTour ?? e.recueAt).getTime();
      break;
    case "axion_maintenant":
      etiquette = "Axion-IA.com doit rappeler MAINTENANT";
      motif = motifAxion(l, e);
      gestes = { reprendre: false, joint: true, pasJoint: true };
      tri = (s.debutTour ?? e.recueAt).getTime();
      break;
    case "fenetre": {
      const fin = s.finFenetre as Date;
      const jour = jourRelatif(fin, maintenant);
      etiquette = jour
        ? `À rappeler par ${e.prenom} · jusqu'à ${jour} ${hhMm(fin)}`
        : `À rappeler par ${e.prenom} · encore ${libelleDureeOuvree(s.minutesOuvreesRestantes ?? 0)}`;
      // « Reprendre la main » refuse tout régime autre que vide ou garde_v3 (pas de fenêtre de la personne) : pas proposé.
      gestes = {
        reprendre: !(l.regime && l.regime !== "garde_v3"),
        joint: true,
        pasJoint: true,
      };
      tri = fin.getTime();
      break;
    }
    case "relance": {
      etiquette = "Rappelé par Axion-IA.com · pas joint";
      if (s.sousEtat === "j7_envoyee" && l.relance2At) {
        motif = `Relance J+7 envoyée le ${jjmm(l.relance2At)} (la dernière)`;
      } else if (s.sousEtat === "j2_envoyee" && l.relance1At) {
        motif = `Relance J+2 envoyée le ${jjmm(l.relance1At)}`;
      } else {
        motif = `Relance J+2 prévue le ${jjmm(ajouterJoursOuvresDemandes(e.recueAt, 2))}`;
      }
      gestes = { reprendre: false, joint: true, pasJoint: false };
      tri = -e.recueAt.getTime();
      break;
    }
    case "rappele":
      if (s.rappelePar === "axion") {
        etiquette = "Rappelé par Axion-IA.com · joint";
        const debut = l.repriseAt ?? l.fenetreRappelFinAt ?? l.creeAt;
        if (l.rappelAxionAt) {
          duree = `en ${libelleDureeOuvree(minutesOuvreesEntre(debut, l.rappelAxionAt, calendrierDemandes))}`;
        }
      } else if (l.regime && l.regime !== "garde_v3") {
        etiquette = `Appel fait par ${e.prenom}`;
      } else {
        etiquette = `Rappelé par ${e.prenom}`;
      }
      tri = -e.recueAt.getTime();
      break;
    case "termine":
      if (s.motifFin === "visio") etiquette = "Terminé · visio réservée";
      else if (s.motifFin === "issue") {
        const i = LIBELLES_ISSUE[l.issue as IssueDemande] ?? l.issue;
        etiquette = `Terminé · ${i}`;
      } else if (s.motifFin === "relances_finies") etiquette = "Terminé · relances finies";
      else if (s.motifFin === "attribuee")
        etiquette = clientAppeleNote(l)
          ? "Attribuée à un apporteur"
          : "Attribuée à un apporteur · Appel du client non noté";
      else if (s.motifFin === "autre_apporteur")
        etiquette = "Terminé · entreprise réservée par un autre apporteur";
      else {
        const m =
          (LIBELLES_MOTIF_ARRET as Record<string, string>)[l.relancesMotif ?? ""] ??
          "motif non noté";
        etiquette = `Terminé · relances arrêtées (${m})`;
      }
      tri = -e.recueAt.getTime();
      break;
  }

  return {
    id: e.id,
    phase: s.phase,
    ordre: s.rang,
    ...PRESENTATION[s.phase],
    etiquette,
    motif,
    duree,
    entreprise: e.entreprise,
    pageDe: e.lieu ? `${e.prenom} · ${e.lieu}` : e.prenom,
    recueLe: `${jjmm(e.recueAt)} à ${hhMm(e.recueAt)}`,
    rappelSouhaite: e.rappelSouhaite,
    telephone: e.telephone,
    telephoneIllisible: e.telephoneIllisible === true && !e.telephone,
    gestes,
    tri,
    creeAt: l.creeAt,
  };
}

/** Par urgence, puis : tour le plus ancien d'abord (alerte, maintenant), échéance la plus proche (fenêtre), le plus récent d'abord (le reste). */
export function trierCartes(cartes: readonly CarteRappel[]): CarteRappel[] {
  return [...cartes].sort((a, b) => a.ordre - b.ordre || a.tri - b.tri);
}

export interface FileRappel {
  cartes: CarteRappel[];
  tuiles: { maintenant: number; nonRecontactes: number; fenetres: number };
}

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

const TRENTE_JOURS_MS = 30 * 86_400_000;

export async function lireFileRappel(maintenant: Date, db: Db = prisma): Promise<FileRappel> {
  try {
    const demandes = await db.teamMemberDemande.findMany({
      where: { creeAt: { gte: new Date(maintenant.getTime() - TRENTE_JOURS_MS) } },
      select: {
        id: true,
        submissionId: true,
        memberId: true,
        rappelSouhaite: true,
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
      orderBy: { creeAt: "desc" },
      take: 500,
    });
    if (demandes.length === 0)
      return { cartes: [], tuiles: { maintenant: 0, nonRecontactes: 0, fenetres: 0 } };

    const subs = await db.submission.findMany({
      where: { id: { in: demandes.map((d) => d.submissionId) } },
      select: { id: true, companyName: true, submittedAt: true, contactPhone: true },
    });
    const parSub = new Map(subs.map((s) => [s.id, s]));
    const membres = await db.teamMember.findMany({
      where: { id: { in: [...new Set(demandes.map((d) => d.memberId))] } },
      select: { id: true, firstName: true, locationLabel: true },
    });
    const parMembre = new Map(membres.map((m) => [m.id, m]));
    const logs = await db.emailLog.findMany({
      where: {
        jobId: { in: demandes.map((d) => `${JOB_ID_DEMANDE_VIA_PAGE}${d.id}`) },
        OR: [{ bouncedAt: { not: null } }, { status: { in: ["bounced", "failed"] } }],
      },
      select: { jobId: true },
    });
    const nonRemis = new Set(logs.map((x) => x.jobId));
    // Demandes attribuées par l'équipe (console), quel que soit leur régime : comptes seulement, aucun motif lu.
    const attribuees = new Set(
      (
        await db.apporteurAffectationForcee.findMany({
          where: { demandeId: { in: demandes.map((d) => d.id) } },
          select: { demandeId: true },
        })
      ).flatMap((a) => (a.demandeId ? [a.demandeId] : [])),
    );

    const cartes = demandes.map((d) => {
      const s = parSub.get(d.submissionId);
      const m = parMembre.get(d.memberId);
      const tel = lireTelephone(s?.contactPhone, "file-rappel");
      const ligne: LigneRappel = {
        informe: d.informe,
        creeAt: d.creeAt,
        transmiseAt: d.transmiseAt,
        fenetreRappelFinAt: d.fenetreRappelFinAt,
        rappelPersonneAt: d.rappelPersonneAt,
        repriseAt: d.repriseAt,
        repriseMotif: d.repriseMotif as MotifReprise | null,
        rappelAxionAt: d.rappelAxionAt,
        rappelAxionIssue: d.rappelAxionIssue as LigneRappel["rappelAxionIssue"],
        relance1At: d.relance1At,
        relance2At: d.relance2At,
        relancesMotif: d.relancesMotif,
        calendlyEventId: d.calendlyEventId,
        issue: d.issue,
        regime: d.regime,
        appelPrisAt: d.appelPrisAt,
        appelJusquAt: d.appelJusquAt,
        appelEtat: d.appelEtat,
        gardeJusquAt: d.gardeJusquAt,
        attribueeParEquipe: attribuees.has(d.id),
      };
      return construireCarte(
        {
          id: d.id,
          entreprise: s?.companyName?.trim() || "Entreprise non indiquée",
          prenom: m?.firstName ?? "la personne",
          lieu: m?.locationLabel ?? null,
          recueAt: s?.submittedAt ?? d.creeAt,
          rappelSouhaite: d.rappelSouhaite,
          telephone: tel.telephone,
          telephoneIllisible: tel.illisible,
          emailNonRemis: nonRemis.has(`${JOB_ID_DEMANDE_VIA_PAGE}${d.id}`),
          ligne,
        },
        maintenant,
      );
    });

    const nombre = (p: PhaseCarte) => cartes.filter((c) => c.phase === p).length;
    return {
      cartes: trierCartes(cartes),
      tuiles: {
        maintenant: nombre("axion_maintenant") + nombre("alerte"),
        nonRecontactes: nombre("alerte"),
        fenetres: nombre("fenetre"),
      },
    };
  } catch (e) {
    if (codeAbsent(e))
      return { cartes: [], tuiles: { maintenant: 0, nonRecontactes: 0, fenetres: 0 } };
    throw e;
  }
}
