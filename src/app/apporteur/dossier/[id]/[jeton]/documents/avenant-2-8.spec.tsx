// « Mes documents » et l'avenant 2.8 : aucun avenant, proposé, accepté, enregistré, et le
// cloisonnement par le jeton du dossier. Le PDF n'est servi que par un lien signé, émis après
// la vérification du lien personnel.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  parLien: {} as Record<string, Record<string, unknown> | null>,
  avenants: {} as Record<string, Record<string, unknown> | null>,
  appelsUrl: [] as Array<{ cle: string; duree: number; options?: unknown }>,
  pdf: "https://r2.test/avenant-signe.pdf" as string | null,
  r2: true,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(
    async (id: string, jeton: string) => h.parLien[`${id}:${jeton}`] ?? null,
  ),
}));
vi.mock("@/features/apporteurs-reseau/documents-prives", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/apporteurs-reseau/documents-prives")>()),
  lireLivret: vi.fn(async () => null),
}));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  avenantActif: vi.fn(async (id: string) => h.avenants[id] ?? null),
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => h.r2,
  getSignedUrlR2: vi.fn(async (cle: string, duree: number, options?: unknown) => {
    h.appelsUrl.push({ cle, duree, options });
    return h.pdf;
  }),
}));

import {
  AVENANT_ATTENTE,
  DOCUMENTS_RESERVES,
  empreinteCourte,
  type VueAvenant28,
} from "@/features/apporteurs-reseau/documents-remis";

import Page from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const AUTRE = "11111111-2222-4333-8444-555555555555";
const JETON = "j".repeat(43);
const AUTRE_JETON = "k".repeat(43);
const ESPACE = `/apporteur/dossier/${ID}/${JETON}`;
const SHA = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2";

const dossier = (id: string) => ({
  id,
  prenom: "Marie",
  nom: "Dupont",
  restreint: false,
  statut: "signe",
  aContratSigne: true,
});

const params = (id = ID, jeton = JETON) => ({ params: Promise.resolve({ id, jeton }) });
const rendre = async (id = ID, jeton = JETON) =>
  renderToStaticMarkup(await Page(params(id, jeton)));
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");

const avenant = (over: Partial<Record<string, unknown>> = {}) => ({
  id: "A1",
  statut: "accepte",
  accepteAt: new Date("2026-11-20T09:30:00Z"),
  enregistreAt: null,
  versionDepart: "2.6",
  versionCible: "2.8",
  preuve: {
    accepteAt: "2026-11-20T09:30:00.000Z",
    texteRempliSha256: SHA,
  },
  pdfCle: "apporteurs/6f1c2a3b/avenant-2.8.pdf",
  ...over,
});

beforeEach(() => {
  h.parLien = {};
  h.avenants = {};
  h.appelsUrl = [];
  h.pdf = "https://r2.test/avenant-signe.pdf";
  h.r2 = true;
  h.parLien[`${ID}:${JETON}`] = dossier(ID);
  h.parLien[`${AUTRE}:${AUTRE_JETON}`] = dossier(AUTRE);
});

describe("aucun avenant", () => {
  it("rien de plus : ni encart, ni entrée, ni preuve", async () => {
    const html = await rendre();
    const t = texte(html);
    expect(t).not.toContain("Avenant 2.8");
    expect(t).not.toContain(AVENANT_ATTENTE.titre);
    expect(t).not.toContain("Preuve d'acceptation");
    expect(html).toContain(`href="${ESPACE}/contrat?dl=1"`);
    expect(t).toContain("Votre contrat d'apporteur d'affaires, signé par vous et par Axion-IA.");
    expect(h.appelsUrl).toHaveLength(0);
  });
});

describe("avenant proposé", () => {
  beforeEach(() => {
    h.avenants[ID] = avenant({ statut: "propose", accepteAt: null, preuve: null });
  });

  it("l'encart d'attente renvoie vers la page d'acceptation, sans PDF", async () => {
    const html = await rendre();
    const t = texte(html);
    expect(t).toContain(AVENANT_ATTENTE.titre);
    expect(html).toContain(`href="${ESPACE}/avenant"`);
    expect(t).not.toContain("Preuve d'acceptation");
    expect(html).not.toContain("avenant-signe.pdf");
    expect(h.appelsUrl).toHaveLength(0);
  });

  it("le contrat signé d'origine n'annonce pas de version remplacée", async () => {
    const t = texte(await rendre());
    expect(t).not.toContain("Contrat signé, version");
  });
});

describe("avenant accepté", () => {
  beforeEach(() => {
    h.avenants[ID] = avenant();
  });

  it("l'entrée, le PDF signé, la preuve et le contrat signé d'origine", async () => {
    const html = await rendre();
    const t = texte(html);
    expect(html).toMatch(/<h2[^>]*>Avenant 2\.8 \(accepté le 20 novembre 2026\)<\/h2>/);
    expect(html).toContain('href="https://r2.test/avenant-signe.pdf"');
    expect(t).toContain("Preuve d'acceptation");
    expect(t).toContain("accepté le 20 novembre 2026");
    expect(t).toContain("a1b2c3d4e5f6…");
    expect(t).toContain("Contrat signé, version 2.6.");
    expect(t).not.toContain("Votre contrat en vigueur");
    expect(h.appelsUrl).toHaveLength(1);
    expect(h.appelsUrl[0]).toEqual({
      cle: "apporteurs/6f1c2a3b/avenant-2.8.pdf",
      duree: 15 * 60,
      options: {
        fichier: { nom: "Avenant-2.8-Axion-IA.pdf", disposition: "inline" },
      },
    });
  });
});

describe("avenant enregistré", () => {
  beforeEach(() => {
    h.avenants[ID] = avenant({
      statut: "enregistre",
      enregistreAt: new Date("2026-11-25T09:00:00Z"),
    });
  });

  it("le contrat 2.8 passe en vigueur à la date d'effet", async () => {
    const t = texte(await rendre());
    expect(t).toContain("Avenant 2.8 (accepté le 20 novembre 2026)");
    expect(t).toContain("a1b2c3d4e5f6…");
    expect(t).toContain(
      "Votre contrat en vigueur est la version 2.8, à partir du 25 novembre 2026.",
    );
    expect(t).toContain("Contrat signé, version 2.6.");
  });

  it("sans clé PDF, pas de lien mort", async () => {
    h.avenants[ID] = avenant({
      statut: "enregistre",
      enregistreAt: new Date("2026-11-25T09:00:00Z"),
      pdfCle: null,
    });
    const html = await rendre();
    expect(html).not.toContain("Ouvrir l'avenant");
    expect(html).not.toContain("avenant-signe.pdf");
    expect(h.appelsUrl).toHaveLength(0);
  });
});

describe("autres statuts", () => {
  it.each(["decline", "retire"])("%s : rien n'est affiché", async (statut) => {
    h.avenants[ID] = avenant({ statut });
    const html = await rendre();
    const t = texte(html);
    expect(t).not.toContain("Avenant 2.8");
    expect(t).not.toContain(AVENANT_ATTENTE.titre);
    expect(t).not.toContain("Preuve d'acceptation");
    expect(html).not.toContain("avenant-signe.pdf");
  });
});

describe("cloisonnement", () => {
  it("un jeton d'un autre dossier ne voit jamais l'avenant", async () => {
    h.avenants[ID] = avenant();
    h.avenants[AUTRE] = null;

    // Le jeton de B présenté avec l'identifiant de A : aucun dossier.
    const croise = await rendre(ID, AUTRE_JETON);
    expect(texte(croise)).toContain(DOCUMENTS_RESERVES.titre);
    expect(texte(croise)).not.toContain("Avenant 2.8");
    expect(croise).not.toContain("avenant-signe.pdf");

    // Le dossier B, valide, n'a pas d'avenant : celui de A ne fuit pas.
    const b = await rendre(AUTRE, AUTRE_JETON);
    expect(texte(b)).not.toContain("Avenant 2.8");
    expect(b).not.toContain("avenant-signe.pdf");
  });
});

describe("empreinteCourte", () => {
  it("12 caractères hexadécimaux puis « … », sinon null", () => {
    expect(empreinteCourte(SHA)).toBe("a1b2c3d4e5f6…");
    expect(empreinteCourte(`  ${SHA.toUpperCase()}  `)).toBe("a1b2c3d4e5f6…");
    expect(empreinteCourte("court")).toBeNull();
    expect(empreinteCourte(null)).toBeNull();
    expect(empreinteCourte(42)).toBeNull();
  });
});

describe("la vue pure de l'avenant", () => {
  const vue = (over: Partial<VueAvenant28> = {}): VueAvenant28 => ({
    statut: "accepte",
    accepteAt: new Date("2026-11-20T09:30:00Z"),
    enregistreAt: null,
    versionDepart: "2.6",
    versionCible: "2.8",
    preuve: { texteRempliSha256: SHA },
    ...over,
  });

  it("ne montre jamais l'IP, le navigateur ni une autre donnée personnelle", async () => {
    h.avenants[ID] = avenant({
      preuve: {
        accepteAt: "2026-11-20T09:30:00.000Z",
        texteRempliSha256: SHA,
        ipHash: "empreinte-ip-secrete",
        navigateur: "Chrome sur Android",
      },
    });
    const t = texte(await rendre());
    expect(t).toContain("a1b2c3d4e5f6…");
    expect(t).not.toContain("empreinte-ip-secrete");
    expect(t).not.toContain("Chrome sur Android");
  });

  it("proposé : seul l'encart du n° 4 cesse de dire « aucune conséquence »", async () => {
    const { avenantAffiche } = await import("@/features/apporteurs-reseau/documents-remis");
    const encart = (versionCible: string) =>
      avenantAffiche(vue({ statut: "propose", versionCible }), { espace: ESPACE, lienPdf: null })
        ?.description;
    expect(encart("2.13")).toBe(AVENANT_ATTENTE.descriptionQuatre);
    expect(encart("2.13")).not.toContain("aucune conséquence");
    for (const v of ["2.8", "2.11", "2.12"]) expect(encart(v)).toBe(AVENANT_ATTENTE.description);
  });

  it("les statuts inactifs ne produisent rien", async () => {
    const { avenant28Affiche } = await import("@/features/apporteurs-reseau/documents-remis");
    for (const statut of ["decline", "retire", "inconnu"]) {
      expect(avenant28Affiche(vue({ statut }), { espace: ESPACE, lienPdf: null })).toBeNull();
    }
  });
});
