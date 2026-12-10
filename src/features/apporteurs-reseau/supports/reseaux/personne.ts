import "server-only";

import { aUnContour, villesDuDepartement } from "@/components/equipe/CarteDepartement";
import { anneesDeMetier } from "@/components/equipe/RepereCollaborateur";
import { resoudreFicheEquipe } from "@/lib/equipe/collaborateurs";
import { accordDe, ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { nomDepartement } from "@/lib/equipe/departements";
import { paletteDe } from "@/lib/equipe/palette";
import { lieuApres } from "@/lib/equipe/reponse-courte";
import { fichePublique, SLUG_DIRIGEANT_PRINCIPAL } from "@/lib/equipe/regles";
import { SITE_URL } from "@/lib/site-url";
import { prisma } from "@/lib/prisma";
import { jetonDeUrl } from "@/server/equipe/photo-variantes";
import type { EtatKit, PersonneKit } from "./types";

const INTITULE_MAX = 60;

/** « l'Isère » → « Isère », « le Rhône » → « Rhône » : le nom nu, pour les visuels. */
function sansArticle(nom: string): string {
  return nom.replace(/^(l'|le |la |les )/i, "");
}

/** `${SITE_URL}/fr/equipe/<slug>` et sa forme courte « axion-ia.com/fr/equipe/<slug> ». */
export function adressesDe(slug: string): { url: string; urlCourte: string } {
  const url = `${SITE_URL}/fr/equipe/${slug}`;
  return { url, urlCourte: url.replace(/^https?:\/\//, "") };
}

/**
 * La personne derrière le dossier, prête pour le kit. Tout vient de sa page publique EN LIGNE (jamais du dossier
 * brut) : prénom seul, lieu et textes déjà filtrés par `fichePublique`. Ne lève JAMAIS : toute erreur est
 * `indisponible`. Le dirigeant principal n'a pas de kit.
 */
export async function lirePersonneKit(dossierId: string): Promise<EtatKit> {
  try {
    const lien = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: dossierId },
      select: { slug: true },
    });
    if (!lien || lien.slug === SLUG_DIRIGEANT_PRINCIPAL) return { etat: "page-hors-ligne" };
    const r = await resoudreFicheEquipe(lien.slug);
    if (!r || r.type !== "membre" || r.membre.category !== "apporteur")
      return { etat: "page-hors-ligne" };

    const accord = accordDe(r.membre);
    const palette = paletteDe(r.membre.categoryAnswers);
    if (accord === "n" || !palette) return { etat: "sans-accord" };

    const { fiche, contenu } = ficheDepuisMembre(r.membre);
    const pub = fichePublique(fiche);
    if (!pub || pub.estDirigeantPrincipal) return { etat: "indisponible" };

    const departement = nomDepartement(pub.departement);
    const intitule = pub.fonction.replace(/\s+/g, " ").trim();
    // `getPublishedMember` a déjà retiré la photo non validée ; `pub.photo` exige vraie photo + consentement daté.
    const jeton = pub.photo ? jetonDeUrl(r.membre.photoUrl1024) : null;
    // « Ans de métier » comme la page : écart entre l'année de mise à jour et la première année du parcours.
    const metier = contenu.v2
      ? anneesDeMetier(contenu.v2, Number(contenu.dateMiseAJour.slice(0, 4)))
      : null;
    // Silhouette du département et point de la ville : seulement si le contour existe (métropole) ; sinon pas de carte.
    const brut = (pub.departement ?? "").trim().toUpperCase();
    const code = /^\d$/.test(brut) ? `0${brut}` : brut;
    const codeDep = aUnContour(code) ? code : null;
    const pointVille = codeDep
      ? (villesDuDepartement(codeDep, pub.ville, 1).find((v) => v.ici) ?? null)
      : null;
    const personne: PersonneKit = {
      slug: pub.slug,
      nom: pub.nom,
      accord,
      palette,
      lieu: lieuApres(pub),
      lieuCourt: pub.ville ?? (departement ? sansArticle(departement) : null),
      intitule: intitule !== "" && intitule.length <= INTITULE_MAX ? intitule : null,
      secteurs: (pub.metiers ?? []).slice(0, 5).map((m) => m.nom),
      ...adressesDe(pub.slug),
      jetonPhoto: jeton,
      metier,
      codeDep,
      pointVille: pointVille ? { x: pointVille.x, y: pointVille.y } : null,
    };
    return { etat: "pret", personne };
  } catch {
    return { etat: "indisponible" };
  }
}
