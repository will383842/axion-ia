// Un morceau d'une vidéo (PUT ?i=<n>, corps = octets bruts) ou son retrait (DELETE).

import { NextResponse, type NextRequest } from "next/server";

import { VIDEO_MORCEAU_OCTETS } from "@/lib/careers/videos";
import { capturerException } from "@/lib/observability/sentry-capture";
import { ecrireMorceau, supprimerVideo } from "@/server/careers/videos-candidat";

import { candidatureDuJeton, videoDuCandidat } from "../_autorisation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Contexte = { params: Promise<{ videoId: string }> };

export async function PUT(req: NextRequest, { params }: Contexte): Promise<NextResponse> {
  const a = await candidatureDuJeton(req, { cle: "morceau", nombre: 400, fenetreSec: 3600 });
  if (!a.ok) return a.reponse;
  const { videoId } = await params;
  const v = await videoDuCandidat(a.applicationId, videoId);
  if (!v || v.statut !== "envoi") {
    return NextResponse.json(
      { ok: false, error: "Envoi introuvable ou terminé." },
      { status: 404 },
    );
  }
  const i = Number(new URL(req.url).searchParams.get("i"));
  const octets = Buffer.from(await req.arrayBuffer());
  if (octets.length === 0 || octets.length > VIDEO_MORCEAU_OCTETS) {
    return NextResponse.json({ ok: false, error: "Morceau invalide." }, { status: 422 });
  }
  const r = await ecrireMorceau(v, i, octets).catch((e: unknown) => {
    // Disque plein ou indisponible : à dire au candidat ET à signaler.
    capturerException(e, { tags: { action: "ecrireMorceau" } });
    return null;
  });
  if (!r) {
    return NextResponse.json(
      { ok: false, error: "Notre serveur n'a pas pu enregistrer la vidéo." },
      { status: 500 },
    );
  }
  if (!r.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: `Cet envoi ne peut pas continuer (${r.raison}). Retirez la vidéo de la liste, puis recommencez.`,
      },
      { status: 409 },
    );
  }
  return NextResponse.json({ ok: true, octetsRecus: r.octetsRecus });
}

export async function DELETE(req: NextRequest, { params }: Contexte): Promise<NextResponse> {
  const a = await candidatureDuJeton(req, { cle: "retrait", nombre: 30, fenetreSec: 3600 });
  if (!a.ok) return a.reponse;
  const { videoId } = await params;
  const v = await videoDuCandidat(a.applicationId, videoId);
  if (!v) return NextResponse.json({ ok: false, error: "Vidéo introuvable." }, { status: 404 });
  await supprimerVideo(v);
  return NextResponse.json({ ok: true });
}
