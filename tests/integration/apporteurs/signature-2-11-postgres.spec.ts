/**
 * Signature directe du contrat 2.11 contre un VRAI Postgres : un nouvel apporteur signe la 2.11 ; deux clics
 * simultanés n'écrivent qu'une signature ; un dossier déjà signé en 2.9 et renvoyé « à compléter » garde la 2.9.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/signature-2-11-postgres.spec.ts
 *
 * L'interrupteur du contrat 2.11 est simulé (`contrat2_11Actif`) ; R2, le rendu PDF, la lecture du lien et les envois
 * sont remplacés (le sujet est la base). Lignes semées avec des identifiants aléatoires, retirées à la fin. Sans base
 * jetable, le test se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  allume: true,
  dossiers: new Map<string, Record<string, unknown>>(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-11", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  contrat2_11Actif: () => h.allume,
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async (id: string) => h.dossiers.get(id) ?? null,
  enregistrerDeclarations: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/contrat-pdf", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  rendreContratPdf: async () => Buffer.from("PDF"),
}));
vi.mock("@/lib/r2-storage", () => ({
  uploadToR2: async () => ({ key: "cle", etag: null, sizeBytes: 3 }),
  isR2Configured: () => true,
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyer: async () => "envoye" }));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterSignatureApporteur: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/documents-joints", () => ({
  pieceContratDeLAccuse: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: () => undefined }));

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

describe.skipIf(!jetable)("signature directe du contrat 2.11 sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let signature: typeof import("@/features/apporteurs-reseau/signature");
  let pdf: typeof import("@/features/apporteurs-reseau/contrat-pdf");
  let v211: typeof import("@/features/apporteurs-reseau/contrat-v2-11");
  let lecture: typeof import("@/features/apporteurs-reseau/version-a-signer-lecture");
  const crees: string[] = [];
  const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";
  const MAINTENANT = new Date();

  async function semer(o: { statut: string; signatureApporteur?: object }): Promise<string> {
    const { encryptPii } = await import("@/lib/pii-crypto");
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    const email = `signature-2-11-${randomUUID()}@exemple.test`;
    const a = await prisma.apporteurReseau.create({
      data: {
        prenom: encryptPii("Camille")!,
        nom: encryptPii("Essai")!,
        email: encryptPii(email)!,
        emailHash: hashEmailForLookup(email)!,
        statut: o.statut as never,
        ...(o.signatureApporteur ? { signatureApporteur: o.signatureApporteur } : {}),
      },
      select: { id: true },
    });
    crees.push(a.id);
    h.dossiers.set(a.id, {
      id: a.id,
      statut: o.statut,
      prenom: "Camille",
      nom: "Essai",
      email,
      telephone: "0612345678",
      siren: "552100554",
      adresse: "1 rue de l'Essai, 38000 Grenoble",
      statutJuridique: "micro_entrepreneur",
      regimeTva: "franchise_293b",
      numeroTva: null,
      ibanSaisi: true,
      versionLien: 1,
      restreint: false,
      pieces: [
        { type: "identite", statut: "deposee" },
        { type: "rib", statut: "conforme" },
      ],
    });
    return a.id;
  }

  const texte = (id: string, version: "2.9" | "2.11") => {
    const valeurs = signature.valeursDuContrat(h.dossiers.get(id) as never, MAINTENANT);
    return version === "2.11"
      ? pdf.texteDuContrat(valeurs, "2.11", v211.CONTRAT_V2_11_MARKDOWN)
      : pdf.texteDuContrat(valeurs);
  };

  const signer = (id: string, version: "2.9" | "2.11") =>
    signature.signerContrat({
      apporteurId: id,
      jeton: JETON,
      nomTape: "Camille Essai",
      declarations: [...signature.CLES_DECLARATIONS],
      acceptations: [...signature.CLES_ACCEPTATIONS],
      ipHash: "ip-hachee",
      userAgent: "Mozilla/5.0 Firefox/130.0",
      empreinteLue: pdf.empreinte(texte(id, version)),
      maintenant: MAINTENANT,
    });

  const lu = (id: string) =>
    prisma.apporteurReseau.findUnique({
      where: { id },
      select: { statut: true, signatureApporteur: true, contratSha256: true },
    });

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    signature = await import("@/features/apporteurs-reseau/signature");
    pdf = await import("@/features/apporteurs-reseau/contrat-pdf");
    v211 = await import("@/features/apporteurs-reseau/contrat-v2-11");
    lecture = await import("@/features/apporteurs-reseau/version-a-signer-lecture");
  });

  afterAll(async () => {
    if (crees.length) await prisma.apporteurReseau.deleteMany({ where: { id: { in: crees } } });
    await prisma.$disconnect();
  });

  it("nouvel apporteur, interrupteur allumé : la base garde une signature 2.11 et son empreinte", async () => {
    h.allume = true;
    const id = await semer({ statut: "dossier_en_cours" });
    expect((await lecture.lireVersionASigner(id)).version).toBe("2.11");
    const r = await signer(id, "2.11");
    expect(r).toEqual({ ok: true, sha256: pdf.empreinte(texte(id, "2.11")) });
    const l = await lu(id);
    expect(l?.statut).toBe("a_verifier");
    const s = l?.signatureApporteur as { version: string; texte: string; texteSha256: string };
    expect(s.version).toBe("2.11");
    expect(s.texte).toBe(texte(id, "2.11"));
    expect(s.texteSha256).toBe(l?.contratSha256);
  });

  it("double clic : une seule signature écrite", async () => {
    h.allume = true;
    const id = await semer({ statut: "dossier_en_cours" });
    const [a, b] = await Promise.all([signer(id, "2.11"), signer(id, "2.11")]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect((await lu(id))?.statut).toBe("a_verifier");
  });

  it("dossier signé en 2.9 puis « à compléter » : il resigne la 2.9, jamais la 2.11", async () => {
    h.allume = true;
    const id = await semer({ statut: "a_completer", signatureApporteur: { version: "2.9" } });
    expect((await lecture.lireVersionASigner(id)).version).toBe("2.9");
    const refuse = await signer(id, "2.11");
    expect(refuse.ok).toBe(false);
    expect((await lu(id))?.statut).toBe("a_completer");
    const r = await signer(id, "2.9");
    expect(r.ok).toBe(true);
    expect(((await lu(id))?.signatureApporteur as { version: string }).version).toBe("2.9");
  });

  it("interrupteur éteint : un nouvel apporteur signe la 2.9, comme avant", async () => {
    h.allume = false;
    const id = await semer({ statut: "dossier_en_cours" });
    expect(await signer(id, "2.11")).toMatchObject({ ok: false });
    const r = await signer(id, "2.9");
    expect(r.ok).toBe(true);
    expect(((await lu(id))?.signatureApporteur as { version: string }).version).toBe("2.9");
  });
});
