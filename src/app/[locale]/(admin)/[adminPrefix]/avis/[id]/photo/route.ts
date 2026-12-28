// Sert la photo PRIVÉE (dépôt) d'un avis pour prévisualisation admin (avant
// publication). Auth role-gated, jamais caché, jamais public.

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { lireCvVerifie } from "@/server/careers/cv-storage";
import { refusOuverture } from "@/server/careers/refus-ouverture";
import { detectMimeFromMagicBytes } from "@/lib/image-utils";
import { refuserSiHorsConsole } from "@/server/auth/garde-route-console";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ locale: string; adminPrefix: string; id: string }> },
): Promise<Response> {
  const horsConsole = await refuserSiHorsConsole(params);
  if (horsConsole) return horsConsole;
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user || !(role === "super_admin" || role === "admin" || role === "editor")) {
    return new Response("Unauthorized", { status: 401 });
  }
  const { id } = await params;
  const review = await prisma.customerReview.findUnique({
    where: { id },
    select: { photoStoragePath: true },
  });
  if (!review?.photoStoragePath) return new Response("Not found", { status: 404 });
  try {
    const lecture = await lireCvVerifie(
      review.photoStoragePath,
      "photo d'avis client, à l'ouverture",
      { dossier: { type: "customer_review", id } },
    );
    if (lecture.etat !== "ok") return refusOuverture(lecture.etat);
    const buf = lecture.octets;
    const mime = detectMimeFromMagicBytes(buf) ?? "image/jpeg";
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": mime,
        "Content-Disposition": "inline",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
