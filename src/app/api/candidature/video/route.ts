// Dépôt de vidéos par le candidat (Will, 2026-09-28).
//   GET  → ses vidéos et leur état (la page les relit pendant l'analyse) ;
//   POST → annonce d'un dépôt { nom, taille } → { id, tailleMorceau }.
// Les morceaux arrivent ensuite par PUT /api/candidature/video/<id>?i=<n>,
// puis POST /api/candidature/video/<id>/fin.

import { NextResponse, type NextRequest } from "next/server";

import { prisma } from "@/lib/prisma";
import {
  extensionAutorisee,
  motifPourLeCandidat,
  nomAffichable,
  VIDEO_MORCEAU_OCTETS,
  VIDEO_OCTETS_MAX,
  VIDEO_PERIMEE_MS,
  VIDEO_SILENCE_MS,
  VIDEOS_MAX,
} from "@/lib/careers/videos";
import {
  derniereActivite,
  relancerAnalysesEnAttente,
  supprimerVideo,
  videosSurDisque,
} from "@/server/careers/videos-candidat";

import { candidatureDuJeton } from "./_autorisation";
import { etatVideo } from "@/lib/careers/etats-candidat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<NextResponse> {
  const a = await candidatureDuJeton(req, { cle: "liste", nombre: 600, fenetreSec: 3600 });
  if (!a.ok) return a.reponse;
  await relancerAnalysesEnAttente(a.applicationId);
  const videos = await prisma.jobApplicationVideo.findMany({
    where: { applicationId: a.applicationId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      nomOriginal: true,
      taille: true,
      octetsRecus: true,
      statut: true,
      motifRejet: true,
      createdAt: true,
    },
  });
  // `actif` : un morceau est arrivé il y a peu, donc l'envoi se poursuit quelque part.
  const liste = await Promise.all(
    videos.map(async ({ createdAt, ...v }) => ({
      ...v,
      motifRejet: motifPourLeCandidat(v.motifRejet),
      actif:
        v.statut === "envoi" &&
        Date.now() - (await derniereActivite({ ...v, applicationId: a.applicationId, createdAt })) <
          VIDEO_SILENCE_MS,
    })),
  );
  return NextResponse.json({ ok: true, videos: liste });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const a = await candidatureDuJeton(req, { cle: "init", nombre: 20, fenetreSec: 3600 });
  if (!a.ok) return a.reponse;
  const corps = (await req.json().catch(() => null)) as { nom?: unknown; taille?: unknown } | null;
  const nom = typeof corps?.nom === "string" ? corps.nom : "";
  const taille = typeof corps?.taille === "number" ? corps.taille : Number.NaN;
  if (!nom || !extensionAutorisee(nom)) {
    return NextResponse.json(
      { ok: false, error: "Formats acceptés : MP4, MOV ou WebM." },
      { status: 422 },
    );
  }
  if (taille === 0) {
    return NextResponse.json({ ok: false, error: "Ce fichier est vide." }, { status: 422 });
  }
  if (!Number.isInteger(taille) || taille <= 0 || taille > VIDEO_OCTETS_MAX) {
    return NextResponse.json({ ok: false, error: "200 Mo au maximum par vidéo." }, { status: 422 });
  }
  // Compter puis créer, une annonce à la fois par candidature : deux annonces
  // simultanées liraient sinon le même compte, et dépasseraient le maximum.
  const { id, perimes, tropDeRefus } = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`candidature-video:${a.applicationId}`}))`;
    const limite = Date.now() - VIDEO_PERIMEE_MS;
    // Un envoi abandonné (onglet fermé) ne doit pas occuper une place. Il est
    // périmé une heure après son DERNIER morceau, pas après l'annonce : un envoi
    // lent, ou en attente de « Reprendre l'envoi », est gardé.
    const anciens = await tx.jobApplicationVideo.findMany({
      where: {
        applicationId: a.applicationId,
        statut: "envoi",
        createdAt: { lt: new Date(limite) },
      },
    });
    const perimes: typeof anciens = [];
    for (const v of anciens) {
      // Arrivée en entier, il ne lui manque que la fin : jamais effacée ici.
      if (v.octetsRecus >= v.taille || (await derniereActivite(v)) >= limite) continue;
      const { count } = await tx.jobApplicationVideo.deleteMany({
        // Seulement si rien n'a bougé depuis la lecture.
        where: { id: v.id, statut: "envoi", octetsRecus: v.octetsRecus },
      });
      if (count > 0) perimes.push(v);
    }
    // Comptés à part, pour qu'un refus ne ferme pas la porte : d'un côté les envois et les
    // vidéos reçues, de l'autre les fichiers refusés gardés sur le disque.
    const lignes = await tx.jobApplicationVideo.findMany({
      where: { applicationId: a.applicationId, statut: { in: ["envoi", "analyse", "disponible"] } },
      select: { id: true },
    });
    const actives = new Set(lignes.map((v) => v.id));
    // Un envoi périmé garde son fichier partiel jusqu'après la transaction : il n'est pas compté.
    const gardees = (await videosSurDisque(a.applicationId)).filter((n) => !actives.has(n));
    const tropDeRefus = gardees.length > VIDEOS_MAX;
    if (tropDeRefus || actives.size >= VIDEOS_MAX) {
      return { id: null, perimes, tropDeRefus };
    }
    const v = await tx.jobApplicationVideo.create({
      data: {
        applicationId: a.applicationId,
        nomOriginal: nomAffichable(nom),
        taille,
        mime: "inconnu",
        ...etatVideo("envoi"),
      },
      select: { id: true },
    });
    return { id: v.id, perimes, tropDeRefus };
  });
  // Les morceaux partent APRÈS la validation : une transaction annulée garde ligne et fichier.
  for (const v of perimes) await supprimerVideo(v);
  if (!id) {
    return NextResponse.json(
      {
        ok: false,
        error: tropDeRefus
          ? "Nous ne pouvons plus recevoir de vidéo pour cette candidature : trop de fichiers ont été refusés. Pour nous montrer votre travail, écrivez-nous depuis la page Contact."
          : `${VIDEOS_MAX} vidéos au maximum. Un envoi en cours ou interrompu compte aussi : retirez de la liste ceux qui sont interrompus pour libérer la place.`,
      },
      { status: 422 },
    );
  }
  return NextResponse.json({ ok: true, id, tailleMorceau: VIDEO_MORCEAU_OCTETS });
}
