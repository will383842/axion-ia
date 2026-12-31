// Fichier d'un envoi gardé par le champ piège : administrateurs, après contrôle antivirus.

import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/auth";
import { getClientIp } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";
import { refuserSiHorsConsole } from "@/server/auth/garde-route-console";
import { peutVoirEnvoisAVerifier } from "@/server/auth/habilitations";
import { lireCvVerifie, stockageInaccessible } from "@/server/careers/cv-storage";
import { refusFichierAbsent, refusOuverture } from "@/server/careers/refus-ouverture";
import { lireFichierGarde } from "@/server/securite/envois-pieges-lecture";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  {
    params,
  }: { params: Promise<{ locale: string; adminPrefix: string; id: string; rang: string }> },
): Promise<NextResponse> {
  const horsConsole = await refuserSiHorsConsole(params);
  if (horsConsole) return horsConsole;
  const session = await auth();
  if (!session?.user?.id) return new NextResponse("Unauthorized", { status: 401 });
  const role = (session.user as { role?: string }).role;
  if (!peutVoirEnvoisAVerifier(role)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const { id, rang } = await params;
  if (!z.string().uuid().safeParse(id).success || !/^\d$/.test(rang)) {
    return new NextResponse("Not found", { status: 404 });
  }
  const fichier = await lireFichierGarde(id, Number(rang));
  if (!fichier) return new NextResponse("Not found", { status: 404 });

  try {
    const lecture = await lireCvVerifie(fichier.chemin, "envoi à vérifier, à l'ouverture");
    if (lecture.etat !== "ok") return refusOuverture(lecture.etat);
    try {
      await prisma.activityLog.create({
        data: {
          adminUserId: session.user.id,
          action: "securite.champ-piege.fichier.telecharge",
          targetType: "FormulairePublic",
          targetId: id,
          ipAddress: await getClientIp(),
        },
      });
    } catch {
      // Un journal indisponible ne prive pas de la pièce.
    }
    return new NextResponse(new Uint8Array(lecture.octets), {
      headers: {
        "Content-Type": "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `attachment; filename="${fichier.nom.replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT")
      return refusFichierAbsent(await stockageInaccessible());
    return new NextResponse("File unavailable", { status: 404 });
  }
}
