/**
 * [DEM-1f] Ancien régime (remplacé par l'offre de priorité, interrupteur `equipe.fenetre_rappel`) : l'application ouvre la fenêtre de rappel interne (240 minutes ouvrées, `finFenetreRappel`) à l'envoi de l'e-mail #7,
 * ou, quand il n'y a pas de fenêtre, donne tout de suite la main à Axion-IA.com.
 *
 * Tout est conditionné par l'interrupteur `equipe.fenetre_rappel` : éteint, rien n'est écrit.
 * Ne fait jamais : aucun e-mail, aucun message, aucune alerte. Jamais bloquant : la demande est déjà
 * écrite. `repriseAt` d'une demande sans fenêtre vaut sa réception.
 */
import { HORS_REGIME_APPEL } from "@/features/apporteurs-reseau/option-appel";
import { prisma } from "@/lib/prisma";
import { finFenetreRappel } from "@/lib/equipe/fenetre-rappel";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

const FUSEAU = "Europe/Paris";

function cleJourParis(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSEAU,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * Fin de fenêtre pour l'e-mail, heure de Paris : « aujourd'hui à 14 h 05 » si c'est le jour de
 * l'envoi, sinon toujours la date (« lundi 14 décembre à 12 h 30 ») : un e-mail se lit plus tard.
 */
export function libelleFinFenetre(fin: Date, maintenant: Date): string {
  const heure = new Intl.DateTimeFormat("fr-FR", {
    timeZone: FUSEAU,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(fin);
  const v = (t: string) => heure.find((p) => p.type === t)?.value ?? "";
  const hhmm = `${v("hour")} h ${v("minute")}`;
  if (cleJourParis(fin) === cleJourParis(maintenant)) return `aujourd'hui à ${hhmm}`;
  const jour = new Intl.DateTimeFormat("fr-FR", {
    timeZone: FUSEAU,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(fin);
  return `${jour} à ${hhmm}`;
}

/** Fin de fenêtre et libellé pour une transmission à `transmiseAt` ; `null` si le calcul échoue. */
export function calculerFenetre(transmiseAt: Date): { fin: Date; libelle: string } | null {
  try {
    if (Number.isNaN(transmiseAt.getTime())) return null;
    const fin = finFenetreRappel(transmiseAt);
    if (Number.isNaN(fin.getTime())) return null;
    return { fin, libelle: libelleFinFenetre(fin, transmiseAt) };
  } catch {
    // Erreur de calendrier : aucune fenêtre posée (l'appelant donne la main à Axion-IA.com).
    return null;
  }
}

/** Faux si l'interrupteur est éteint ou illisible. */
export async function fenetreRappelActive(): Promise<boolean> {
  try {
    return await interrupteurEquipeActif(CLES_EQUIPE.fenetreRappel);
  } catch {
    return false;
  }
}

/**
 * Pas de fenêtre : le tour d'Axion-IA.com commence à la réception. Idempotent (conditionné par
 * `repriseAt: null` et aucun rappel noté) ; l'événement n'est écrit que si une ligne a changé.
 * Sortie silencieuse sur toute erreur (dont `P2022` : colonne pas encore migrée).
 */
export async function reprendreSansFenetre(
  ligne: { id: string; memberId: string },
  recueAt: Date,
  actif?: boolean,
): Promise<void> {
  try {
    if (!(actif ?? (await fenetreRappelActive()))) return;
    const n = await prisma.teamMemberDemande.updateMany({
      where: {
        id: ligne.id,
        repriseAt: null,
        rappelPersonneAt: null,
        rappelAxionAt: null,
        ...HORS_REGIME_APPEL,
      },
      data: { repriseAt: recueAt, repriseMotif: "sans_fenetre", reprisePar: "systeme" },
    });
    if (n.count !== 1) return;
    try {
      await prisma.teamMemberEvent.create({
        data: {
          memberId: ligne.memberId,
          action: "demande.reprise",
          actor: "systeme",
          details: { demandeId: ligne.id, motif: "sans_fenetre" },
        },
      });
    } catch {
      // La trace manque, la reprise est écrite : on ne défait rien.
    }
  } catch {
    console.error("[equipe-demande] reprise sans fenêtre non écrite");
  }
}
