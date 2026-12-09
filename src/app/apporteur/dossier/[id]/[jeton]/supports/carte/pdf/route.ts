// La CARTE DE VISITE de l'apporteur en PDF, RÉSERVÉE aux apporteurs sous contrat signé.
//
// `/apporteur/dossier/<id>/<jeton>/supports/carte/pdf?format=recto|verso|complet[&accord=f|m][&dl=1]`.
// Même garde que l'affiche du challenge : interrupteur des cartes, lien personnel valide, dossier signé, hors mode
// restreint, lien d'exemple exclu. Tout autre cas (format inconnu, table absente…) : 404 neutre, sans rien dire du
// cas. Jamais en cache partagé, jamais indexée. Sous `apporteur/dossier/` : déjà hors du proxy.

import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { assurerCodeCarte, urlCarte } from "@/features/apporteurs-reseau/carte-code";
import {
  FORMATS_CARTE,
  type FormatCarte,
  identiteCarteDe,
  modeleCarte,
} from "@/features/apporteurs-reseau/carte-visite";
import { lireContexteCarte } from "@/features/apporteurs-reseau/carte-visite-donnees";
import { clePalette } from "@/features/apporteurs-reseau/carte-visite-palettes";
import { rendreCartePdf, reponseCartePdf } from "@/features/apporteurs-reseau/carte-visite-pdf";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { carteVisiteActive } from "@/features/apporteurs-reseau/interrupteur-carte-visite";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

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
  { params }: { params: Promise<{ id: string; jeton: string }> },
): Promise<Response> {
  const { id, jeton } = await params;
  if (!carteVisiteActive()) return introuvable();
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  const debit = await checkRateLimit(`apporteur-dossier:carte:${ip ?? "sans-ip"}`, {
    limit: 20,
    windowSec: 900,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) return limite();
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return introuvable();
  try {
    const q = new URL(requete.url).searchParams;
    const format = q.get("format");
    if (!format || !(FORMATS_CARTE as readonly string[]).includes(format)) return introuvable();
    const dossier = await lireDossierParLien(id, jeton);
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
      return introuvable();
    const code = await assurerCodeCarte(dossier.id);
    if (!code) return introuvable();
    const ctx = await lireContexteCarte(dossier.id);
    // « f » ou « m » de la fiche : choix verrouillé. Sinon, le choix de l'onglet (défaut « m »).
    const accord = ctx.accordPage === "n" ? (q.get("accord") === "f" ? "f" : "m") : ctx.accordPage;
    const modele = modeleCarte(identiteCarteDe(dossier), {
      palette: clePalette(ctx.pageEnLigne, ctx.palette),
      accord,
      pageEnLigne: ctx.pageEnLigne,
      urlQr: urlCarte(code),
    });
    const octets = await rendreCartePdf(modele, format as FormatCarte);
    return reponseCartePdf(octets, format as FormatCarte, q.get("dl") === "1");
  } catch {
    return introuvable();
  }
}
