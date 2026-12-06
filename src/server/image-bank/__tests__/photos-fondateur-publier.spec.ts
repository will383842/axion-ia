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
          { title: photo.titre, alt: photo.alt_fr, caption: photo.legende_fr, isPublished: true },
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
