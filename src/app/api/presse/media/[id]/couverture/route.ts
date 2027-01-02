/**
 * Couverture d'un dossier de presse, publique pour les assets PUBLIÉS uniquement
 * (mirror de `api/presse/media/[id]/route.ts`).
 */
import { NextResponse } from "next/server";
import { CONSULTATION, enTeteContentDisposition } from "@/lib/content-disposition";
import { prisma } from "@/lib/prisma";
import { readConsoleDoc } from "@/server/console-documents/storage";

export const dynamic = "force-dynamic";

const CONTENT_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;

  const asset = await prisma.pressMediaAsset.findFirst({
    where: { id, status: "published", deletedAt: null },
    select: { coverStoragePath: true, coverFormat: true },
  });
  const format = asset?.coverFormat ?? "";
  const contentType = CONTENT_TYPES[format];
  if (!asset?.coverStoragePath || !contentType) {
    return new NextResponse("Not found", { status: 404 });
  }

  let buffer: Buffer;
  try {
    buffer = await readConsoleDoc(asset.coverStoragePath);
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": enTeteContentDisposition(CONSULTATION, `couverture-${id}.${format}`),
      "Cache-Control": "public, max-age=3600",
    },
  });
}
