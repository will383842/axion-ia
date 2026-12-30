/**
 * Les SEULS gestes de la console sur les carnets, chacun sur un clic d'administrateur et journalisé
 * sans nom ni coordonnée. Rien ne s'efface tout seul.
 *
 * - « Effacer des carnets » : la personne qui le demande (contrat, article 7.9.5). Par e-mail, la
 *   console ne reçoit qu'un nombre. Par téléphone, un numéro est souvent partagé : elle voit le nom noté
 *   et l'entreprise de chaque fiche trouvée, et n'efface que celles que l'administrateur coche.
 * - Fin de contrat (article 7.9.6) : la copie ou l'effacement, au choix de l'apporteur. Refusés tant que
 *   le contrat n'est pas résilié.
 * - Envoi en échec : le relancer. Aucune saisie n'est lue.
 *
 * Ne dépend pas de l'interrupteur du carnet : un droit s'exerce même carnet éteint.
 */

import { prisma } from "@/lib/prisma";
import { copiesAuNumero, viderCopiesTransmises, viderListeEtCarnet } from "@/lib/rgpd-erase";
import { journaliser } from "@/server/journal/journaliser";

import {
  apporteursDontLeCarnetContient,
  fichesDuNumero,
  type EmpreintesPersonne,
} from "./comptage";
import { construireCsvCarnet } from "./export-csv";
import { lireCarnetEntier } from "./service";
import { FIGEE } from "./transmission";

/** Écrite APRÈS l'effacement : c'est elle que l'apporteur lit. */
const EFFACE_SUR_DEMANDE = "apporteur.carnet.efface_sur_demande";
/** Écrite AVANT : sans trace, rien n'est effacé. */
const EFFACEMENT_DEMANDE = "apporteur.carnet.effacement_demande";

/** Trace exigée AVANT le geste : sans trace, rien n'est fait. Jamais de saisie dans `changes`. */
async function tracer(
  adminUserId: string,
  apporteurId: string,
  action: string,
  changes: Record<string, string> = {},
) {
  await journaliser(
    prisma,
    {
      action,
      targetType: "ApporteurReseau",
      targetId: apporteurId,
      changes,
      session: { userId: adminUserId },
    },
    { exiger: true },
  );
}

/**
 * Efface la personne de tous les carnets : les fiches à son adresse, et parmi les fiches de son numéro
 * les SEULES cochées (`fiches`), revérifiées ici. Rend le nombre de carnets touchés.
 */
export async function effacerDesCarnets(
  adminUserId: string,
  personne: EmpreintesPersonne & { readonly fiches?: readonly string[] },
): Promise<number> {
  return prisma.$transaction(
    async (tx) => {
      // Un geste à la fois : le second, une fois le premier fini, ne trouve plus rien à annoncer.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('carnets:effacement-demande', 0))`;
      const trouvees = (await fichesDuNumero(personne)).fiches;
      const cochees = trouvees.filter((f) => personne.fiches?.includes(f.id));
      const parAdresse = await apporteursDontLeCarnetContient({
        emailHash: personne.emailHash ?? null,
      });
      const apporteurs = [...new Set([...parAdresse, ...cochees.map((f) => f.apporteurId)])];
      for (const id of apporteurs) await tracer(adminUserId, id, EFFACEMENT_DEMANDE);
      if (personne.emailHash) await viderListeEtCarnet({ emailHash: personne.emailHash });
      for (const f of cochees) {
        if (!f.copieSeule) {
          await viderListeEtCarnet({ apporteurId: f.apporteurId, id: f.id });
          continue;
        }
        // La fiche porte un autre numéro : seules les copies à CE numéro partent.
        const copies = await copiesAuNumero({
          phoneHash: personne.phoneHash!,
          nom: personne.nom ?? "",
        });
        await viderCopiesTransmises({
          id: { in: copies.filter((c) => c.interlocuteurId === f.id).map((c) => c.id) },
        });
      }
      for (const id of apporteurs) await tracer(adminUserId, id, EFFACE_SUR_DEMANDE);
      return apporteurs.length;
    },
    { maxWait: 10_000, timeout: 60_000 },
  );
}

/** Les effacements demandés par des personnes, pour en informer l'apporteur dans son espace. */
export async function datesDesEffacementsDemandes(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<Date[]> {
  const lignes = await prisma.activityLog.findMany({
    where: {
      action: EFFACE_SUR_DEMANDE,
      targetId: apporteurId,
      createdAt: { gt: new Date(maintenant.getTime() - 90 * 86_400_000) },
    },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { createdAt: true },
  });
  return lignes.map((l) => l.createdAt);
}

export interface EtatCarnetConsole {
  readonly contratTermine: boolean;
  /** Le carnet a encore quelque chose à remettre ou à effacer. */
  readonly aDesDonnees: boolean;
  /** Envois refusés pour de bon : la date du geste et le code du refus, sans aucune saisie. */
  readonly envoisEnEchec: readonly { id: string; creeLe: Date; code: string }[];
}

async function contratTermine(apporteurId: string): Promise<boolean> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { resilieAt: true },
  });
  return Boolean(a?.resilieAt);
}

export async function etatDuCarnetPourLaConsole(apporteurId: string): Promise<EtatCarnetConsole> {
  const termine = await contratTermine(apporteurId);
  const lignes = termine
    ? await prisma.apporteurListe.count({ where: { apporteurId, effaceLe: null } })
    : 0;
  // Contrat terminé : plus aucun envoi ne part, il n'y a rien à relancer.
  const echecs = termine
    ? []
    : await prisma.apporteurTransmission.findMany({
        where: {
          apporteurId,
          etat: "a_envoyer",
          effaceLe: null,
          dernierCode: { startsWith: FIGEE },
        },
        orderBy: { creeLe: "asc" },
        select: { id: true, creeLe: true, dernierCode: true },
      });
  return {
    contratTermine: termine,
    aDesDonnees: lignes > 0,
    envoisEnEchec: echecs.map((e) => ({
      id: e.id,
      creeLe: e.creeLe,
      code: (e.dernierCode ?? "").slice(FIGEE.length),
    })),
  };
}

/** Le fichier du carnet à remettre à l'apporteur ; `null` tant que le contrat n'est pas résilié. */
export async function copieDuCarnet(
  adminUserId: string,
  apporteurId: string,
): Promise<string | null> {
  if (!(await contratTermine(apporteurId))) return null;
  const carnet = await lireCarnetEntier(apporteurId);
  await tracer(adminUserId, apporteurId, "apporteur.carnet.copie_remise");
  return construireCsvCarnet(carnet);
}

export async function effacerCarnetDeFinDeContrat(
  adminUserId: string,
  apporteurId: string,
): Promise<boolean> {
  if (!(await contratTermine(apporteurId))) return false;
  await tracer(adminUserId, apporteurId, "apporteur.carnet.efface_fin_de_contrat");
  await viderListeEtCarnet({ apporteurId });
  // Une seconde fois : une copie figée pendant l'effacement est vidée aussi.
  await viderListeEtCarnet({ apporteurId });
  return true;
}

/** La même copie repart au prochain passage, avec la même clé. */
export async function relancerEnvoiEnEchec(
  adminUserId: string,
  apporteurId: string,
  transmissionId: string,
): Promise<boolean> {
  if (await contratTermine(apporteurId)) return false;
  const where = {
    id: transmissionId,
    apporteurId,
    etat: "a_envoyer",
    effaceLe: null,
    dernierCode: { startsWith: FIGEE },
  };
  if (!(await prisma.apporteurTransmission.findFirst({ where, select: { id: true } })))
    return false;
  await tracer(adminUserId, apporteurId, "apporteur.carnet.envoi_relance", { transmissionId });
  const { count } = await prisma.apporteurTransmission.updateMany({
    where,
    data: { dernierCode: null, dernierEssaiLe: null },
  });
  return count === 1;
}
