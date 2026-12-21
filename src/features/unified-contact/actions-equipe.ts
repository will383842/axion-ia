// [E1a] Action serveur du formulaire de la sous-page d'un collaborateur.
// Le rattachement à la page est décidé ICI, par le serveur, à partir du slug : jamais par un champ
// du navigateur (`source` est écrasé).

"use server";

import { prisma } from "@/lib/prisma";
import { resoudreFicheEquipe } from "@/lib/equipe/collaborateurs";
import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { fichePublique } from "@/lib/equipe/regles";
import { interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { DEPUIS_REPLI, slugBienForme } from "@/lib/equipe/repli-fiche-regles";
import { collaborateurSollicitable } from "@/server/reviews/collaborateur-actif";
import { traiterContactUnifie, type UnifiedContactState } from "./traiter";

const NON_DISPONIBLE: UnifiedContactState = {
  ok: false,
  error: "L'envoi a échoué. Réessayez dans un instant.",
};

/**
 * Page ouverte avant le départ de la personne (retirée, résiliée, bloquée, introuvable), envoi après : la demande
 * n'est NI attribuée NI signalée à la personne. Elle arrive à Axion-IA.com seule (console, reprise par Axion-IA.com),
 * avec l'accusé de réception neutre, sans commission. `source` neutre : `equipe:<slug>` contiendrait le prénom.
 */
function repliAxion(fd: FormData): Promise<UnifiedContactState> {
  const copie = new FormData();
  for (const [k, v] of fd.entries()) copie.append(k, v);
  copie.set("source", DEPUIS_REPLI);
  return traiterContactUnifie(copie, { repliAxion: true });
}

export async function submitContactEquipeAction(
  slug: string,
  _prev: UnifiedContactState,
  fd: FormData,
): Promise<UnifiedContactState> {
  if (typeof slug !== "string" || !slugBienForme(slug)) return NON_DISPONIBLE;
  // Interrupteur éteint : la demande n'est pas perdue, elle arrive à Axion-IA.com seule.
  if (!(await interrupteurEquipeActif("equipe.contact_page"))) return repliAxion(fd);

  // La fiche doit être publiée, ou être une page PROVISOIRE visible (même résolution que la page publique).
  // Sinon (retirée, déplacée, jamais existé, lecture en échec) : repli Axion-IA.com, jamais une demande perdue.
  const fiche = await resoudreFicheEquipe(slug).catch(() => null);
  if (!fiche) return repliAxion(fd);
  const provisoire = fiche.type === "provisoire" && fiche.fiche.slug === slug;
  if (!provisoire && (fiche.type !== "membre" || fiche.membre.slug !== slug)) return repliAxion(fd);

  // Même contrôle que `[slug]/page.tsx` : une fiche que la page publique refuse (404) n'accepte rien pour elle.
  if (fiche.type === "membre") {
    try {
      const { fiche: complete } = ficheDepuisMembre(fiche.membre);
      const publique = fichePublique(complete);
      if (!publique || publique.slug !== complete.slug || publique.slug !== slug)
        return repliAxion(fd);
    } catch {
      return repliAxion(fd);
    }
  }

  // `resoudreFicheEquipe` ne rend pas l'identifiant : lecture directe, base stub ⇒ repli.
  const membre = await prisma.teamMember
    .findFirst({
      where: {
        slug,
        // Provisoire : la visibilité vient de `resoudreFicheEquipe` (`etatPublic`), la ligne doit seulement être celle-là.
        ...(provisoire ? { provisoireEnLigneAt: { not: null } } : { status: "publie" }),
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
  if (!membre || !membre.apporteurReseauId) return repliAxion(fd);

  // Page définitive : l'apporteur doit être encore actif au moment de l'envoi (contrat signé, ni résilié, ni retiré
  // du réseau, ni effacé). Sinon (contrat ayant pris fin, classé, effacé) ou lecture en échec : Axion-IA.com seule.
  if (!provisoire) {
    const actif = await collaborateurSollicitable(membre.apporteurReseauId).catch(() => false);
    if (!actif) return repliAxion(fd);
  }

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
      ...(provisoire ? { provisoire: true } : {}),
    },
  });
}
