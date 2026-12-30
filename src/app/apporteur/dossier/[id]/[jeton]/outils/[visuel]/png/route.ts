// Les visuels de publication et le logo de « Mes outils », dessinés au serveur par le moteur du kit réseaux :
// `…/outils/<visuel>/png[?couleurs=…][&apercu=1][&dl=1]`. Même garde que les images du kit.

import { CONSULTATION, ENREGISTREMENT, enTeteContentDisposition } from "@/lib/content-disposition";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { lireCouleurs } from "@/features/apporteurs-reseau/supports/reseaux/couleurs";
import {
  CLES_VISUELS_OUTILS,
  rendreVisuelOutil,
} from "@/features/apporteurs-reseau/supports/reseaux/outils-visuels";

import { ENTETES_PRIVES, introuvable, refusOutils } from "../../acces-outils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  requete: Request,
  { params }: { params: Promise<{ id: string; jeton: string; visuel: string }> },
): Promise<Response> {
  const { id, jeton, visuel } = await params;
  // Liste blanche AVANT tout accès : un identifiant inconnu ne coûte ni débit ni base.
  if (!CLES_VISUELS_OUTILS.includes(visuel)) return introuvable();
  try {
    const refus = await refusOutils(id, jeton);
    if (refus) return refus;
    const q = new URL(requete.url).searchParams;
    const apercu = q.get("apercu") === "1" && q.get("dl") !== "1";
    const image = await rendreVisuelOutil(visuel, lireCouleurs(q.get("couleurs")), apercu);
    if (!image) return introuvable();
    return new Response(new Uint8Array(image.octets), {
      status: 200,
      headers: {
        "Content-Type": image.type,
        "Content-Length": String(image.octets.length),
        "Content-Disposition": enTeteContentDisposition(
          q.get("dl") === "1" ? ENREGISTREMENT : CONSULTATION,
          image.nomFichier,
        ),
        ...ENTETES_PRIVES,
      },
    });
  } catch (err) {
    console.error(`[outils-png] rendu en échec (${visuel})`, nomErreurNeutre(err));
    return introuvable();
  }
}
