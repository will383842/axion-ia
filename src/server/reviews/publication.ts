/**
 * M23 — e-mail transactionnel `avis-publie` à l'AUTEUR, à la PREMIÈRE publication de son avis
 * (chantier « Avis », lot L16).
 *
 * Derrière un interrupteur NEUF, ÉTEINT par défaut : `avis.publication.notifier` (+ `.depuis`,
 * posée à l'allumage). Garde-fous, tous testés :
 *   · interrupteur éteint, absent, non booléen ou illisible → rien n'est écrit, rien n'est mis en file ;
 *   · jamais pour un avis déjà publié (même une seule fois, même masqué puis republié) : on ne
 *     notifie que si `premierePublicationAt` était NULLE avant ce geste ;
 *   · jamais avant la date d'allumage (`depuis` absente = éteint) ;
 *   · sans adresse utilisable : rien (« sans_adresse ») ;
 *   · l'envoi ne bloque jamais la publication : toute erreur est avalée et rendue en issue.
 * `jobId` déterministe : un seul e-mail par avis, même en cas de rejeu. Aucune adresse au journal.
 */

import { prisma } from "@/lib/prisma";
import { estSourceNonVerifiee } from "@/lib/antispam-formulaires";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { SITE_URL } from "@/lib/site-url";
import { GABARIT_AVIS_PUBLIE } from "@/lib/reviews/demandes-avis";
import { envoyerEmailAvis, type StatutEnvoiAvis } from "./envoi-avis";

export const CLE_NOTIFIER_PUBLICATION = "avis.publication.notifier";
export const CLE_NOTIFIER_PUBLICATION_DEPUIS = "avis.publication.notifier.depuis";

export type IssuePublication =
  "eteint" | "deja_publie" | "avant_allumage" | "sans_adresse" | "non_verifie" | StatutEnvoiAvis;

export interface ReglagePublication {
  readonly actif: boolean;
  readonly depuis: Date | null;
}

export async function lireReglagePublication(): Promise<ReglagePublication> {
  try {
    const l = await prisma.siteSetting.findMany({
      where: { key: { in: [CLE_NOTIFIER_PUBLICATION, CLE_NOTIFIER_PUBLICATION_DEPUIS] } },
      select: { key: true, value: true },
    });
    const v = (k: string) => l.find((x) => x.key === k)?.value;
    const brut = v(CLE_NOTIFIER_PUBLICATION_DEPUIS);
    const depuis = typeof brut === "string" ? new Date(brut) : null;
    if (v(CLE_NOTIFIER_PUBLICATION) !== true || !depuis || Number.isNaN(depuis.getTime())) {
      return { actif: false, depuis: null };
    }
    return { actif: true, depuis };
  } catch {
    return { actif: false, depuis: null };
  }
}

export async function ecrireReglagePublication(
  actif: boolean,
  adminId: string | null,
  maintenant: Date = new Date(),
): Promise<void> {
  const avant = await lireReglagePublication();
  const commun = {
    category: "general" as const,
    description: "Informer par e-mail l'auteur d'un avis publié — chantier Avis (M23).",
    updatedByAdminId: adminId,
  };
  await prisma.$transaction([
    prisma.siteSetting.upsert({
      where: { key: CLE_NOTIFIER_PUBLICATION },
      create: { key: CLE_NOTIFIER_PUBLICATION, value: actif, ...commun },
      update: { value: actif, ...commun },
    }),
    ...(actif && !avant.actif
      ? [
          prisma.siteSetting.upsert({
            where: { key: CLE_NOTIFIER_PUBLICATION_DEPUIS },
            create: {
              key: CLE_NOTIFIER_PUBLICATION_DEPUIS,
              value: maintenant.toISOString(),
              ...commun,
            },
            update: { value: maintenant.toISOString(), ...commun },
          }),
        ]
      : []),
  ]);
}

export interface PublicationAvis {
  readonly avisId: string;
  readonly publicCible: "client" | "collaborateur";
  /** `premierePublicationAt` LU AVANT le geste de publication (null = première publication). */
  readonly premierePublicationAvant: Date | null;
}

/** Adresse chiffrée et prénom de l'auteur, lus SEULEMENT si l'interrupteur est allumé. */
async function lireAuteur(p: PublicationAvis): Promise<{
  adresseChiffree: string | null;
  prenom: string | null;
  source?: string | null;
  slug?: string | null;
}> {
  if (p.publicCible === "client") {
    const r = await prisma.customerReview.findUnique({
      where: { id: p.avisId },
      select: { contactEmailEnc: true, authorFirstName: true, source: true, slug: true },
    });
    return {
      adresseChiffree: r?.contactEmailEnc ?? null,
      prenom: r?.authorFirstName ?? null,
      source: r?.source ?? null,
      slug: r?.slug ?? null,
    };
  }
  const r = await prisma.collaboratorReview.findUnique({
    where: { id: p.avisId },
    select: { contactEmailEnc: true, auteurPrenom: true },
  });
  return { adresseChiffree: r?.contactEmailEnc ?? null, prenom: r?.auteurPrenom ?? null };
}

export async function notifierPublicationAvis(
  p: PublicationAvis,
  maintenant: Date = new Date(),
): Promise<IssuePublication> {
  try {
    const reglage = await lireReglagePublication();
    if (!reglage.actif || !reglage.depuis) return "eteint";
    if (p.premierePublicationAvant !== null) return "deja_publie";
    if (maintenant.getTime() < reglage.depuis.getTime()) return "avant_allumage";
    const auteur = await lireAuteur(p);
    // Envoi sans vérification anti-spam : l'adresse saisie peut être celle d'un tiers.
    if (estSourceNonVerifiee(auteur.source)) return "non_verifie";
    const adresse = auteur.adresseChiffree ? decryptPii(auteur.adresseChiffree) : null;
    if (!adresse || !isDecryptedEmailUsable(adresse)) return "sans_adresse";
    // Un avis collaborateur n'a pas de page propre : jamais de lien vers le hub des avis clients.
    // La page de SON avis ; sans slug lisible, la liste.
    const liste = `${SITE_URL.replace(/\/+$/, "")}/fr/avis`;
    const url =
      p.publicCible === "client" ? (auteur.slug ? `${liste}/${auteur.slug}` : liste) : null;
    return await envoyerEmailAvis({
      gabarit: GABARIT_AVIS_PUBLIE,
      to: adresse,
      jobId: `avis-publie-${p.avisId}`,
      entityId: p.avisId,
      payload: { prenom: auteur.prenom ?? "", publicCible: p.publicCible, ...(url ? { url } : {}) },
    });
  } catch {
    return "echec";
  }
}
