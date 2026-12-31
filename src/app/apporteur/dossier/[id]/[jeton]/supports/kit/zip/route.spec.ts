// @vitest-environment node
// « Tout télécharger » : les gardes, le débit, le contenu du dossier, et jamais de dossier incomplet.
import JSZip from "jszip";
import { extractText, getDocumentProxy } from "unpdf";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const etat = vi.hoisted(() => ({
  dossier: {} as Record<string, unknown> | null,
  lus: 0,
  debit: true,
  cles: [] as string[],
  panne: "",
  journal: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.1" }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (cle: string) => {
    etat.cles.push(cle);
    return { allowed: etat.debit };
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => {
    etat.lus++;
    return etat.dossier;
  },
}));
vi.mock("@/features/apporteurs-reseau/carte-code", () => ({
  assurerCodeCarte: async () => "abcdefghjk",
  urlCarte: (c: string) => `https://exemple.test/c/${c}`,
}));
vi.mock("@/features/apporteurs-reseau/carte-visite-donnees", () => ({
  lireContexteCarte: async () => ({ accordPage: "n", pageEnLigne: false }),
}));
vi.mock("@/features/apporteurs-reseau/supports/flyers-2027/rendu/pdf", async (original) => {
  const vrai =
    await original<typeof import("@/features/apporteurs-reseau/supports/flyers-2027/rendu/pdf")>();
  return {
    rendreFlyerPdf: async (...a: Parameters<typeof vrai.rendreFlyerPdf>) => {
      const nom = `${a[0].cle}-${a[2]}`;
      etat.journal.push(`debut ${nom}`);
      if (etat.panne === nom) throw new Error("panne");
      const octets = await vrai.rendreFlyerPdf(...a);
      etat.journal.push(`fin ${nom}`);
      return octets;
    },
  };
});

import { GET } from "./route";

const appel = (requete = "", id = ID) =>
  GET(new Request(`https://exemple.test/x${requete}`), {
    params: Promise.resolve({ id, jeton: "jeton" }),
  });

const allumer = (): void => {
  vi.stubEnv("APPORTEUR_KIT_IMPRIMER_ENABLED", "true");
  vi.stubEnv("APPORTEUR_FLYERS_PRIX_ENABLED", "true");
  vi.stubEnv("APPORTEUR_SUPPORTS_FICHES_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CARTE_VISITE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
};

beforeEach(() => {
  Object.assign(etat, { lus: 0, debit: true, cles: [], panne: "", journal: [] });
  etat.dossier = {
    id: ID,
    statut: "signe",
    restreint: false,
    prenom: "Camille",
    nom: "Exemple",
    email: "camille@exemple.invalid",
    telephone: "0600000000",
    ville: null,
  };
  allumer();
});
afterEach(() => vi.unstubAllEnvs());

describe("dossier compressé du kit", () => {
  it("contient les cinq documents dans « imprimeur » et « chez-moi », aux noms neutres", async () => {
    const r = await appel();
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("application/zip");
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(r.headers.get("Content-Disposition")).toBe(
      'attachment; filename="axion-ia-mon-kit.zip"',
    );
    const zip = await JSZip.loadAsync(await r.arrayBuffer());
    const noms = Object.values(zip.files)
      .filter((f) => !f.dir)
      .map((f) => f.name)
      .sort();
    const attendus = [
      "1-carte-de-visite",
      "2-depliant",
      "3-journee-ia",
      "4-formations",
      "5-automatisations",
    ];
    expect(noms).toEqual(
      ["chez-moi", "imprimeur"].flatMap((d) =>
        attendus.map((n) => `axion-ia-mon-kit/${d}/${n}.pdf`),
      ),
    );
    const octets = await zip
      .file("axion-ia-mon-kit/imprimeur/4-formations.pdf")!
      .async("uint8array");
    const { text } = await extractText(await getDocumentProxy(octets), { mergePages: true });
    expect(text).toContain("Camille Exemple");
    expect(etat.cles).toEqual([expect.stringContaining("apporteur-dossier:kit-zip:")]);
  }, 60_000);

  it("la carte : avec le fond perdu chez l'imprimeur, au format fini (85 × 55) chez soi", async () => {
    const zip = await JSZip.loadAsync(await (await appel()).arrayBuffer());
    const page = async (dossier: string) => {
      const octets = await zip
        .file(`axion-ia-mon-kit/${dossier}/1-carte-de-visite.pdf`)!
        .async("uint8array");
      const doc = await getDocumentProxy(octets);
      const [x0, y0, x1, y1] = (await doc.getPage(1)).view as [number, number, number, number];
      return [x1 - x0, y1 - y0].map((v) => Math.round((v / 72) * 25.4));
    };
    expect(await page("imprimeur")).toEqual([88, 58]);
    expect(await page("chez-moi")).toEqual([85, 55]);
  }, 60_000);

  it("rend les PDF l'un après l'autre", async () => {
    await appel();
    for (let i = 0; i < etat.journal.length; i += 2)
      expect(etat.journal[i + 1]).toBe(etat.journal[i]!.replace("debut", "fin"));
    expect(etat.journal).toHaveLength(16);
  }, 60_000);

  it("un PDF en échec : aucun dossier, retour à la page qui le dit", async () => {
    etat.panne = "automatisations-bureau";
    const r = await appel();
    expect(r.status).toBe(303);
    expect(r.headers.get("Location")).toBe(
      `/apporteur/dossier/${ID}/jeton/supports?kit=erreur#bien-imprimer`,
    );
    expect(await r.text()).toBe("");
  }, 60_000);

  it.each([
    "APPORTEUR_KIT_IMPRIMER_ENABLED",
    "APPORTEUR_FLYERS_PRIX_ENABLED",
    "APPORTEUR_SUPPORTS_FICHES_ENABLED",
    "APPORTEUR_CARTE_VISITE_ENABLED",
    "APPORTEUR_ESPACE_V10_ENABLED",
  ])("%s éteint : 404 sans lire le dossier", async (cle) => {
    vi.stubEnv(cle, "false");
    expect((await appel()).status).toBe(404);
    expect(etat.lus).toBe(0);
    expect(etat.cles).toEqual([]);
  });

  it.each([
    ["lien invalide", null],
    ["non signé", { statut: "invite" }],
    ["restreint", { restreint: true }],
    ["sans téléphone", { telephone: null }],
  ])("%s : 404 neutre", async (_cas, change) => {
    etat.dossier = change === null ? null : { ...etat.dossier, ...change };
    const r = await appel();
    expect(r.status).toBe(404);
    expect(etat.journal).toEqual([]);
  });

  it("débit dépassé : 429, sans lire le dossier", async () => {
    etat.debit = false;
    expect((await appel()).status).toBe(429);
    expect(etat.lus).toBe(0);
  });
});
