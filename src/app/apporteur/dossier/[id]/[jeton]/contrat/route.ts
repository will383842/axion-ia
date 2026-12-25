// Le contrat rempli, en PDF, AVANT signature : `/apporteur/dossier/<id>/<jeton>/contrat`.
//
// Même lien que la page, mêmes règles : un jeton faux ou révoqué, un dossier inconnu,
// déjà envoyé à la vérification, refusé ou résilié → 404 neutre. Dossier signé : le contrat
// signé des deux parties (R2), s'il existe. Le PDF est rendu
// sans signature (`apporteur: null`, `societe: null`) ; le contrat contresigné part par
// e-mail. Rendu à la demande, jamais au build (`lireDossierParLien` refuse la base factice).

import { peutLireSesPieces } from "@/features/apporteurs-reseau/acces-pieces";
import { NextResponse } from "next/server";

import { getClientIp } from "@/lib/client-ip";
import { dispositionDemandee, enTeteContentDisposition } from "@/lib/content-disposition";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { rendreContratPdf, texteDuContrat } from "@/features/apporteurs-reseau/contrat-pdf";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { etatDeLaPage, valeursDuContrat } from "@/features/apporteurs-reseau/signature";
import { lireContratPdf } from "@/features/apporteurs-reseau/verification";
import { lireVersionASigner } from "@/features/apporteurs-reseau/version-a-signer-lecture";

export const dynamic = "force-dynamic";

const ENTETES_COMMUNS = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "same-origin",
} as const;

function introuvable(): NextResponse {
  return new NextResponse("Introuvable", { status: 404, headers: ENTETES_COMMUNS });
}

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string; jeton: string }> },
): Promise<NextResponse> {
  const { id, jeton } = await ctx.params;
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  const debit = await checkRateLimit(`apporteur-dossier:pdf:${ip ?? "sans-ip"}`, {
    limit: 20,
    windowSec: 900,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) {
    return new NextResponse("Trop de demandes", { status: 429, headers: ENTETES_COMMUNS });
  }

  const dossier = await lireDossierParLien(id, jeton);
  // Mode restreint (retiré du réseau, 2026-10-07) : ni contrat ni dossier par ce lien.
  // PR K : un résilié (payé ou non) relit son contrat signé ; le restreint « retiré » non.
  if (!dossier) return introuvable();
  const lectureDesPieces = peutLireSesPieces(dossier);
  if (dossier.restreint && !lectureDesPieces) return introuvable();

  // Contrat signé des deux parties : l'apporteur peut le retélécharger depuis son lien.
  if (lectureDesPieces) {
    const signe = dossier.aContratSigne ? await lireContratPdf(dossier.id, "signe") : null;
    if (!signe) return introuvable();
    return new NextResponse(new Uint8Array(signe), {
      status: 200,
      headers: {
        ...ENTETES_COMMUNS,
        "Content-Type": "application/pdf",
        "Content-Disposition": enTeteContentDisposition(
          dispositionDemandee(req.url),
          "contrat-apporteur-axion-ia-signe.pdf",
        ),
      },
    });
  }
  if (etatDeLaPage(dossier.statut) !== "modifiable") return introuvable();

  // La version que la page fait signer (même fonction que la signature) ; éteint, comme avant.
  const choix = await lireVersionASigner(dossier.id);
  const valeurs = valeursDuContrat(dossier, new Date());
  const pdf = await rendreContratPdf({
    ...(choix.gabarit ? { version: choix.version } : {}),
    texte: choix.gabarit
      ? texteDuContrat(valeurs, choix.version, choix.gabarit)
      : texteDuContrat(valeurs),
    apporteur: null,
    societe: null,
  });
  return new NextResponse(new Uint8Array(pdf), {
    status: 200,
    headers: {
      ...ENTETES_COMMUNS,
      "Content-Type": "application/pdf",
      "Content-Disposition": enTeteContentDisposition(
        dispositionDemandee(req.url),
        "contrat-apporteur-axion-ia.pdf",
      ),
    },
  });
}
