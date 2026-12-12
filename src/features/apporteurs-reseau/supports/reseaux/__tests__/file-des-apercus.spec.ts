// @vitest-environment node
// LA FILE DES APERÇUS et le rendu unique par clé (`rendu.ts`). Gate B, PR #3585 : une page « Mon kit réseaux »
// demande ~19 aperçus d'un coup ; chacun rastérisé en 2,5 à 5 s, ils occupaient tout le pool libuv et le clic
// suivant comme le téléchargement d'un PNG expiraient à 15 s. Ce test prouve que : un seul aperçu se rend à la fois,
// un téléchargement ne fait jamais la queue derrière eux, et deux demandes du même visuel ne le rendent qu'une fois.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../rendu/photo", () => ({ photoPng: async () => null }));

const suivi = vi.hoisted(() => ({ actifs: 0, max: 0, appels: 0 }));
vi.mock("satori", async (original) => {
  const vrai = ((await original()) as { default: (...a: unknown[]) => Promise<string> }).default;
  return {
    default: async (...a: unknown[]) => {
      suivi.appels++;
      suivi.actifs++;
      suivi.max = Math.max(suivi.max, suivi.actifs);
      try {
        // Rendu lent simulé : laisse aux demandes concurrentes le temps de se chevaucher.
        await new Promise((r) => setTimeout(r, 150));
        return await vrai(...a);
      } finally {
        suivi.actifs--;
      }
    },
  };
});

import { rendreApercuReduit, rendreVisuel, viderCacheRendu } from "../rendu/rendu";
import { PERSONNES } from "./__fixtures__/personnes";

vi.setConfig({ testTimeout: 60_000 });

const p = { ...PERSONNES[0]!, jetonPhoto: null };
const RESEAUX = ["facebook", "instagram", "linkedin", "tiktok"] as const;

beforeEach(async () => {
  process.env["KIT_APERCUS_DIR"] = await mkdtemp(join(tmpdir(), "kit-file-"));
  viderCacheRendu();
  Object.assign(suivi, { actifs: 0, max: 0, appels: 0 });
});

describe("file des aperçus du kit réseaux", () => {
  it("un seul aperçu rendu à la fois, tous rendus", async () => {
    const rendus = await Promise.all(RESEAUX.map((r) => rendreApercuReduit(p, r, "photo-profil")));
    expect(rendus.every((f) => f?.type === "image/webp")).toBe(true);
    expect(suivi.appels).toBe(4);
    expect(suivi.max).toBe(1);
  });

  it("un téléchargement ne fait pas la queue derrière les aperçus", async () => {
    const ordre: string[] = [];
    const apercus = RESEAUX.slice(0, 3).map((r) =>
      rendreApercuReduit(p, r, "photo-profil").then(() => ordre.push(`apercu-${r}`)),
    );
    const telechargement = rendreVisuel(p, "tiktok", "photo-profil").then(() =>
      ordre.push("telechargement"),
    );
    await Promise.all([...apercus, telechargement]);
    // Il finit avant le dernier aperçu en file (sans file prioritaire, il serait le 4e).
    expect(ordre.indexOf("telechargement")).toBeLessThan(3);
  });

  it("un aperçu abandonné pendant son attente n'est pas rendu", async () => {
    const abandon = new AbortController();
    const premier = rendreApercuReduit(p, "facebook", "photo-profil");
    const second = rendreApercuReduit(p, "linkedin", "photo-profil", { signal: abandon.signal });
    abandon.abort();
    expect(await premier).not.toBeNull();
    expect(await second).toBeNull();
    expect(suivi.appels).toBe(1);
  });

  it("deux demandes simultanées du même visuel : un seul rendu, le même fichier", async () => {
    const [a, b] = await Promise.all([
      rendreApercuReduit(p, "instagram", "photo-profil"),
      rendreApercuReduit(p, "instagram", "photo-profil"),
    ]);
    expect(suivi.appels).toBe(1);
    expect(a).not.toBeNull();
    expect(b).toBe(a);
  });

  it("un appelant abandonné ne prive pas celui qui rejoint : il reçoit un WebP", async () => {
    const abandon = new AbortController();
    abandon.abort();
    const [abandonne, suivant] = await Promise.all([
      rendreApercuReduit(p, "tiktok", "photo-profil", { signal: abandon.signal }),
      rendreApercuReduit(p, "tiktok", "photo-profil"),
    ]);
    expect(abandonne).toBeNull();
    expect(suivant?.type).toBe("image/webp");
    expect(suivi.appels).toBe(1);
  });
});
