/**
 * Fermeture sur PREUVE des alertes « rebond définitif » (une par adresse). On ferme, on ne supprime
 * rien.
 *
 * Une alerte se ferme quand :
 *  - l'adresse n'est pas bloquée et un envoi parti APRÈS le dernier rebond, peu après son
 *    enregistrement, n'a pas rebondi depuis le délai de rattachement ;
 *  - l'adresse est écartée de tout envoi (demande d'effacement), ou son blocage a été levé APRÈS le
 *    dernier rebond ;
 *  - l'adresse a été corrigée : la même inscription a une autre adresse, et le même e-mail y est
 *    arrivé depuis.
 * Sinon elle reste. Jamais par ancienneté. Dans le doute, elle reste.
 *
 * ⚠️ Chargé par le worker : aucun import de `next/*`, `next-auth` ni `server-only`.
 */

import { prisma } from "@/lib/prisma";
import { CLE_MOTIF, enObjet } from "@/lib/alertes/motif-fermeture";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { cibleIdAlerteDepuisEmpreinte } from "@/server/rgpd/constantes";
import { FENETRE_RATTACHEMENT_HEURES } from "./bounce-service";
import { BOUNCE_TYPE_LEVE, estAdresseDuDomaineDEnvoi } from "./domaine-d-envoi";

export const RAISON_ENVOI_ARRIVE =
  "un envoi plus récent à cette adresse n'a pas été rejeté depuis trois jours";
export const RAISON_ADRESSE_ECARTEE = "l'adresse est écartée de tout envoi";
export const RAISON_BLOCAGE_LEVE = "le blocage de l'adresse a été levé";
export const RAISON_ADRESSE_CORRIGEE =
  "l'adresse a été corrigée et le même e-mail est arrivé à la nouvelle";

/**
 * Le webhook rattache un rejet à un envoi par sa date de CRÉATION. Un envoi parti plus longtemps
 * après sa création (programmé, rejoué) peut être rejeté sans que rien ne le note : son silence ne
 * prouve rien.
 */
const DEPART_APRES_CREATION_MAX_H = 24;
const DEPART_APRES_CREATION_MAX_MS = DEPART_APRES_CREATION_MAX_H * 3600_000;

/** Clé des métadonnées d'une alerte : date du dernier rejet connu (ISO). */
export const CLE_DERNIER_REBOND = "dernierRebond";

/** Au-delà, la lecture est peut-être incomplète : on ne ferme rien. */
const PLAFOND_LIGNES = 5_000;

const dateParis = (d: Date): string =>
  d.toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });

const cibleDe = (adresse: string): string | null => {
  const empreinte = hashEmailForLookup(adresse);
  return empreinte === null ? null : cibleIdAlerteDepuisEmpreinte(empreinte);
};

/** Début de l'empreinte d'une adresse, retrouvé depuis la cible d'une alerte. */
const prefixeDe = (cible: string): string => cible.replace(/-/g, "");

interface LigneRebond {
  recipient: string;
  bounceType: string | null;
  bouncedAt: Date | null;
  updatedAt: Date;
  template: string;
  entityType: string | null;
  entityId: string | null;
}

interface Dossier {
  adresses: Set<string>;
  durs: LigneRebond[];
  /** Dernière levée de blocage (dernière écriture d'une ligne levée). */
  leveeLe: Date | null;
  /** Dernier rebond dur connu (à défaut : la date notée sur l'alerte, sinon sa création). */
  dernierRebond: Date;
}

function dateNotee(metadata: unknown): Date | null {
  const v = (enObjet(metadata) as Record<string, unknown>)[CLE_DERNIER_REBOND];
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Un rejet reçu alors que l'alerte de l'adresse est déjà ouverte n'en crée pas d'autre, et peut
 * n'être rattaché à aucune ligne : on le date sur l'alerte, pour qu'aucune preuve antérieure ne la
 * ferme. Faux : aucune alerte ouverte pour cette adresse. Peut lever.
 */
export async function noterRebondSurAlerteOuverte(
  cibleId: string,
  survenuLe: Date,
): Promise<boolean> {
  const alerte = await prisma.alerteSysteme.findFirst({
    where: { code: "email_rebond_dur", cibleId, resolue: false },
    select: { id: true, metadata: true, createdAt: true },
  });
  if (alerte === null) return false;
  // Un rejet livré en retard ne recule pas la date déjà connue.
  if ((dateNotee(alerte.metadata) ?? alerte.createdAt) >= survenuLe) return true;
  const { count } = await prisma.alerteSysteme.updateMany({
    where: { id: alerte.id, resolue: false },
    data: {
      metadata: {
        ...enObjet(alerte.metadata),
        [CLE_DERNIER_REBOND]: survenuLe.toISOString(),
      } as never,
    },
  });
  return count > 0;
}

/**
 * Ferme les alertes « rebond définitif » dont la cause a disparu. Rend le nombre fermé.
 * `silenceDepuis` : seuls les envois partis après cette date prouvent quelque chose par l'absence
 * de rejet ; `null` (les rejets ne sont pas reçus) : aucun.
 * Peut lever : rien n'est alors fermé au-delà de ce qui l'a déjà été sur preuve.
 */
export async function fermerRebondsDursRegles(
  maintenant: Date,
  silenceDepuis: Date | null,
): Promise<number> {
  const ouvertes = await prisma.alerteSysteme.findMany({
    where: { code: "email_rebond_dur", resolue: false },
    select: { id: true, cibleId: true, message: true, metadata: true, createdAt: true },
  });
  const dossiers = new Map<string, Dossier>();
  for (const a of ouvertes) {
    if (!a.cibleId) continue;
    dossiers.set(a.cibleId, {
      adresses: new Set(),
      durs: [],
      leveeLe: null,
      dernierRebond: dateNotee(a.metadata) ?? a.createdAt,
    });
  }
  if (dossiers.size === 0) return 0;
  const cibles = [...dossiers.keys()];

  const rebonds: LigneRebond[] = await prisma.emailLog.findMany({
    where: { status: "bounced" },
    select: {
      recipient: true,
      bounceType: true,
      bouncedAt: true,
      updatedAt: true,
      template: true,
      entityType: true,
      entityId: true,
    },
    orderBy: { bouncedAt: "desc" },
    take: PLAFOND_LIGNES + 1,
  });
  if (rebonds.length > PLAFOND_LIGNES) return 0;
  for (const r of rebonds) {
    const dossier = dossiers.get(cibleDe(r.recipient) ?? "");
    if (!dossier) continue;
    dossier.adresses.add(r.recipient.toLowerCase());
    if (r.bounceType === BOUNCE_TYPE_LEVE) {
      if (dossier.leveeLe === null || r.updatedAt > dossier.leveeLe) dossier.leveeLe = r.updatedAt;
    } else if (r.bounceType !== "soft") {
      dossier.durs.push(r);
      if (r.bouncedAt && r.bouncedAt > dossier.dernierRebond) dossier.dernierRebond = r.bouncedAt;
    }
  }

  // E-mails écrits à la main : leur rebond est sur leur propre table, sans adresse en clair.
  const manuels = await prisma.emailManuel.findMany({
    where: {
      statut: "rebondi",
      rebondType: "hard",
      OR: cibles.map((c) => ({ destinataireHash: { startsWith: prefixeDe(c) } })),
    },
    select: { destinataireHash: true, rebondiLe: true },
  });
  const rebondManuel = new Set<string>();
  for (const m of manuels) {
    const cible = cibleIdAlerteDepuisEmpreinte(m.destinataireHash);
    const dossier = dossiers.get(cible);
    if (!dossier) continue;
    rebondManuel.add(cible);
    if (m.rebondiLe && m.rebondiLe > dossier.dernierRebond) dossier.dernierRebond = m.rebondiLe;
  }

  const ecartees = await prisma.emailOpposition.findMany({
    where: {
      effacementDemandeLe: { not: null },
      OR: cibles.map((c) => ({ emailHash: { startsWith: prefixeDe(c) } })),
    },
    select: { emailHash: true },
  });
  const ecartes = new Set(ecartees.map((o) => cibleIdAlerteDepuisEmpreinte(o.emailHash)));

  // Un départ plus récent que ce délai peut encore rebondir : il ne prouve rien.
  const assezAncien = new Date(maintenant.getTime() - FENETRE_RATTACHEMENT_HEURES * 3600_000);
  const arrivees = silenceDepuis
    ? await ciblesArrivees(dossiers, assezAncien, silenceDepuis)
    : new Set<string>();

  let fermees = 0;
  for (const a of ouvertes) {
    const cible = a.cibleId;
    const dossier = cible ? dossiers.get(cible) : undefined;
    if (!cible || !dossier) continue;
    // Adresse encore bloquée : elle ne reçoit plus rien, un ancien succès n'y change rien.
    const bloquee =
      (dossier.durs.length > 0 || rebondManuel.has(cible)) &&
      !(
        dossier.adresses.size > 0 &&
        [...dossier.adresses].every((x) => estAdresseDuDomaineDEnvoi(x))
      );
    let raison: string | null = null;
    if (ecartes.has(cible)) raison = RAISON_ADRESSE_ECARTEE;
    else if (!bloquee && arrivees.has(cible)) raison = RAISON_ENVOI_ARRIVE;
    else if (
      dossier.leveeLe !== null &&
      dossier.leveeLe > dossier.dernierRebond &&
      dossier.durs.length === 0 &&
      !rebondManuel.has(cible)
    ) {
      raison = RAISON_BLOCAGE_LEVE;
    } else if (
      silenceDepuis &&
      !rebondManuel.has(cible) &&
      (await adresseCorrigee(dossier, assezAncien, silenceDepuis))
    ) {
      raison = RAISON_ADRESSE_CORRIGEE;
    }
    if (raison === null) continue;
    // Message daté : sans cela, un nouveau rebond au même motif passerait pour « déjà traité ».
    const { count } = await prisma.alerteSysteme.updateMany({
      // Un rejet daté depuis la lecture change les métadonnées : l'alerte reste alors ouverte.
      where: { id: a.id, resolue: false, metadata: { equals: a.metadata as never } },
      data: {
        resolue: true,
        resolueAt: maintenant,
        message: `${a.message} Fermée le ${dateParis(maintenant)} : ${raison}.`,
        metadata: {
          ...enObjet(a.metadata),
          [CLE_MOTIF]: `Fermée automatiquement : ${raison}.`,
        } as never,
      },
    });
    fermees += count;
  }
  return fermees;
}

/** Seul un départ après cette date compte : dernier rejet connu et dernier refus de signature. */
const departUtileApres = (dossier: Dossier, silenceDepuis: Date): Date =>
  dossier.dernierRebond > silenceDepuis ? dossier.dernierRebond : silenceDepuis;

/** Cibles vers lesquelles un envoi parti après leur dernier rebond n'a pas été rejeté. */
async function ciblesArrivees(
  dossiers: ReadonlyMap<string, Dossier>,
  assezAncien: Date,
  silenceDepuis: Date,
): Promise<ReadonlySet<string>> {
  const arrivees = new Set<string>();
  const depuis = new Date(
    Math.min(...[...dossiers.values()].map((d) => departUtileApres(d, silenceDepuis).getTime())),
  );
  if (depuis >= assezAncien) return arrivees;
  // Par destinataire, le départ le plus récent : l'adresse se retrouve même sans ligne de rebond.
  // SQL : Prisma ne sait pas comparer deux colonnes.
  const partis = await prisma.$queryRaw<Array<{ recipient: string; dernier: Date }>>`
    SELECT "recipient"::text AS "recipient", max("sent_at") AS "dernier"
      FROM "email_logs"
     WHERE "status" = 'sent' AND "sent_at" > ${depuis} AND "sent_at" < ${assezAncien}
       AND "sent_at" - "created_at" < make_interval(hours => ${DEPART_APRES_CREATION_MAX_H}::int)
     GROUP BY "recipient"`;
  for (const p of partis) {
    const cible = cibleDe(p.recipient);
    const dossier = cible ? dossiers.get(cible) : undefined;
    if (cible && dossier && p.dernier > departUtileApres(dossier, silenceDepuis)) {
      arrivees.add(cible);
    }
  }
  for (const [cible, dossier] of dossiers) {
    if (arrivees.has(cible)) continue;
    const manuel = await prisma.emailManuel.findFirst({
      where: {
        statut: "envoye",
        destinataireHash: { startsWith: prefixeDe(cible) },
        envoyeLe: { gt: departUtileApres(dossier, silenceDepuis), lt: assezAncien },
      },
      select: { id: true },
    });
    if (manuel !== null) arrivees.add(cible);
  }
  return arrivees;
}

/**
 * Preuve étroite d'une correction : CHAQUE rebond dur rattaché à une inscription montre une
 * inscription dont le stagiaire a désormais une autre adresse, à laquelle le même e-mail est parti
 * depuis sans rejet. Un rebond sur une autre sorte d'entité ne prouve rien : l'alerte reste.
 */
async function adresseCorrigee(
  dossier: Dossier,
  assezAncien: Date,
  silenceDepuis: Date,
): Promise<boolean> {
  const rattaches = dossier.durs.filter((d) => d.entityType !== null);
  if (rattaches.length === 0) return false;
  for (const ligne of rattaches) {
    if (ligne.entityType !== "Enrollment" || !ligne.entityId) return false;
    const inscription = await prisma.enrollment.findUnique({
      where: { id: ligne.entityId },
      select: { trainee: { select: { email: true } } },
    });
    const nouvelle = inscription?.trainee.email.toLowerCase();
    if (!nouvelle || nouvelle.endsWith("@erased.local") || dossier.adresses.has(nouvelle)) {
      return false;
    }
    const partis = await prisma.emailLog.findMany({
      where: {
        status: "sent",
        recipient: nouvelle,
        template: ligne.template,
        entityType: "Enrollment",
        entityId: ligne.entityId,
        sentAt: { gt: departUtileApres(dossier, silenceDepuis), lt: assezAncien },
      },
      select: { sentAt: true, createdAt: true },
    });
    const arrive = partis.some(
      (p) =>
        p.sentAt !== null &&
        p.sentAt.getTime() - p.createdAt.getTime() < DEPART_APRES_CREATION_MAX_MS,
    );
    if (!arrive) return false;
  }
  return true;
}
