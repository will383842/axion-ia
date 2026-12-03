// @vitest-environment node
// G9-11, PR-3 : application et retour arrière sur une base FACTICE, et verrous du
// workflow. Aucun test contre la production.

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { DOSSIER_CHAINE, charger, chargerCjs } from "./charger-script";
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
    alt: null,
    caption: null,
    description: null,
    aiSummary: null,
    metaTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
    embedTitle: null,
    faq: null,
    liens: null,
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
    expect(FICHE_AUDIT.liens.length).toBeGreaterThan(0);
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
      liens: null,
    });
    expect(m.prisma.imageAsset.lignes[0]!.keywordsPrimary).toBe("ancien");
  });
});

describe("données et refus", () => {
  it("l'extrait public ne porte que les lignes FR publiées visées, sans texte d'image", () => {
    const { extraire } = chargerCjs("appliquer.cjs");
    const { sauvegarde } = monde();
    const t = sauvegarde.traductions[0];
    sauvegarde.traductions.push(
      { ...t, id: 2, languageCode: "en", isPublished: false },
      { ...t, id: 3, slug: "autre" },
      { ...t, id: 4, isPublished: false },
    );
    const extrait = extraire(sauvegarde, FICHES);
    expect(extrait.traductions.map((l: { id: number }) => l.id)).toEqual([1]);
    expect(extrait.traductions[0]).not.toHaveProperty("embeddedText");
    expect(extrait.images).toHaveLength(1);
  });

  it("n'écrit rien si un champ porte < ou >", async () => {
    const { ecrire } = chargerCjs("appliquer.cjs");
    const m = monde();
    const fiches = [{ slug: "fiche", fiche: { ...FICHE_AUDIT, caption: "a </script> b" } }];
    await expect(ecrire({ ...m, fiches, journal: () => {} })).rejects.toThrow(/< ou >/);
    expect(m.prisma.imageAssetTranslation.lignes[0]!.title).toBe("Ancien titre");
    const { preparer } = await charger("controler.mjs");
    expect(() => preparer(fiches)).toThrow(/< ou >/);
  });

  it("le retour arrière refuse tout champ hors liste et toute autre version", async () => {
    const m = monde();
    const { journal } = await appliquer(m);
    const { CHAMPS_PERMIS, retablir } = chargerCjs("retablir.cjs");
    const { CHAMPS_IMAGE, CHAMPS_TRADUCTION } = chargerCjs("appliquer.cjs");
    expect(CHAMPS_PERMIS).toEqual({
      traduction: Object.keys(CHAMPS_TRADUCTION),
      image: Object.keys(CHAMPS_IMAGE),
    });
    const intrus = { ...journal.find((e) => e.type === "intention"), champs: ["isPublished"] };
    const options = { ...m, jsonNul: null, noter: () => {} };
    await expect(retablir({ ...options, journal: [intrus, ...journal] })).rejects.toThrow(
      /interdit/,
    );
    await expect(
      retablir({ ...options, journal, sauvegarde: { ...m.sauvegarde, version: 2 } }),
    ).rejects.toThrow(/Version/);
    expect(m.prisma.imageAssetTranslation.lignes[0]!.title).toBe(FICHE_AUDIT.title);
  });

  it("n'accepte qu'un run manuel du propriétaire, depuis main, de ce workflow", async () => {
    const { ecartsOrigine } = await charger("origine.mjs");
    const run = {
      path: ".github/workflows/galerie-reecriture.yml",
      event: "workflow_dispatch",
      head_branch: "main",
      actor: { login: "moi" },
      triggering_actor: { login: "moi" },
      head_repository: { full_name: "moi/depot" },
    };
    const attendu = { depot: "moi/depot", proprietaire: "moi" };
    expect(ecartsOrigine(run, attendu)).toEqual([]);
    for (const faux of [
      { path: ".github/workflows/autre.yml" },
      { event: "pull_request" },
      { head_branch: "branche" },
      { actor: { login: "tiers" } },
      { head_repository: { full_name: "tiers/depot" } },
    ]) {
      expect(ecartsOrigine({ ...run, ...faux }, attendu)).toHaveLength(1);
    }
  });
});

describe("source « depot »", () => {
  it("les 235 fiches versionnées passent les contrôles, faq et liens écrits", async () => {
    const { preparer } = await charger("controler.mjs");
    const fiches = JSON.parse(
      readFileSync(
        path.resolve(process.cwd(), "docs/image-bank/propositions-essai/fiches-validees.json"),
        "utf8",
      ),
    );
    const avertissements: string[] = [];
    const retenues = preparer(fiches, [], (m: string) => avertissements.push(m));
    expect(avertissements).toEqual([]);
    expect(retenues).toHaveLength(235);
  });

  it("une fiche qui rate les contrôles est écartée, jamais corrigée", async () => {
    const { preparer } = await charger("controler.mjs");
    const bonne = {
      slug: "a",
      module: "audits",
      villeSlug: null,
      texteImage: "",
      fiche: FICHE_AUDIT,
    };
    const fautive = { ...bonne, slug: "b", fiche: { ...FICHE_AUDIT, caption: "x </script>" } };
    const avertissements: string[] = [];
    const retenues = preparer([bonne, fautive], [], (m: string) => avertissements.push(m));
    expect(retenues.map((r: { slug: string }) => r.slug)).toEqual(["a"]);
    expect(avertissements.join("\n")).toMatch(/b : .*< ou >/);
  });

  it.each([
    ["/fr/appel", "liens"],
    ["/fr/appel/30-min", "liens"],
    ["https://exemple.com/fr/contact", "liens"],
    ["/en/contact", "liens"],
    ["/fr/contact?x=1", "liens"],
  ])("le conteneur refuse le lien %s avant toute écriture", async (lien, champ) => {
    const { ecrire } = chargerCjs("appliquer.cjs");
    const m = monde();
    const fiches = [
      { slug: "fiche", fiche: { ...FICHE_AUDIT, liens: [...FICHE_AUDIT.liens, lien] } },
    ];
    await expect(ecrire({ ...m, fiches, journal: () => {} })).rejects.toThrow(
      new RegExp(`forme invalide : ${champ}`),
    );
    expect(m.prisma.imageAssetTranslation.lignes[0]!.title).toBe("Ancien titre");
  });

  it("le conteneur refuse une faq mal formée avant toute écriture", async () => {
    const { ecrire } = chargerCjs("appliquer.cjs");
    const m = monde();
    const faq = [{ question: "Q ?", reponse: "R.", script: "x" }];
    const fiches = [{ slug: "fiche", fiche: { ...FICHE_AUDIT, faq } }];
    await expect(ecrire({ ...m, fiches, journal: () => {} })).rejects.toThrow(
      /forme invalide : faq/,
    );
    expect(m.prisma.imageAssetTranslation.lignes[0]!.faq).toBeNull();
  });

  it("écrit faq et liens, et le retour arrière les remet", async () => {
    const m = monde();
    const { journal } = await appliquer(m);
    const ligne = m.prisma.imageAssetTranslation.lignes[0]!;
    expect(ligne.faq).toEqual(FICHE_AUDIT.faq);
    expect(ligne.liens).toEqual(FICHE_AUDIT.liens);
    const { retablir } = chargerCjs("retablir.cjs");
    await retablir({ ...m, journal, jsonNul: null, noter: () => {} });
    expect(ligne.faq).toBeNull();
    expect(ligne.liens).toBeNull();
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

  it("la source « depot » lit un chemin fixe du dépôt, jamais une saisie libre", () => {
    const etape = sansCommentaires.slice(
      sansCommentaires.indexOf("Fiches validées du dépôt, recontrôlées"),
      sansCommentaires.indexOf("Accès au serveur et conteneur"),
    );
    expect(etape).toContain("if: inputs.source == 'depot'");
    expect(etape).toContain("FICHIER=docs/image-bank/propositions-essai/fiches-validees.json");
    expect(etape).toContain("controler.mjs");
    // Seule la liste de slugs est saisie ; jamais de chemin ni de téléchargement.
    expect(etape.replace("inputs.source == 'depot'", "")).not.toMatch(/inputs\.(?!slugs)/);
    expect(etape).not.toMatch(/gh run download/);
    // La confirmation exacte et la sauvegarde relue valent pour les deux sources.
    expect(sansCommentaires).toContain('"APPLIQUER LES FICHES VALIDEES"');
    expect(sansCommentaires).toContain("Sauvegarde complète sur le serveur, relue AVANT");
  });

  it("aucune suppression dans les scripts d'écriture", () => {
    for (const f of ["appliquer.cjs", "retablir.cjs"]) {
      expect(lire(path.join(DOSSIER_CHAINE, f))).not.toMatch(
        /\.delete|deleteMany|\bDELETE\b\s+FROM|executeRaw|queryRaw/,
      );
    }
  });
});
