// Les IMAGES du kit réseaux, RÉSERVÉES aux apporteurs sous contrat signé :
// `/apporteur/dossier/<id>/<jeton>/supports/kit-reseaux/<réseau>/<visuel>/png[?dl=1]`.
// Même garde que les fiches PDF : lien personnel valide, dossier signé, hors mode restreint, lien d'exemple
// exclu, interrupteur `APPORTEUR_KIT_RESEAUX_ENABLED`. Le rendu est celui de `rendreVisuelKit` (PR 3393) ; le
// réseau et le visuel doivent figurer dans `kitDe` (liste blanche : Google Business absent tant que son
// interrupteur d'équipe est éteint). Tout autre cas : 404 neutre. Jamais en cache partagé, jamais indexée.
// Le nom du fichier est `FichierKit.nomFichier`, tel que fourni (prénom seul), jamais reconstruit.

import { CONSULTATION, ENREGISTREMENT, enTeteContentDisposition } from "@/lib/content-disposition";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import {
  CLES_RESEAUX,
  idVisuelActuel,
  kitDe,
  lirePersonneKit,
  rendreApercuVisuelKit,
  rendreVisuelKit,
} from "@/features/apporteurs-reseau/supports/reseaux";
import { outilsUnifiesActifs } from "@/features/apporteurs-reseau/supports/interrupteur-outils-communication";
import { avecCouleurs, lireCouleurs } from "@/features/apporteurs-reseau/supports/reseaux/couleurs";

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
  { params }: { params: Promise<{ id: string; jeton: string; reseau: string; visuel: string }> },
): Promise<Response> {
  const { id, jeton, reseau, visuel: visuelDemande } = await params;
  if (!kitReseauxActif()) return introuvable();
  // Liste blanche AVANT tout accès : un réseau ou un visuel de forme inconnue ne coûte ni débit ni base.
  const cle = CLES_RESEAUX.find((c) => c === reseau);
  if (!cle || !/^[a-z0-9-]{1,60}$/.test(visuelDemande)) return introuvable();
  // Anciens liens et favoris : l'identifiant d'hier devient celui d'aujourd'hui AVANT la liste blanche.
  const visuel = idVisuelActuel(cle, visuelDemande);
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  // 120 : un kit complet compte une quarantaine d'images (4 réseaux, photos, couvertures) ; 20 bloquait l'apporteur
  // qui les prend toutes d'un coup (429, vu en Gate B).
  const debit = await checkRateLimit(`apporteur-dossier:kit-reseaux:${ip ?? "sans-ip"}`, {
    limit: 120,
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
    const etat = await lirePersonneKit(dossier.id, dossier.prenom);
    if (etat.etat !== "pret" && etat.etat !== "sans-page") return introuvable();
    // Couleurs choisies : seulement avec le seul moteur allumé ; sinon le paramètre est ignoré.
    const personne = outilsUnifiesActifs()
      ? avecCouleurs(etat.personne, lireCouleurs(q.get("couleurs")))
      : etat.personne;
    const catalogue = kitDe(personne).reseaux.find((r) => r.cle === cle);
    if (!catalogue?.visuels.some((v) => v.id === visuel)) return introuvable();
    // `?apercu=1` : l'aperçu affiché dans l'espace, WebP réduit (le téléchargement reste le PNG exact). Son
    // rendu attend son tour dans la file des aperçus ; un téléchargement ne la traverse jamais.
    const apercu = q.get("apercu") === "1" && q.get("dl") !== "1";
    if (apercu) {
      // Rendu réduit, mis en cache (mémoire + disque du conteneur) : voir `rendreApercuReduit`.
      const reduit = await rendreApercuVisuelKit(personne, cle, visuel, {
        signal: requete.signal,
      });
      if (!reduit) return introuvable();
      return new Response(new Uint8Array(reduit.octets), {
        status: 200,
        headers: {
          "Content-Type": reduit.type,
          "Content-Length": String(reduit.octets.length),
          ...ENTETES_PRIVES,
        },
      });
    }
    const fichier = await rendreVisuelKit(personne, cle, visuel);
    if (!fichier) return introuvable();
    return new Response(new Uint8Array(fichier.octets), {
      status: 200,
      headers: {
        "Content-Type": fichier.type,
        "Content-Length": String(fichier.octets.length),
        "Content-Disposition": enTeteContentDisposition(
          q.get("dl") === "1" ? ENREGISTREMENT : CONSULTATION,
          fichier.nomFichier,
        ),
        ...ENTETES_PRIVES,
      },
    });
  } catch (err) {
    console.error(`[kit-reseaux-png] rendu en échec (${cle}/${visuel})`, nomErreurNeutre(err));
    return introuvable();
  }
}
