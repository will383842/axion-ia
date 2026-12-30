// GET /guide-reseau?j=<jeton> — page « Recevoir le guide » (lot S2), en RÉPONSE HTML DE ROUTE.
//
// Aucun composant React, aucun JavaScript, aucun `page-*.js` : un formulaire HTML natif en POST vers
// `/guide-reseau/envoyer` (route), qui répond 303 vers `/guide-reseau/merci`. Pourquoi une route :
// une page App Router embarque le socle Next/React (≈ 185 Ko gz de First Load JS) et ajoute un
// chunk au bucket « page chunks publics » de `size-limit` (dépassé de 415 o par la version en page).
//
//   · interrupteur `PAGE_GUIDE_RESEAU_ENABLED` éteint → 404, rien n'est lu ;
//   · jeton absent, invalide, expiré, déjà utilisé, guide inconnu, secret mal configuré → la MÊME
//     page neutre (texte + lien vers le formulaire /guide-ia), jamais la cause ;
//   · sinon le formulaire : prénom (obligatoire), e-mail, une case obligatoire (le guide), une case facultative décochée (les informations), un champ piège.
//
// Rendu à la demande (`force-dynamic`), jamais au build : le build tourne avec une base factice
// (`stub.invalid`) et sans le secret du lien, qui n'est lu qu'ici, à la requête.
import { NOM_DU_LEURRE } from "@/lib/security/nom-du-leurre";
import { COULEURS_MARQUE } from "@/lib/brand/couleurs-marque";
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { pageGuideReseauActive } from "@/server/guides-reseau/config";
import { lireSecretLien } from "@/server/guides-reseau/secret-lien";
import {
  empreinteJeton,
  normaliserJetonRecu,
  TAILLE_MAX_JETON_RECU,
  verifierJeton,
} from "@/server/guides-reseau/lien-page-guide";
import { PRENOM_MAX, PRENOM_MIN } from "@/content/guides-reseau";
import { cibleGuideConnue } from "@/server/guides-reseau/cible-connue";
import { ENTETES_PAGE_GUIDE, echapper, pageStatique } from "./html-statique";
import { boutonSuivrePageHtml } from "@/server/guides-reseau/page-suivre";
import { TEXTES_PAGE_GUIDE as T, URL_CONFIDENTIALITE, URL_FORMULAIRE_GUIDE } from "./textes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Réseau d'origine du jeton s'il est utilisable, sinon `null`. Toute cause d'échec donne la même réponse. */
async function jetonUtilisable(
  jeton: string | null,
  secret: string | null,
): Promise<string | null> {
  if (!jeton || !secret) return null;
  try {
    const v = verifierJeton(jeton, secret, Date.now());
    // Guide inconnu = page neutre dès le GET (sinon la personne remplirait un formulaire qui échouera).
    // `cibleGuideConnue` : interrupteur éteint → liste figée seule, aucune lecture en base ; allumé →
    // liste figée OU guide actif du catalogue (base illisible : liste figée seule).
    if (!v.ok || !(await cibleGuideConnue(v.donnees.guide))) return null;
    const deja = await prisma.contactGuideReseau.findUnique({
      where: { jetonEmpreinte: empreinteJeton(jeton) },
      select: { id: true },
    });
    return deja === null ? v.donnees.reseau : null;
  } catch {
    return null;
  }
}

const CHAMP =
  "display:block;width:100%;box-sizing:border-box;margin-top:.4rem;padding:.75rem .9rem;font:inherit;font-size:1.05rem;border:1px solid #c9c2b8;border-radius:.5rem"; // hex-ok: page HTML autonome, aucun jeton Tailwind (réponse de route)

const BOUTON = `width:100%;padding:.9rem 1.2rem;font:inherit;font-size:1.05rem;font-weight:600;color:#fff;background:${COULEURS_MARQUE.terracotta};border:0;border-radius:.5rem`; // hex-ok: blanc, page HTML autonome (réponse de route)

export async function GET(req: NextRequest): Promise<NextResponse> {
  if (!pageGuideReseauActive()) {
    return new NextResponse("Not found", { status: 404, headers: ENTETES_PAGE_GUIDE });
  }
  const brut = req.nextUrl.searchParams.get("j");
  // Ponctuation finale avalée par un client de messagerie : retirée avant toute vérification.
  // Démesuré : page neutre tout de suite, avant toute normalisation, lecture ou base.
  const jeton =
    brut === null || brut.length > TAILLE_MAX_JETON_RECU ? null : normaliserJetonRecu(brut);

  const secret = lireSecretLien();
  const reseau = await jetonUtilisable(jeton, secret);
  if (reseau === null) {
    return pageStatique(
      T.titre,
      `<p>${echapper(T.lienNeutre)}</p><p><a href="${echapper(URL_FORMULAIRE_GUIDE)}">${echapper(T.lienNeutreCta)}</a></p>`,
      200,
    );
  }

  const corps = `<p>${echapper(T.intro)}</p>
<form method="post" action="/guide-reseau/envoyer">
<input type="hidden" name="j" value="${echapper(jeton as string)}">
<p><label for="prenom"><strong>${echapper(T.prenom)}</strong></label><input id="prenom" name="prenom" type="text" required minlength="${PRENOM_MIN}" maxlength="${PRENOM_MAX}" autocomplete="given-name" style="${CHAMP}"></p>
<p><label for="email"><strong>${echapper(T.email)}</strong></label><input id="email" name="email" type="email" required maxlength="254" autocomplete="email" inputmode="email" style="${CHAMP}"></p>
<div aria-hidden="true" style="position:absolute;left:-10000px"><input name="${NOM_DU_LEURRE}" type="text" tabindex="-1" autocomplete="off" readonly data-lpignore="true" data-1p-ignore data-bwignore="true" data-form-type="other"></div>
<p style="display:flex;gap:.75rem;align-items:flex-start"><input id="accord" name="accord" type="checkbox" value="oui" required style="width:1.25rem;height:1.25rem;margin-top:.2rem;flex:none"><label for="accord">${echapper(T.case)}</label></p>
<p style="display:flex;gap:.75rem;align-items:flex-start"><input id="infos" name="infos" type="checkbox" value="oui" style="width:1.25rem;height:1.25rem;margin-top:.2rem;flex:none"><label for="infos">${echapper(T.caseInfos)}</label></p>
<p style="font-size:.875rem;opacity:.8">${echapper(T.information)} <a href="${echapper(URL_CONFIDENTIALITE)}">${echapper(T.lienConfidentialite)}</a>.</p>
<p style="font-size:.875rem;opacity:.8">${echapper(T.origine)}</p>
<p><button type="submit" style="${BOUTON}">${echapper(T.envoyer)}</button></p>
</form>
<p>${echapper(T.sansCaseDebut)} <a href="${echapper(URL_FORMULAIRE_GUIDE)}">${echapper(T.sansCaseLien)}</a>.</p>`;
  // « Suivre la page » : simple lien, jamais une condition pour recevoir le guide (aucun bouton sans variable).
  return pageStatique(T.titre, corps + boutonSuivrePageHtml(reseau), 200);
}
