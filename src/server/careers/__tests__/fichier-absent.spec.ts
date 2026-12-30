// Un dossier qui pointe vers un fichier disparu du disque : la console le dit en clair.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { fichierAbsent, stockageInaccessible } from "@/server/careers/cv-storage";
import {
  MESSAGE_FICHIER_ABSENT,
  MESSAGE_STOCKAGE_INACCESSIBLE,
  refusFichierAbsent,
} from "@/server/careers/refus-ouverture";

let dossier: string;
beforeAll(async () => {
  dossier = await mkdtemp(join(tmpdir(), "cv-absent-"));
});
afterAll(async () => {
  await rm(dossier, { recursive: true, force: true });
});

describe("fichier absent du serveur", () => {
  it("dit absent seulement quand le fichier n'existe pas", async () => {
    const present = join(dossier, "cv.pdf");
    await writeFile(present, "x");
    expect(await fichierAbsent(present)).toBe(false);
    expect(await fichierAbsent(join(dossier, "parti", "cv.pdf"))).toBe(true);
    // Une autre panne (ici un « dossier » qui est un fichier) n'autorise pas à redemander la pièce.
    expect(await fichierAbsent(join(present, "cv.pdf"))).toBe(false);
    expect(await fichierAbsent(null)).toBe(false);
  });

  it("tout le dossier des fichiers manque : on ne fait rien redemander", async () => {
    const avant = process.env["CV_STORAGE_PATH"];
    try {
      process.env["CV_STORAGE_PATH"] = join(dossier, "non-monte");
      expect(await stockageInaccessible()).toBe(true);
      process.env["CV_STORAGE_PATH"] = dossier;
      expect(await stockageInaccessible()).toBe(false);
    } finally {
      if (avant === undefined) delete process.env["CV_STORAGE_PATH"];
      else process.env["CV_STORAGE_PATH"] = avant;
    }
  });

  it.each([
    [false, 404, MESSAGE_FICHIER_ABSENT],
    [true, 503, MESSAGE_STOCKAGE_INACCESSIBLE],
  ])(
    "page lisible au téléphone, jamais une page nue (inaccessible : %s)",
    async (hs, statut, m) => {
      const reponse = refusFichierAbsent(hs);
      expect(reponse.status).toBe(statut);
      expect(reponse.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
      expect(reponse.headers.get("Cache-Control")).toBe("private, no-store");
      const page = await reponse.text();
      expect(page).toContain('name="viewport"');
      expect(page).toContain(m);
      expect(page).not.toContain("<script");
    },
  );
});
