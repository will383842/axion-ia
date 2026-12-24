// @vitest-environment node
/**
 * Dépôt par la console : une photo de Williams Jullin n'est jamais CC BY, même quand son slug
 * n'est pas dans la liste connue et que le formulaire garde son choix par défaut « CC BY 4.0 ».
 * La règle de nom est celle du semis.
 */
import { createRequire } from "node:module";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const faux = vi.hoisted(() => ({ importImage: vi.fn(), create: vi.fn() }));

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: "admin" } }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { imageAsset: { findFirst: async () => null } } }));
vi.mock("@/server/image-bank/services/image-import.service", () => ({
  imageImportService: { importImage: faux.importImage },
}));
vi.mock("@/server/image-bank/services/image-bank.service", () => ({
  imageBankService: { create: faux.create },
}));
vi.mock("@/server/queue/queues", () => ({ enqueueImageBankEnrich: vi.fn() }));

import { estNomDePhotoDuFondateur, estPhotoDuFondateur } from "@/content/galerie/photos-fondateur";
import { uploadImageAction } from "@/server/actions/image-bank/upload.action";

const seed = createRequire(import.meta.url)(join(process.cwd(), "scripts", "seed-images.cjs")) as {
  licenceDe: (e: { slug: string; module: string }) => { licenseType: string };
};

async function deposer(title: string, champs: Record<string, string> = {}) {
  const f = new FormData();
  f.set("file", new File(["x"], "photo.jpg", { type: "image/jpeg" }));
  f.set("title", title);
  for (const [cle, valeur] of Object.entries(champs)) f.set(cle, valeur);
  expect((await uploadImageAction(f)).success).toBe(true);
  return {
    donnees: faux.create.mock.calls[0]![0] as { licenseType?: string; licenseUrl?: string },
    xmp: (faux.importImage.mock.calls[0]![0] as { xmp: unknown }).xmp,
  };
}

beforeEach(() => {
  faux.importImage.mockReset().mockResolvedValue({ uuid: "u", fileHash: "h" });
  faux.create.mockReset().mockResolvedValue({ id: "u" });
});

describe("règle de nom : la même à la console et au semis", () => {
  it.each([
    "williams-jullin-en-atelier",
    "axion-ia-williams-jullin-nouvelle-photo",
    "portrait-de-williams-jullin",
    "williams-jullin",
    "williams-jullinette-au-bureau",
    "xwilliams-jullin-atelier",
    "atelier-en-entreprise",
    "portrait-williams-jullinette",
  ])("%s", (slug) => {
    expect(estNomDePhotoDuFondateur(slug)).toBe(
      seed.licenceDe({ slug, module: "audit" }).licenseType === "all-rights-reserved",
    );
  });
});

describe("dépôt par la console", () => {
  it.each([
    ["sans choix de licence", {}],
    ["avec le choix par défaut du formulaire", { licenseType: "cc-by-4.0" }],
    ["dans le dossier « Logos »", { source_folder: "Logos" }],
  ])("photo du fondateur hors liste, %s : tous droits réservés", async (_n, champs) => {
    expect(estPhotoDuFondateur({ slug: "williams-jullin-en-atelier" })).toBe(false);
    const { donnees, xmp } = await deposer("Williams Jullin en atelier", champs);
    expect(donnees.licenseType).toBe("all-rights-reserved");
    expect(donnees.licenseUrl).toBeUndefined();
    expect(JSON.stringify(xmp)).not.toMatch(/creativecommons|CC BY|usage de presse/i);
  });

  it("une autre image reste en CC BY 4.0", async () => {
    const { donnees, xmp } = await deposer("Atelier en entreprise", { licenseType: "cc-by-4.0" });
    expect(donnees.licenseType).toBeUndefined();
    expect(JSON.stringify(xmp)).toContain("creativecommons.org/licenses/by/4.0");
  });
});
