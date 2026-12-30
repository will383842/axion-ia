// « Tout télécharger » de « Mes outils » : les visuels, le logo et les textes à publier, dans une archive.

import { getClientIp } from "@/lib/client-ip";
import { ENREGISTREMENT, enTeteContentDisposition } from "@/lib/content-disposition";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import {
  bioGuide,
  publicationsGuide,
  titreLinkedinGuide,
} from "@/features/apporteurs-reseau/supports/outils-guide";
import { lireCouleurs } from "@/features/apporteurs-reseau/supports/reseaux/couleurs";
import {
  CLES_VISUELS_OUTILS,
  rendreVisuelOutil,
} from "@/features/apporteurs-reseau/supports/reseaux/outils-visuels";

import { ENTETES_PRIVES, introuvable, refusOutils } from "../acces-outils";
import { creerZip, type FichierZip } from "../zip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  requete: Request,
  { params }: { params: Promise<{ id: string; jeton: string }> },
): Promise<Response> {
  const { id, jeton } = await params;
  try {
    const refus = await refusOutils(id, jeton);
    if (refus) return refus;
    // Chaque archive dessine toutes les images : limite à part, plus serrée que les images une par une.
    let ip: string | null = null;
    try {
      ip = hashIp(await getClientIp());
    } catch {
      ip = null;
    }
    const debit = await checkRateLimit(`apporteur-dossier:outils-zip:${ip ?? "sans-ip"}`, {
      limit: 5,
      windowSec: 900,
      surPanne: "laisser-passer",
    });
    if (!debit.allowed)
      return new Response("Trop de demandes", {
        status: 429,
        headers: { "Content-Type": "text/plain; charset=utf-8", ...ENTETES_PRIVES },
      });
    const q = new URL(requete.url).searchParams;
    const accord = q.get("accord") === "f" ? "f" : "m";
    const couleurs = lireCouleurs(q.get("couleurs"));
    const fichiers: FichierZip[] = [];
    // Un rendu à la fois : la rastérisation occupe un fil du serveur.
    for (const cle of CLES_VISUELS_OUTILS) {
      const image = await rendreVisuelOutil(cle, couleurs);
      if (image) fichiers.push({ nom: image.nomFichier, octets: new Uint8Array(image.octets) });
    }
    const textes = [
      `BIO INSTAGRAM\n${bioGuide(accord)}`,
      `TITRE LINKEDIN\n${titreLinkedinGuide(accord)}`,
      ...publicationsGuide(accord).map((t) => `${t.libelle.toUpperCase()}\n${t.texte}`),
    ].join("\n\n────────\n\n");
    fichiers.push({ nom: "textes.txt", octets: new TextEncoder().encode(textes) });
    const zip = creerZip(fichiers);
    return new Response(new Uint8Array(zip), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Length": String(zip.byteLength),
        "Content-Disposition": enTeteContentDisposition(
          ENREGISTREMENT,
          "axion-ia-outils-de-communication.zip",
        ),
        ...ENTETES_PRIVES,
      },
    });
  } catch (err) {
    console.error("[outils-zip] archive en échec", nomErreurNeutre(err));
    return introuvable();
  }
}
