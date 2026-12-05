/**
 * Signaux de fin de prestation (chantier « Avis », lot L16, plan §7 C10/C11).
 *
 * Le seul signal historique était « devis marqué livré ». Ce balayage LIT l'état (il n'écrit rien
 * dans la formation, la facturation ni la planification) et crée, via `demanderAvisClient`, la
 * demande de la prestation terminée. L'envoi (J+3, relance J+10) reste fait par le balayage
 * des invitations ; ce service ne fait que créer les lignes.
 *
 *   1. session de formation (ou mission d'audit) `realisee` — y compris posée par la clôture
 *      automatique : on lit l'état, pas l'événement ;
 *   2. (devis `livreAt` : déjà branché par `marquerDevisLivreAction`) ;
 *   3. à défaut, date de fin PRÉVUE dépassée, prestation encore `planifiee`/`en_cours` (jamais
 *      annulée, jamais reportée, jamais remplacée par une session de report) ;
 *   4. à défaut de toute date, facture FINALE entièrement payée (lecture seule : aucune
 *      règle de calcul de la facturation n'est touchée).
 *   Coaching : UNE demande par accompagnement (contrat si la séance en a un, sinon devis, sinon
 *   la séance seule).
 *
 * Garde-fous (testés, ils rougissent si l'un saute) :
 *   · interrupteur des demandes clients éteint → AUCUNE lecture de prestation, aucune écriture ;
 *   · aucune rétroactivité : la date du signal doit être ≥ la date d'allumage (filtrée dans la
 *     requête ET revérifiée ici ET par `demanderAvisClient`) ;
 *   · fenêtre de 30 jours : une prestation terminée depuis plus longtemps n'est pas sollicitée
 *     par le balayage (le bouton manuel reste possible) ;
 *   · une seule demande par prestation : devis et session partagent la clé `Devis/<id>` ;
 *   · une demande par adresse sur 90 jours : portée par `demanderAvisClient`.
 */

import { prisma } from "@/lib/prisma";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { JOUR_MS } from "@/lib/reviews/demandes-avis";
import { offreDepuisDevis, type SignalFinPrestation } from "@/lib/reviews/demandes";
import { lireReglageDemandes } from "./demandes-reglages";
import { demanderAvisClient, ecarterParCle, type IssueDemandeClient } from "./invitations-clients";

/** Une prestation terminée depuis plus longtemps n'est pas sollicitée automatiquement. */
export const FENETRE_SIGNAL_JOURS = 30;
const LIMITE = 200;

export type TypePrestation =
  "TrainingSession" | "AuditMission" | "CoachingContract" | "CoachingSession" | "FactureFormation";

export interface CandidatFin {
  readonly entiteType: string;
  readonly entiteId: string;
  readonly signal: SignalFinPrestation;
  readonly dateSignal: Date;
  readonly email: string | null;
  readonly prenom: string | null;
  readonly entreprise: string | null;
  readonly journeeIa: boolean;
}

export interface BilanSignaux {
  etat: "ok" | "eteint" | "erreur";
  creees: number;
  dejaDemandees: number;
  refusees: number;
  ecartees: number;
}

interface ClientLu {
  contactEmail: string | null;
  contactPrenom: string | null;
  raisonSociale: string | null;
  type: string | null;
}

/** Clé de dédoublonnage : la prestation vendue (le devis) quand il existe, sinon la prestation. */
export function cleDePrestation(
  type: TypePrestation,
  id: string,
  devisId: string | null,
): { entiteType: string; entiteId: string } {
  return devisId ? { entiteType: "Devis", entiteId: devisId } : { entiteType: type, entiteId: id };
}

function adresseUtilisable(chiffree: string | null | undefined): string | null {
  if (!chiffree) return null;
  try {
    const e = decryptPii(chiffree);
    return e && isDecryptedEmailUsable(e) ? e : null;
  } catch {
    return null;
  }
}

function candidat(
  type: TypePrestation,
  id: string,
  devis: { id: string; journeeIa: boolean } | null,
  signal: SignalFinPrestation,
  dateSignal: Date,
  client: ClientLu | null,
  emailRepli: string | null = null,
  repliEnPremier = false,
): CandidatFin {
  const cle = cleDePrestation(type, id, devis?.id ?? null);
  const contact = adresseUtilisable(client?.contactEmail);
  // M04 (coaching) : le bénéficiaire d'abord, le contact du devis à défaut.
  const email = repliEnPremier ? (emailRepli ?? contact) : (contact ?? emailRepli);
  return {
    ...cle,
    signal,
    dateSignal,
    email,
    prenom: client?.contactPrenom ?? null,
    entreprise: client?.type === "entreprise" ? (client.raisonSociale ?? null) : null,
    journeeIa: devis?.journeeIa ?? false,
  };
}

const CLIENT_SELECT = {
  contactEmail: true,
  contactPrenom: true,
  raisonSociale: true,
  type: true,
} as const;
/**
 * Un avoir n'a JAMAIS de `devisId` (il est rattaché par `avoirDeId`, cf. `facture-libre.ts`) : il
 * n'apparaît donc jamais dans `devis.facturesFormation`. On lit les avoirs non annulés de chaque
 * facture du devis ; un seul suffit à écarter la prestation (client remboursé = pas sollicité).
 */
const AVOIRS_VIVANTS = {
  where: { statut: { not: "annulee" } },
  select: { id: true },
  take: 1,
} as const;
const DEVIS_SELECT = {
  id: true,
  journeeIa: true,
  facturesFormation: { select: { avoirs: AVOIRS_VIVANTS } },
} as const;

/** Vrai si une facture du devis (quel que soit son statut) porte un avoir non annulé. */
export function devisRembourse(
  devis: { facturesFormation?: ReadonlyArray<{ avoirs?: ReadonlyArray<unknown> }> } | null,
): boolean {
  return !!devis?.facturesFormation?.some((x) => (x.avoirs?.length ?? 0) > 0);
}

interface Fenetre {
  readonly debut: Date;
  readonly fin: Date;
}

/** Fenêtre de dates admissibles : jamais avant l'allumage, jamais avant 30 jours. */
export function fenetreSignal(depuis: Date, maintenant: Date): Fenetre {
  const plancher = new Date(maintenant.getTime() - FENETRE_SIGNAL_JOURS * JOUR_MS);
  return { debut: depuis.getTime() > plancher.getTime() ? depuis : plancher, fin: maintenant };
}

/**
 * Un devis qui porte plusieurs sessions (ou missions) n'est pas terminé tant qu'une autre est
 * encore à venir : on ne sollicite pas le client au milieu de sa prestation.
 */
export function devisEncoreEnCours(
  autres: ReadonlyArray<{ id: string; statut: string; dateFin: Date }>,
  courante: string,
  maintenant: Date,
): boolean {
  return autres.some(
    (a) =>
      a.id !== courante &&
      (a.statut === "planifiee" || a.statut === "en_cours") &&
      a.dateFin.getTime() > maintenant.getTime(),
  );
}

// ─── Lecture des prestations terminées (lecture seule) ────────────────────────────────────────

async function sessionsTerminees(f: Fenetre): Promise<CandidatFin[]> {
  const lignes = await prisma.trainingSession.findMany({
    where: {
      statut: { in: ["realisee", "planifiee", "en_cours"] },
      dateFin: { gte: f.debut, lte: f.fin },
      interEntreprises: false,
      clientId: { not: null },
      sessionRemplacement: { none: {} },
    },
    orderBy: { dateFin: "desc" },
    take: LIMITE * 2,
    select: {
      id: true,
      statut: true,
      dateFin: true,
      devis: {
        select: {
          ...DEVIS_SELECT,
          sessions: { select: { id: true, statut: true, dateFin: true } },
        },
      },
      client: { select: CLIENT_SELECT },
    },
  });
  return lignes
    .filter(
      (s) =>
        !s.devis ||
        (!devisRembourse(s.devis) && !devisEncoreEnCours(s.devis.sessions, s.id, f.fin)),
    )
    .map((s) =>
      candidat(
        "TrainingSession",
        s.id,
        s.devis,
        s.statut === "realisee" ? "session_realisee" : "fin_prevue_depassee",
        s.dateFin,
        s.client,
      ),
    );
}

async function missionsTerminees(f: Fenetre): Promise<CandidatFin[]> {
  const lignes = await prisma.auditMission.findMany({
    where: {
      statut: { in: ["realisee", "planifiee", "en_cours"] },
      dateFin: { gte: f.debut, lte: f.fin },
      clientId: { not: null },
    },
    orderBy: { dateFin: "desc" },
    take: LIMITE * 2,
    select: {
      id: true,
      statut: true,
      dateFin: true,
      devis: {
        select: {
          ...DEVIS_SELECT,
          auditMissions: { select: { id: true, statut: true, dateFin: true } },
        },
      },
      client: { select: CLIENT_SELECT },
    },
  });
  return lignes
    .filter(
      (m) =>
        !m.devis ||
        (!devisRembourse(m.devis) && !devisEncoreEnCours(m.devis.auditMissions, m.id, f.fin)),
    )
    .map((m) =>
      candidat(
        "AuditMission",
        m.id,
        m.devis,
        m.statut === "realisee" ? "session_realisee" : "fin_prevue_depassee",
        m.dateFin,
        m.client,
      ),
    );
}

/** Séance de coaching hors contrat : une séance = un accompagnement. */
async function coachingsSimples(f: Fenetre): Promise<CandidatFin[]> {
  const lignes = await prisma.coachingSession.findMany({
    where: {
      statut: { in: ["realisee", "planifiee"] },
      coachingContractId: null,
      dateSeance: { gte: f.debut, lte: f.fin },
    },
    orderBy: { dateSeance: "desc" },
    take: LIMITE * 2,
    select: {
      id: true,
      statut: true,
      dateSeance: true,
      dateSeanceFin: true,
      beneficiaireEmail: true,
      devis: {
        select: {
          ...DEVIS_SELECT,
          coachingSessions: {
            select: { id: true, statut: true, dateSeance: true, dateSeanceFin: true },
          },
        },
      },
      client: { select: CLIENT_SELECT },
    },
  });
  const sortie: CandidatFin[] = [];
  for (const s of lignes) {
    const date = s.dateSeanceFin ?? s.dateSeance;
    if (date.getTime() < f.debut.getTime() || date.getTime() > f.fin.getTime()) continue;
    // M04 : une demande par accompagnement, à la DERNIÈRE séance du devis. Tant qu'une autre
    // séance du même devis est à venir, le client est au milieu de son accompagnement.
    if (devisRembourse(s.devis)) continue;
    if (
      s.devis &&
      devisEncoreEnCours(
        s.devis.coachingSessions.map((k) => ({
          id: k.id,
          statut: k.statut,
          dateFin: k.dateSeanceFin ?? k.dateSeance,
        })),
        s.id,
        f.fin,
      )
    )
      continue;
    const repli =
      s.beneficiaireEmail && isDecryptedEmailUsable(s.beneficiaireEmail)
        ? s.beneficiaireEmail
        : null;
    sortie.push(
      candidat(
        "CoachingSession",
        s.id,
        s.devis,
        s.statut === "realisee" ? "session_realisee" : "fin_prevue_depassee",
        date,
        s.client,
        repli,
        true,
      ),
    );
  }
  return sortie;
}

/**
 * Contrat de coaching : l'accompagnement est terminé quand le nombre de séances prévu est réalisé,
 * ou, à défaut, quand sa durée contractuelle est écoulée (séances réalisées au moins une).
 */
async function contratsCoachingTermines(f: Fenetre): Promise<CandidatFin[]> {
  const contrats = await prisma.coachingContract.findMany({
    where: { dateSigneeAt: { not: null }, clientId: { not: null } },
    orderBy: { dateSigneeAt: "desc" },
    take: LIMITE * 2,
    select: {
      id: true,
      dateSigneeAt: true,
      dureeContratMois: true,
      nbSeancesMax: true,
      client: { select: CLIENT_SELECT },
      sessions: {
        select: {
          statut: true,
          dateSeance: true,
          dateSeanceFin: true,
          beneficiaireEmail: true,
          devis: { select: DEVIS_SELECT },
        },
      },
    },
  });
  const sortie: CandidatFin[] = [];
  for (const c of contrats) {
    const faites = c.sessions.filter((s) => s.statut === "realisee");
    if (faites.length === 0) continue;
    const derniere = faites
      .map((s) => (s.dateSeanceFin ?? s.dateSeance).getTime())
      .reduce((a, b) => Math.max(a, b));
    const devis = c.sessions.find((s) => s.devis)?.devis ?? null;
    if (c.sessions.some((s) => devisRembourse(s.devis))) continue;
    // M04 : bénéficiaire de la dernière séance réalisée, contact du client à défaut.
    const derniereFaite = faites.reduce((a, b) =>
      (b.dateSeanceFin ?? b.dateSeance).getTime() >= (a.dateSeanceFin ?? a.dateSeance).getTime()
        ? b
        : a,
    );
    const repli =
      derniereFaite.beneficiaireEmail && isDecryptedEmailUsable(derniereFaite.beneficiaireEmail)
        ? derniereFaite.beneficiaireEmail
        : null;
    if (c.nbSeancesMax != null && c.nbSeancesMax > 0 && faites.length >= c.nbSeancesMax) {
      // Même fenêtre de 30 jours que les autres signaux : jamais avant l'allumage ni trop ancien.
      if (derniere < f.debut.getTime() || derniere > f.fin.getTime()) continue;
      sortie.push(
        candidat(
          "CoachingContract",
          c.id,
          devis,
          "session_realisee",
          new Date(derniere),
          c.client,
          repli,
          true,
        ),
      );
      continue;
    }
    if (c.dureeContratMois != null && c.dateSigneeAt) {
      const fin = new Date(c.dateSigneeAt);
      fin.setMonth(fin.getMonth() + c.dureeContratMois);
      // Jamais annulée/reportée : une séance encore planifiée après la fin = accompagnement en cours.
      const enCours = c.sessions.some((s) => s.statut === "planifiee");
      if (!enCours && fin.getTime() >= f.debut.getTime() && fin.getTime() <= f.fin.getTime()) {
        sortie.push(
          candidat(
            "CoachingContract",
            c.id,
            devis,
            "fin_prevue_depassee",
            fin,
            c.client,
            repli,
            true,
          ),
        );
      }
    }
  }
  return sortie;
}

/**
 * Un devis est « soldé et payé » quand, avoirs déduits, il est facturé jusqu'au dernier centime ET
 * qu'aucune facture (hors avoir) n'est restée impayée. Même calcul que `planifierFacturationDevis`
 * (`facture-libre-pur.ts`) : total HT = Σ quantité × prix unitaire HT des lignes du devis,
 * restant = total − facturé (non annulé, avoirs négatifs inclus). Au moindre doute (lignes
 * illisibles, total nul, sur-facturation) : faux, donc aucune sollicitation.
 */
export function devisSoldeEtPaye(
  lignesDevis: unknown,
  factures: ReadonlyArray<{
    statut: string;
    montantHtCents: number;
    avoirDeId: string | null;
    avoirs?: ReadonlyArray<unknown>;
  }>,
): boolean {
  // Un avoir non annulé sur n'importe quelle facture : client remboursé, jamais sollicité.
  if (factures.some((x) => (x.avoirs?.length ?? 0) > 0)) return false;
  if (!Array.isArray(lignesDevis) || lignesDevis.length === 0) return false;
  let total = 0;
  for (const l of lignesDevis as Array<{ quantite?: unknown; prixUnitaireHtCents?: unknown }>) {
    if (typeof l?.quantite !== "number" || typeof l?.prixUnitaireHtCents !== "number") return false;
    total += Math.round(l.quantite * l.prixUnitaireHtCents);
  }
  if (!Number.isFinite(total) || total <= 0) return false;
  const vivantes = factures.filter((x) => x.statut !== "annulee");
  const dejaFacture = vivantes.reduce((acc, x) => acc + x.montantHtCents, 0);
  if (total - dejaFacture !== 0) return false;
  return vivantes.every((x) => x.avoirDeId !== null || x.statut === "payee");
}

/** Facture FINALE entièrement payée d'une prestation qui n'a AUCUNE date (aucune session, mission, séance). */
async function facturesFinalesPayees(f: Fenetre): Promise<CandidatFin[]> {
  const lignes = await prisma.factureFormation.findMany({
    where: {
      statut: "payee",
      paidAt: { gte: f.debut, lte: f.fin },
      sessionId: null,
      coachingContractId: null,
      auditMissionId: null,
      enrollmentId: null,
      avoirDeId: null,
      // Payée puis remboursée : un avoir (non annulé) l'annule, le client n'est pas sollicité.
      avoirs: { none: { statut: { not: "annulee" } } },
      estImportee: false,
      clientId: { not: null },
    },
    orderBy: { paidAt: "desc" },
    take: LIMITE * 2,
    select: {
      id: true,
      paidAt: true,
      devisId: true,
      client: { select: CLIENT_SELECT },
      avoirs: { where: { statut: { not: "annulee" } }, select: { id: true }, take: 1 },
      devis: {
        select: {
          id: true,
          journeeIa: true,
          lignes: true,
          sessions: { select: { id: true }, take: 1 },
          auditMissions: { select: { id: true }, take: 1 },
          coachingSessions: { select: { id: true }, take: 1 },
          // Toutes les factures du devis (même annulées) : un avoir vivant sur l'une d'elles écarte.
          facturesFormation: {
            select: {
              id: true,
              statut: true,
              montantHtCents: true,
              avoirDeId: true,
              avoirs: AVOIRS_VIVANTS,
            },
          },
        },
      },
    },
  });
  const sortie: CandidatFin[] = [];
  for (const l of lignes) {
    if (!l.paidAt) continue;
    if (l.avoirs.length) continue;
    const d = l.devis;
    if (d) {
      // Une prestation datée est traitée par ses propres signaux ; un devis encore partiellement
      // facturé ou payé (acompte seul, solde à venir ou impayé, avoir) n'est pas « finale ».
      if (d.sessions.length || d.auditMissions.length || d.coachingSessions.length) continue;
      if (devisRembourse(d) || !devisSoldeEtPaye(d.lignes, d.facturesFormation)) continue;
    }
    sortie.push(
      candidat(
        "FactureFormation",
        l.id,
        d ? { id: d.id, journeeIa: d.journeeIa } : null,
        "facture_payee",
        l.paidAt,
        l.client,
      ),
    );
  }
  return sortie;
}

// ─── Balayage ─────────────────────────────────────────────────────────────────────────────────

/** Toutes les prestations terminées de la fenêtre (lecture seule) ; sert au balayage et à la liste « sans demande ». */
export async function lireCandidatsFin(f: Fenetre): Promise<CandidatFin[]> {
  const lots = await Promise.all([
    sessionsTerminees(f),
    missionsTerminees(f),
    coachingsSimples(f),
    contratsCoachingTermines(f),
    facturesFinalesPayees(f),
  ]);
  return lots.flat();
}

export interface DepsSignaux {
  readonly maintenant?: Date;
}

export async function balayerSignauxFinPrestation(deps: DepsSignaux = {}): Promise<BilanSignaux> {
  const maintenant = deps.maintenant ?? new Date();
  const bilan: BilanSignaux = { etat: "ok", creees: 0, dejaDemandees: 0, refusees: 0, ecartees: 0 };
  // Build GitHub Actions (ADR 0026) : la base n'existe pas, on ne la lit même pas.
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return { ...bilan, etat: "eteint" };
  const reglage = await lireReglageDemandes("clients");
  // Éteint = on ne lit RIEN : pas de requête sur les prestations, aucune écriture.
  if (!reglage.actif || reglage.depuis === null) return { ...bilan, etat: "eteint" };
  const depuis = reglage.depuis;
  const f = fenetreSignal(depuis, maintenant);

  try {
    const lots = [await lireCandidatsFin(f)];
    const vus = new Set<string>();
    const aTraiter: CandidatFin[] = [];
    for (const c of lots.flat()) {
      // Garde de non-rétroactivité, revérifiée sur la valeur lue (la requête filtre déjà).
      if (c.dateSignal.getTime() < depuis.getTime()) {
        bilan.ecartees++;
        continue;
      }
      const cle = `${c.entiteType}:${c.entiteId}`;
      if (vus.has(cle)) continue;
      vus.add(cle);
      aTraiter.push(c);
    }

    // Les prestations déjà demandées (ou écartées) ne repassent pas.
    const deja = await prisma.reviewInvitation.findMany({
      where: {
        publicCible: "client",
        entiteId: { in: aTraiter.map((c) => c.entiteId) },
      },
      select: { entiteType: true, entiteId: true },
    });
    const connues = new Set(deja.map((d) => `${d.entiteType}:${d.entiteId}`));

    let n = 0;
    for (const c of aTraiter) {
      if (connues.has(`${c.entiteType}:${c.entiteId}`)) {
        bilan.dejaDemandees++;
        continue;
      }
      if (n++ >= LIMITE) break;
      let r: IssueDemandeClient;
      try {
        r = await demanderAvisClient(
          {
            entiteType: c.entiteType,
            entiteId: c.entiteId,
            signal: c.signal,
            dateSignal: c.dateSignal,
            email: c.email,
            prenom: c.prenom,
            entreprise: c.entreprise,
            offre: offreDepuisDevis({ journeeIa: c.journeeIa }),
            creePar: "automatique",
          },
          maintenant,
        );
      } catch {
        bilan.refusees++;
        continue;
      }
      if (r.statut === "creee") bilan.creees++;
      else if (r.statut === "deja_demandee") bilan.dejaDemandees++;
      else bilan.refusees++;
    }
    return bilan;
  } catch (err) {
    console.error(
      "[avis] signaux de fin de prestation en échec :",
      err instanceof Error ? err.name : "inconnue",
    );
    return { ...bilan, etat: "erreur" };
  }
}

/**
 * Envoi à la main depuis « Prestations sans demande » pour une prestation qui n'a pas de devis
 * (session, mission, coaching, facture seule). Mêmes garde-fous que le balayage ; la date du
 * signal vaut « maintenant » (comme le bouton de la fiche devis).
 */
export async function demanderAvisPourPrestation(
  entiteType: string,
  entiteId: string,
  emailManuel: string | null,
  maintenant: Date = new Date(),
): Promise<IssueDemandeClient | { statut: "refusee"; raison: "prestation_introuvable" }> {
  const f = { debut: new Date(maintenant.getTime() - 365 * JOUR_MS), fin: maintenant };
  const c = (await lireCandidatsFin(f)).find(
    (x) => x.entiteType === entiteType && x.entiteId === entiteId,
  );
  if (!c) return { statut: "refusee", raison: "prestation_introuvable" };
  return demanderAvisClient(
    {
      entiteType: c.entiteType,
      entiteId: c.entiteId,
      signal: "manuel",
      dateSignal: maintenant,
      email: emailManuel?.trim() || c.email,
      prenom: c.prenom,
      entreprise: c.entreprise,
      offre: offreDepuisDevis({ journeeIa: c.journeeIa }),
      creePar: "console",
    },
    maintenant,
  );
}

/**
 * « Ne pas solliciter » pour une prestation SANS devis (session, mission, séance, contrat, facture
 * seule) : le même geste que pour un devis, par la clé de la prestation, avant que le balayage ne
 * crée la demande (remise contre témoignage, litige…). Sans migration.
 */
export async function ecarterPrestationSansDevis(
  entiteType: string,
  entiteId: string,
  motif: "remise_temoignage" | "client_refuse" | "litige" | "autre",
  creePar: string | null,
  maintenant: Date = new Date(),
): Promise<"ecartee" | "deja_traitee" | "introuvable"> {
  const f = { debut: new Date(maintenant.getTime() - 365 * JOUR_MS), fin: maintenant };
  const c = (await lireCandidatsFin(f)).find(
    (x) => x.entiteType === entiteType && x.entiteId === entiteId,
  );
  if (!c) return "introuvable";
  return ecarterParCle({
    entiteType: c.entiteType,
    entiteId: c.entiteId,
    email: c.email,
    dateExperience: c.dateSignal,
    motif,
    creePar,
    maintenant,
  });
}
