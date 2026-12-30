// « Ouvrir dans Zoho » d'un e-mail non rangé : contrôle le rôle, trace l'ouverture, puis redirige.
// Une route plutôt qu'un lien direct : c'est ce qui permet de garder la trace. Le site n'appelle
// jamais Zoho ici, il donne seulement l'adresse du message au navigateur.

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import {
  CIBLE_JOURNAL,
  conditionRole,
  peutVoirEmailsNonRanges,
} from "@/features/emails-non-ranges/acces";
import { getClientIp } from "@/lib/client-ip";
import { lienZoho } from "@/lib/commercial-application/reponse-entrante";
import { prisma } from "@/lib/prisma";
import { refuserSiHorsConsole } from "@/server/auth/garde-route-console";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ENTETES = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex",
};

const refus = (status: number, texte: string): NextResponse =>
  new NextResponse(texte, {
    status,
    headers: { ...ENTETES, "Content-Type": "text/plain; charset=utf-8" },
  });

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ locale: string; adminPrefix: string; id: string }> },
): Promise<NextResponse> {
  const horsConsole = await refuserSiHorsConsole(params);
  if (horsConsole) return horsConsole;
  const session = await auth();
  if (!session?.user?.id) return refus(401, "Votre session a expiré : reconnectez-vous.");
  const role = (session.user as { role?: string }).role;
  if (!peutVoirEmailsNonRanges(role)) return refus(403, "Votre rôle n'ouvre pas ce message.");

  const { id } = await params;
  const message = UUID.test(id)
    ? await prisma.emailNonRange.findFirst({
        where: { id, ecarteLe: null, ...conditionRole(role) },
        select: { zohoMessageId: true, dossier: true },
      })
    : null;
  if (!message) return refus(404, "Ce message n'est plus disponible.");

  // Trace d'accès, sans aucun texte du message ; un journal en panne ne prive pas du message.
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: session.user.id,
        action: "emails_non_ranges.ouvert",
        targetType: CIBLE_JOURNAL,
        targetId: id,
        ipAddress: await getClientIp(),
      },
    });
  } catch {
    // silence volontaire : cf. ci-dessus
  }

  const dc = process.env["ZOHO_MAIL_DC"]?.trim().toLowerCase() || "eu";
  return new NextResponse(null, {
    status: 302,
    headers: {
      ...ENTETES,
      Location: lienZoho(dc, message.zohoMessageId, message.dossier === "spam" ? "spam" : "inbox"),
    },
  });
}
