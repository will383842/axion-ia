import { describe, expect, it, vi } from "vitest";
import {
  CHEMIN_MANIFESTE,
  NUMEROS_ATTENDUS,
  analyserArguments,
  analyserPage,
  lireManifeste,
  nettoyerErreur,
  slugCanonique,
  traiterPhotos,
  validerManifeste,
  verifierPages,
  type Dependances,
  type ImageLue,
  type PhotoManifeste,
} from "../../../../prisma/seeds/image-bank/publier-photos-fondateur.logic";

// Même mécanisme que le run : chemin construit depuis `import.meta.url` dans le module.
const manifeste = lireManifeste();

describe("chargement du manifeste", () => {
  it("le chemin vient de import.meta.url, sans __dirname", () => {
    expect(CHEMIN_MANIFESTE.endsWith("manifeste-photos-fondateur.json")).toBe(true);
    expect(manifeste.photos).toHaveLength(7);
    expect(manifeste.photos.every((p) => !("fichier" in p))).toBe(true);
  });
});

describe("manifeste des photos du fondateur", () => {
  it("contient les 7 numéros attendus et passe la garde", () => {
    expect(manifeste.photos.map((p) => p.numero).sort((a, b) => a - b)).toEqual([
      ...NUMEROS_ATTENDUS,
    ]);
    expect(validerManifeste(manifeste)).toEqual([]);
  });
  it("refuse un alt trop court ou trop long", () => {
    const m = structuredClone(manifeste);
    m.photos[0]!.alt_fr = "court";
    m.photos[1]!.alt_fr = "x".repeat(126);
    expect(validerManifeste(m)).toHaveLength(2);
  });
  it("refuse les mots interdits et les montants", () => {
    for (const mauvais of [
      "Mise en situation de l'atelier",
      "image générée par IA",
      "IA générative",
      "dès 500 €",
    ]) {
      const m = structuredClone(manifeste);
      m.photos[2]!.legende_fr = mauvais;
      expect(validerManifeste(m).length).toBeGreaterThan(0);
    }
  });
  it("refuse un manifeste incomplet", () => {
    expect(validerManifeste({ photos: manifeste.photos.slice(1) }).length).toBeGreaterThan(0);
  });
});

describe("arguments", () => {
  it("essai à blanc par défaut", () => {
    expect(analyserArguments([])).toEqual({ ecrire: false, verifierHttp: null });
  });
  it("--ecrire et --verifier-http", () => {
    expect(analyserArguments(["--ecrire", "--verifier-http", "https://exemple.test/"])).toEqual({
      ecrire: true,
      verifierHttp: "https://exemple.test",
    });
  });
  it("refuse un argument inconnu ou une URL absente", () => {
    expect(() => analyserArguments(["--x"])).toThrow();
    expect(() => analyserArguments(["--verifier-http"])).toThrow();
  });
});

describe("nettoyage des erreurs", () => {
  it("ne garde que nom, code et première ligne tronquée", () => {
    const err = Object.assign(
      new Error(`${"a".repeat(500)}\nvaleur secrète: alt='texte' SELECT *`),
      {
        name: "PrismaClientKnownRequestError",
        code: "P2000",
      },
    );
    const s = nettoyerErreur(err);
    expect(s).toContain("PrismaClientKnownRequestError");
    expect(s).toContain("P2000");
    expect(s).not.toContain("secrète");
    expect(s).not.toContain("SELECT");
    expect(s.length).toBeLessThan(260);
  });
  it("supporte une valeur non-erreur", () => {
    expect(nettoyerErreur("boom")).toContain("Error");
  });
});

describe("analyse de page", () => {
  const page = (j: string) => `<script type="application/ld+json">${j}</script>`;
  it("accepte Person sans licence", () => {
    expect(analyserPage(200, page('{"@type":"Person"}')).ok).toBe(true);
  });
  it("refuse licence ou creativecommons ou statut", () => {
    expect(analyserPage(200, page('{"@type":"Person","license":"x"}')).ok).toBe(false);
    expect(analyserPage(200, page('{"@type":"Person","u":"creativecommons.org"}')).ok).toBe(false);
    expect(analyserPage(404, page('{"@type":"Person"}')).ok).toBe(false);
  });
});

const photo: PhotoManifeste = manifeste.photos[0]!;
const slug = slugCanonique(photo.titre);

function textesMeta(p: PhotoManifeste) {
  return {
    description: p.description,
    metaTitle: p.meta_title,
    metaDescription: p.meta_description,
    ogTitle: p.meta_title,
    ogDescription: p.meta_description,
    aiSummary: p.ai_summary,
  };
}

function image(sur: Partial<ImageLue> = {}, frSur: Record<string, unknown> = {}): ImageLue {
  return {
    id: "img-1",
    licenseType: "all-rights-reserved",
    isActive: true,
    deletedAt: null,
    publishedAt: null,
    translations: [
      {
        languageCode: "fr",
        title: "ancien",
        slug: "slug-fr-different",
        alt: "ancien alt",
        caption: "ancienne",
        description: null,
        metaTitle: null,
        metaDescription: null,
        ogTitle: null,
        ogDescription: null,
        aiSummary: null,
        isPublished: false,
        ...frSur,
      },
    ],
    ...sur,
  };
}

function deps(lignes: ImageLue[][] | ImageLue[]): Dependances & { sortie: string[] } {
  const sortie: string[] = [];
  let i = 0;
  return {
    sortie,
    lire: vi.fn(async () => {
      const l = lignes[Math.min(i++, lignes.length - 1)];
      return (Array.isArray(l) ? l : [l]) as ImageLue[];
    }),
    ecrire: vi.fn(async () => undefined),
    purger: vi.fn(async () => ({ ok: true })),
    indexNow: vi.fn(async () => undefined),
    relireFr: vi.fn(async () => ({ isPublished: true, alt: photo.alt_fr, slug: "s" })),
    afficher: (l) => sortie.push(l),
    afficherErreur: (l) => sortie.push(l),
  };
}

describe("traiterPhotos", () => {
  it("1. essai à blanc : zéro écriture, purge ou file", async () => {
    const d = deps([[image()]]);
    const r = await traiterPhotos([photo], { ecrire: false }, d);
    expect(r.echecs).toBe(0);
    expect(d.ecrire).not.toHaveBeenCalled();
    expect(d.purger).not.toHaveBeenCalled();
    expect(d.indexNow).not.toHaveBeenCalled();
  });
  it("écrit, publie, purge avec le slug FR de la traduction, puis IndexNow", async () => {
    const d = deps([[image()]]);
    const r = await traiterPhotos([photo], { ecrire: true }, d);
    expect(r.echecs).toBe(0);
    expect(d.ecrire).toHaveBeenCalledTimes(1);
    const plan = vi.mocked(d.ecrire).mock.calls[0]![0];
    expect(plan.publierFr).toBe(true);
    expect(plan.poserPublishedAtImage).toBe(true);
    expect(plan.fr.slug).toBe("slug-fr-different");
    expect(vi.mocked(d.purger).mock.calls[0]![0]).toContain("image:slug-fr-different");
    expect(vi.mocked(d.purger).mock.calls[0]![1]).toEqual([
      "/fr/galerie/slug-fr-different",
      "/fr/galerie",
    ]);
    expect(d.indexNow).toHaveBeenCalledWith("slug-fr-different");
  });
  it("une purge en échec est signalée sans faire échouer l'écriture", async () => {
    const d = deps([[image()]]);
    vi.mocked(d.purger).mockResolvedValue({ ok: false, reason: "http_401" });
    const r = await traiterPhotos([photo], { ecrire: true }, d);
    expect(r.echecs).toBe(0);
    expect(d.sortie.join("\n")).toContain("cache à purger");
  });
  it("2. licence autre : aucune écriture, un échec", async () => {
    const d = deps([[image({ licenseType: "cc-by-4.0" })]]);
    const r = await traiterPhotos([photo], { ecrire: true }, d);
    expect(r.echecs).toBe(1);
    expect(d.ecrire).not.toHaveBeenCalled();
  });
  it("3. photo introuvable : signalée, rien créé", async () => {
    const d = deps([[]]);
    const r = await traiterPhotos([photo], { ecrire: true }, d);
    expect(r.echecs).toBe(1);
    expect(d.ecrire).not.toHaveBeenCalled();
    expect(d.sortie.join("\n")).toContain(`${slug} trouvée:non`);
  });
  it("4. idempotence : déjà dans l'état final = aucun appel", async () => {
    const fait = image(
      { publishedAt: new Date() },
      {
        title: photo.titre,
        alt: photo.alt_fr,
        caption: photo.legende_fr,
        ...textesMeta(photo),
        isPublished: true,
      },
    );
    const d = deps([[fait]]);
    const r = await traiterPhotos([photo], { ecrire: true }, d);
    expect(r.echecs).toBe(0);
    expect(d.ecrire).not.toHaveBeenCalled();
    expect(d.purger).not.toHaveBeenCalled();
    expect(d.indexNow).not.toHaveBeenCalled();
  });
  it("FR déjà publiée mais publishedAt de l'image vide : le pose sans republier", async () => {
    const d = deps([
      [
        image(
          {},
          {
            title: photo.titre,
            alt: photo.alt_fr,
            caption: photo.legende_fr,
            ...textesMeta(photo),
            isPublished: true,
          },
        ),
      ],
    ]);
    await traiterPhotos([photo], { ecrire: true }, d);
    const plan = vi.mocked(d.ecrire).mock.calls[0]![0];
    expect(plan.publierFr).toBe(false);
    expect(plan.poserPublishedAtImage).toBe(true);
    expect(d.indexNow).not.toHaveBeenCalled();
  });
  it("5. image supprimée ou inactive : refusée", async () => {
    for (const sur of [{ deletedAt: new Date() }, { isActive: false }]) {
      const d = deps([[image(sur)]]);
      const r = await traiterPhotos([photo], { ecrire: true }, d);
      expect(r.echecs).toBe(1);
      expect(d.ecrire).not.toHaveBeenCalled();
    }
  });
  it("6. l'échec d'une photo n'empêche pas les suivantes", async () => {
    const d = deps([[image()]]);
    vi.mocked(d.ecrire).mockRejectedValueOnce(new Error("boom\nvaleur secrète"));
    const deuxiemeAlt = manifeste.photos[1]?.alt_fr ?? "";
    vi.mocked(d.relireFr).mockResolvedValueOnce({ isPublished: true, alt: deuxiemeAlt, slug: "s" });
    const r = await traiterPhotos(manifeste.photos.slice(0, 2), { ecrire: true }, d);
    expect(r.echecs).toBe(1);
    expect(r.ecritures).toBe(1);
    expect(d.sortie.join("\n")).not.toContain("secrète");
  });
  it("n'imprime jamais le texte complet d'une image", async () => {
    const d = deps([[image()]]);
    await traiterPhotos([photo], { ecrire: false }, d);
    const tout = d.sortie.join("\n");
    expect(tout).not.toContain(photo.alt_fr);
    expect(tout).not.toContain("ancien alt");
  });
});

describe("verifierPages", () => {
  const page = '<script type="application/ld+json">{"@type":"Person"}</script>';
  it("vérifie l'URL du slug de la traduction FR", async () => {
    const recuperer = vi.fn(async () => ({ statut: 200, corps: page }));
    const echecs = await verifierPages([photo], "https://x.test", {
      lire: async () => [image()],
      recuperer,
      afficher: () => undefined,
      afficherErreur: () => undefined,
    });
    expect(echecs).toBe(0);
    expect(recuperer).toHaveBeenCalledWith("https://x.test/fr/galerie/slug-fr-different");
  });
  it("une page avec licence ou en 404 compte un échec", async () => {
    const echecs = await verifierPages([photo], "https://x.test", {
      lire: async () => [image()],
      recuperer: async () => ({ statut: 404, corps: page }),
      afficher: () => undefined,
      afficherErreur: () => undefined,
    });
    expect(echecs).toBe(1);
  });
});

describe("textes de page (meta, description, résumé)", () => {
  const cloner = () => structuredClone(manifeste);
  const champs = ["meta_title", "meta_description", "description", "ai_summary"] as const;

  it("7 entrées, chaque champ dans ses bornes, sans problème", () => {
    expect(manifeste.photos).toHaveLength(7);
    expect(validerManifeste(manifeste)).toEqual([]);
    for (const p of manifeste.photos) {
      expect(p.meta_title.length).toBeGreaterThanOrEqual(40);
      expect(p.meta_title.length).toBeLessThanOrEqual(60);
      expect(p.meta_description.length).toBeGreaterThanOrEqual(110);
      expect(p.meta_description.length).toBeLessThanOrEqual(155);
      expect(p.description.length).toBeGreaterThanOrEqual(100);
      // Au moins 100 caractères propres à la photo, hors phrase d'attribution.
      expect(
        p.description.replace(" Williams Jullin a fondé Axion-IA.com.", "").length,
      ).toBeGreaterThanOrEqual(100);
      expect(p.description.length).toBeLessThanOrEqual(320);
      expect(p.ai_summary.length).toBeGreaterThanOrEqual(100);
      expect(p.ai_summary.length).toBeLessThanOrEqual(300);
    }
  });
  it("refuse un champ trop court ou trop long", () => {
    for (const champ of champs) {
      const court = cloner();
      court.photos[0]![champ] = "court";
      expect(validerManifeste(court).some((p) => p.includes(champ))).toBe(true);
      const long = cloner();
      long.photos[0]![champ] = `Williams Jullin Axion-IA.com ${"x".repeat(400)}`;
      expect(validerManifeste(long).some((p) => p.includes(champ))).toBe(true);
    }
  });
  it("le titre meta nomme Williams Jullin et Axion-IA.com, la description meta Axion-IA.com", () => {
    const m = cloner();
    m.photos[0]!.meta_title = "Portrait du fondateur, Axion-IA.com : réunion de travail";
    expect(validerManifeste(m).some((p) => p.includes("Williams Jullin"))).toBe(true);
    const n = cloner();
    n.photos[1]!.meta_title = "Williams Jullin, fondateur : entretien en établissement";
    expect(validerManifeste(n).some((p) => p.includes("Axion-IA.com"))).toBe(true);
    const o = cloner();
    o.photos[2]!.meta_description = o.photos[2]!.meta_description.replaceAll(
      "Axion-IA.com",
      "le site",
    );
    expect(validerManifeste(o).some((p) => p.includes("meta_description sans"))).toBe(true);
  });
  it("refuse les mots interdits dans les nouveaux champs", () => {
    for (const mauvais of [
      "Axion-IA seul",
      "Axion-IA, le site",
      "un consultant indépendant",
      "un cabinet d'experts",
      "une mise en situation",
      "image générée par IA",
      "photo générée",
      "dès 500 €",
      "à Grenoble",
    ]) {
      for (const champ of champs) {
        const m = cloner();
        // Remplace la fin du texte : la longueur reste dans les bornes, seul le mot interdit fait rougir.
        const base = m.photos[3]![champ];
        m.photos[3]![champ] = `${base.slice(0, base.length - mauvais.length - 1)} ${mauvais}`;
        expect(
          validerManifeste(m).some((p) => p.includes(`mot interdit dans ${champ}`)),
          `${champ} / ${mauvais}`,
        ).toBe(true);
      }
    }
  });
  it("accepte « Axion-IA.com » (pas de faux positif)", () => {
    expect(manifeste.photos.every((p) => p.meta_title.includes("Axion-IA.com"))).toBe(true);
    expect(validerManifeste(manifeste)).toEqual([]);
  });
  it("refuse deux photos aux textes identiques", () => {
    for (const champ of champs) {
      const m = cloner();
      m.photos[1]![champ] = m.photos[0]![champ];
      expect(
        validerManifeste(m).some((p) => p.includes("identique")),
        champ,
      ).toBe(true);
    }
  });
  it("la description suffit à rendre la page indexable (≥ 100 caractères)", () => {
    expect(manifeste.photos.every((p) => p.description.trim().length >= 100)).toBe(true);
  });

  it("--ecrire : les quatre champs partent dans l'écriture", async () => {
    const d = deps([[image()]]);
    await traiterPhotos([photo], { ecrire: true }, d);
    const plan = vi.mocked(d.ecrire).mock.calls[0]![0];
    expect(plan.fr.metaTitle).toBe(photo.meta_title);
    expect(plan.fr.metaDescription).toBe(photo.meta_description);
    expect(plan.fr.description).toBe(photo.description);
    expect(plan.fr.aiSummary).toBe(photo.ai_summary);
  });
  it("sans --ecrire : rien n'est écrit, l'essai affiche identique/différent et indexable", async () => {
    const d = deps([[image()]]);
    await traiterPhotos([photo], { ecrire: false }, d);
    expect(d.ecrire).not.toHaveBeenCalled();
    const tout = d.sortie.join("\n");
    expect(tout).toMatch(/metaTitle différent\(0→\d+\)/);
    expect(tout).toMatch(/metaDescription différent/);
    expect(tout).toMatch(/description différent/);
    expect(tout).toContain("indexable:oui");
    expect(tout).not.toContain(photo.meta_title);
    expect(tout).not.toContain(photo.description);
  });
  it("photo déjà publiée dont seuls les textes de page diffèrent : mise à jour sans republier", async () => {
    const d = deps([
      [
        image(
          { publishedAt: new Date() },
          {
            title: photo.titre,
            alt: photo.alt_fr,
            caption: photo.legende_fr,
            description: `${photo.description} Ancienne version.`,
            isPublished: true,
          },
        ),
      ],
    ]);
    await traiterPhotos([photo], { ecrire: true }, d);
    expect(d.ecrire).toHaveBeenCalledTimes(1);
    const plan = vi.mocked(d.ecrire).mock.calls[0]![0];
    expect(plan.publierFr).toBe(false);
    expect(plan.fr.description).toBe(photo.description);
    expect(d.indexNow).not.toHaveBeenCalled();
  });
  it("--ecrire : ogTitle et ogDescription reprennent meta_title et meta_description", async () => {
    const d = deps([[image()]]);
    await traiterPhotos([photo], { ecrire: true }, d);
    const plan = vi.mocked(d.ecrire).mock.calls[0]![0];
    expect(plan.fr.ogTitle).toBe(photo.meta_title);
    expect(plan.fr.ogDescription).toBe(photo.meta_description);
  });
  it("l'essai affiche identique/différent et longueurs pour ogTitle et ogDescription", async () => {
    const d = deps([[image({}, { ogTitle: "ancien og", ogDescription: photo.meta_description })]]);
    await traiterPhotos([photo], { ecrire: false }, d);
    const tout = d.sortie.join("\n");
    expect(tout).toMatch(/ogTitle différent\(\d+→\d+\) \(\d+\)/);
    expect(tout).toMatch(/ogDescription identique \(\d+\)/);
    expect(tout).not.toContain("ancien og");
  });
  it("un ogTitle ou ogDescription différent suffit à déclencher l'écriture", async () => {
    for (const champ of ["ogTitle", "ogDescription"] as const) {
      const d = deps([
        [
          image(
            { publishedAt: new Date() },
            {
              title: photo.titre,
              alt: photo.alt_fr,
              caption: photo.legende_fr,
              ...textesMeta(photo),
              [champ]: "autre",
              isPublished: true,
            },
          ),
        ],
      ]);
      await traiterPhotos([photo], { ecrire: true }, d);
      expect(d.ecrire, champ).toHaveBeenCalledTimes(1);
    }
  });
  it("page déjà publiée devenue indexable : purge du plan du site d'images et IndexNow", async () => {
    const d = deps([
      [
        image(
          { publishedAt: new Date() },
          {
            title: photo.titre,
            alt: photo.alt_fr,
            caption: photo.legende_fr,
            description: "trop court",
            aiSummary: null,
            isPublished: true,
          },
        ),
      ],
    ]);
    await traiterPhotos([photo], { ecrire: true }, d);
    expect(vi.mocked(d.purger).mock.calls[0]![0]).toContain("image-bank-sitemap");
    expect(d.indexNow).toHaveBeenCalledWith("slug-fr-different");
  });
  it("page déjà publiée et déjà indexable : ni purge du plan ni IndexNow", async () => {
    const d = deps([
      [
        image(
          { publishedAt: new Date() },
          {
            title: photo.titre,
            alt: photo.alt_fr,
            caption: photo.legende_fr,
            description: `${photo.description} (ancienne version)`,
            isPublished: true,
          },
        ),
      ],
    ]);
    await traiterPhotos([photo], { ecrire: true }, d);
    expect(d.ecrire).toHaveBeenCalledTimes(1);
    expect(vi.mocked(d.purger).mock.calls[0]![0]).not.toContain("image-bank-sitemap");
    expect(d.indexNow).not.toHaveBeenCalled();
  });
  it("un seul champ différent suffit à déclencher l'écriture", async () => {
    for (const champ of ["metaTitle", "metaDescription", "description", "aiSummary"] as const) {
      const d = deps([
        [
          image(
            { publishedAt: new Date() },
            {
              title: photo.titre,
              alt: photo.alt_fr,
              caption: photo.legende_fr,
              ...textesMeta(photo),
              [champ]: "autre",
              isPublished: true,
            },
          ),
        ],
      ]);
      await traiterPhotos([photo], { ecrire: true }, d);
      expect(d.ecrire, champ).toHaveBeenCalledTimes(1);
    }
  });
});
