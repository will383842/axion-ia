/**
 * Avenant n° 4 (contrat 2.13) contre un VRAI Postgres : proposer, accepter, enregistrer (la notification), relire les
 * PDF, exporter les données, et l'écran « Entreprises » qui suit l'avenant en vigueur.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/avenant-2-13-parcours-postgres.spec.ts
 *
 * Les PDF sont rendus pour de vrai ; R2 (en mémoire), l'e-mail (aucun envoi réel), le registre public et la lecture du
 * lien sont remplacés. Montants et personnes inventés. Sans base jetable, le test se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { hashEmailForLookup } from "../../../src/lib/security/email-hash";

const h = vi.hoisted(() => {
  process.env["PII_ENCRYPTION_KEY"] ??= "ab".repeat(32);
  return {
    dossier: null as Record<string, unknown> | null,
    r2: new Map<string, Buffer>(),
    courriels: [] as {
      gabarit: string;
      payload: Record<string, unknown>;
      attachments?: { filename: string; r2Key: string }[];
    }[],
  };
});

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-11", () => ({
  contrat2_11Actif: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-13", () => ({
  contrat2_13Actif: () => true,
}));
vi.mock("@/features/apporteurs-reseau/donnees", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  lireDossierParLien: async () => h.dossier,
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({
  envoyer: async (e: (typeof h.courriels)[number]) => {
    h.courriels.push(e);
    return "envoye";
  },
}));
vi.mock("@/features/apporteurs-reseau/registre-apporteur-actif", () => ({
  entrepriseApporteurBloquee: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/jeton", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  urlDossier: (id: string) => `https://exemple.invalid/apporteur/dossier/${id}/jeton`,
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  uploadToR2: async (cle: string, corps: Buffer) => {
    h.r2.set(cle, corps);
    return { key: cle, etag: null, sizeBytes: corps.byteLength };
  },
  enteteObjetR2: async (cle: string) =>
    h.r2.has(cle) ? { taille: h.r2.get(cle)!.byteLength } : null,
  getObjectBufferR2: async (cle: string) => h.r2.get(cle) ?? null,
  getSignedUrlR2: async (cle: string) => `https://exemple.invalid/${cle}`,
}));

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

describe.skipIf(!jetable)("avenant n° 4 sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let consoleAvenant: typeof import("@/features/apporteurs-reseau/avenant/console");
  let acceptation: typeof import("@/features/apporteurs-reseau/avenant/acceptation");
  let texte: typeof import("@/features/apporteurs-reseau/avenant/texte-avenant-2-13");
  let pii: typeof import("@/lib/pii-crypto");
  const A = randomUUID();
  const email = `avenant4.${randomUUID()}@exemple.invalid`;
  const empreinteFiche = (c: string) => c.repeat(32) + randomUUID().replace(/-/g, "");
  const ancienne = empreinteFiche("0");
  const nouvelle = empreinteFiche("1");
  const cle = (sha: string) => `documents-apporteurs/fiche-commissions/${sha}.pdf`;

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    pii = await import("@/lib/pii-crypto");
    consoleAvenant = await import("@/features/apporteurs-reseau/avenant/console");
    acceptation = await import("@/features/apporteurs-reseau/avenant/acceptation");
    texte = await import("@/features/apporteurs-reseau/avenant/texte-avenant-2-13");
    const hier = new Date(Date.now() - 24 * 3600 * 1000);
    await prisma.apporteurReseau.create({
      data: {
        id: A,
        prenom: pii.encryptPii("Camille")!,
        nom: pii.encryptPii("Essai")!,
        email: pii.encryptPii(email)!,
        emailHash: hashEmailForLookup(email)!,
        statut: "signe",
        siren: "552100554",
        denomination: `Essai-Avenant4-${A}`,
        adresse: "1 rue de l'Essai, 38000 Grenoble",
        statutJuridique: "micro_entrepreneur",
        signeParApporteurAt: hier,
        signeParSocieteAt: hier,
        signatureApporteur: { version: "2.9" },
      },
    });
    h.dossier = {
      id: A,
      statut: "signe",
      prenom: "Camille",
      nom: "Essai",
      statutJuridique: "micro_entrepreneur",
      siren: "552100554",
      adresse: "1 rue de l'Essai, 38000 Grenoble",
      signeParSocieteAt: hier,
      contratSigneSha256: "c".repeat(64),
    };
    h.r2.set(cle(ancienne), Buffer.from("%PDF-1.4 fiche acceptee"));
    await prisma.documentAnnexeVersion.create({
      data: {
        documentId: "fiche-commissions",
        sha256: ancienne,
        cleR2: cle(ancienne),
        taille: 20,
        deposeAt: hier,
      },
    });
  });

  afterAll(async () => {
    await prisma.documentAnnexeVersion.updateMany({
      where: { sha256: { in: [ancienne, nouvelle] } },
      data: { retireeAt: new Date() },
    });
    await prisma.apporteurAvenant.deleteMany({ where: { apporteurId: A } });
    await prisma.apporteurReseau.deleteMany({ where: { id: A } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("proposer : la ligne 2.13 et l'e-mail, sans envoi réel", async () => {
    expect(await consoleAvenant.proposerAvenant(A)).toMatchObject({ ok: true });
    const l = await prisma.apporteurAvenant.findFirstOrThrow({ where: { apporteurId: A } });
    expect([l.versionDepart, l.versionCible, l.statut]).toEqual(["2.9", "2.13", "propose"]);
    expect(h.courriels.map((c) => c.gabarit)).toEqual(["apporteur-avenant-propose"]);
  });

  it("accepter, puis notifier : quatre pièces, la fiche étant celle en service à l'acceptation", async () => {
    const cases = texte
      .casesAvenant2_13("2.9")
      .filter((c) => c.obligatoire)
      .map((c) => c.cle);
    expect(
      await acceptation.deciderAvenant({
        apporteurId: A,
        jeton: "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE",
        decision: "accepte",
        cases,
        ipHash: "ip-hachee",
        userAgent: "Mozilla/5.0 Firefox/130.0",
        empreinteLue: texte.TEXTE_AVENANT_2_13_SHA256,
        ficheLue: ancienne,
      }),
    ).toEqual({ ok: true, statut: "accepte" });

    // Une autre fiche est déposée APRÈS l'acceptation : elle ne remplace pas celle acceptée.
    h.r2.set(cle(nouvelle), Buffer.from("%PDF-1.4 fiche suivante"));
    await prisma.documentAnnexeVersion.create({
      data: {
        documentId: "fiche-commissions",
        sha256: nouvelle,
        cleR2: cle(nouvelle),
        taille: 20,
        deposeAt: new Date(Date.now() + 1000),
      },
    });

    expect(await consoleAvenant.enregistrerAcceptationAvenant(A)).toMatchObject({ ok: true });
    const envoi = h.courriels.at(-1)!;
    expect(envoi.gabarit).toBe("apporteur-avenant-enregistre");
    expect(envoi.payload["dateEffet"]).toBeTruthy();
    expect(envoi.attachments?.map((p) => p.filename)).toEqual([
      "Avenant-4-contrat-apporteur-Axion-IA.pdf",
      "Contrat-apporteur-Axion-IA-version-2.13.pdf",
      "Preuve-acceptation-avenant-4-Axion-IA.pdf",
      "Fiche-des-commissions-avenant-4-Axion-IA.com.pdf",
    ]);
    expect(envoi.attachments?.[3]?.r2Key).toBe(cle(ancienne));
  });

  it("relire les PDF depuis la console, avec la bonne version", async () => {
    for (const quel of ["avenant", "contrat", "preuve"] as const) {
      const pdf = await consoleAvenant.lirePdfAvenant(A, quel);
      expect(pdf?.subarray(0, 5).toString()).toBe("%PDF-");
    }
    expect(await consoleAvenant.versionCibleDeLaPiece(A)).toBe("2.13");
    // Jamais la ligne d'un autre apporteur.
    const ligne = await prisma.apporteurAvenant.findFirstOrThrow({ where: { apporteurId: A } });
    expect(await consoleAvenant.versionCibleDeLaPiece(randomUUID(), ligne.id)).toBeNull();
  });

  it("export : versions, état, dates, empreinte et preuve de son choix", async () => {
    const { exporterReseauApporteurPour } = await import("@/lib/rgpd-reseau-apporteur");
    const sortie = await exporterReseauApporteurPour(email);
    expect(sortie.apporteur?.avenants).toHaveLength(1);
    expect(JSON.stringify(sortie.apporteur?.avenants)).toContain("2.13");
    expect(JSON.stringify(sortie.apporteur?.avenants)).toContain(texte.TEXTE_AVENANT_2_13_SHA256);
  });

  it("l'écran « Entreprises » suit l'avenant en vigueur, pas la seule signature", async () => {
    const { lireDossier } = await vi.importActual<
      typeof import("@/features/apporteurs-reseau/donnees")
    >("@/features/apporteurs-reseau/donnees");
    expect((await lireDossier(A))?.contratSigne2_11).toBe(true);
    // Une date d'effet à venir ne compte pas encore.
    await prisma.apporteurAvenant.updateMany({
      where: { apporteurId: A },
      data: { enregistreAt: new Date(Date.now() + 5 * 24 * 3600 * 1000) },
    });
    expect((await lireDossier(A))?.contratSigne2_11).toBe(false);
  });
});
