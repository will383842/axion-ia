/** Fiche enregistrée → valeurs initiales du formulaire de la console. Pur : aucune lecture de base. */
import type { prisma } from "@/lib/prisma";

import type { FicheInitiale } from "./CollaborateurForm";

export function ficheInitiale(
  m: NonNullable<Awaited<ReturnType<typeof prisma.teamMember.findUnique>>>,
  similariteMax: number | null = null,
): FicheInitiale {
  return {
    id: m.id,
    similariteMax,
    version: m.updatedAt.toISOString(),
    status: m.status,
    publishedAt: m.publishedAt !== null,
    category: m.category,
    firstName: m.firstName,
    organizationName: m.organizationName ?? "",
    jobTitle: m.jobTitle,
    headline: m.headline ?? "",
    bioMd: m.bioMd ?? "",
    skills: m.skills.join(", "),
    languages: m.languages.join(", "),
    websiteUrl: m.websiteUrl ?? "",
    linkedinUrl: m.linkedinUrl ?? "",
    citySlug: m.citySlug ?? "",
    departmentCode: m.citySlug ? "" : (m.departmentCode ?? ""),
    locationLabel: m.locationLabel ?? "",
    showOnMap: m.showOnMap,
    slug: m.slug,
    sortOrder: m.sortOrder,
    consentPublication: m.publicationConsentAt !== null,
    consentLinkedin: m.linkedinConsentAt !== null,
    consentNote: "", // jamais pré-remplie : un nouvel accord exige une preuve nouvelle
    photoKind: m.photoKind,
    photoConsent: m.photoConsentAt !== null,
    photoUrl256: m.photoUrl256,
    photoValidee: Boolean(m.photoValideeAt),
    photoARefaire: m.photoEtat === "a_refaire",
    questionnaireVersion: m.questionnaireVersion,
    categoryAnswers: m.categoryAnswers,
    departementAPreciser: lieuAPreciser(m.categoryAnswers),
  };
}

/** Drapeau posé à l'envoi quand le lieu saisi est ambigu (plusieurs communes de ce nom) : jamais recalculé. */
function lieuAPreciser(categoryAnswers: unknown): boolean {
  if (typeof categoryAnswers !== "object" || categoryAnswers === null) return false;
  const lieu = (categoryAnswers as Record<string, unknown>).lieu;
  return (
    typeof lieu === "object" &&
    lieu !== null &&
    (lieu as Record<string, unknown>).departementAPreciser === true
  );
}
