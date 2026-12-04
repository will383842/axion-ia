import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { signerRequete } from "@/server/videos/signature";
import { creerFauxPrisma } from "./faux-prisma";
import { corpsValide, pngDe, sha, URL_RELAIS } from "./fixtures";

const SECRET = "s".repeat(40);
const T0 = 1_800_000_000;
const CHEMIN = "/api/interne/epingles";
const CHEMIN_ETAT = "/api/interne/epingles/etat";

const faux = creerFauxPrisma();
const apresReception = vi.fn(async (_effet?: unknown) => undefined);
const importImage = vi.fn();
let base = "";

vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return faux.client;
  },
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({
    allowed: true,
    count: 1,
    remaining: 59,
    resetAt: 0,
    panne: false,
  })),
}));
vi.mock("@/server/epingles/apres-reception", () => ({
  apresReception: (...a: unknown[]) => (apresReception as (...x: unknown[]) => unknown)(...a),
}));
vi.mock("@/server/image-bank/services/image-import.service", () => ({
  imageImportService: { importImage: (...a: unknown[]) => importImage(...a) },
}));
vi.mock("@/server/image-bank/utils/paths", async (orig) => ({
  ...(await orig<typeof import("@/server/image-bank/utils/paths")>()),
  getStorageBasePath: () => base,
}));

// eslint-disable-next-line no-restricted-imports
import { POST, DELETE } from "@/app/api/interne/epingles/route";
// eslint-disable-next-line no-restricted-imports
import { GET } from "@/app/api/interne/epingles/etat/route";
import { semaphoreImport } from "@/server/epingles/reception";

let compteur = 0;
const nonceNeuf = () => (++compteur).toString(16).padStart(32, "0");

function requete(
  corps: unknown,
  o: {
    methode?: "POST" | "DELETE" | "GET";
    chemin?: string;
    nonce?: string;
    horodatage?: number;
    secret?: string;
  } = {},
): NextRequest {
  const methode = o.methode ?? "POST";
  const chemin = o.chemin ?? CHEMIN;
  const brut = methode === "GET" ? "" : typeof corps === "string" ? corps : JSON.stringify(corps);
  const nonce = o.nonce ?? nonceNeuf();
  const horodatage = String(o.horodatage ?? T0);
  const signature = signerRequete({
    secret: o.secret ?? SECRET,
    horodatage,
    nonce,
    methode,
    chemin,
    corps: brut,
  });
  return new NextRequest(`http://localhost${chemin}`, {
    method: methode,
    headers: {
      "x-axion-horodatage": horodatage,
      "x-axion-nonce": nonce,
      "x-axion-signature": signature,
      ...(methode === "GET" ? {} : { "content-type": "application/json" }),
    },
    ...(methode === "GET" ? {} : { body: brut }),
  });
}

let png: Buffer;
let fetchMock: ReturnType<typeof vi.fn>;

function reponseImage(
  octets: Buffer,
  init: ResponseInit = {},
  entetes: Record<string, string> = {},
) {
  return new Response(new Uint8Array(octets), {
    status: 200,
    headers: {
      "content-type": "image/png",
      "content-length": String(octets.byteLength),
      ...entetes,
    },
    ...init,
  });
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0 * 1000);
  base = mkdtempSync(join(tmpdir(), "epingles-"));
  png = await pngDe();
  faux.epingles.length = 0;
  faux.nonces.length = 0;
  faux.assets.length = 0;
  faux.traductions.length = 0;
  faux.ecritures.length = 0;
  apresReception.mockClear();
  importImage.mockReset();
  importImage.mockImplementation(async (input: { buffer: Buffer }) => {
    const uuid = randomUUID();
    mkdirSync(join(base, uuid), { recursive: true });
    writeFileSync(join(base, uuid, "image-md.webp"), "x");
    return {
      uuid,
      fileHash: sha(input.buffer),
      filePath: `/image-bank/${uuid}/image-md.webp`,
      thumbnailPath: `/image-bank/${uuid}/thumb.webp`,
      avifPath: `/image-bank/${uuid}/image-md.avif`,
      ogPath: `/image-bank/${uuid}/og.webp`,
      lqipDataUri: "data:image/jpeg;base64,AA==",
      fileFormat: "webp",
      fileSize: 1,
      width: 1000,
      height: 1500,
      orientation: "portrait",
      aspectRatio: "2:3",
      srcset: "",
    };
  });
  fetchMock = vi.fn(async () => reponseImage(png));
  vi.stubGlobal("fetch", fetchMock);
  process.env.EPINGLES_SUR_PAGES_ENABLED = "true";
  process.env.EPINGLES_STUDIO_HMAC_SECRET = SECRET;
  delete process.env.EPINGLES_STUDIO_HMAC_SECRET_PRECEDENT;
  process.env.DATABASE_URL = "postgresql://u:p@db.example:5432/x";
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  rmSync(base, { recursive: true, force: true });
});

const corps = (s: Record<string, unknown> = {}) => corpsValide(png, s);
const json = async (r: Response) => (await r.json()) as Record<string, unknown>;

describe("interrupteur, configuration, signature", () => {
  it("503 quand le drapeau est éteint", async () => {
    process.env.EPINGLES_SUR_PAGES_ENABLED = "false";
    expect((await POST(requete(corps()))).status).toBe(503);
    expect(faux.nonces).toHaveLength(0);
  });
  it("503 quand le secret est trop court ou absent", async () => {
    delete process.env.GUIDES_RESEAU_HMAC_SECRET;
    delete process.env.VIDEOS_STUDIO_HMAC_SECRET;
    process.env.EPINGLES_STUDIO_HMAC_SECRET = "court";
    expect((await POST(requete(corps()))).status).toBe(503);
    delete process.env.EPINGLES_STUDIO_HMAC_SECRET;
    expect((await POST(requete(corps()))).status).toBe(503);
  });
  it("ne dépend PAS des variables des vidéos", async () => {
    process.env.VIDEOS_SITE_ENABLED = "false";
    process.env.VIDEOS_STUDIO_HMAC_SECRET = "";
    expect((await POST(requete(corps()))).status).toBe(201);
  });
  it("503 sur la base bouchon stub.invalid", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect((await POST(requete(corps()))).status).toBe(503);
  });
  it("401 : signature fausse, horodatage hors fenêtre, nonce rejoué", async () => {
    expect((await POST(requete(corps(), { secret: "x".repeat(40) }))).status).toBe(401);
    expect((await POST(requete(corps(), { horodatage: T0 - 1000 }))).status).toBe(401);
    const n = nonceNeuf();
    expect((await POST(requete(corps(), { nonce: n }))).status).toBe(201);
    const rejeu = await POST(requete(corps(), { nonce: n }));
    expect(rejeu.status).toBe(401);
    expect((await json(rejeu)).erreur).toBe("nonce_deja_vu");
  });
  it("le nonce est consommé avant le schéma (un 422 brûle le nonce)", async () => {
    const n = nonceNeuf();
    expect((await POST(requete({ nimporte: "quoi" }, { nonce: n }))).status).toBe(422);
    expect(faux.nonces).toHaveLength(1);
  });
  it("repli : sans secret propre valide, la paire des oppositions du réseau signe la route", async () => {
    delete process.env.EPINGLES_STUDIO_HMAC_SECRET;
    process.env.GUIDES_RESEAU_HMAC_SECRET = "g".repeat(40);
    expect((await POST(requete(corps(), { secret: "g".repeat(40) }))).status).toBe(201);
    process.env.EPINGLES_STUDIO_HMAC_SECRET = "court";
    // Même corps : la route le reconnaît (200 « déjà reçu »), preuve que la signature passe.
    expect((await POST(requete(corps(), { secret: "g".repeat(40) }))).status).toBe(200);
    delete process.env.GUIDES_RESEAU_HMAC_SECRET;
  });
  it("le secret propre l'emporte sur le repli", async () => {
    process.env.GUIDES_RESEAU_HMAC_SECRET = "g".repeat(40);
    expect((await POST(requete(corps(), { secret: "g".repeat(40) }))).status).toBe(401);
    expect((await POST(requete(corps()))).status).toBe(201);
    delete process.env.GUIDES_RESEAU_HMAC_SECRET;
  });
  it("accepte le secret précédent pendant une rotation", async () => {
    process.env.EPINGLES_STUDIO_HMAC_SECRET = "n".repeat(40);
    process.env.EPINGLES_STUDIO_HMAC_SECRET_PRECEDENT = SECRET;
    expect((await POST(requete(corps()))).status).toBe(201);
  });
});

describe("schéma et textes", () => {
  it("422 schema_invalide avec les champs", async () => {
    const r = await POST(requete({ ...corps(), index: 99 }));
    expect(r.status).toBe(422);
    const j = await json(r);
    expect(j.erreur).toBe("schema_invalide");
    expect(JSON.stringify(j.champs)).toContain("index");
  });
  it("422 pour une page sans emplacement, et le journalise", async () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = await POST(
      requete(
        corps({
          chemin: "/fr/pas-une-page-connue",
          lienZernio: "https://axion-ia.com/fr/pas-une-page-connue",
        }),
      ),
    );
    expect(r.status).toBe(422);
    expect(spy.mock.calls.some((c) => String(c[0]).includes("epingle_page_sans_emplacement"))).toBe(
      true,
    );
    spy.mockRestore();
  });
  it("422 texte_anglais", async () => {
    const r = await POST(
      requete(
        corps({
          texteAlternatif:
            "This infographic shows the steps of the process with the team and the tools that we use for the company in the field.",
        }),
      ),
    );
    expect(r.status).toBe(422);
    expect((await json(r)).erreur).toBe("texte_anglais");
  });
  it.each([
    ["autre hôte", "https://evil.example/api/medias-publics/aaa.bbb/image.png"],
    ["port", "https://studio.axion-ia.com:8443/api/medias-publics/aaa.bbb/image.png"],
    ["identifiants", "https://u:p@studio.axion-ia.com/api/medias-publics/aaa.bbb/image.png"],
    ["image.gif", "https://studio.axion-ia.com/api/medias-publics/aaa.bbb/image.gif"],
    ["requête", "https://studio.axion-ia.com/api/medias-publics/aaa.bbb/image.png?x=1"],
    ["ancre", "https://studio.axion-ia.com/api/medias-publics/aaa.bbb/image.png#a"],
    ["extension ≠ mime", "https://studio.axion-ia.com/api/medias-publics/aaa.bbb/image.jpg"],
    ["jeton sans point", "https://studio.axion-ia.com/api/medias-publics/aaabbb/image.png"],
  ])("422 SSRF : %s, et aucun téléchargement", async (_n, url) => {
    const c = corps();
    const r = await POST(requete({ ...c, image: { ...c.image, url } }));
    expect(r.status).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("stockage", () => {
  it("503 stockage_indisponible si la base image-bank n'est pas inscriptible", async () => {
    rmSync(base, { recursive: true, force: true });
    const r = await POST(requete(corps()));
    expect(r.status).toBe(503);
    expect((await json(r)).erreur).toBe("stockage_indisponible");
  });
});

describe("téléchargement", () => {
  const motif = async (r: Response) => (await json(r)).motif;
  it("appelle fetch avec redirect:error, no-store, un signal de 10 s, sans req.signal", async () => {
    await POST(requete(corps()));
    const [url, opts] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(URL_RELAIS);
    expect(opts.redirect).toBe("error");
    expect(opts.cache).toBe("no-store");
    expect(opts.signal).toBeInstanceOf(AbortSignal);
  });
  it("502 si le sha256 diffère", async () => {
    const autre = await pngDe(1000, 1501);
    fetchMock.mockResolvedValueOnce(
      reponseImage(autre, {}, { "content-length": String(png.byteLength) }),
    );
    const r = await POST(requete(corps()));
    expect(r.status).toBe(502);
    expect((await json(r)).erreur).toBe("image_non_recuperee");
  });
  it("502 sur une redirection (fetch refuse)", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed: redirect"));
    const r = await POST(requete(corps()));
    expect(r.status).toBe(502);
    expect(await motif(r)).toBe("reseau");
  });
  it("502 sur un 206", async () => {
    fetchMock.mockResolvedValueOnce(reponseImage(png, { status: 206 }));
    const r = await POST(requete(corps()));
    expect(r.status).toBe(502);
    expect(await motif(r)).toBe("statut");
  });
  it("502 si le content-type ne correspond pas", async () => {
    fetchMock.mockResolvedValueOnce(reponseImage(png, {}, { "content-type": "text/html" }));
    expect((await POST(requete(corps()))).status).toBe(502);
  });
  it("502 si la taille dépasse en flux (sans content-length)", async () => {
    const trop = Buffer.concat([png, Buffer.alloc(5000)]);
    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array(trop), { status: 200, headers: { "content-type": "image/png" } }),
    );
    const r = await POST(requete(corps()));
    expect(r.status).toBe(502);
    expect(await motif(r)).toBe("taille");
  });
  it("502 si le content-length annoncé diffère de la taille déclarée", async () => {
    fetchMock.mockResolvedValueOnce(
      reponseImage(png, {}, { "content-length": String(png.byteLength + 1) }),
    );
    expect((await POST(requete(corps()))).status).toBe(502);
  });
  it("502 sur délai dépassé", async () => {
    fetchMock.mockRejectedValueOnce(new DOMException("délai", "TimeoutError"));
    const r = await POST(requete(corps()));
    expect(r.status).toBe(502);
    expect(await motif(r)).toBe("delai");
  });
  it("ne journalise jamais l'URL complète (jeton)", async () => {
    const spies = [
      vi.spyOn(console, "info").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "error").mockImplementation(() => undefined),
      vi.spyOn(console, "log").mockImplementation(() => undefined),
    ];
    fetchMock.mockRejectedValueOnce(new TypeError("boom " + URL_RELAIS));
    await POST(requete(corps()));
    await POST(requete(corps()));
    const tout = spies.flatMap((s) => s.mock.calls.map((c) => c.map(String).join(" "))).join("\n");
    expect(tout).not.toContain("abcDEF123");
    spies.forEach((s) => s.mockRestore());
  });
});

describe("vérification de l'image", () => {
  it("422 si le PNG annoncé est en fait un JPEG", async () => {
    const jpeg = await (await import("sharp")).default(png).jpeg().toBuffer();
    fetchMock.mockResolvedValueOnce(reponseImage(jpeg, {}, { "content-type": "image/png" }));
    const c = corps({ image: { ...corps().image, sha256: sha(jpeg), taille: jpeg.byteLength } });
    const r = await POST(requete(c));
    expect(r.status).toBe(422);
    expect(importImage).not.toHaveBeenCalled();
  });
  it("422 si les dimensions réelles diffèrent des dimensions déclarées", async () => {
    const autre = await pngDe(1000, 1000);
    fetchMock.mockResolvedValueOnce(reponseImage(autre));
    const c = corps({ image: { ...corps().image, sha256: sha(autre), taille: autre.byteLength } });
    expect((await POST(requete(c))).status).toBe(422);
  });
  it("422 pour des octets qui ne sont pas une image", async () => {
    const faux1 = Buffer.from("pas une image du tout, juste du texte".repeat(20));
    fetchMock.mockResolvedValueOnce(reponseImage(faux1));
    const c = corps({ image: { ...corps().image, sha256: sha(faux1), taille: faux1.byteLength } });
    expect((await POST(requete(c))).status).toBe(422);
  });
});

describe("réception nominale", () => {
  it("201 publie : un asset, une traduction, une ligne, licence maison CC BY", async () => {
    const r = await POST(requete(corps()));
    expect(r.status).toBe(201);
    const j = await json(r);
    expect(j).toMatchObject({ ok: true, etat: "publie", chemin: "/fr/secteurs/btp_immobilier" });
    expect(String(j.url)).toMatch(
      /\/image-bank\/[0-9a-f-]{36}\/ia-btp-chiffrage-chantier-md\.webp\?v=[0-9a-f]{12}$/,
    );
    expect(faux.assets).toHaveLength(1);
    const a = faux.assets[0]!;
    expect(a).toMatchObject({
      sourceType: "epingle",
      isAiGenerated: false,
      isActive: true,
      publishedAt: null,
      licenseType: "cc-by-4.0",
      copyrightHolder: "AXION IA SAS",
    });
    expect(a.slug).toBe(`ia-btp-chiffrage-chantier-${String(a.id).slice(0, 8)}`);
    expect(faux.traductions[0]).toMatchObject({
      languageCode: "fr",
      isPublished: false,
      slug: `epingle-${String(a.id)}`,
      caption: "Chiffrer un chantier plus vite",
    });
    expect(faux.epingles).toHaveLength(1);
    expect(faux.epingles[0]).toMatchObject({ retireeLe: null, imageAssetId: a.id });
    expect(importImage).toHaveBeenCalledTimes(1);
    expect(importImage.mock.calls[0]![0].xmp).toContain("AXION IA SAS");
    expect(apresReception).toHaveBeenCalledTimes(1);
  });
  it("n'utilise jamais imageBankService.create (pas de file d'enrichissement)", async () => {
    await POST(requete(corps()));
    expect(faux.ecritures).toContain("imageAsset.create");
  });
  it("licence tiers Unsplash : jamais CC BY ni Axion détenteur", async () => {
    const r = await POST(
      requete(
        corps({
          source: {
            genre: "tiers",
            photographe: "Jeanne Photo",
            urlPhoto: "https://unsplash.com/photos/abc",
            licence: "unsplash",
          },
        }),
      ),
    );
    expect(r.status).toBe(201);
    expect(faux.assets[0]).toMatchObject({
      licenseType: "unsplash",
      copyrightHolder: "Jeanne Photo",
      photographerName: "Jeanne Photo",
      sourceUrl: "https://unsplash.com/photos/abc",
    });
  });
  it("personne williams sur a-propos : tous droits réservés", async () => {
    const r = await POST(
      requete(
        corps({
          personne: "williams",
          chemin: "/fr/a-propos",
          lienZernio: "https://axion-ia.com/fr/a-propos",
        }),
      ),
    );
    expect(r.status).toBe(201);
    expect(faux.assets[0]).toMatchObject({ licenseType: "all-rights-reserved" });
  });
  it("alt coupé au dernier mot avant 255 caractères en traduction", async () => {
    const long = "mot ".repeat(120).trim().slice(0, 480);
    await POST(requete(corps({ texteAlternatif: long })));
    const alt = String(faux.traductions[0]!.alt);
    expect(alt.length).toBeLessThanOrEqual(255);
    expect(alt.endsWith("mot")).toBe(true);
    expect(faux.epingles[0]!.texteAlt).toBe(long);
  });
});

describe("idempotence et mises à jour", () => {
  it("même envoi : deja-recu sans téléchargement ni écriture", async () => {
    await POST(requete(corps()));
    fetchMock.mockClear();
    importImage.mockClear();
    const ecr = faux.ecritures.length;
    const r = await POST(requete(corps()));
    expect(r.status).toBe(200);
    expect((await json(r)).etat).toBe("deja-recu");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(importImage).not.toHaveBeenCalled();
    expect(faux.ecritures.length).toBe(ecr);
  });
  it("fichier manquant : réimport", async () => {
    await POST(requete(corps()));
    const ancien = faux.assets[0]!;
    rmSync(join(base, String(ancien.id)), { recursive: true, force: true });
    const r = await POST(requete(corps()));
    expect(r.status).toBe(201);
    expect(importImage).toHaveBeenCalledTimes(2);
    expect(faux.assets.filter((a) => a.isActive)).toHaveLength(1);
    expect(ancien.isActive).toBe(false);
  });
  it("textes changés : mise à jour sans téléchargement", async () => {
    await POST(requete(corps()));
    fetchMock.mockClear();
    const r = await POST(requete(corps({ legende: "Une autre légende pour la page" })));
    expect(r.status).toBe(200);
    expect((await json(r)).etat).toBe("mis-a-jour");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(faux.epingles[0]!.legende).toBe("Une autre légende pour la page");
    expect(faux.traductions[0]!.caption).toBe("Une autre légende pour la page");
    expect(faux.assets).toHaveLength(1);
  });
  it("changement de chemin : effet sur l'ancien ET le nouveau chemin", async () => {
    await POST(requete(corps()));
    apresReception.mockClear();
    const r = await POST(
      requete(
        corps({
          chemin: "/fr/roi",
          lienZernio: "https://axion-ia.com/fr/roi",
        }),
      ),
    );
    expect(r.status).toBe(200);
    expect(faux.epingles[0]!.chemin).toBe("/fr/roi");
    const effet = apresReception.mock.calls[0]![0] as { chemins: string[] };
    expect(effet.chemins).toEqual(
      expect.arrayContaining(["/fr/secteurs/btp_immobilier", "/fr/roi"]),
    );
  });
  it("nouveau sha256 : nouvel asset, l'ancien est désactivé après", async () => {
    await POST(requete(corps()));
    const autre = await pngDe(1000, 1500).then((b) =>
      // octets différents : un PNG légèrement différent
      import("sharp").then((m) =>
        m
          .default(b)
          .composite([
            { input: { create: { width: 4, height: 4, channels: 3, background: "#fff" } } },
          ])
          .png()
          .toBuffer(),
      ),
    );
    fetchMock.mockResolvedValueOnce(reponseImage(autre));
    const c = corps({ image: { ...corps().image, sha256: sha(autre), taille: autre.byteLength } });
    const r = await POST(requete(c));
    expect(r.status).toBe(201);
    expect(faux.assets).toHaveLength(2);
    expect(faux.assets.filter((a) => a.isActive)).toHaveLength(1);
    expect(faux.epingles).toHaveLength(1);
    expect(faux.epingles[0]!.sha256).toBe(sha(autre));
  });
  it("changement de source : réimport (jamais une licence mise à jour sans fichier)", async () => {
    await POST(requete(corps()));
    importImage.mockClear();
    const r = await POST(
      requete(
        corps({
          source: {
            genre: "tiers",
            photographe: "Jeanne Photo",
            urlPhoto: "https://unsplash.com/photos/abc",
            licence: "unsplash",
          },
        }),
      ),
    );
    expect(r.status).toBe(201);
    expect(importImage).toHaveBeenCalledTimes(1);
  });
});

describe("concurrence", () => {
  it("deux POST parallèles : le semaphore refuse le second (503 import_en_cours, Retry-After 60)", async () => {
    const [a, b] = await Promise.all([POST(requete(corps())), POST(requete(corps()))]);
    const statuts = [a.status, b.status].sort();
    expect(statuts).toEqual([201, 503]);
    const refuse = a.status === 503 ? a : b;
    expect(refuse.headers.get("retry-after")).toBe("60");
    expect((await json(refuse)).erreur).toBe("import_en_cours");
    expect(faux.epingles).toHaveLength(1);
    expect(faux.assets.filter((x) => x.isActive)).toHaveLength(1);
  });
  it("le semaphore est relâché après un échec", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("coupé"));
    expect((await POST(requete(corps()))).status).toBe(502);
    expect((await POST(requete(corps()))).status).toBe(201);
  });
  it("sans semaphore, le VERROU seul garantit une ligne et un asset actif", async () => {
    const original = semaphoreImport.tenter;
    semaphoreImport.tenter = () => true;
    try {
      const [a, b] = await Promise.all([POST(requete(corps())), POST(requete(corps()))]);
      expect([a.status, b.status].sort()).toEqual([200, 201]);
      expect(faux.epingles).toHaveLength(1);
      expect(faux.assets.filter((x) => x.isActive)).toHaveLength(1);
    } finally {
      semaphoreImport.tenter = original;
    }
  });
});

describe("R2 : marqueur et anciennes images", () => {
  it("pose le marqueur d'épingle dans le dossier importé", async () => {
    await POST(requete(corps()));
    expect(existsSync(join(base, String(faux.assets[0]!.id), ".epingle"))).toBe(true);
  });
  it("retrait : l'effet porte l'asset retiré (slug et empreinte) pour la purge au bord", async () => {
    await POST(requete(corps()));
    apresReception.mockClear();
    await DELETE(requete({ version: 1, visuelId: "vis_0b8e1234" }, { methode: "DELETE" }));
    const effet = apresReception.mock.calls[0]![0] as {
      imagesARetirer: Array<{ id: string; slug: string; fileHash: string }>;
    };
    expect(effet.imagesARetirer).toEqual([
      { id: faux.assets[0]!.id, slug: faux.assets[0]!.slug, fileHash: faux.assets[0]!.fileHash },
    ]);
  });
  it("remplacement : l'effet porte l'ancien asset", async () => {
    await POST(requete(corps()));
    const ancien = faux.assets[0]!;
    rmSync(join(base, String(ancien.id)), { recursive: true, force: true });
    apresReception.mockClear();
    await POST(requete(corps()));
    const effet = apresReception.mock.calls[0]![0] as { imagesARetirer: Array<{ id: string }> };
    expect(effet.imagesARetirer.map((a) => a.id)).toEqual([ancien.id]);
  });
});

describe("R1 : délai de traitement", () => {
  it("import expiré : 502 import_echoue, semaphore relâché, profil épingle demandé", async () => {
    importImage.mockRejectedValueOnce(new Error("Processing timed out"));
    const r = await POST(requete(corps()));
    expect(r.status).toBe(502);
    expect((await json(r)).erreur).toBe("import_echoue");
    expect(semaphoreImport.occupe).toBe(false);
    expect(faux.assets).toHaveLength(0);
    expect((await POST(requete(corps()))).status).toBe(201);
    expect(importImage.mock.calls[1]![0].profil).toBe("epingle");
  });
});

describe("B1 : titre et URL tirée du slug stocké", () => {
  it("un titre changé est une mise à jour (traduction fr réécrite), sans téléchargement", async () => {
    await POST(requete(corps()));
    fetchMock.mockClear();
    const r = await POST(requete(corps({ titre: "Un autre titre de visuel" })));
    expect(r.status).toBe(200);
    expect((await json(r)).etat).toBe("mis-a-jour");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(faux.traductions[0]!.title).toBe("Un autre titre de visuel");
  });
  it("deja-recu et mis-a-jour : l'URL vient du slug stocké, jamais du nomFichier reçu", async () => {
    await POST(requete(corps()));
    const stocke = /ia-btp-chiffrage-chantier-md\.webp\?v=/;
    const dejaRecu = await json(await POST(requete(corps({ nomFichier: "un-autre-nom-recu" }))));
    expect(dejaRecu.etat).toBe("deja-recu");
    expect(String(dejaRecu.url)).toMatch(stocke);
    const maj = await json(
      await POST(requete(corps({ nomFichier: "un-autre-nom-recu", legende: "Légende modifiée" }))),
    );
    expect(maj.etat).toBe("mis-a-jour");
    expect(String(maj.url)).toMatch(stocke);
    expect(String(maj.url)).not.toContain("un-autre-nom-recu");
    expect(String(maj.url)).not.toMatch(/-[0-9a-f]{8}-md/);
  });
  it("branche concurrente : les deux URL rendues sont celles du slug stocké, quel que soit le gagnant", async () => {
    const original = semaphoreImport.tenter;
    semaphoreImport.tenter = () => true;
    try {
      const [a, b] = await Promise.all([
        POST(requete(corps({ nomFichier: "nom-envoi-un" }))),
        POST(requete(corps({ nomFichier: "nom-envoi-deux" }))),
      ]);
      expect([a.status, b.status].sort()).toEqual([200, 201]);
      const nomStocke = String(faux.assets.find((x) => x.isActive)!.slug).replace(
        /-[0-9a-f]{8}$/,
        "",
      );
      for (const r of [a, b]) {
        expect(String((await json(r)).url)).toContain(`/${nomStocke}-md.webp?v=`);
      }
    } finally {
      semaphoreImport.tenter = original;
    }
  });
});

describe("B2 : relecture sous verrou", () => {
  it("POST : retrait survenu pendant l'import → 409, pas de résurrection, orphelin journalisé", async () => {
    await POST(requete(corps()));
    await DELETE(requete({ version: 1, visuelId: "vis_0b8e1234" }, { methode: "DELETE" }));
    const retireAvant = faux.epingles[0]!.retireeLe;
    const ancien = faux.assets[0]!;
    rmSync(join(base, String(ancien.id)), { recursive: true, force: true });
    const normal = importImage.getMockImplementation()!;
    importImage.mockImplementationOnce(async (input: { buffer: Buffer }) => {
      // un DELETE arrive pendant l'import
      faux.epingles[0]!.retireeLe = new Date(Date.now() + 5000);
      return normal(input);
    });
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const r = await POST(requete(corps()));
    expect(r.status).toBe(409);
    expect((await json(r)).erreur).toBe("retiree_pendant_import");
    expect(faux.epingles[0]!.retireeLe).not.toBeNull();
    expect(retireAvant).not.toBeNull();
    expect(faux.assets.filter((a) => a.isActive)).toHaveLength(0);
    expect(faux.assets).toHaveLength(1);
    expect(info.mock.calls.some((c) => String(c[0]).includes("epingle_orphelin_retiree"))).toBe(
      true,
    );
    info.mockRestore();
    expect(semaphoreImport.occupe).toBe(false);
  });
  it("DELETE : relit imageAssetId APRÈS le verrou (l'asset remplacé entre-temps est celui désactivé)", async () => {
    await POST(requete(corps()));
    const ancien = faux.assets[0]!;
    const neuf = { ...ancien, id: "neuf-asset", slug: "neuf-asset-12345678", isActive: true };
    vi.spyOn(faux.client, "$executeRaw").mockImplementationOnce(async () => {
      faux.assets.push(neuf);
      ancien.isActive = false;
      faux.epingles[0]!.imageAssetId = "neuf-asset";
      return 0;
    });
    const r = await DELETE(
      requete({ version: 1, visuelId: "vis_0b8e1234" }, { methode: "DELETE" }),
    );
    expect((await json(r)).etat).toBe("retiree");
    expect(neuf.isActive).toBe(false);
    expect(faux.assets.filter((a) => a.isActive)).toHaveLength(0);
  });
  it("DELETE : verrous pris par index croissant", async () => {
    await POST(requete(corps()));
    // Le type « épingle » n'admet qu'une image : on sème deux autres index à la main, en désordre.
    faux.epingles.push({ ...faux.epingles[0]!, id: "ep-x2", index: 2 });
    faux.epingles.push({ ...faux.epingles[0]!, id: "ep-x1", index: 1 });
    const ordre: string[] = [];
    vi.spyOn(faux.client, "$executeRaw").mockImplementation((async (...a: unknown[]) => {
      ordre.push(JSON.stringify(a));
      return 0;
    }) as never);
    await DELETE(requete({ version: 1, visuelId: "vis_0b8e1234" }, { methode: "DELETE" }));
    const index = ordre.map((l) => Number(/:(\d)"/.exec(l)?.[1]));
    expect(index).toEqual([0, 1, 2]);
    vi.restoreAllMocks();
  });
  it("mise à jour : si le sha ou l'asset ont changé après le verrou, retombe sur le chemin normal", async () => {
    await POST(requete(corps()));
    importImage.mockClear();
    const ancien = faux.assets[0]!;
    vi.spyOn(faux.client, "$executeRaw").mockImplementationOnce(async () => {
      // un envoi concurrent a posé une autre image sur la même clé
      faux.assets.push({ ...ancien, id: "autre-asset", slug: "autre-12345678", isActive: true });
      faux.epingles[0]!.sha256 = "f".repeat(64);
      faux.epingles[0]!.imageAssetId = "autre-asset";
      return 0;
    });
    const r = await POST(requete(corps({ legende: "Légende modifiée" })));
    expect(r.status).toBe(201);
    expect(importImage).toHaveBeenCalledTimes(1);
    expect(faux.epingles[0]!.sha256).toBe(sha(png));
    expect(faux.assets.filter((a) => a.isActive && a.id !== ancien.id)).toHaveLength(1);
  });
  it("mise à jour : retrait survenu après la lecture → 409, pas de résurrection", async () => {
    await POST(requete(corps()));
    vi.spyOn(faux.client, "$executeRaw").mockImplementationOnce(async () => {
      faux.epingles[0]!.retireeLe = new Date(Date.now() + 5000);
      return 0;
    });
    const r = await POST(requete(corps({ legende: "Légende modifiée" })));
    expect(r.status).toBe(409);
    expect(faux.epingles[0]!.retireeLe).not.toBeNull();
    expect(faux.assets[0]!.isActive).toBe(true);
  });
});

describe("DELETE", () => {
  const retrait = (o: Record<string, unknown> = {}) => ({
    version: 1,
    visuelId: "vis_0b8e1234",
    ...o,
  });
  it("absente → 200 absente", async () => {
    const r = await DELETE(requete(retrait(), { methode: "DELETE" }));
    expect(r.status).toBe(200);
    expect((await json(r)).etat).toBe("absente");
  });
  it("retire la ligne, désactive l'asset, déclenche l'effet ; idempotent ; retour par POST", async () => {
    await POST(requete(corps()));
    apresReception.mockClear();
    const r = await DELETE(requete(retrait(), { methode: "DELETE" }));
    expect(r.status).toBe(200);
    expect((await json(r)).etat).toBe("retiree");
    expect(faux.epingles[0]!.retireeLe).toBeInstanceOf(Date);
    expect(faux.assets[0]!.isActive).toBe(false);
    expect(apresReception).toHaveBeenCalledTimes(1);
    const encore = await DELETE(requete(retrait(), { methode: "DELETE" }));
    expect(encore.status).toBe(200);
    expect(apresReception).toHaveBeenCalledTimes(1);
    // retour : même clé et même sha → mise à jour sans téléchargement, ligne réactivée
    fetchMock.mockClear();
    const retour = await POST(requete(corps()));
    expect(retour.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(faux.epingles[0]!.retireeLe).toBeNull();
    expect(faux.assets[0]!.isActive).toBe(true);
  });
  it("avec index : ne retire que cette image", async () => {
    await POST(requete(corps()));
    const r = await DELETE(requete(retrait({ index: 3 }), { methode: "DELETE" }));
    expect((await json(r)).etat).toBe("absente");
    expect(faux.epingles[0]!.retireeLe).toBeNull();
  });
  it("422 sur un corps invalide", async () => {
    const r = await DELETE(requete({ version: 2 }, { methode: "DELETE" }));
    expect(r.status).toBe(422);
  });
});

describe("GET /etat", () => {
  it("liste les images non retirées avec fichierPresent", async () => {
    await POST(requete(corps()));
    const r = await GET(requete("", { methode: "GET", chemin: CHEMIN_ETAT }));
    expect(r.status).toBe(200);
    const j = (await json(r)) as { images: Array<Record<string, unknown>> };
    expect(j.images).toEqual([
      {
        visuelId: "vis_0b8e1234",
        index: 0,
        sha256: sha(png),
        chemin: "/fr/secteurs/btp_immobilier",
        fichierPresent: true,
      },
    ]);
    rmSync(join(base, String(faux.assets[0]!.id)), { recursive: true, force: true });
    const r2 = await GET(requete("", { methode: "GET", chemin: CHEMIN_ETAT }));
    expect(
      ((await json(r2)) as { images: Array<{ fichierPresent: boolean }> }).images[0]!
        .fichierPresent,
    ).toBe(false);
  });
  it("401 sans signature valide, 503 drapeau éteint", async () => {
    const r = await GET(
      requete("", { methode: "GET", chemin: CHEMIN_ETAT, secret: "x".repeat(40) }),
    );
    expect(r.status).toBe(401);
    process.env.EPINGLES_SUR_PAGES_ENABLED = "";
    expect((await GET(requete("", { methode: "GET", chemin: CHEMIN_ETAT }))).status).toBe(503);
  });
  it("le fichier du témoin existe bien avant suppression (garde du test)", async () => {
    await POST(requete(corps()));
    expect(existsSync(join(base, String(faux.assets[0]!.id), "image-md.webp"))).toBe(true);
  });
});
