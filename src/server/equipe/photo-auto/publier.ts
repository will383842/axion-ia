import "server-only";
// Publication d'une photo d'apporteur (A0-01, PLAN § 4.2, § 4.3, § 4.6). `TeamMember` reste le pointeur UNIQUE de
// la photo servie : publier = déplacer ce pointeur, sous verrou de fiche. Aucune colonne neuve, aucun effacement.
import type { Prisma } from "../../../../prisma/generated/client";
import { revalidatePath } from "next/cache";

import { alerterPhotoApporteur } from "@/features/apporteurs-reseau/alerte-telegram";
import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";
import { adressePhoto, adressePhotoAncienne, accordPourPhoto } from "@/lib/equipe/photo-adresse";
import { revalidateAndPurge } from "@/server/cache/revalidate-and-purge";

import { jetonDeUrl } from "../photo-variantes";
import {
  CHANGEMENTS_PAR_JOUR,
  estEligibleAuRetour,
  transitionPermise,
  type EtatPhoto,
} from "./etats";
import { mettreALEcart } from "./fichiers";
import { debutJourParis } from "./jour-paris";

export type Tx = Prisma.TransactionClient;

/** Ce que le circuit lit d'une fiche : TOUJOURS un `select` (le worker lit `team_members` sans lui). */
export const SELECT_FICHE = {
  id: true,
  slug: true,
  status: true,
  firstName: true,
  updatedAt: true,
  apporteurReseauId: true,
  erasureRequestedAt: true,
  photoEffaceeAt: true,
  photoUrl256: true,
  photoStoragePath: true,
  photoValideeAt: true,
  photoConsentAt: true,
  photoConsentVersion: true,
  contactEmailHash: true,
  photoAlt: true,
  categoryAnswers: true,
} as const;

export type Fiche = Prisma.TeamMemberGetPayload<{ select: typeof SELECT_FICHE }>;

export const ACTIONS_CHANGEMENT = ["photo_publiee_auto", "photo_revenue"] as const;
export type ActionChangement = (typeof ACTIONS_CHANGEMENT)[number];

/** Une fiche retirée, en cours d'effacement ou dont la photo est effacée n'est plus touchée par A0-01. */
export function ficheBloquee(
  f: Pick<Fiche, "erasureRequestedAt" | "photoEffaceeAt" | "status">,
): boolean {
  return f.erasureRequestedAt !== null || f.photoEffaceeAt !== null || f.status === "retire";
}

/** Poser le verrou de fiche : sérialise les changements d'une même fiche (équivalent d'un FOR UPDATE de ligne). */
export async function verrouillerFiche(tx: Tx, memberId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM team_members WHERE id = ${memberId}::uuid FOR UPDATE`;
}

/** Changements réussis du jour de Paris (publications et retours). */
export function compterChangements(
  db: Pick<Tx, "teamMemberEvent">,
  memberId: string,
  maintenant: Date,
): Promise<number> {
  return db.teamMemberEvent.count({
    where: {
      memberId,
      action: { in: [...ACTIONS_CHANGEMENT] },
      createdAt: { gte: debutJourParis(maintenant) },
    },
  });
}

/**
 * § 4.6 : la fiche pointe une photo d'avant A0-01, sans ligne d'historique. On en crée une (origine « reprise »),
 * pour ne rien perdre. Verdict « humain » seulement si un administrateur l'avait validée ; sinon jamais éligible au retour.
 */
export async function reprendreExistant(tx: Tx, f: Fiche, maintenant: Date): Promise<void> {
  const jeton = jetonDeUrl(f.photoUrl256);
  if (!jeton) return;
  const deja = await tx.teamMemberPhoto.findFirst({ where: { memberId: f.id, jeton } });
  if (deja) return;
  await tx.teamMemberPhoto.create({
    data: {
      memberId: f.id,
      apporteurId: f.apporteurReseauId,
      etat: "publiee",
      origine: "reprise",
      jeton,
      originalPath: f.photoStoragePath,
      examenVerdict: f.photoValideeAt ? "humain" : null,
      publieeAt: f.photoValideeAt ?? maintenant,
    },
  });
}

export async function evenement(
  db: Pick<Tx, "teamMemberEvent">,
  memberId: string,
  action: string,
  actor: string,
  details: Record<string, string | boolean | null>,
): Promise<void> {
  // `details` : identifiants et codes seulement, jamais un nom, une adresse, un chemin ou une réponse de modèle.
  await db.teamMemberEvent.create({ data: { memberId, action, actor, details } });
}

export type ResultatPublication =
  | { ok: true; ancienJeton: string | null; ancienPhotoId: string | null }
  | { ok: false; raison: "limite" | "erreur" };

/** La photo servie et son accord sont ceux de la première lecture. */
function memePhoto(a: Fiche, b: Fiche): boolean {
  return (
    a.photoUrl256 === b.photoUrl256 &&
    a.photoStoragePath === b.photoStoragePath &&
    a.photoAlt === b.photoAlt &&
    a.photoConsentAt?.getTime() === b.photoConsentAt?.getTime() &&
    a.photoValideeAt?.getTime() === b.photoValideeAt?.getTime()
  );
}

/** § 4.2 : tout se passe sous le verrou de la fiche, en une transaction. */
export async function publierDansTransaction(
  tx: Tx,
  e: { fiche: Fiche; ligneId: string; jeton: string; action: ActionChangement; maintenant: Date },
): Promise<ResultatPublication> {
  const { fiche, maintenant } = e;
  await verrouillerFiche(tx, fiche.id);
  if ((await compterChangements(tx, fiche.id, maintenant)) >= CHANGEMENTS_PAR_JOUR) {
    return { ok: false, raison: "limite" };
  }
  await reprendreExistant(tx, fiche, maintenant);

  const cible = await tx.teamMemberPhoto.findUnique({ where: { id: e.ligneId } });
  if (
    !cible ||
    cible.memberId !== fiche.id ||
    !transitionPermise(cible.etat as EtatPhoto, "publiee")
  ) {
    return { ok: false, raison: "erreur" };
  }
  // C-1 : la cible d'un retour a été choisie HORS verrou, puis examinée (jusqu'à 20 s) ; un retrait console a pu
  // s'intercaler. L'éligibilité est donc refaite ICI, sous verrou. Et `retiree → publiee` n'existe QUE pour ce
  // retour contrôlé : aucune autre action ne republie une photo retirée.
  if (e.action === "photo_revenue") {
    if (!estEligibleAuRetour(cible as unknown as Parameters<typeof estEligibleAuRetour>[0])) {
      return { ok: false, raison: "erreur" };
    }
  } else if (cible.etat === "retiree") {
    return { ok: false, raison: "erreur" };
  }
  const actuelle = await tx.teamMemberPhoto.findFirst({
    where: { memberId: fiche.id, etat: "publiee" },
  });
  const ecrire = (version: Date) =>
    tx.teamMember.updateMany({
      where: { id: fiche.id, updatedAt: version, erasureRequestedAt: null },
      data: {
        photoKind: "reelle",
        photoStoragePath: cible.originalPath,
        photoUrl256: `/api/equipe/photo/${e.jeton}/256`,
        photoUrl1024: `/api/equipe/photo/${e.jeton}/1024`,
        photoEtat: "validee",
        photoValideeAt: maintenant,
        photoValideeParAdminId: null,
        photoRefusMotif: null,
        photoAlt: fiche.photoAlt ?? `Photo de ${fiche.firstName}`,
        ...(fiche.photoConsentAt
          ? {}
          : {
              photoConsentAt: maintenant,
              photoConsentVersion: TEAM_CONSENT_VERSIONS.photo.v2.version,
              consentSource: "espace_apporteur",
            }),
      },
    });
  let aEcrire = await ecrire(fiche.updatedAt);
  if (aEcrire.count !== 1) {
    // La version a pu bouger pour autre chose (fin d'un cycle du chef) : une relecture, un seul nouvel essai,
    // jamais si la photo de la fiche a changé entre-temps (choix plus récent de la personne).
    const relue = await tx.teamMember.findUnique({
      where: { id: fiche.id },
      select: SELECT_FICHE,
    });
    if (!relue || ficheBloquee(relue) || !memePhoto(fiche, relue)) {
      return { ok: false, raison: "erreur" };
    }
    aEcrire = await ecrire(relue.updatedAt);
  }
  if (aEcrire.count !== 1) return { ok: false, raison: "erreur" };

  // Registre de preuve : l'accord posé par ce geste s'y inscrit, dans la même transaction (le retrait par
  // la personne y écrit déjà son « optout »). Accord déjà en place : rien de neuf à prouver.
  if (!fiche.photoConsentAt && fiche.contactEmailHash) {
    await tx.consentEvent.create({
      data: {
        personKey: fiche.contactEmailHash,
        formRef: TEAM_CONSENT_VERSIONS.photo.v2.formRef,
        consentVersion: TEAM_CONSENT_VERSIONS.photo.v2.version,
        action: "optin",
        occurredAt: maintenant,
        ipHash: null,
        userAgent: null,
      },
    });
  }

  if (actuelle) {
    await tx.teamMemberPhoto.update({
      where: { id: actuelle.id },
      data: { etat: "precedente", remplaceeAt: maintenant },
    });
  }
  await tx.teamMemberPhoto.update({
    where: { id: cible.id },
    data: {
      etat: "publiee",
      jeton: e.jeton,
      publieeAt: maintenant,
      retireeAt: null,
      retraitOrigine: null,
      retireePar: null,
    },
  });
  await evenement(tx, fiche.id, e.action, "personne", {
    photoId: cible.id,
    remplace: actuelle?.id ?? null,
  });
  return { ok: true, ancienJeton: actuelle?.jeton ?? null, ancienPhotoId: actuelle?.id ?? null };
}

/** Adresses d'une ancienne photo à purger : API historique et douze adresses lisibles (actuelles et anciennes). */
export function anciennesAdresses(
  slug: string,
  accord: ReturnType<typeof accordPourPhoto>,
  ancienJeton: string,
): string[] {
  const lisibles = ([1024, 640, 256] as const).flatMap((l) =>
    (["avif", "webp"] as const).flatMap((f) => [
      adressePhoto({ slug, accord, jeton: ancienJeton }, l, f, true),
      adressePhotoAncienne({ slug, accord, jeton: ancienJeton }, l, f),
    ]),
  );
  return [
    `/api/equipe/photo/${ancienJeton}/256`,
    `/api/equipe/photo/${ancienJeton}/1024`,
    ...lisibles,
  ];
}

/** Hors transaction, jamais bloquant : mise à l'écart, purge des anciennes adresses, alerte. */
export async function purgerApresChangement(f: Fiche, ancienJeton: string | null): Promise<void> {
  try {
    if (ancienJeton) await mettreALEcart(ancienJeton);
  } catch (err) {
    // Les fichiers ne sont servis par aucune route (le pointeur a bougé) : l'échec n'a pas d'effet public.
    console.error(
      "[photo-auto] mise à l'écart impossible",
      (err as { code?: string }).code ?? "inconnue",
    );
  }
  try {
    const accord = accordPourPhoto(f.categoryAnswers);
    await revalidateAndPurge(
      [
        `/fr/equipe/${f.slug}`,
        "/fr/equipe",
        // L'image de partage et le plan des images montrent aussi la photo.
        `/api/og/equipe/${f.slug}`,
        "/sitemaps/images-equipe.xml",
        ...(ancienJeton ? anciennesAdresses(f.slug, accord, ancienJeton) : []),
      ],
      revalidatePath,
      "photo-apporteur",
    );
  } catch (err) {
    console.error("[photo-auto] purge impossible", (err as { code?: string }).code ?? "inconnue");
  }
}

export async function apresPublication(e: {
  fiche: Fiche;
  ancienJeton: string | null;
  photoId: string;
  dossier: { id: string; prenom: string; nom: string };
  evenement: "publiee" | "revenue";
}): Promise<void> {
  await purgerApresChangement(e.fiche, e.ancienJeton);
  try {
    // Ne lève jamais ; attendue pour que le test soit déterministe.
    await alerterPhotoApporteur({
      photoId: e.photoId,
      apporteurId: e.dossier.id,
      prenom: e.dossier.prenom,
      nom: e.dossier.nom,
      evenement: e.evenement,
    });
  } catch {
    // Telegram muet : la publication reste.
  }
}
