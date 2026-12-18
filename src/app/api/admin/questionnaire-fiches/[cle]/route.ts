// Aperçu en ligne d'une fiche jointe à l'e-mail du questionnaire (console, 2026-12-18).
//
// Will ouvre, avant d'envoyer, le MÊME PDF que celui qui partirait en pièce jointe : la version client
// d'une fiche du catalogue (sans apporteur). Le rendu passe par `fiches-jointes.ts` (aucune copie de
// gabarit) ; la clé est validée contre la liste blanche du catalogue.
//
// Verrous : session (401 en texte, jamais une redirection qui livrerait le préfixe de la console) puis
// rôle (403) avec le prédicat commun `peutVoirLesEchanges`, comme la page qui propose le lien.
import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { peutVoirLesEchanges } from "@/features/dossier-client/roles-echanges";
import { clesValides, rendreFicheClient } from "@/features/questionnaire-preaudit/fiches-jointes";
import { CONSULTATION, enTeteContentDisposition } from "@/lib/content-disposition";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIVE = { "Cache-Control": "private, no-store" } as const;

function texte(status: number, message: string): NextResponse {
  return new NextResponse(message, {
    status,
    headers: { ...PRIVE, "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ cle: string }> },
): Promise<NextResponse> {
  const session = await auth();
  if (!session?.user) return texte(401, "Unauthorized");
  const role = (session.user as { role?: string | null }).role;
  if (!peutVoirLesEchanges(role)) return texte(403, "Forbidden");

  const { cle } = await params;
  const [valide] = clesValides([cle]);
  if (valide === undefined) return texte(404, "Not found");

  const pdf = await rendreFicheClient(valide);
  return new NextResponse(new Uint8Array(pdf), {
    status: 200,
    headers: {
      ...PRIVE,
      "Content-Type": "application/pdf",
      "Content-Disposition": enTeteContentDisposition(CONSULTATION, `axion-ia-com-${valide}.pdf`),
    },
  });
}
