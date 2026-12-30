/**
 * Information de l'auteur d'un avis REFUSÉ (lot L11 du chantier « Avis », obligation de
 * transparence) : e-mail `avis-refuse` avec le motif en clair et la possibilité de redéposer,
 * puis `motif_refus_notifie_at` (preuve d'information).
 *
 * L'envoi passe par `EnvoiAvisPort`, par défaut INERTE tant que l'interrupteur `avis.refus.notifier` est éteint (défaut), puis service réel du lot L8 (`avis-refuse`). Sans file ou retenue (opposition, rebond) :
 * aucune preuve n'est posée — la console peut donc distinguer « auteur informé » de « pas encore ».
 * Pour les avis collaborateurs (lot L6), appeler `envoyerRefusAvis` avec `publicCible:
 * "collaborateur"` puis poser `motif_refus_notifie_at` sur `collaborator_reviews`.
 */

import { prisma } from "@/lib/prisma";
import { estSourceNonVerifiee } from "@/lib/antispam-formulaires";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { SITE_URL } from "@/lib/site-url";
import { estMotifRefus, libelleMotifRefus } from "@/lib/reviews/motifs-refus";
import { envoiAvis, type IssueEnvoiAvis } from "./envoi-avis";

export type IssueRefus = IssueEnvoiAvis | "sans_adresse" | "motif_inconnu" | "non_verifie";

export async function envoyerRefusAvis(p: {
  avisId: string;
  publicCible: "client" | "collaborateur";
  adresseChiffree: string | null;
  prenom: string | null;
  motif: string;
}): Promise<IssueRefus> {
  if (!estMotifRefus(p.motif)) return "motif_inconnu";
  const adresse = p.adresseChiffree ? decryptPii(p.adresseChiffree) : null;
  if (!adresse || !isDecryptedEmailUsable(adresse)) return "sans_adresse";
  return envoiAvis().refusAvis({
    avisId: p.avisId,
    publicCible: p.publicCible,
    destinataire: adresse,
    prenom: p.prenom,
    motif: p.motif,
    motifLibelle: libelleMotifRefus(p.motif),
    lienRedepot:
      p.publicCible === "client" ? `${SITE_URL.replace(/\/+$/, "")}/fr/avis/deposer` : null,
    jobId: `avis-refuse-${p.avisId}-${p.motif}`,
  });
}

/** Avis client refusé : informe l'auteur et pose la preuve si l'envoi est accepté. */
export async function notifierRefusAvisClient(
  avisId: string,
  maintenant: Date = new Date(),
): Promise<IssueRefus> {
  const r = await prisma.customerReview.findUnique({
    where: { id: avisId },
    select: { motifRefus: true, contactEmailEnc: true, authorFirstName: true, source: true },
  });
  if (!r?.motifRefus) return "motif_inconnu";
  // Envoi sans vérification anti-spam : l'adresse saisie peut être celle d'un tiers.
  if (estSourceNonVerifiee(r.source)) return "non_verifie";
  const issue = await envoyerRefusAvis({
    avisId,
    publicCible: "client",
    adresseChiffree: r.contactEmailEnc,
    prenom: r.authorFirstName,
    motif: r.motifRefus,
  });
  if (issue === "mis_en_file") {
    await prisma.customerReview.update({
      where: { id: avisId },
      data: { motifRefusNotifieAt: maintenant },
    });
  }
  return issue;
}
