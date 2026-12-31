// Les FICHES de support en PDF (Journée IA, services…), RÉSERVÉES aux apporteurs sous contrat signé.
//
// `/apporteur/dossier/<id>/<jeton>/supports/fiche/<clé>/pdf[?accord=f|m][&sortie=imprimeur|bureau][&dl=1]`.
// Même garde que la carte de visite : lien personnel valide, dossier signé, hors mode restreint, lien d'exemple
// exclu ; plus l'interrupteur des fiches, la LISTE BLANCHE du catalogue et `valideeParWill`. Un document POUR
// L'APPORTEUR SEUL (S17) n'existe qu'en sortie « bureau » : `?sortie=imprimeur` y est un 404, et il n'a ni
// contact ni QR (aucun code de carte n'est créé pour lui). Tout autre cas (clé
// inconnue, fiche non validée, table absente…) : 404 neutre, sans rien dire du cas. Jamais en cache partagé,
// jamais indexée, nom de fichier neutre. Sous `apporteur/dossier/` : déjà hors du proxy.

import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { assurerCodeCarte, urlCarte } from "@/features/apporteurs-reseau/carte-code";
import { identiteCarteDe } from "@/features/apporteurs-reseau/carte-visite";
import { lireContexteCarte } from "@/features/apporteurs-reseau/carte-visite-donnees";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { apparenceCarte } from "@/features/apporteurs-reseau/carte-visite-palettes";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { departDepuisDossier } from "@/features/apporteurs-reseau/depart-six-mois";
import { renvoiJourneeIa } from "@/features/apporteurs-reseau/renvoi-journee-ia";
import { contratAuDixDe } from "@/features/apporteurs-reseau/espace-commissions";
import { versementMensuelActif } from "@/features/apporteurs-reseau/interrupteur-versement-mensuel";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import {
  afficheJourneeIaActive,
  lireModeleAffiche,
} from "@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees";
import { rendreAfficheJourneeIaPdf } from "@/features/apporteurs-reseau/supports/affiche-journee-ia-pdf";
import { CLE_AFFICHE_JOURNEE_IA } from "@/features/apporteurs-reseau/supports/affiche-journee-ia";
import { CLES_REMPLACEES, ficheServie } from "@/features/apporteurs-reseau/supports/catalogue";
import { rendreAideMemoirePdf } from "@/features/apporteurs-reseau/supports/aide-memoire-pdf";
import {
  rendreFichePdf,
  reponseFichePdf,
  sortieDe,
} from "@/features/apporteurs-reseau/supports/fiche-prospect-pdf";
import { textesAideMemoire, textesDeLaFiche } from "@/features/apporteurs-reseau/supports/fiches";
import { fichePaiement } from "@/features/apporteurs-reseau/supports/fiches/paiement";
import { supportsFichesActifs } from "@/features/apporteurs-reseau/supports/interrupteur";
import { modeleFiche } from "@/features/apporteurs-reseau/supports/modele-fiche";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENTETES_PRIVES = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "same-origin",
} as const;

const introuvable = (): Response =>
  new Response("Page introuvable.", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...ENTETES_PRIVES },
  });

const limite = (): Response =>
  new Response("Trop de demandes", {
    status: 429,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...ENTETES_PRIVES },
  });

export async function GET(
  requete: Request,
  { params }: { params: Promise<{ id: string; jeton: string; cle: string }> },
): Promise<Response> {
  const { id, jeton, cle } = await params;
  if (!supportsFichesActifs()) return introuvable();
  // Une fiche fusionnée dans une autre (sites-web → mise-en-place, 11/12/2026) : un ancien lien suit, sans 404 brut.
  const remplacante = Object.hasOwn(CLES_REMPLACEES, cle) ? CLES_REMPLACEES[cle] : undefined;
  if (remplacante) {
    const { search } = new URL(requete.url);
    const chemin = `/apporteur/dossier/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}/supports/fiche/${remplacante}/pdf`;
    return new Response(null, {
      status: 308,
      headers: { Location: `${chemin}${search}`, ...ENTETES_PRIVES },
    });
  }
  // Liste blanche AVANT tout accès : une clé inconnue ou non validée ne coûte ni débit ni base.
  const fiche = ficheServie(cle);
  if (!fiche) return introuvable();
  // L'affiche Journée IA a son propre interrupteur (éteint par défaut) : éteint, elle n'existe pas (404 neutre).
  if (fiche.cle === CLE_AFFICHE_JOURNEE_IA && !(await afficheJourneeIaActive()))
    return introuvable();
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  const debit = await checkRateLimit(`apporteur-dossier:fiche:${ip ?? "sans-ip"}`, {
    limit: 20,
    windowSec: 900,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) return limite();
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return introuvable();
  try {
    const q = new URL(requete.url).searchParams;
    const dossier = await lireDossierParLien(id, jeton);
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
      return introuvable();
    // S11 : l'aide-mémoire est POUR L'APPORTEUR SEUL : « bureau » uniquement (jamais de sortie imprimeur, quoi que
    // demande `?sortie=`), ni code de carte, ni identité, ni QR : rien de la personne n'y entre.
    if (fiche.cle === "aide-memoire") {
      const octets = await rendreAideMemoirePdf(
        textesAideMemoire(new Date(), departDepuisDossier(dossier)),
      );
      return reponseFichePdf(octets, fiche.cle, q.get("dl") === "1", "bureau");
    }
    // L'AFFICHE Journée IA (recto + verso) : remplie au nom de CET apporteur ; ni code de carte, ni accord à choisir.
    if (fiche.cle === CLE_AFFICHE_JOURNEE_IA) {
      const sortieAffiche = sortieDe(q.get("sortie"));
      if (!fiche.sorties.includes(sortieAffiche)) return introuvable();
      const octets = await rendreAfficheJourneeIaPdf(
        await lireModeleAffiche(dossier),
        sortieAffiche,
      );
      return reponseFichePdf(octets, fiche.cle, q.get("dl") === "1", sortieAffiche, fiche.format);
    }
    // « Comment je suis payé » dit la date de SON contrat ; contrat illisible : 404, jamais une date au hasard.
    const textes =
      fiche.cle === "paiement"
        ? fichePaiement(
            versementMensuelActif() && (await contratAuDixDe(dossier.id)),
            false,
            renvoiJourneeIa(dossier),
          )
        : textesDeLaFiche(fiche.cle);
    if (!textes) return introuvable();
    // `?sortie=imprimeur` (A4 + 1,5 mm de fond perdu) ou `?sortie=bureau` (A4 exact, défaut) ; une sortie que
    // la fiche ne propose pas (S17 : bureau seulement) est un 404.
    const sortie = sortieDe(q.get("sortie"));
    if (!fiche.sorties.includes(sortie)) return introuvable();
    let modele;
    if (fiche.audience === "apporteur") {
      // Ni contact ni QR sur ce document : rien n'est lu ni créé pour la carte.
      modele = modeleFiche(textes, identiteCarteDe(dossier), {
        palette: "neutre",
        accord: "m",
        urlQr: "",
      });
    } else {
      const code = await assurerCodeCarte(dossier.id);
      if (!code) return introuvable();
      const ctx = await lireContexteCarte(dossier.id);
      // Fiche (`presenteeComme`) > choix explicite de l'onglet (`accord=f|m`) > neutre.
      const a = apparenceCarte(ctx, q.get("accord"));
      modele = modeleFiche(textes, identiteCarteDe(dossier), {
        palette: a.cle,
        accord: a.accord,
        urlQr: urlCarte(code),
        pageEnLigne: ctx.pageEnLigne,
      });
    }
    const octets = await rendreFichePdf(modele, sortie);
    return reponseFichePdf(octets, fiche.cle, q.get("dl") === "1", sortie, fiche.format);
  } catch (err) {
    // Neutre pour la personne (404), mais pas muet pour l'exploitation : le NOM de l'erreur et la clé de fiche
    // (catalogue public) seulement — ni jeton, ni identifiant de dossier ou de personne.
    console.error(`[fiche-pdf] rendu en échec (fiche « ${fiche.cle} »)`, nomErreurNeutre(err));
    return introuvable();
  }
}
