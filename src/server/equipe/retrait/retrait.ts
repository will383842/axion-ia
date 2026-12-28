/**
 * Retrait en un clic et effacement RÉEL d'une fiche collaborateur (RGPD). ROUTE PUBLIQUE, SANS COMPTE
 * pour le lien ; l'effacement, lui, est réservé à l'administrateur (l'action revérifie le rôle).
 *
 * Garanties (la relecture données/RGPD + sécurité porte sur ce fichier) :
 *  - jeton de 32 octets aléatoires ; seul son sha256 est stocké (`withdrawTokenHash`) ; un jeton mal
 *    formé ne touche pas la base ;
 *  - UN SEUL message neutre pour inconnu, déjà utilisé, fiche déjà retirée ou en cours d'effacement ;
 *  - le retrait exige le jeton, sous une limite par IP hachée et par jeton ; Turnstile est souple
 *    (vérifié et noté, jamais bloquant : une demande de retrait ne doit pas être perdue) ;
 *  - retrait TOTAL : statut « retire », accord de publication retiré, hors carte, jeton consommé ;
 *    retrait PARTIEL (photo seule, LinkedIn seul) : le jeton reste valable pour la suite ;
 *  - IDOR impossible : la fiche est trouvée PAR l'empreinte du jeton, jamais par un identifiant fourni ;
 *  - effet immédiat : `revalidatePath` + purge Cloudflare de la fiche, du hub et des plans ; alerte à l'administrateur sans donnée
 *    personnelle autre que le prénom ;
 *  - effacement réel : fichiers d'abord (un fichier qui résiste ne bloque PAS l'effacement des
 *    données : son chemin est journalisé et consigné dans la trace, à supprimer à la main), puis UNE
 *    transaction qui supprime la fiche, ses réponses, ses invitations, son journal et la preuve de
 *    consentement liée, et ne laisse qu'une ligne d'effacement minimale (dates et chemins de fichiers
 *    restants, aucun prénom/e-mail).
 */
import "server-only";
import { createHash } from "node:crypto";

import { prisma } from "@/lib/prisma";
import {
  ecrireTrace,
  preparerTrace,
  type LigneTrace,
} from "@/server/email-manuel/trace-effacement";
import {
  journaliserTraceImpossible,
  MESSAGE_TRACE_NON_PREPAREE,
} from "@/server/email-manuel/trace-refus";
import { enqueueEmail } from "@/server/queue/queues";
import { hacherJetonEquipe } from "@/lib/equipe/jeton-pur";
import { decryptPii } from "@/lib/pii-crypto";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";
import { hashIp } from "@/lib/security/ip-hash";
import { notify } from "@/server/notifications";
import { revaliderFicheEquipe } from "@/lib/equipe/revalider";
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { cheminsMediasFiche } from "@/lib/equipe/chemins-publics";
import { cheminsHubDuMembre } from "@/lib/equipe/hubs-type-lecture";
import { accordPourPhoto } from "@/lib/equipe/photo-adresse";
import { jetonDeUrl } from "../photo-variantes";
import { aEteEnLigne, noterRedirection } from "@/lib/equipe/redirections";
import { viderBrouillon } from "@/features/apporteurs-reseau/page-equipe-brouillon-vidage";
import { ficheAEteSignalee, signalerRetraitAuxMoteurs } from "@/lib/equipe/signaler-retrait";
import { idSchema } from "@/lib/equipe/console/schemas";
import { ecartees, originalLisible } from "../photo-auto/fichiers";
import { purgerFichiers, retirerPhotoCollaborateur } from "../photo-collaborateur";
import { genererJetonQuestionnaire, hacherJetonQuestionnaire } from "../questionnaire/jeton";

const FORME_JETON = /^[A-Za-z0-9_-]{43}$/;
const IP_PAR_HEURE = 10;
const TENTATIVES_PAR_JETON = 5;
const HEURE = 3600;
const FORM_REF_TEAM = "team-profile-";

/** Suite du message neutre, sans sa première phrase : à afficher sous un titre qui la dit déjà. */
export const SUITE_MESSAGE_NEUTRE_RETRAIT =
  "Si vous voulez retirer votre page ou vos données, écrivez-nous et nous le ferons sans délai.";
/** Message neutre complet, affiché seul (sans titre). */
export const MESSAGE_NEUTRE_RETRAIT = `Ce lien n'est plus valable. ${SUITE_MESSAGE_NEUTRE_RETRAIT}`;

export type PorteeRetrait = "total" | "photo" | "linkedin";

export function lienRetrait(jeton: string): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com").replace(/\/+$/, "");
  return `${base}/fr/equipe/retrait/${jeton}`;
}

/** Clé de personne des preuves de consentement : empreinte d'e-mail, ou celle de l'invitation. */
export function clePersonneInvitation(inviteId: string): string {
  return createHash("sha256").update(`team-invite:${inviteId}`).digest("hex");
}

// ───────────────────────── Remise du lien à la publication ─────────────────────────

/**
 * Pose un NOUVEAU jeton de retrait (l'ancien cesse de valoir) et l'envoie à l'adresse de la fiche.
 * Sans adresse : rien n'est posé (le retrait passe alors par la console). Jamais d'exception : la
 * publication est déjà faite.
 */
export async function remettreLienRetrait(
  memberId: string,
): Promise<{ ok: true } | { ok: false; raison: "sans_email" | "envoi" | "introuvable" }> {
  try {
    const m = await prisma.teamMember.findUnique({
      where: { id: memberId },
      select: { id: true, firstName: true, contactEmailEnc: true },
    });
    if (!m) return { ok: false, raison: "introuvable" };
    if (!m.contactEmailEnc) return { ok: false, raison: "sans_email" };
    const adresse = decryptPii(m.contactEmailEnc);
    if (!adresse || !adresse.includes("@")) return { ok: false, raison: "sans_email" };
    // Fiche non publiée ou en cours d'effacement : rien à envoyer. Le jeton nouveau n'est posé QUE
    // par le worker, après l'accord du relais (`apres-envoi.ts`) : l'ancien lien reste valable
    // tant que le nouvel e-mail n'est pas réellement parti.
    const publiee = await prisma.teamMember.findFirst({
      where: { id: m.id, status: "publie", erasureRequestedAt: null },
      select: { id: true },
    });
    if (!publiee) return { ok: false, raison: "introuvable" };
    const jeton = genererJetonQuestionnaire();
    const r = await enqueueEmail(
      "equipe-page-en-ligne",
      adresse,
      "fr",
      {
        prenom: m.firstName,
        lien: lienRetrait(jeton),
        memberId: m.id,
        jetonHash: hacherJetonEquipe(jeton),
      },
      {
        entityType: "TeamMember",
        entityId: m.id,
        jobId: `equipe-page-en-ligne-${m.id}-${Math.floor(Date.now() / 60_000)}`,
      },
    );
    // Réussi = parti, ou garé en validation. Un e-mail retenu (liste de suppression) n'est pas parti.
    if (!r.enqueued && !r.garePourValidation) return { ok: false, raison: "envoi" };
    return { ok: true };
  } catch {
    return { ok: false, raison: "envoi" };
  }
}

// ───────────────────────── Page publique ─────────────────────────

export type LectureRetrait =
  | { readonly etat: "neutre" }
  | {
      readonly etat: "ok";
      readonly peutRetirerPhoto: boolean;
      readonly peutRetirerLinkedin: boolean;
    };

const NEUTRE = { etat: "neutre" } as const;

async function trouverParJeton(jeton: string) {
  if (!FORME_JETON.test(jeton)) return null;
  const m = await prisma.teamMember.findUnique({
    where: { withdrawTokenHash: hacherJetonQuestionnaire(jeton) },
  });
  if (!m || m.erasureRequestedAt !== null || m.status === "retire") return null;
  return m;
}

export async function lireLienRetrait(jeton: string): Promise<LectureRetrait> {
  const m = await trouverParJeton(jeton);
  if (!m) return NEUTRE;
  return {
    etat: "ok",
    peutRetirerPhoto:
      m.photoConsentAt !== null || m.photoKind === "reelle" || m.photoUrl256 !== null,
    peutRetirerLinkedin: m.linkedinConsentAt !== null || m.linkedinUrl !== null,
  };
}

export interface EntreeRetrait {
  readonly jeton: string;
  readonly portee: string;
  readonly turnstile: string | null;
  readonly ip: string;
}

export type ResultatRetrait =
  | { readonly ok: true; readonly portee: PorteeRetrait }
  | { readonly ok: false; readonly motif: "neutre" | "limite" | "invalide" };

async function alerterAdministrateur(portee: PorteeRetrait): Promise<void> {
  try {
    await notify({
      category: "SECURITY_ALERT",
      payload: {
        kind: "equipe_retrait_par_lien",
        // Aucune donnée personnelle : cette alerte part aussi vers Sentry, hors de portée de l'effacement.
        details: { portee },
      },
      sync: true,
      force: true,
    } as Parameters<typeof notify>[0]);
  } catch {
    /* le retrait est fait ; l'alerte est un confort, le journal de la fiche en garde la trace */
  }
}

export async function retirerParLien(entree: EntreeRetrait): Promise<ResultatRetrait> {
  if (!FORME_JETON.test(entree.jeton)) return { ok: false, motif: "neutre" };
  const portee = entree.portee;
  if (portee !== "total" && portee !== "photo" && portee !== "linkedin") {
    return { ok: false, motif: "invalide" };
  }
  const tokenHash = hacherJetonQuestionnaire(entree.jeton);

  // Sans empreinte (adresse absente ou illisible), pas de limite par IP : une clé commune « inconnue »
  // laisserait 10 retraits bloquer les demandes RGPD de tous (audit ZA S3). Reste : le jeton.
  const empreinteIp = hashIp(entree.ip);
  if (empreinteIp) {
    const parIp = await checkRateLimit(`equipe-retrait:ip:${empreinteIp}`, {
      limit: IP_PAR_HEURE,
      windowSec: HEURE,
    });
    if (!parIp.allowed) return { ok: false, motif: "limite" };
  }
  const humain = await verifyTurnstile(entree.turnstile, entree.ip).catch(() => false);
  if (!humain) console.warn("[equipe-retrait] retrait sans vérification anti-spam");
  const parJeton = await checkRateLimit(`equipe-retrait:jeton:${tokenHash}`, {
    limit: TENTATIVES_PAR_JETON,
    windowSec: HEURE,
  });
  if (!parJeton.allowed) return { ok: false, motif: "limite" };

  const m = await trouverParJeton(entree.jeton);
  if (!m) return { ok: false, motif: "neutre" };
  // L-REG : région et ville lues AVANT l'écriture.
  const zone = cheminsZoneCollaborateur(m);
  const maintenant = new Date();

  if (portee === "photo") {
    const r = await retirerPhotoCollaborateur({ memberId: m.id, acteur: "personne" });
    if (!r.ok) return { ok: false, motif: "invalide" };
    await journaliserRetrait(m.id, "photo");
  } else if (portee === "linkedin") {
    const ok = await prisma.$transaction(async (tx) => {
      const r = await tx.teamMember.updateMany({
        where: { id: m.id, withdrawTokenHash: tokenHash, erasureRequestedAt: null },
        data: { linkedinUrl: null, linkedinConsentAt: null, linkedinConsentVersion: null },
      });
      if (r.count !== 1) return false;
      await tx.teamMemberEvent.create({
        data: {
          memberId: m.id,
          action: "retrait_par_lien",
          actor: "personne",
          details: { portee },
        },
      });
      return true;
    });
    if (!ok) return { ok: false, motif: "neutre" };
  } else {
    const ok = await prisma.$transaction(async (tx) => {
      const r = await tx.teamMember.updateMany({
        where: {
          id: m.id,
          withdrawTokenHash: tokenHash,
          erasureRequestedAt: null,
          status: { not: "retire" },
        },
        data: {
          status: "retire",
          withdrawnAt: maintenant,
          withdrawnBy: "personne",
          // Republier exigera un NOUVEL accord de publication.
          publicationConsentAt: null,
          publicationConsentVersion: null,
          showOnMap: false,
          withdrawTokenHash: null,
        },
      });
      if (r.count !== 1) return false;
      await tx.teamMemberEvent.create({
        data: {
          memberId: m.id,
          action: "retrait_par_lien",
          actor: "personne",
          details: { portee },
        },
      });
      // D9 : l'adresse d'une page déjà en ligne (publiée ou provisoire) n'est jamais redonnée (empreinte seule).
      if (aEteEnLigne(m)) await noterRedirection(tx, m.slug, "retrait");
      return true;
    });
    if (!ok) return { ok: false, motif: "neutre" };
  }
  await tracerRetraitConsentement(m, portee, maintenant);
  await invaliderSansCasser(m.slug, avecMedias(zone, m, portee), m.id);
  if (portee === "total") await signalerSansCasser(m.slug, zone);
  await alerterAdministrateur(portee);
  return { ok: true, portee };
}

async function journaliserRetrait(memberId: string, portee: PorteeRetrait): Promise<void> {
  await prisma.teamMemberEvent
    .create({
      data: { memberId, action: "retrait_par_lien", actor: "personne", details: { portee } },
    })
    .catch(() => undefined);
}

/** Une ligne « optout » du registre de preuve, quand la personne a une clé (empreinte d'e-mail). */
async function tracerRetraitConsentement(
  m: { contactEmailHash: string | null; photoConsentVersion?: string | null },
  portee: PorteeRetrait,
  quand: Date,
  ip?: string,
): Promise<void> {
  if (!m.contactEmailHash) return;
  const refs: string[] =
    portee === "total"
      ? ["team-profile-publication"]
      : [portee === "photo" ? "team-profile-photo" : "team-profile-linkedin"];
  const versions: Record<string, string> = {
    "team-profile-publication": "team-publication-v1",
    // La version que la personne avait acceptée (le circuit « Ma photo » écrit la v2).
    "team-profile-photo": m.photoConsentVersion ?? "team-photo-v1",
    "team-profile-linkedin": "team-linkedin-v1",
  };
  await prisma.consentEvent
    .createMany({
      data: refs.map((formRef) => ({
        personKey: m.contactEmailHash as string,
        formRef,
        consentVersion: versions[formRef] ?? "inconnue",
        action: "optout",
        occurredAt: quand,
        ipHash: ip ? hashIp(ip) : null,
        userAgent: null,
      })),
    })
    .catch(() => undefined);
}

// ───────────────────────── Console : un seul consentement ─────────────────────────

export type ResultatConsole<T extends object = object> =
  ({ ok: true } & T) | { ok: false; erreur: string };

/** Retire UN consentement (photo, LinkedIn) ou l'accord de publication (= retrait total). */
export async function retirerUnConsentement(entree: {
  memberId: string;
  consentement: PorteeRetrait;
  acteur: string;
}): Promise<ResultatConsole<{ slug: string }>> {
  const id = idSchema.safeParse(entree.memberId);
  if (!id.success) return { ok: false, erreur: "Identifiant invalide." };
  const m = await prisma.teamMember.findUnique({ where: { id: id.data } });
  if (!m) return { ok: false, erreur: "Fiche introuvable." };
  if (m.erasureRequestedAt) return { ok: false, erreur: "Fiche en cours d'effacement." };
  // L-REG : région et ville lues AVANT l'écriture.
  const zone = cheminsZoneCollaborateur(m);
  const maintenant = new Date();
  if (entree.consentement === "photo") {
    const r = await retirerPhotoCollaborateur({ memberId: m.id, acteur: entree.acteur });
    if (!r.ok) return r;
  } else {
    const donnees =
      entree.consentement === "linkedin"
        ? { linkedinUrl: null, linkedinConsentAt: null, linkedinConsentVersion: null }
        : {
            status: "retire",
            withdrawnAt: maintenant,
            withdrawnBy: "admin",
            publicationConsentAt: null,
            publicationConsentVersion: null,
            showOnMap: false,
            withdrawTokenHash: null,
          };
    const ok = await prisma.$transaction(async (tx) => {
      const r = await tx.teamMember.updateMany({
        where: { id: m.id, updatedAt: m.updatedAt },
        data: donnees,
      });
      if (r.count !== 1) return false;
      await tx.teamMemberEvent.create({
        data: {
          memberId: m.id,
          action: "consentement_retire",
          actor: entree.acteur,
          details: { consentement: entree.consentement },
        },
      });
      if (entree.consentement === "total" && aEteEnLigne(m)) {
        await noterRedirection(tx, m.slug, "retrait");
      }
      return true;
    });
    if (!ok) return { ok: false, erreur: "La fiche a changé entre-temps, rechargez la page." };
  }
  await tracerRetraitConsentement(m, entree.consentement, maintenant);
  await invaliderSansCasser(m.slug, avecMedias(zone, m, entree.consentement), m.id);
  if (entree.consentement === "total") await signalerSansCasser(m.slug, zone);
  return { ok: true, slug: m.slug };
}

// ───────────────────────── Effacement réel ─────────────────────────

export const MOT_DE_CONFIRMATION = "EFFACER";

export async function effacerDefinitivement(entree: {
  memberId: string;
  /** Doit valoir `EFFACER` : la confirmation explicite est revérifiée côté serveur. */
  confirmation: string;
  acteur: string;
  /** Date de réception de la demande (ISO) ; à défaut, la date de la fiche ou aujourd'hui. */
  demandeLe?: string | null;
}): Promise<ResultatConsole<{ photosNonSupprimees: number; photosGardees: number | null }>> {
  if (entree.confirmation !== MOT_DE_CONFIRMATION) {
    return { ok: false, erreur: `Tapez « ${MOT_DE_CONFIRMATION} » pour confirmer.` };
  }
  const id = idSchema.safeParse(entree.memberId);
  if (!id.success) return { ok: false, erreur: "Identifiant invalide." };
  const m = await prisma.teamMember.findUnique({ where: { id: id.data } });
  if (!m) return { ok: false, erreur: "Fiche introuvable." };
  // L-REG : région et ville lues AVANT la suppression de la fiche.
  const zone = cheminsZoneCollaborateur(m);
  // B3 : le journal de la fiche (donc « mise_en_ligne_signalee ») disparaît dans la transaction : lu AVANT.
  const dejaSignalee = await ficheAEteSignalee(m.slug);
  // D3 : le hub du type est lu AVANT la transaction (après le `delete`, la fiche n'existe plus).
  const hubs = await cheminsHubDuMembre(m.slug);
  const maintenant = new Date();
  let demande = m.erasureRequestedAt ?? maintenant;
  if (entree.demandeLe) {
    const d = new Date(entree.demandeLe);
    if (Number.isNaN(d.getTime()) || d.getTime() > maintenant.getTime() + 24 * 3600 * 1000) {
      return { ok: false, erreur: "Date de la demande invalide." };
    }
    demande = d;
  }

  // `contactEmailHash` n'est pas unique : si une autre fiche porte la même adresse, on n'efface pas
  // à l'aveugle (ses invitations, réponses et preuves partageraient la même clé).
  if (m.contactEmailHash) {
    const autre = await prisma.teamMember.findFirst({
      where: { contactEmailHash: m.contactEmailHash, id: { not: m.id } },
      select: { id: true },
    });
    if (autre) {
      return {
        ok: false,
        erreur:
          "Une autre fiche porte la même adresse e-mail : effacement refusé, à traiter à la main.",
      };
    }
  }
  const [invites, soumissions] = await Promise.all([
    prisma.teamQuestionnaireInvite.findMany({
      where: {
        OR: [
          { memberId: m.id },
          ...(m.contactEmailHash ? [{ emailHash: m.contactEmailHash }] : []),
        ],
      },
      select: { id: true, emailHash: true },
    }),
    prisma.teamQuestionnaireSubmission.findMany({
      where: { memberId: m.id },
      select: { photoStoragePath: true },
    }),
  ]);

  // Seule la page disparaît : trace seulement si la personne s'était opposée ou effacée.
  let trace: LigneTrace[];
  try {
    trace = await preparerTrace(
      { fiches: [{ entiteType: "TeamMember", entiteId: m.id }] },
      { regle: "si_interdite", origine: "page_equipe", cibleId: m.id },
    );
  } catch (err) {
    journaliserTraceImpossible("page Équipe", err);
    return { ok: false, erreur: MESSAGE_TRACE_NON_PREPAREE };
  }

  // 1. Fichiers d'abord (idempotent). Un fichier qui résiste ne bloque PAS l'effacement des
  // données : son chemin (aléatoire, sans donnée personnelle) est journalisé ici et consigné dans
  // la trace, à supprimer à la main.
  const fichiersRestants = await purgerFichiers(m);
  for (const s of soumissions) {
    fichiersRestants.push(
      ...(await purgerFichiers({
        photoStoragePath: s.photoStoragePath,
        photoUrl256: null,
        photoUrl1024: null,
      })),
    );
  }
  if (fichiersRestants.length > 0) {
    console.error("[equipe-effacement] fichiers photo non supprimés", fichiersRestants);
  }

  // 2. UNE transaction : tout ou rien.
  const cles = new Set<string>();
  if (m.contactEmailHash) cles.add(m.contactEmailHash);
  for (const i of invites) {
    cles.add(clePersonneInvitation(i.id));
    if (i.emailHash) cles.add(i.emailHash);
  }
  try {
    await prisma.$transaction(async (tx) => {
      // Fiche modifiée depuis la lecture (photo déposée entre-temps) : on annule, fichiers à reprendre.
      const verrou = await tx.teamMember.updateMany({
        where: { id: m.id, updatedAt: m.updatedAt },
        data: { erasureRequestedAt: demande },
      });
      if (verrou.count !== 1) throw new Error("fiche-modifiee");
      await tx.consentEvent.deleteMany({
        where: { personKey: { in: [...cles] }, formRef: { startsWith: FORM_REF_TEAM } },
      });
      await tx.teamQuestionnaireSubmission.deleteMany({ where: { memberId: m.id } });
      await tx.teamQuestionnaireInvite.deleteMany({
        where: { id: { in: invites.map((i) => i.id) } },
      });
      await tx.teamMemberEvent.deleteMany({ where: { memberId: m.id } });
      // D9 : seule l'empreinte de l'adresse survit à l'effacement (jamais le slug).
      // Une page provisoire n'a jamais de `publishedAt` mais a été publique (adresse partagée, QR) : son adresse ne
      // doit pas être redonnée à une autre personne, les liens déjà partagés la montreraient.
      // Les anciennes adresses (page déplacée) ont toutes été en ligne et partent avec la ligne : notées aussi.
      const adresses = new Set([...(aEteEnLigne(m) ? [m.slug] : []), ...m.previousSlugs]);
      for (const adresse of adresses) await noterRedirection(tx, adresse, "effacement");
      // L'accord éventuel de la page provisoire tombe avec la fiche : sans cela, le filet quotidien
      // (`rattraperPagesProvisoires`) recréerait la page.
      if (m.apporteurReseauId) {
        await tx.apporteurPageProvisoireAccord.updateMany({
          where: { apporteurId: m.apporteurReseauId, retireAt: null },
          data: { retireAt: maintenant },
        });
        // Sans accord enregistré, rien d'autre ne retiendrait le filet quotidien : la page générique est créée à la
        // contresignature sans accord. L'effacement demandé vaut donc refus de page (réversible, sans donnée).
        // Un refus déjà actif garde sa date et sa source (preuve du « non » de la personne) : jamais écrasé.
        const refusActif = await tx.teamPageRefus.findFirst({
          where: { apporteurId: m.apporteurReseauId, annuleAt: null },
          select: { apporteurId: true },
        });
        if (!refusActif) {
          await tx.teamPageRefus.upsert({
            where: { apporteurId: m.apporteurReseauId },
            create: {
              apporteurId: m.apporteurReseauId,
              refuseAt: maintenant,
              annuleAt: null,
              source: "espace",
            },
            update: { refuseAt: maintenant, annuleAt: null, source: "espace" },
          });
        }
      }
      await ecrireTrace(tx, trace);
      await tx.teamMember.delete({ where: { id: m.id } });
      // Trace minimale : aucune référence à la personne (ni prénom, ni slug, ni e-mail, ni
      // identifiant). Seuls les chemins de fichiers photo non supprimés (aléatoires, sans donnée
      // personnelle) y figurent en plus des dates, pour la reprise à la main.
      await tx.teamMemberEvent.create({
        data: {
          memberId: null,
          action: "effacement",
          actor: entree.acteur,
          details: {
            demandeLe: demande.toISOString(),
            traiteLe: maintenant.toISOString(),
            fichiersRestants: [...fichiersRestants],
          },
        },
      });
    });
  } catch (e) {
    // Cause journalisée SANS donnée personnelle : uniquement le code d'erreur éventuel.
    const code =
      typeof e === "object" && e !== null && "code" in e
        ? (e as { code?: unknown }).code
        : undefined;
    console.error(
      "[equipe-effacement] transaction échouée",
      typeof code === "string" ? code : undefined,
    );
    return {
      ok: false,
      erreur: "Effacement non terminé (fiche modifiée ou déjà effacée) : rechargez et réessayez.",
    };
  }
  await invaliderSansCasser(m.slug, [...hubs, ...avecMedias(zone, m, "total")]);
  await signalerSansCasser(m.slug, zone, { dejaSignalee });
  // B2 : le brouillon « Ma page » tient à l'apporteur, pas à la fiche : son fichier privé part aussi (et lui seul).
  if (m.apporteurReseauId) {
    try {
      await viderBrouillon(m.apporteurReseauId);
    } catch {
      console.error("[equipe-effacement] brouillon « Ma page » non vidé");
    }
  }
  return {
    ok: true,
    photosNonSupprimees: fichiersRestants.length,
    photosGardees: await compterPhotosGardees(m.id),
  };
}

/**
 * Photos de l'historique du circuit « Ma photo » encore sur le disque après l'effacement. COMPTE seulement :
 * rien n'est effacé ici. `null` : compte impossible, à vérifier à la main.
 */
async function compterPhotosGardees(memberId: string): Promise<number | null> {
  try {
    const lignes = await prisma.teamMemberPhoto.findMany({
      where: { memberId },
      select: { jeton: true, originalPath: true },
    });
    let n = 0;
    for (const l of lignes) {
      if ((await originalLisible(l.originalPath)) || (l.jeton && (await ecartees(l.jeton)))) n += 1;
    }
    return n;
  } catch {
    console.error("[equipe-effacement] photos gardées non comptées");
    return null;
  }
}

/** Une erreur d'invalidation ne casse jamais l'action de retrait. */
/** Les moteurs apprennent le retrait (si la fiche avait été signalée) ; une panne ne défait jamais le retrait. */
async function signalerSansCasser(
  slug: string,
  zone: ReadonlyArray<string>,
  options: { readonly dejaSignalee?: boolean } = {},
): Promise<void> {
  try {
    // B3 : le retrait est annoncé dès que la mise en ligne l'a été, interrupteur ou non.
    await signalerRetraitAuxMoteurs(slug, zone, options);
  } catch {
    console.warn("[equipe] signalement aux moteurs en échec");
  }
}

/**
 * Chemins de zone + adresses médias (photo, image de partage) quand le retrait les concerne : retrait total
 * ou de la photo (audit ZA D2). L'adresse de photo se lit sur la fiche AVANT l'écriture.
 */
function avecMedias(
  zone: ReadonlyArray<string>,
  m: {
    slug: string;
    photoUrl1024: string | null;
    photoUrl256: string | null;
    categoryAnswers: unknown;
  },
  portee: PorteeRetrait,
): string[] {
  if (portee === "linkedin") return [...zone];
  const jeton = jetonDeUrl(m.photoUrl1024 ?? m.photoUrl256);
  const photo = jeton ? { jeton, accord: accordPourPhoto(m.categoryAnswers) } : null;
  // Médias AVANT la zone : une photo à purger (RGPD) ne doit jamais passer derrière les départements voisins (E2).
  return [...cheminsMediasFiche(m.slug, photo), ...zone];
}

/** Même action que le rattrapage du worker (`retenterRevalidations`, page-equipe-retrait.ts). */
const ACTION_REVALIDATION_A_REFAIRE = "revalidation_a_refaire";

/**
 * Invalide ; si l'invalidation échoue (exception, ou edge configurée mais aucune URL purgée), laisse la trace
 * « à refaire » que le passage du worker rejoue (audit ZA D1) : sans elle, la fiche ISR 24 h resterait servie.
 * `memberId` absent (effacement : la fiche n'existe plus) : pas de trace possible.
 */
async function invaliderSansCasser(
  slug: string,
  extras: ReadonlyArray<string> = [],
  memberId?: string,
): Promise<void> {
  let echec = false;
  try {
    const r = await revaliderFicheEquipe(slug, extras);
    echec = r.edgeConfigure && r.urlsPurgees.length === 0;
  } catch {
    echec = true;
  }
  if (!echec) return;
  console.warn("[equipe] invalidation en échec");
  if (!memberId) return;
  try {
    await prisma.teamMemberEvent.create({
      data: { memberId, action: ACTION_REVALIDATION_A_REFAIRE, actor: "systeme", details: {} },
    });
  } catch {
    console.warn("[equipe] trace de revalidation non écrite");
  }
}
