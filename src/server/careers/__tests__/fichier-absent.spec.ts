// Un dossier qui pointe vers un fichier disparu du disque : la console le dit en clair.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { fichierAbsent } from "@/server/careers/cv-storage";
import { MESSAGE_FICHIER_ABSENT, refusFichierAbsent } from "@/server/careers/refus-ouverture";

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

  it("répond une phrase claire, jamais une page nue", async () => {
    const reponse = refusFichierAbsent();
    expect(reponse.status).toBe(404);
    expect(reponse.headers.get("Content-Type")).toContain("charset=utf-8");
    expect(await reponse.text()).toBe(MESSAGE_FICHIER_ABSENT);
    expect(MESSAGE_FICHIER_ABSENT).toBe("Fichier absent du serveur, à redemander au candidat.");
  });
});
