import "server-only";

import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { resoudreFicheEquipe } from "@/lib/equipe/collaborateurs";
import { paletteDe } from "@/lib/equipe/palette";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";

import { lirePhotoEspace } from "../page-equipe-photo-espace";
import { assurerCodeCarte, urlCarte } from "../carte-code";
import { type ModeleAffiche, modeleAffiche } from "./affiche-journee-ia";

/**
 * L'affiche est servie seulement si l'interrupteur `equipe.apporteur_affiche_journee_ia` est allumé. Éteint par
 * défaut : clé absente, valeur mal formée, base indisponible ou build = éteint (jamais d'exception).
 */
export async function afficheJourneeIaActive(): Promise<boolean> {
  try {
    return await interrupteurEquipeActif(CLES_EQUIPE.afficheJourneeIaApporteur);
  } catch {
    return false;
  }
}

/**
 * Le modèle de l'affiche de CET apporteur : nom, téléphone, photo déposée, QR de SON lien court `/c/<code>` (sinon SA page web, sinon aucun QR), couleurs d'après `presenteeComme`. Toute lecture en échec donne une valeur neutre : jamais de plantage.
 */
export async function lireModeleAffiche(dossier: {
  id: string;
  prenom: string;
  nom: string;
  telephone: string | null;
}): Promise<ModeleAffiche> {
  let slug: string | null = null;
  let categoryAnswers: unknown = null;
  let pageEnLigne = false;
  try {
    const f = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: dossier.id },
      select: { slug: true, categoryAnswers: true },
    });
    if (f) {
      slug = f.slug;
      categoryAnswers = f.categoryAnswers;
      const r = await resoudreFicheEquipe(f.slug);
      pageEnLigne = !!r && r.type === "membre" && r.membre.category === "apporteur";
    }
  } catch {
    slug = null;
    pageEnLigne = false;
  }
  let photo: Buffer | null = null;
  try {
    photo = (await lirePhotoEspace(dossier.id))?.octets ?? null;
  } catch {
    photo = null;
  }
  const enLigne = pageEnLigne && slug !== null;
  // Le QR mène au lien court `/c/<code>` quand il existe : il suit la page si elle est en ligne et retombe sur
  // l'accueil si elle est retirée (jamais une 404 sur une affiche collée). Sans code : la page, si elle est en ligne.
  let urlQr = "";
  try {
    const code = await assurerCodeCarte(dossier.id);
    urlQr = code ? urlCarte(code) : "";
  } catch {
    urlQr = "";
  }
  if (urlQr === "" && enLigne && slug) urlQr = `${SITE_URL}/fr/equipe/${slug}`;
  return modeleAffiche({
    prenom: dossier.prenom,
    nom: dossier.nom,
    telephone: dossier.telephone,
    photo,
    urlQr,
    pageEnLigne: enLigne,
    palette: paletteDe(categoryAnswers),
  });
}
