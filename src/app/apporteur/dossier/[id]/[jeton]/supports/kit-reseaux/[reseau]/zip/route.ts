// « Tout télécharger » d'un réseau du kit : UNE archive ZIP des images prêtes,
// `/apporteur/dossier/<id>/<jeton>/supports/kit-reseaux/<réseau>/zip`. Mêmes gardes que la route PNG voisine
// (interrupteur du kit, lien personnel, dossier signé hors mode restreint, lien d'exemple exclu, débit, 404
// neutre). Le rendu est celui de `rendreVisuelKit` (moteur de la session 0e, lecture seule) ; l'assemblage
// réemploie `creerZip` des outils de communication. Aucun visuel réservé à la console, aucun visuel dont la
// photo manque : la route PNG répondrait 404 pour eux, ils ne sont pas dans l'archive non plus.

import { creerZip, type FichierZip } from "@/app/apporteur/dossier/[id]/[jeton]/outils/zip";
import { CONSULTATION, ENREGISTREMENT, enTeteContentDisposition } from "@/lib/content-disposition";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import { visuelExigePhoto } from "@/features/apporteurs-reseau/supports/kit-reseaux-photo";
import {
  CLES_RESEAUX,
  kitDe,
  lirePersonneKit,
  rendreVisuelKit,
} from "@/features/apporteurs-reseau/supports/reseaux";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENTETES_PRIVES = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "same-origin",
} as const;

const reponse = (corps: string, status: number): Response =>
  new Response(corps, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...ENTETES_PRIVES },
  });

export async function GET(
  requete: Request,
  { params }: { params: Promise<{ id: string; jeton: string; reseau: string }> },
): Promise<Response> {
  const { id, jeton, reseau } = await params;
  if (!kitReseauxActif()) return reponse("Page introuvable.", 404);
  const cle = CLES_RESEAUX.find((c) => c === reseau);
  if (!cle) return reponse("Page introuvable.", 404);
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  const debit = await checkRateLimit(`apporteur-dossier:kit-reseaux-zip:${ip ?? "sans-ip"}`, {
    limit: 6,
    windowSec: 900,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) return reponse("Trop de demandes", 429);
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return reponse("Page introuvable.", 404);
  try {
    const dossier = await lireDossierParLien(id, jeton);
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
      return reponse("Page introuvable.", 404);
    const etat = await lirePersonneKit(dossier.id, dossier.prenom);
    if (etat.etat !== "pret" && etat.etat !== "sans-page") return reponse("Page introuvable.", 404);
    const catalogue = kitDe(etat.personne).reseaux.find((r) => r.cle === cle);
    if (!catalogue) return reponse("Page introuvable.", 404);
    const fichiers: FichierZip[] = [];
    for (const v of catalogue.visuels) {
      if (v.reserveConsole) continue;
      if (visuelExigePhoto(v.gabarit) && !etat.personne.sansPage && !etat.personne.jetonPhoto)
        continue;
      const f = await rendreVisuelKit(etat.personne, cle, v.id);
      if (f) fichiers.push({ nom: f.nomFichier, octets: new Uint8Array(f.octets) });
    }
    if (fichiers.length === 0) return reponse("Page introuvable.", 404);
    const archive = creerZip(fichiers);
    const dl = new URL(requete.url).searchParams.get("dl") === "1";
    return new Response(archive, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Length": String(archive.length),
        "Content-Disposition": enTeteContentDisposition(
          dl ? ENREGISTREMENT : CONSULTATION,
          `axion-ia-com-${cle}-images.zip`,
        ),
        ...ENTETES_PRIVES,
      },
    });
  } catch (err) {
    console.error(`[kit-reseaux-zip] archive en échec (${cle})`, nomErreurNeutre(err));
    return reponse("Page introuvable.", 404);
  }
}
