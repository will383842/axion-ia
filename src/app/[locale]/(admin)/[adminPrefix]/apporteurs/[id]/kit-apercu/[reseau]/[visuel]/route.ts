/**
 * APERÇU d'un visuel du kit réseaux d'un apporteur, pour la console (« Voir son espace », lecture seule).
 *
 * `/fr/<adminPrefix>/apporteurs/<id>/kit-apercu/<réseau>/<visuel>` : WebP réduit, jamais le fichier à télécharger.
 * Mêmes droits que la page « Voir son espace » (`peutVoirEspaceApporteur`), même liste blanche que l'espace de
 * l'apporteur (`kitDe` : Google Business absent), dossier signé hors mode restreint. Aucun jeton n'est lu ni
 * fabriqué. Tout autre cas : 404 neutre. Jamais en cache partagé, jamais indexé.
 */

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { lireEspacePourConsole } from "@/features/apporteurs-reseau/donnees";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { apercuWebp } from "@/features/apporteurs-reseau/supports/apercu-kit";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import {
  CLES_RESEAUX,
  kitDe,
  lirePersonneKit,
  rendreVisuelKit,
} from "@/features/apporteurs-reseau/supports/reseaux";
import { refuserSiHorsConsole } from "@/server/auth/garde-route-console";
import { peutVoirEspaceApporteur } from "@/server/auth/habilitations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRIVE = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
} as const;

const refus = (statut: number, texte: string): NextResponse =>
  new NextResponse(texte, {
    status: statut,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...PRIVE },
  });

export async function GET(
  requete: Request,
  {
    params,
  }: {
    params: Promise<{
      locale: string;
      adminPrefix: string;
      id: string;
      reseau: string;
      visuel: string;
    }>;
  },
): Promise<NextResponse> {
  const horsConsole = await refuserSiHorsConsole(params);
  if (horsConsole) return horsConsole;
  const session = await auth();
  if (!session?.user?.id) return refus(401, "Session expirée : reconnectez-vous.");
  const role = (session.user as { role?: string }).role ?? "";
  if (!peutVoirEspaceApporteur(role)) return refus(403, "Accès réservé.");
  const { id, reseau, visuel } = await params;
  const cle = CLES_RESEAUX.find((c) => c === reseau);
  if (!kitReseauxActif() || !UUID.test(id) || !cle || !/^[a-z0-9-]{1,60}$/.test(visuel))
    return refus(404, "Aperçu introuvable.");
  try {
    const espace = await lireEspacePourConsole(id.toLowerCase());
    if (espace.etat !== "ouvert") return refus(404, "Aperçu introuvable.");
    const d = espace.dossier;
    if (d.restreint || etatDeLaPage(d.statut) !== "signe") return refus(404, "Aperçu introuvable.");
    const etat = await lirePersonneKit(d.id, d.prenom);
    if (etat.etat !== "pret" && etat.etat !== "sans-page") return refus(404, "Aperçu introuvable.");
    const r = kitDe(etat.personne).reseaux.find((x) => x.cle === cle);
    if (!r?.visuels.some((v) => v.id === visuel)) return refus(404, "Aperçu introuvable.");
    const fichier = await rendreVisuelKit(etat.personne, cle, visuel, {
      apercu: true,
      signal: requete.signal,
    });
    if (!fichier) return refus(404, "Aperçu introuvable.");
    const webp = await apercuWebp(fichier.octets, fichier.largeur);
    return new NextResponse(new Uint8Array(webp), {
      status: 200,
      headers: { "Content-Type": "image/webp", "Content-Length": String(webp.length), ...PRIVE },
    });
  } catch (err) {
    console.error(`[console-kit-apercu] rendu en échec (${cle}/${visuel})`, nomErreurNeutre(err));
    return refus(404, "Aperçu introuvable.");
  }
}
