// [E1a] Action serveur du formulaire de la sous-page d'un collaborateur.
// Le rattachement à la page est décidé ICI, par le serveur, à partir du slug : jamais par un champ
// du navigateur (`source` est écrasé).

"use server";

import { prisma } from "@/lib/prisma";
import { resoudreFicheEquipe } from "@/lib/equipe/collaborateurs";
import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { fichePublique } from "@/lib/equipe/regles";
import { interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { traiterContactUnifie, type UnifiedContactState } from "./traiter";

const NON_DISPONIBLE: UnifiedContactState = {
  ok: false,
  error: "Ce formulaire n'est pas disponible. Écrivez-nous depuis la page Contact.",
};

export async function submitContactEquipeAction(
  slug: string,
  _prev: UnifiedContactState,
  fd: FormData,
): Promise<UnifiedContactState> {
  if (typeof slug !== "string" || slug.length === 0 || slug.length > 120) return NON_DISPONIBLE;
  if (!(await interrupteurEquipeActif("equipe.contact_page"))) return NON_DISPONIBLE;

  // La fiche doit être publiée (même résolution que la page publique).
  const fiche = await resoudreFicheEquipe(slug).catch(() => null);
  if (!fiche || fiche.type !== "membre" || fiche.membre.slug !== slug) return NON_DISPONIBLE;

  // Même contrôle que `[slug]/page.tsx` : une fiche que la page publique refuse (404) n'accepte rien.
  try {
    const { fiche: complete } = ficheDepuisMembre(fiche.membre);
    const publique = fichePublique(complete);
    if (!publique || publique.slug !== complete.slug || publique.slug !== slug)
      return NON_DISPONIBLE;
  } catch {
    return NON_DISPONIBLE;
  }

  // `resoudreFicheEquipe` ne rend pas l'identifiant : lecture directe, base stub ⇒ refus.
  const membre = await prisma.teamMember
    .findFirst({
      where: {
        slug,
        status: "publie",
        erasureRequestedAt: null,
        category: "apporteur",
        apporteurReseauId: { not: null },
      },
      select: {
        id: true,
        apporteurReseauId: true,
        firstName: true,
        publicationConsentVersion: true,
      },
    })
    .catch(() => null);
  if (!membre || !membre.apporteurReseauId) return NON_DISPONIBLE;

  // Copie : l'objet reçu n'est pas modifié ; `source` du navigateur est ÉCRASÉ.
  const copie = new FormData();
  for (const [k, v] of fd.entries()) copie.append(k, v);
  copie.set("source", `equipe:${slug}`);

  return traiterContactUnifie(copie, {
    equipe: {
      memberId: membre.id,
      apporteurId: membre.apporteurReseauId,
      slug,
      prenom: membre.firstName,
      publicationConsentVersion: membre.publicationConsentVersion,
    },
  });
}
