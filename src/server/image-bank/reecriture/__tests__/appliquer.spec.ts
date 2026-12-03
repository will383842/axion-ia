// @vitest-environment node
// G9-11, PR-3 : application et retour arrière sur une base FACTICE, et verrous du
// workflow. Aucun test contre la production.

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { DOSSIER_CHAINE, chargerCjs } from "./charger-script";
import { FICHE_AUDIT } from "./fiches-exemples";

type Ligne = Record<string, unknown> & { id: unknown; updatedAt: Date };

function table(lignes: Ligne[]) {
  return {
    lignes,
    findMany: async () => lignes,
    updateMany: async ({
      where,
      data,
    }: {
      where: { id: unknown; updatedAt: Date };
      data: Record<string, unknown>;
    }) => {
      const cibles = lignes.filter(
        (l) => l.id === where.id && l.updatedAt.getTime() === where.updatedAt.getTime(),
      );
      cibles.forEach((l) => Object.assign(l, data));
      return { count: cibles.length };
    },
  };
}

const AVANT = new Date("2026-12-01T10:00:00.000Z");

function monde() {
  const traduction = {
    id: 1,
    imageId: "i1",
    languageCode: "fr",
    slug: "fiche",
    isPublished: true,
    embeddedText: "texte lu",
    title: "Ancien titre",
    faq: null,
    updatedAt: AVANT,
  };
  const image = { id: "i1", keywordsPrimary: "ancien", keywordsSecondary: null, updatedAt: AVANT };
  const prisma = {
    imageAssetTranslation: table([{ ...traduction }]),
    imageAsset: table([{ ...image }]),
  };
  const sauvegarde = JSON.parse(
    JSON.stringify({ version: 1, traductions: [traduction], images: [image] }),
  );
  return { prisma, sauvegarde };
}

const FICHES = [{ slug: "fiche", fiche: FICHE_AUDIT }];

async function appliquer(m: ReturnType<typeof monde>) {
  const { ecrire } = chargerCjs("appliquer.cjs");
  const journal: Array<Record<string, unknown>> = [];
  const bilan = await ecrire({
    ...m,
    fiches: FICHES,
    journal: (e: Record<string, unknown>) => journal.push(e),
  });
  return { bilan, journal };
}

describe("appliquer", () => {
  it("écrit la liste blanche, jamais l'adresse, la publication ni le texte de l'image", async () => {
    const m = monde();
    const { bilan, journal } = await appliquer(m);
    expect(bilan).toEqual({ ecrites: 1, inchangees: 0, sautees: 0 });
    const ligne = m.prisma.imageAssetTranslation.lignes[0]!;
    expect(ligne.title).toBe(FICHE_AUDIT.title);
    expect(ligne).toMatchObject({ slug: "fiche", isPublished: true, embeddedText: "texte lu" });
    const champs = journal.flatMap((e) => (e.champs as string[] | undefined) ?? []);
    for (const interdit of ["slug", "isPublished", "embeddedText"]) {
      expect(champs).not.toContain(interdit);
    }
  });

  it("saute une ligne modifiée depuis la sauvegarde", async () => {
    const m = monde();
    m.prisma.imageAssetTranslation.lignes[0]!.updatedAt = new Date();
    const { bilan } = await appliquer(m);
    expect(bilan).toEqual({ ecrites: 0, inchangees: 0, sautees: 1 });
    expect(m.prisma.imageAssetTranslation.lignes[0]!.title).toBe("Ancien titre");
    expect(m.prisma.imageAsset.lignes[0]!.keywordsPrimary).toBe("ancien");
  });

  it("n'écrit rien si un champ du fichier est vide", async () => {
    const { ecrire } = chargerCjs("appliquer.cjs");
    const m = monde();
    const fiches = [...FICHES, { slug: "autre", fiche: { ...FICHE_AUDIT, alt: " " } }];
    m.sauvegarde.traductions.push({ ...m.sauvegarde.traductions[0], id: 2, slug: "autre" });
    await expect(ecrire({ ...m, fiches, journal: () => {} })).rejects.toThrow(/vide/);
    expect(m.prisma.imageAssetTranslation.lignes[0]!.title).toBe("Ancien titre");
  });

  it("refuse d'écrire tant que la colonne « faq » n'est pas en ligne", async () => {
    const m = monde();
    m.prisma.imageAssetTranslation.findMany = async () => {
      throw new Error("Unknown field `faq`");
    };
    await expect(appliquer(m)).rejects.toThrow(/faq/);
  });

  it("rétablit les anciennes valeurs", async () => {
    const m = monde();
    const { journal } = await appliquer(m);
    const { retablir } = chargerCjs("retablir.cjs");
    const bilan = await retablir({ ...m, journal, jsonNul: null, noter: () => {} });
    expect(bilan).toEqual({ retablies: 2, sautees: 0 });
    expect(m.prisma.imageAssetTranslation.lignes[0]).toMatchObject({
      title: "Ancien titre",
      faq: null,
    });
    expect(m.prisma.imageAsset.lignes[0]!.keywordsPrimary).toBe("ancien");
  });
});

describe("verrous", () => {
  const lire = (chemin: string) => readFileSync(chemin, "utf8");
  const workflow = lire(path.resolve(process.cwd(), ".github/workflows/galerie-reecriture.yml"));
  const sansCommentaires = workflow
    .split("\n")
    .filter((l) => !l.trim().startsWith("#"))
    .join("\n");

  it("le workflow ne se lance qu'à la main", () => {
    expect(sansCommentaires).toContain("workflow_dispatch:");
    expect(sansCommentaires).not.toMatch(/^\s+(?:push|pull_request|schedule|workflow_run):/m);
  });

  it("la phase « proposer » n'a accès ni au serveur ni à la base", () => {
    const proposer = sansCommentaires.slice(
      sansCommentaires.indexOf("\n  proposer:"),
      sansCommentaires.indexOf("\n  appliquer:"),
    );
    expect(proposer).toContain("ANTHROPIC_API_KEY_COMPTE_B");
    expect(proposer).not.toMatch(/HETZNER|COOLIFY|DATABASE_URL|ssh /);
    const code = ["proposer.mjs", "chaine.mjs", "pages-publiques.mjs", "client-api.mjs"]
      .map((f) => lire(path.join(DOSSIER_CHAINE, f)))
      .join("\n");
    expect(code).not.toMatch(/PrismaClient|prisma\./);
  });

  it("aucune suppression dans les scripts d'écriture", () => {
    for (const f of ["appliquer.cjs", "retablir.cjs"]) {
      expect(lire(path.join(DOSSIER_CHAINE, f))).not.toMatch(
        /\.delete|deleteMany|\bDELETE\b\s+FROM|executeRaw|queryRaw/,
      );
    }
  });
});
