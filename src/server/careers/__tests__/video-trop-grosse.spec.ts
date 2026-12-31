// @vitest-environment node
/** Vidéo plus grosse que ce que l'antivirus lit : gardée, jamais lisible, et la fiche le dit. */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it, vi } from "vitest";

const racine = mkdtempSync(join(tmpdir(), "video-grosse-"));
process.env.CV_STORAGE_PATH = racine;

const APP = "11111111-1111-4111-8111-111111111111";
const VID = "22222222-2222-4222-8222-222222222222";
const { ligne, fiche, journal } = vi.hoisted(() => ({
  ligne: { statut: "analyse", motifRejet: null as string | null },
  fiche: vi.fn(),
  journal: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    jobApplicationVideo: {
      findUnique: async () => ({
        id: VID,
        applicationId: APP,
        taille: 64,
        nomOriginal: "essai.mp4",
        ...ligne,
      }),
      updateMany: async (a: { data: { motifRejet: string } }) => {
        if (ligne.motifRejet !== null) return { count: 0 };
        ligne.motifRejet = a.data.motifRejet;
        return { count: 1 };
      },
    },
    jobApplication: { update: fiche },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
  };
  return { prisma };
});
vi.mock("@/server/careers/clamav", () => ({
  analyserFichier: async () => ({
    issue: "indisponible",
    raison: "size limit exceeded (réglage)",
  }),
}));
vi.mock("@/features/admin-job-applications/journal", () => ({ consignerEvenement: journal }));

import { VIDEO_NON_CONTROLEE } from "@/lib/careers/videos";
import { analyserVideo, cheminVideo, dossierVideos } from "../videos-candidat";

afterAll(() => rmSync(racine, { recursive: true, force: true }));

describe("vidéo trop grosse pour l'antivirus", () => {
  it("jamais disponible, gardée sur le disque, signalée une seule fois", async () => {
    mkdirSync(dossierVideos(APP), { recursive: true });
    writeFileSync(cheminVideo(APP, VID), Buffer.alloc(64));

    await analyserVideo(VID);
    await analyserVideo(VID);

    expect(ligne).toEqual({ statut: "analyse", motifRejet: VIDEO_NON_CONTROLEE });
    expect(existsSync(cheminVideo(APP, VID))).toBe(true);
    expect(fiche).toHaveBeenCalledTimes(1);
    expect(journal).toHaveBeenCalledTimes(1);
  });
});
