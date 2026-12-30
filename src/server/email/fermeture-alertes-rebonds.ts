/**
 * Fermeture sur PREUVE des alertes « rebond définitif » (une par adresse), et relais des rebonds
 * durs sans alerte avant que le résumé « sur 24 h » ne se ferme. On ferme, on ne supprime rien.
 *
 * Une alerte se ferme quand :
 *  - un envoi parti APRÈS le dernier rebond n'a pas rebondi depuis le délai de rattachement ;
 *  - l'adresse est écartée de tout envoi (demande d'effacement), ou son blocage a été levé ;
 *  - l'adresse a été corrigée : la même inscription a une autre adresse, et le même e-mail y est
 *    arrivé depuis.
 * Sinon elle reste. Jamais par ancienneté.
 *
 * ⚠️ Chargé par le worker : aucun import de `next/*`, `next-auth` ni `server-only`.
 */

import { prisma } from "@/lib/prisma";
import { CLE_MOTIF, enObjet } from "@/lib/alertes/motif-fermeture";
import { redactEmail } from "@/lib/pii-redaction";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { cibleIdAlerteDepuisEmpreinte } from "@/server/rgpd/constantes";
import { creerOuDedup } from "@/server/qualiopi/alertes/alertes-service";
import { FENETRE_RATTACHEMENT_HEURES } from "./bounce-service";
import { BOUNCE_TYPE_LEVE } from "./domaine-d-envoi";

export const RAISON_ENVOI_ARRIVE =
  "un envoi plus récent à cette adresse n'a pas été rejeté depuis trois jours";
export const RAISON_ADRESSE_ECARTEE = "l'adresse est écartée de tout envoi";
export const RAISON_BLOCAGE_LEVE = "le blocage de l'adresse a été levé";
export const RAISON_ADRESSE_CORRIGEE =
  "l'adresse a été corrigée et le même e-mail est arrivé à la nouvelle";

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
  template: string;
  entityType: string | null;
  entityId: string | null;
}

interface Dossier {
  adresses: Set<string>;
  durs: LigneRebond[];
  leves: number;
  /** Dernier rebond dur connu (au plus tôt : la création de l'alerte). */
  dernierRebond: Date;
}

/**
 * Ferme les alertes « rebond définitif » dont la cause a disparu. Rend le nombre fermé.
 * Peut lever : rien n'est alors fermé au-delà de ce qui l'a déjà été sur preuve.
 */
export async function fermerRebondsDursRegles(maintenant: Date): Promise<number> {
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
      leves: 0,
      dernierRebond: a.createdAt,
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
    if (r.bounceType === BOUNCE_TYPE_LEVE) dossier.leves++;
    else if (r.bounceType !== "soft") {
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
  const arrivees = await ciblesArrivees(dossiers, assezAncien);

  let fermees = 0;
  for (const a of ouvertes) {
    const cible = a.cibleId;
    const dossier = cible ? dossiers.get(cible) : undefined;
    if (!cible || !dossier) continue;
    let raison: string | null = null;
    if (ecartes.has(cible)) raison = RAISON_ADRESSE_ECARTEE;
    else if (arrivees.has(cible)) raison = RAISON_ENVOI_ARRIVE;
    else if (dossier.leves > 0 && dossier.durs.length === 0 && !rebondManuel.has(cible)) {
      raison = RAISON_BLOCAGE_LEVE;
    } else if (!rebondManuel.has(cible) && (await adresseCorrigee(dossier, assezAncien))) {
      raison = RAISON_ADRESSE_CORRIGEE;
    }
    if (raison === null) continue;
    // Message daté : sans cela, un nouveau rebond au même motif passerait pour « déjà traité ».
    const { count } = await prisma.alerteSysteme.updateMany({
      where: { id: a.id, resolue: false },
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

/** Cibles vers lesquelles un envoi parti après leur dernier rebond n'a pas été rejeté. */
async function ciblesArrivees(
  dossiers: ReadonlyMap<string, Dossier>,
  assezAncien: Date,
): Promise<ReadonlySet<string>> {
  const arrivees = new Set<string>();
  const depuis = new Date(
    Math.min(...[...dossiers.values()].map((d) => d.dernierRebond.getTime())),
  );
  if (depuis >= assezAncien) return arrivees;
  // Par destinataire, le départ le plus récent : l'adresse se retrouve même sans ligne de rebond.
  const partis = await prisma.emailLog.groupBy({
    by: ["recipient"],
    where: { status: "sent", sentAt: { gt: depuis, lt: assezAncien } },
    _max: { sentAt: true },
  });
  for (const p of partis) {
    const cible = cibleDe(p.recipient);
    const dossier = cible ? dossiers.get(cible) : undefined;
    if (cible && dossier && p._max.sentAt && p._max.sentAt > dossier.dernierRebond) {
      arrivees.add(cible);
    }
  }
  for (const [cible, dossier] of dossiers) {
    if (arrivees.has(cible)) continue;
    const manuel = await prisma.emailManuel.findFirst({
      where: {
        statut: "envoye",
        destinataireHash: { startsWith: prefixeDe(cible) },
        envoyeLe: { gt: dossier.dernierRebond, lt: assezAncien },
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
async function adresseCorrigee(dossier: Dossier, assezAncien: Date): Promise<boolean> {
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
    const arrive = await prisma.emailLog.findFirst({
      where: {
        status: "sent",
        recipient: nouvelle,
        template: ligne.template,
        entityType: "Enrollment",
        entityId: ligne.entityId,
        sentAt: { gt: dossier.dernierRebond, lt: assezAncien },
      },
      select: { id: true },
    });
    if (arrive === null) return false;
  }
  return true;
}

/**
 * Donne à un rebond dur resté sans alerte sa propre alerte, regroupée par adresse : le résumé
 * « sur 24 h » peut alors se fermer sans que rien ne disparaisse. Peut lever.
 */
export async function alerterAdresseEnRebond(adresse: string, rebonditLe: Date): Promise<void> {
  const cibleId = cibleDe(adresse);
  if (cibleId === null) return;
  await creerOuDedup({
    code: "email_rebond_dur",
    niveau: "important",
    titre: "Un e-mail a définitivement rebondi",
    message:
      `L'adresse « ${redactEmail(adresse)} » a refusé définitivement un envoi ` +
      `(dernier rebond le ${dateParis(rebonditLe)}). Tant que l'adresse n'est pas corrigée, ` +
      `cette personne ne recevra ni convocation, ni attestation.`,
    cibleType: "EmailLog",
    cibleId,
  });
}
