/**
 * Sources de la déduction de la Journée IA : LECTURE Prisma seulement, aucune écriture.
 * Rend les `JourneeCandidate` d'un client que la règle pure (`regle.ts`) évalue.
 *
 * Une « journée » = un devis Journée IA signé (`Devis.journeeIa`, statut `accepte` ou
 * `transforme_convention`). Sa date se lit dans cet ordre, le premier trouvé gagne :
 *   1. `GarantieJourneeIa.dateJournee` non archivée (date déjà validée par un humain) ;
 *   2. `AuditMission.dateDebut` d'une mission liée au devis, statut `realisee`, en jour de Paris ;
 *   3. `TrainingSession.dateDebut` d'une session liée au devis, statut `realisee`, en jour de Paris ;
 *   4. rien d'automatique : `dateJournee` nulle, l'admin la saisit à la main.
 * Une mission ou une session `planifiee` / `en_cours` / `reportee` / `annulee` ne compte pas.
 *
 * Client : même `clientId`, OU même `Client.siren` non nul (deux fiches d'une même entreprise).
 * Sans SIREN : `clientId` seul. Aucune extension au groupe (aucune donnée n'existe).
 *
 * Stub-safe : en build `stub.invalid` le proxy Prisma rend `null` / `[]` ; on rend alors `[]`.
 */
import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { JOURNEE_IA_TIER } from "@/content/pricing";
import { estReputeeAcceptee, type DonneesGarantie } from "@/lib/garantie-journee-ia/echeances";
import { parisDateISO } from "@/server/qualiopi/presence/time";
import type { JourneeCandidate } from "./regle";

export const STATUTS_DEVIS_JOURNEE_SIGNEE = ["accepte", "transforme_convention"] as const;

/** Le sous-ensemble de Prisma que les lectures utilisent (se mocke simplement). */
export type DbSources = Pick<
  typeof prisma,
  "client" | "devis" | "auditMission" | "trainingSession"
>;

const SIREN = /^\d{9}$/;

/** Un `@db.Date` (minuit UTC) → `AAAA-MM-JJ`. */
const jourDate = (d: Date): string => d.toISOString().slice(0, 10);

/** Prix HT de la ligne « Journée IA » d'un devis, ou `null` si aucune ligne ne la désigne. */
export function prixLigneJourneeIaCents(lignes: unknown): number | null {
  if (!Array.isArray(lignes)) return null;
  const motif = /journ[ée]e\s+ia/i;
  for (const l of lignes) {
    if (!l || typeof l !== "object") continue;
    const o = l as Record<string, unknown>;
    const code = [o.offreTierId, o.offreCode].some(
      (v) => typeof v === "string" && v.trim().toLowerCase() === JOURNEE_IA_TIER.id.toLowerCase(),
    );
    const designation = typeof o.designation === "string" ? o.designation : "";
    if (!code && !motif.test(designation)) continue;
    const q = typeof o.quantite === "number" ? o.quantite : 1;
    const pu = typeof o.prixUnitaireHtCents === "number" ? o.prixUnitaireHtCents : null;
    if (pu === null) continue;
    const total = Math.round(q * pu);
    return total > 0 ? total : null;
  }
  return null;
}

async function clientsDeLEntreprise(clientId: string, db: DbSources): Promise<string[]> {
  const client = await db.client.findUnique({ where: { id: clientId }, select: { siren: true } });
  if (!client) return [];
  const ids = new Set<string>([clientId]);
  if (client.siren && SIREN.test(client.siren)) {
    const memes = await db.client.findMany({
      where: { siren: client.siren },
      select: { id: true },
    });
    for (const c of memes) ids.add(c.id);
  }
  return [...ids];
}

function donneesGarantie(g: {
  dateJournee: Date;
  rapportRemisLe: Date | null;
  demandeRecueLe: Date | null;
  decision: string | null;
  decisionLe: Date | null;
  virementLe: Date | null;
}): DonneesGarantie {
  const decision =
    g.decision === "remboursement" || g.decision === "refus" || g.decision === "avoir"
      ? g.decision
      : null;
  return {
    dateJournee: jourDate(g.dateJournee),
    rapportRemisLe: g.rapportRemisLe ? jourDate(g.rapportRemisLe) : null,
    demandeRecueLe: g.demandeRecueLe ? jourDate(g.demandeRecueLe) : null,
    decision,
    decisionLe: g.decisionLe ? jourDate(g.decisionLe) : null,
    virementLe: g.virementLe ? jourDate(g.virementLe) : null,
  };
}

/**
 * Les journées d'un client, pour la règle. `aujourdhuiParis` (`AAAA-MM-JJ`) ne sert qu'à dire si
 * une demande de remboursement est réputée acceptée (état calculé, jamais écrit en base).
 * Ne lève jamais : une base absente ou en échec rend `[]` (aucune déduction proposée).
 */
export async function journeesDuClient(
  clientId: string,
  aujourdhuiParis: string,
  db: DbSources = prisma,
): Promise<JourneeCandidate[]> {
  try {
    const clientIds = await clientsDeLEntreprise(clientId, db);
    if (clientIds.length === 0) return [];

    const devisJournees = await db.devis.findMany({
      where: {
        clientId: { in: clientIds },
        journeeIa: true,
        statut: { in: [...STATUTS_DEVIS_JOURNEE_SIGNEE] },
      },
      select: {
        id: true,
        numero: true,
        lignes: true,
        montantTotalHtCents: true,
        garantiesJourneeIa: {
          where: { archiveLe: null },
          orderBy: { createdAt: "desc" },
          select: {
            prixHtCents: true,
            dateJournee: true,
            rapportRemisLe: true,
            demandeRecueLe: true,
            decision: true,
            decisionLe: true,
            virementLe: true,
          },
        },
        deductionsDeLaJournee: {
          where: { statut: "acquise", archiveLe: null },
          select: { devisId: true, devis: { select: { numero: true } } },
        },
      },
    });
    if (!devisJournees?.length) return [];

    const ids = devisJournees.map((d) => d.id);
    const [missions, sessions] = await Promise.all([
      db.auditMission.findMany({
        where: { devisId: { in: ids } },
        select: { devisId: true, statut: true, dateDebut: true },
      }),
      db.trainingSession.findMany({
        where: { devisId: { in: ids } },
        select: { devisId: true, statut: true, dateDebut: true },
      }),
    ]);

    return devisJournees.map((d): JourneeCandidate => {
      const garanties = d.garantiesJourneeIa ?? [];
      const garantie = garanties[0] ?? null;
      const mesMissions = (missions ?? []).filter((m) => m.devisId === d.id);
      const mesSessions = (sessions ?? []).filter((s) => s.devisId === d.id);

      const premier = (xs: Array<{ statut: string; dateDebut: Date }>): string | null => {
        const jours = xs
          .filter((x) => x.statut === "realisee")
          .map((x) => parisDateISO(x.dateDebut))
          .sort();
        return jours[0] ?? null;
      };

      let dateJournee: string | null = null;
      let origineDate: JourneeCandidate["origineDate"] = null;
      if (garantie) {
        dateJournee = jourDate(garantie.dateJournee);
        origineDate = "garantie";
      } else {
        const mission = premier(mesMissions);
        const session = premier(mesSessions);
        if (mission) {
          dateJournee = mission;
          origineDate = "mission";
        } else if (session) {
          dateJournee = session;
          origineDate = "session";
        }
      }
      // Plan § 2 : une mission planifiée, en cours, reportée ou annulée ne compte pas. Une garantie
      // (parfois préremplie depuis une mission à venir) ne suffit donc PAS à dire « tenue » :
      //  - des missions ou sessions sont liées : la journée est tenue si l'une d'elles est `realisee` ;
      //  - aucune n'est liée : la date saisie doit être passée (jour de Paris) ;
      //  - aucune date ni aucun lien : on ne sait pas, l'admin saisit la date (`date_inconnue`).
      const liens = [...mesMissions, ...mesSessions];
      const realisee =
        liens.length > 0
          ? liens.some((x) => x.statut === "realisee")
          : dateJournee === null || dateJournee <= aujourdhuiParis;

      const etats = garanties.map((g) => {
        const donnees = donneesGarantie(g);
        return {
          rembourse:
            donnees.decision === "remboursement" || estReputeeAcceptee(donnees, aujourdhuiParis),
          enCours: !donnees.decision && Boolean(donnees.demandeRecueLe),
          avoir: donnees.decision === "avoir",
        };
      });

      // Prix NET : une remise sur le devis de la journée ne se déduit pas (le client ne l'a pas
      // payée). On prend le plus bas du prix de la ligne et du total HT du devis.
      const prixLigneBrut = prixLigneJourneeIaCents(d.lignes);
      const totalNet = d.montantTotalHtCents > 0 ? d.montantTotalHtCents : null;
      const prixLigne =
        prixLigneBrut !== null && totalNet !== null
          ? Math.min(prixLigneBrut, totalNet)
          : (prixLigneBrut ?? totalNet);
      const prixGarantie = garantie && garantie.prixHtCents > 0 ? garantie.prixHtCents : null;
      const acquise = d.deductionsDeLaJournee?.[0] ?? null;

      return {
        journeeDevisId: d.id,
        numero: d.numero,
        dateJournee,
        origineDate,
        realisee,
        prixHtCents: prixLigne ?? prixGarantie,
        remboursee: etats.some((e) => e.rembourse),
        dejaDeduite: acquise ? { devisId: acquise.devisId, numero: acquise.devis.numero } : null,
        garantieEnCours: etats.some((e) => e.enCours && !e.rembourse),
        decisionAvoir: etats.some((e) => e.avoir),
      };
    });
  } catch (erreur) {
    // Jamais de levée (la création d'un devis ne doit pas tomber), mais jamais muet non plus :
    // une journée qui disparaît à la signature doit laisser une trace.
    Sentry.captureException(erreur, {
      tags: { module: "deduction-journee-ia", etape: "journees-du-client" },
    });
    return [];
  }
}
