/**
 * Recette de la signature électronique (fiche 426, §2) — bout en bout sur Postgres ET Redis réels.
 *
 * Réel : actions serveur d'envoi, de signature, de code, de contresignature et de révocation ;
 * PDF (react-pdf) ; jetons ; codes ; contraintes et déclencheurs de la base ; plafonds Redis.
 * Simulé : stockage R2 (mémoire), file d'e-mails (capturée : AUCUN e-mail), session
 * d'administration, en-têtes HTTP, identité de l'organisme, horodatage RFC 3161, Telegram.
 *
 * Exige `DATABASE_URL` (base d'essai JETABLE : les preuves ne se suppriment pas), `DIRECT_URL`,
 * `REDIS_URL`, `AUTH_SECRET`. Sans eux, le fichier échoue — il ne se saute pas.
 */
import { randomUUID, createHash } from "node:crypto";
import React from "react";
import sharp from "sharp";
import { extractText, getDocumentProxy } from "unpdf";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";

const h = vi.hoisted(() => ({
  objets: new Map<string, Buffer>(),
  courriels: [] as Array<{
    gabarit: string;
    a: string;
    payload: Record<string, unknown>;
  }>,
  adminId: "00000000-0000-4000-8000-000000004260",
}));

vi.mock("@/lib/r2-storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/r2-storage")>()),
  isR2Configured: () => true,
  uploadToR2: vi.fn(async (k: string, b: Buffer) => {
    h.objets.set(k, b);
    return { etag: "" };
  }),
  existsInR2: vi.fn(async (k: string) => h.objets.has(k)),
  deleteFromR2: vi.fn(async (k: string) => void h.objets.delete(k)),
  getSignedUrlR2: vi.fn(async (k: string) => `mem://${k}`),
  signedDocumentPdfUrl: vi.fn(async () => "mem://pdf"),
  getObjectBufferR2: vi.fn(async (k: string) => h.objets.get(k) ?? null),
}));
vi.mock("@/server/queue/queues", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/queue/queues")>()),
  enqueueEmail: vi.fn(
    async (gabarit: string, a: string, _l: string, payload: Record<string, unknown>) => {
      h.courriels.push({ gabarit, a, payload });
      return { enqueued: true };
    },
  ),
}));
vi.mock("@/server/email/outbox-service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/outbox-service")>()),
  resoudreMode: async () => "auto",
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": "essai-recette" }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: h.adminId, role: "super_admin" } }) }));
vi.mock("@/server/actions/qualiopi/_guards", async (importOriginal) => {
  const session = { userId: h.adminId, role: "super_admin" };
  return {
    ...(await importOriginal<typeof import("@/server/actions/qualiopi/_guards")>()),
    requireAdminWrite: vi.fn(async () => session),
    requireHabilitation: vi.fn(async () => session),
    logQualiopiActivity: vi.fn(async () => undefined),
  };
});
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => undefined) }));
vi.mock("@/server/qualiopi/documents/signature/horodatage-signature", () => ({
  horodaterSignature: vi.fn(async () => undefined),
}));
vi.mock("@/server/qualiopi/devis/interrupteur-formules", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/qualiopi/devis/interrupteur-formules")>()),
  formulesActives: async () => true,
}));
vi.mock("@/server/qualiopi/documents/organisme", async (importOriginal) => {
  const identite = {
    raisonSociale: "Organisme d'essai SAS",
    nda: "84691234567",
    qualiopi: "FR-2024-001",
    siret: "12345678901234",
    adresseSiege: "1 rue de l'Essai, 38000 Grenoble",
    adresseExercice: "1 rue de l'Essai, 38000 Grenoble",
    email: "contact@exemple.test",
    telephone: "+33 1 00 00 00 00",
    site: "https://exemple.test",
    representantLegalNom: "Gérante Essai",
    representantLegalQualite: "Présidente",
    formeJuridique: "SAS",
    capitalSocial: "1000",
    rcsVille: "Grenoble",
    siren: "123456789",
    tvaIntracom: "FR00123456789",
    referentHandicapEmail: "h@exemple.test",
    referentHandicapNom: "Référent",
    referentHandicapTelephone: "",
    dpoEmail: "dpo@exemple.test",
    mentionTvaRegime: null,
  };
  return {
    ...(await importOriginal<typeof import("@/server/qualiopi/documents/organisme")>()),
    getOrganismeIdentite: async () => identite,
  };
});

const URL_BASE = process.env["DATABASE_URL"];
if (!URL_BASE || URL_BASE.includes("stub.invalid") || !process.env["REDIS_URL"]) {
  throw new Error("DATABASE_URL (base d'essai) et REDIS_URL sont obligatoires.");
}

const prisma = new PrismaClient();

type Actions = typeof import("@/server/actions/qualiopi/piece-signature");
let actions: Actions;
let sendDevisAction: typeof import("@/server/actions/qualiopi/devis").sendDevisAction;
let declineDevisAction: typeof import("@/server/actions/qualiopi/devis").declineDevisAction;
let envoyerLien: typeof import("@/server/actions/qualiopi/piece-lien-signature").envoyerLienSignatureParEmailAction;
let revoquerLiens: typeof import("@/server/actions/qualiopi/piece-lien-signature").revoquerLiensSignatureAction;
let jetons: typeof import("@/server/qualiopi/documents/signature/token-document");
let service: typeof import("@/server/qualiopi/documents/signature/document-signature-service");
let registre: typeof import("@/server/qualiopi/documents/signature/registre-verification");

beforeAll(async () => {
  actions = await import("@/server/actions/qualiopi/piece-signature");
  ({ sendDevisAction, declineDevisAction } = await import("@/server/actions/qualiopi/devis"));
  ({
    envoyerLienSignatureParEmailAction: envoyerLien,
    revoquerLiensSignatureAction: revoquerLiens,
  } = await import("@/server/actions/qualiopi/piece-lien-signature"));
  jetons = await import("@/server/qualiopi/documents/signature/token-document");
  service = await import("@/server/qualiopi/documents/signature/document-signature-service");
  registre = await import("@/server/qualiopi/documents/signature/registre-verification");
  await prisma.adminUser.upsert({
    where: { id: h.adminId },
    create: {
      id: h.adminId,
      name: "Admin Essai",
      email: "admin-recette@exemple.test",
      passwordHash: "x",
      role: "super_admin",
    },
    update: {},
  });
}, 120_000);

afterAll(async () => {
  await prisma.$disconnect();
});

// ── Données d'essai ──────────────────────────────────────────────────────────

async function creerClient() {
  const s = randomUUID().slice(0, 8);
  return prisma.client.create({
    data: {
      numero: `CLI-426-${s}`,
      raisonSociale: `Société Essai ${s}`,
      contactNom: "Camille Durand",
      contactFonction: "Gérante",
      contactEmail: `camille-${s}@exemple.test`,
    },
  });
}

const jetonDe = (url: unknown): string => {
  const m = /\/portail\/signer\/([^/?#]+)/.exec(String(url));
  if (m === null) throw new Error("aucun lien de signature dans l'e-mail");
  return m[1]!;
};

/** Devis ENVOYÉ par la vraie action : PDF, lien et e-mail capturé. */
async function envoyerDevis(formules: boolean) {
  const client = await creerClient();
  const { offreFictive } = await import("@/server/qualiopi/devis/offre-fixtures.spec-util");
  const { sha256Offre } = await import("@/server/qualiopi/devis/offre-calculs");
  const offre = offreFictive();
  // Règle d'envoi : l'indemnité de sortie de la formule B est fixée à zéro.
  offre.abonnement!.indemniteSortieTauxBps = 0;
  const devis = await prisma.devis.create({
    data: {
      numero: `AXI-DEV-426-${randomUUID().slice(0, 8)}`,
      clientId: client.id,
      lignes: [{ designation: "Formation IA", quantite: 1, prixUnitaireHtCents: 280000 }],
      montantTotalHtCents: formules ? 0 : 280000,
      mentionTva: "TVA 20 %",
      dateValidite: new Date(Date.now() + 30 * 86_400_000),
      ...(formules ? { offre: offre as never, offreSha256: sha256Offre(offre) } : {}),
    },
  });
  const avant = h.courriels.length;
  const r = await sendDevisAction(devis.id);
  if ("error" in r) throw new Error(`envoi refusé : ${r.error}`);
  const courriel = h.courriels.slice(avant).find((c) => c.gabarit === "devis-envoi");
  if (courriel === undefined) throw new Error("aucun e-mail d'envoi");
  const apres = await prisma.devis.findUniqueOrThrow({ where: { id: devis.id } });
  return {
    client,
    devis: apres,
    pieceId: apres.documentGenereId!,
    token: jetonDe(courriel.payload["signatureUrl"]),
    courriel,
  };
}

/** Convention : pièce générée par le vrai service, lien envoyé par la vraie action. */
async function envoyerConvention() {
  const client = await creerClient();
  const { generateDocument } = await import("@/server/qualiopi/documents/documents-service");
  const { ConventionPdf } = await import("@/server/qualiopi/documents/templates/convention");
  const { getOrganismeIdentite } = await import("@/server/qualiopi/documents/organisme");
  const identite = await getOrganismeIdentite();
  const data = {
    numero: "AXI-CONV-2026-426",
    client: {
      raisonSociale: client.raisonSociale,
      siret: "98765432100011",
      adresse: "10 avenue de l'Essai",
      contact: "Camille Durand",
    },
    intitule: "IA appliquée (essai)",
    objectifs: ["Objectif A"],
    publicVise: "Salariés",
    dureeHeures: 14,
    dateDebut: "01/06/2027",
    dateFin: "02/06/2027",
    modalite: "Présentiel",
    lieu: "Grenoble",
    effectif: 8,
    prixHt: 2900,
    acomptePercent: 30,
    dateConvention: "01/05/2027",
  };
  const doc = await generateDocument({
    type: "convention",
    element: React.createElement(ConventionPdf, { data, identite } as never),
    identite,
    refs: { clientId: client.id },
  });
  const avant = h.courriels.length;
  const r = await envoyerLien({ documentGenereId: doc.id, partie: "client" });
  if ("error" in r) throw new Error(`envoi refusé : ${r.error}`);
  const courriel = h.courriels.slice(avant).find((c) => c.gabarit === "convention-envoi")!;
  return { client, pieceId: doc.id, token: jetonDe(courriel.payload["signatureUrl"]), courriel };
}

// ── Gestes ───────────────────────────────────────────────────────────────────

const CHOIX = {
  formule: "achat" as const,
  automatisationsRetenues: ["auto1"],
  maintenanceRetenue: false,
  periodiciteMois: null,
};
const DECLARATION = { nom: "Camille Durand", fonction: "Gérante", pouvoirEngager: true };

async function extrasDevis(token: string) {
  const { CGV_VERSION } = await import("@/content/cgv-version");
  const { MENTION_VERSION_DEVIS } =
    await import("@/server/qualiopi/documents/signature/mentions-devis");
  return {
    token,
    methode: "confirmation_accessible" as const,
    cgvAcceptees: true,
    cgvVersionAffichee: CGV_VERSION,
    mentionVersionAffichee: MENTION_VERSION_DEVIS,
  };
}

async function signerClientDevis(token: string, plus: Record<string, unknown> = {}) {
  return actions.signerPieceParJetonAction({ ...(await extrasDevis(token)), ...plus } as never);
}

async function signerClientConvention(token: string) {
  const { MENTION_VERSION_DOCUMENT } =
    await import("@/server/qualiopi/documents/signature/mentions-document");
  return actions.signerPieceParJetonAction({
    token,
    methode: "confirmation_accessible",
    mentionVersionAffichee: MENTION_VERSION_DOCUMENT,
  });
}

async function contresigner(documentGenereId: string) {
  const { MENTION_VERSION_DOCUMENT } =
    await import("@/server/qualiopi/documents/signature/mentions-document");
  return actions.contresignerPieceAction({
    documentGenereId,
    methode: "confirmation_accessible",
    mentionVersionAffichee: MENTION_VERSION_DOCUMENT,
  });
}

/** Demande un code et le relit dans l'e-mail capturé (scellé dans la file, ouvert ici). */
async function demanderCode(token: string): Promise<string> {
  const avant = h.courriels.length;
  const r = await actions.demanderCodeDevisAction({ token });
  if (!r.ok) throw new Error(`code refusé : ${r.message}`);
  const courriel = h.courriels.slice(avant).find((c) => c.gabarit === "devis-code-signature")!;
  const { payloadPourRendu } = await import("@/server/email/code-en-file");
  const clair = payloadPourRendu("devis-code-signature" as never, courriel.payload as never) as {
    valeurs: { code: string };
  };
  return clair.valeurs.code;
}
const autreCode = (c: string): string => (c === "000000" ? "000001" : "000000");

const signaturesDe = (documentGenereId: string) =>
  prisma.documentSignature.findMany({
    where: { documentGenereId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

async function textePdf(buffer: Buffer): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: true });
  return text.replace(/\s+/g, " ");
}

/** Preuve complète d'une pièce signée des deux parties : identité, date, empreinte, chaîne, PDF. */
async function controlerPreuve(
  pieceId: string,
  attendu: { email: string; debut: Date; typeCourriel?: string },
) {
  const piece = await prisma.documentGenere.findUniqueOrThrow({ where: { id: pieceId } });
  const lignes = await signaturesDe(pieceId);
  expect(lignes.map((l) => l.partie)).toEqual(["client", "axionia"]);
  const [client, org] = lignes;
  expect(piece.statutSignature).toBe("signee");
  expect(client!.signataireNom).toBe("Camille Durand");
  expect(client!.signataireEmail).toBe(attendu.email);
  expect(client!.signataireQualite).toBe("Gérante");
  expect(org!.recueilliParAdminId).toBe(h.adminId);
  for (const l of lignes) {
    expect(l.documentHashSha256).toBe(piece.hashSha256);
    expect(l.signeAt.getTime()).toBeGreaterThanOrEqual(attendu.debut.getTime());
    expect(l.signeAt.getTime()).toBeLessThanOrEqual(Date.now());
  }
  expect(org!.prevHash).toBe(client!.selfHash);
  // L'empreinte scellée est bien celle des octets du PDF archivé.
  const cle = [...h.objets.keys()].find((k) => k.endsWith(`/${piece.numero}.pdf`));
  expect(cle).toBeDefined();
  expect(createHash("sha256").update(h.objets.get(cle!)!).digest("hex")).toBe(piece.hashSha256);
  const rapport = await registre.rapportSignatureDocument(pieceId);
  expect(rapport!.preuveIntacte).toBe(true);
  expect(rapport!.partiesManquantes).toEqual([]);
  return { piece, client: client!, rapport: rapport! };
}

async function controlerExemplaire(pieceId: string, email: string, selfHashClient: string) {
  const piece = await prisma.documentGenere.findUniqueOrThrow({ where: { id: pieceId } });
  expect(piece.exemplaireSigneEnvoyeAt).not.toBeNull();
  const courriel = h.courriels.filter(
    (c) => c.a === email && c.gabarit === "piece-exemplaire-signe",
  );
  expect(courriel).toHaveLength(1);
  const buffer = h.objets.get(piece.exemplaireSigneKey!)!;
  const texte = await textePdf(buffer);
  expect(texte).toContain("Camille Durand");
  expect(texte).toContain("Gérante");
  // La mise en page peut couper l'empreinte par un trait d'union en fin de ligne.
  expect(texte.replace(/[\s-]/g, "")).toContain(selfHashClient);
  const jour = new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
  expect(texte).toContain(jour);
}

// ── Parcours complets ────────────────────────────────────────────────────────

describe("parcours complet : envoi, ouverture, signature, contresignature, exemplaire", () => {
  it("devis classique", async () => {
    const debut = new Date();
    const e = await envoyerDevis(false);
    expect(e.devis.statut).toBe("envoye");
    expect(e.courriel.a).toBe(e.client.contactEmail);
    // Jeton jamais en clair en base.
    const ligne = await prisma.documentSignatureToken.findFirstOrThrow({
      where: { documentGenereId: e.pieceId },
    });
    expect(ligne.tokenHash).toBe(createHash("sha256").update(e.token).digest("hex"));
    expect(ligne.usedAt).toBeNull();
    const ouvert = await jetons.verifierTokenDocument(e.token);
    expect(ouvert.ok).toBe(true);
    const apresOuverture = await prisma.documentSignatureToken.findUniqueOrThrow({
      where: { id: ligne.id },
    });
    expect(apresOuverture.usedAt).not.toBeNull();

    const s = await signerClientDevis(e.token);
    expect(s).toMatchObject({ ok: true, statutSignature: "partielle" });
    // Le client seul n'accepte pas le devis.
    expect((await prisma.devis.findUniqueOrThrow({ where: { id: e.devis.id } })).statut).toBe(
      "envoye",
    );
    const c = await contresigner(e.pieceId);
    expect(c).toMatchObject({ ok: true, statutSignature: "signee" });
    const d = await prisma.devis.findUniqueOrThrow({ where: { id: e.devis.id } });
    expect(d.statut).toBe("accepte");
    expect(d.acceptedAt).not.toBeNull();

    const preuve = await controlerPreuve(e.pieceId, { email: e.client.contactEmail!, debut });
    expect(preuve.client.cgvVersion).not.toBeNull();
    expect(preuve.client.userAgentSha256).toBe(
      createHash("sha256").update("essai-recette").digest("hex"),
    );
    await controlerExemplaire(e.pieceId, e.client.contactEmail!, preuve.client.selfHash);
  }, 120_000);

  for (const choix of [
    CHOIX,
    {
      formule: "abonnement" as const,
      automatisationsRetenues: ["auto1"],
      maintenanceRetenue: null,
      periodiciteMois: 1,
    },
  ]) {
    it(`devis à formules : ${choix.formule}, avec code`, async () => {
      const debut = new Date();
      const e = await envoyerDevis(true);
      const code = await demanderCode(e.token);
      expect(code).toMatch(/^\d{6}$/);
      const ligneCode = await prisma.documentSignatureCode.findFirstOrThrow({
        where: { documentGenereId: e.pieceId },
      });
      expect(ligneCode.codeHash).not.toContain(code);
      const s = await signerClientDevis(e.token, { choix, declaration: DECLARATION, code });
      expect(s).toMatchObject({ ok: true, statutSignature: "partielle" });
      const c = await contresigner(e.pieceId);
      expect(c).toMatchObject({ ok: true, statutSignature: "signee" });
      const d = await prisma.devis.findUniqueOrThrow({ where: { id: e.devis.id } });
      expect(d.statut).toBe("accepte");
      expect(d.formuleRetenue).toBe(choix.formule);
      const preuve = await controlerPreuve(e.pieceId, { email: e.client.contactEmail!, debut });
      expect(preuve.client.hashVersion).toBe(4);
      expect(preuve.client.facteurVerification).toBe("code_email");
      expect(preuve.client.declarationFonction).toBe("Gérante");
      expect(preuve.client.codeVerifieAt).not.toBeNull();
      await controlerExemplaire(e.pieceId, e.client.contactEmail!, preuve.client.selfHash);
    }, 120_000);
  }

  it("convention : contresignature refusée avant le client, puis preuve et exemplaire", async () => {
    const debut = new Date();
    const e = await envoyerConvention();
    const tot = await contresigner(e.pieceId);
    expect(tot.ok).toBe(false);
    expect(await signaturesDe(e.pieceId)).toHaveLength(0);
    expect(await signerClientConvention(e.token)).toMatchObject({ ok: true });
    expect(await contresigner(e.pieceId)).toMatchObject({ ok: true, statutSignature: "signee" });
    const preuve = await controlerPreuve(e.pieceId, { email: e.client.contactEmail!, debut });
    await controlerExemplaire(e.pieceId, e.client.contactEmail!, preuve.client.selfHash);
  }, 120_000);
});

// ── Signature tracée ─────────────────────────────────────────────────────────

describe("signature tracée au doigt ou à la souris", () => {
  it("l'image est conservée et son empreinte scellée (convention)", async () => {
    const c = await envoyerConvention();
    const image = await sharp({
      create: { width: 200, height: 80, channels: 3, background: "#000" },
    })
      .png()
      .toBuffer();
    const { MENTION_VERSION_DOCUMENT } =
      await import("@/server/qualiopi/documents/signature/mentions-document");
    const r = await actions.signerPieceParJetonAction({
      token: c.token,
      methode: "trace",
      imageDataUrl: `data:image/png;base64,${image.toString("base64")}`,
      mentionVersionAffichee: MENTION_VERSION_DOCUMENT,
    });
    expect(r.ok).toBe(true);
    const [ligne] = await signaturesDe(c.pieceId);
    const stockee = h.objets.get(ligne!.signatureKey!)!;
    expect(createHash("sha256").update(stockee).digest("hex")).toBe(ligne!.signatureSha256);
  }, 120_000);
});

// ── Liens ────────────────────────────────────────────────────────────────────

describe("lien déjà utilisé, expiré, révoqué, forgé", () => {
  it("lien déjà utilisé : il s'ouvre encore mais ne signe plus (devis et convention)", async () => {
    const d = await envoyerDevis(false);
    expect((await signerClientDevis(d.token)).ok).toBe(true);
    expect((await jetons.verifierTokenDocument(d.token)).ok).toBe(true);
    expect(await signerClientDevis(d.token)).toMatchObject({ ok: false, raison: "deja_signe" });
    expect(await signaturesDe(d.pieceId)).toHaveLength(1);

    const c = await envoyerConvention();
    expect((await signerClientConvention(c.token)).ok).toBe(true);
    expect(await signerClientConvention(c.token)).toMatchObject({
      ok: false,
      raison: "deja_signe",
    });
    expect((await contresigner(c.pieceId)).ok).toBe(true);
    expect(await contresigner(c.pieceId)).toMatchObject({ ok: false, raison: "deja_signe" });
    expect(await signaturesDe(c.pieceId)).toHaveLength(2);
  }, 120_000);

  it("lien expiré en base : refus, rien n'est écrit (devis et convention)", async () => {
    const d = await envoyerDevis(false);
    const c = await envoyerConvention();
    await prisma.documentSignatureToken.updateMany({
      where: { documentGenereId: { in: [d.pieceId, c.pieceId] } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await signerClientDevis(d.token)).toMatchObject({ ok: false, raison: "lien_expire" });
    expect(await signerClientConvention(c.token)).toMatchObject({
      ok: false,
      raison: "lien_expire",
    });
    expect(await signaturesDe(d.pieceId)).toHaveLength(0);
    expect(await signaturesDe(c.pieceId)).toHaveLength(0);
  }, 120_000);

  it("lien révoqué puis réémis : l'ancien est mort, le neuf signe (reprise)", async () => {
    const c = await envoyerConvention();
    const r = await revoquerLiens({ documentGenereId: c.pieceId, motif: "essai" });
    expect(r).toMatchObject({ data: { revoques: 1 } });
    expect(await signerClientConvention(c.token)).toMatchObject({
      ok: false,
      raison: "lien_revoque",
    });
    const avant = h.courriels.length;
    expect(await envoyerLien({ documentGenereId: c.pieceId, partie: "client" })).toHaveProperty(
      "data",
    );
    const neuf = jetonDe(h.courriels[avant]!.payload["signatureUrl"]);
    expect(await signerClientConvention(c.token)).toMatchObject({ raison: "lien_revoque" });
    expect((await signerClientConvention(neuf)).ok).toBe(true);
  }, 120_000);

  it("jeton forgé ou altéré : refus", async () => {
    const c = await envoyerConvention();
    const altere = `${c.token.slice(0, -4)}AAAA`;
    expect(await signerClientConvention(altere)).toMatchObject({
      ok: false,
      raison: "lien_invalide",
    });
    expect(await signerClientConvention("nimporte.quoi")).toMatchObject({
      raison: "lien_invalide",
    });
  }, 120_000);
});

// ── Code ─────────────────────────────────────────────────────────────────────

describe("code reçu, faux, expiré, trop d'essais (devis à formules)", () => {
  const corps = (code: string) => ({ choix: CHOIX, declaration: DECLARATION, code });

  it("sans code puis code faux : refus ; le bon code signe ensuite", async () => {
    const e = await envoyerDevis(true);
    expect(
      await signerClientDevis(e.token, { choix: CHOIX, declaration: DECLARATION }),
    ).toMatchObject({ ok: false, raison: "code_requis" });
    const code = await demanderCode(e.token);
    expect(await signerClientDevis(e.token, corps(autreCode(code)))).toMatchObject({
      ok: false,
      raison: "code_refuse",
    });
    expect(await signaturesDe(e.pieceId)).toHaveLength(0);
    expect((await signerClientDevis(e.token, corps(code))).ok).toBe(true);
  }, 120_000);

  it("code expiré : refus ; un nouveau code (après une minute) signe", async () => {
    const e = await envoyerDevis(true);
    const code = await demanderCode(e.token);
    await prisma.documentSignatureCode.updateMany({
      where: { documentGenereId: e.pieceId },
      data: {
        expiresAt: new Date(Date.now() - 1000),
        createdAt: new Date(Date.now() - 11 * 60_000),
      },
    });
    expect(await signerClientDevis(e.token, corps(code))).toMatchObject({ raison: "code_refuse" });
    const neuf = await demanderCode(e.token);
    expect((await signerClientDevis(e.token, corps(neuf))).ok).toBe(true);
  }, 120_000);

  it("deux demandes de code en moins d'une minute : la seconde est refusée", async () => {
    const e = await envoyerDevis(true);
    await demanderCode(e.token);
    expect(await actions.demanderCodeDevisAction({ token: e.token })).toMatchObject({
      ok: false,
      raison: "trop_de_tentatives",
    });
  }, 120_000);

  it("cinq codes faux : blocage, même avec le bon code ; aucun nouveau code", async () => {
    const e = await envoyerDevis(true);
    const code = await demanderCode(e.token);
    const rendus: string[] = [];
    for (let i = 0; i < 5; i++) {
      const r = await signerClientDevis(e.token, corps(autreCode(code)));
      rendus.push(r.ok ? "ok" : r.raison);
    }
    expect(rendus.slice(0, 4)).toEqual(Array(4).fill("code_refuse"));
    expect(["code_refuse", "code_bloque"]).toContain(rendus[4]);
    expect(await signerClientDevis(e.token, corps(code))).toMatchObject({ raison: "code_bloque" });
    expect(await actions.demanderCodeDevisAction({ token: e.token })).toMatchObject({
      ok: false,
      raison: "code_bloque",
    });
    expect(await signaturesDe(e.pieceId)).toHaveLength(0);
  }, 120_000);

  it("rafale de codes faux en parallèle : jamais plus de cinq essais comptés", async () => {
    const e = await envoyerDevis(true);
    const code = await demanderCode(e.token);
    const rafale = await Promise.all(
      Array.from({ length: 10 }, () => signerClientDevis(e.token, corps(autreCode(code)))),
    );
    expect(rafale.every((r) => !r.ok)).toBe(true);
    const ligne = await prisma.documentSignatureCode.findFirstOrThrow({
      where: { documentGenereId: e.pieceId },
    });
    expect(ligne.essais).toBeLessThanOrEqual(5);
    expect(ligne.bloqueJusquA).not.toBeNull();
  }, 120_000);

  it("plafond Redis : treizième envoi du même lien en une minute refusé", async () => {
    const c = await envoyerConvention();
    const raisons: string[] = [];
    for (let i = 0; i < 13; i++) {
      const r = await signerClientConvention(c.token);
      raisons.push(r.ok ? "ok" : r.raison);
    }
    expect(raisons[0]).toBe("ok");
    expect(raisons[12]).toBe("trop_de_tentatives");
  }, 120_000);
});

// ── Document modifié, refus ──────────────────────────────────────────────────

describe("document modifié après l'envoi, refus, pièce annulée", () => {
  it("offre du devis altérée après l'envoi : la signature est refusée", async () => {
    const e = await envoyerDevis(true);
    const code = await demanderCode(e.token);
    const offre = structuredClone(e.devis.offre) as {
      achat: { lignes: Array<{ prixHtCents: number }> };
    };
    offre.achat.lignes[0]!.prixHtCents += 100;
    await prisma.devis.update({ where: { id: e.devis.id }, data: { offre: offre as never } });
    const r = await signerClientDevis(e.token, {
      choix: CHOIX,
      declaration: DECLARATION,
      code,
    });
    expect(r).toMatchObject({ ok: false, raison: "offre_alteree" });
    expect(await signaturesDe(e.pieceId)).toHaveLength(0);
  }, 120_000);

  it("empreinte de la pièce changée après la signature du client : anomalie au registre", async () => {
    const c = await envoyerConvention();
    expect((await signerClientConvention(c.token)).ok).toBe(true);
    await prisma.documentGenere.update({
      where: { id: c.pieceId },
      data: { hashSha256: "a".repeat(64) },
    });
    const rapport = await registre.rapportSignatureDocument(c.pieceId);
    expect(rapport!.preuveIntacte).toBe(false);
    expect(rapport!.anomaliesPiece.map((a) => a.type)).toContain("pdf_regenere_apres_signature");
  }, 120_000);

  it("pièce annulée après l'envoi : refus (devis et convention)", async () => {
    const d = await envoyerDevis(false);
    const c = await envoyerConvention();
    await prisma.documentGenere.updateMany({
      where: { id: { in: [d.pieceId, c.pieceId] } },
      data: { annuleeAt: new Date(), annuleeMotif: "essai de recette", annuleePar: "essai" },
    });
    expect(await signerClientDevis(d.token)).toMatchObject({ ok: false, raison: "piece_annulee" });
    expect(await signerClientConvention(c.token)).toMatchObject({ raison: "piece_annulee" });
  }, 120_000);

  it("devis refusé : lien révoqué, aucune signature ; reprise impossible sur l'ancien lien", async () => {
    const e = await envoyerDevis(false);
    expect(await declineDevisAction(e.devis.id)).toHaveProperty("data");
    expect(await signerClientDevis(e.token)).toMatchObject({ ok: false, raison: "lien_revoque" });
    expect(await jetons.statutDevisDuLien(e.token)).toBe("refuse");
    expect(await signaturesDe(e.pieceId)).toHaveLength(0);
  }, 120_000);

  it("devis signé par le client : le refus n'est plus possible", async () => {
    const e = await envoyerDevis(false);
    expect((await signerClientDevis(e.token)).ok).toBe(true);
    expect(await declineDevisAction(e.devis.id)).toHaveProperty("error");
    expect((await prisma.devis.findUniqueOrThrow({ where: { id: e.devis.id } })).statut).toBe(
      "envoye",
    );
  }, 120_000);
});

// ── Concurrence ──────────────────────────────────────────────────────────────

describe("double clic et deux signataires à la fois (Postgres réel)", () => {
  it("double clic du client : une seule ligne (devis classique et convention)", async () => {
    const d = await envoyerDevis(false);
    const c = await envoyerConvention();
    for (const [pieceId, geste] of [
      [d.pieceId, () => signerClientDevis(d.token)],
      [c.pieceId, () => signerClientConvention(c.token)],
    ] as const) {
      const r = await Promise.all([geste(), geste(), geste()]);
      expect(r.filter((x) => x.ok)).toHaveLength(1);
      expect(r.filter((x) => !x.ok).map((x) => (x.ok ? "" : x.raison))).toEqual([
        "deja_signe",
        "deja_signe",
      ]);
      expect(await signaturesDe(pieceId)).toHaveLength(1);
    }
  }, 120_000);

  it("double clic avec code (formules) : une seule signature", async () => {
    const e = await envoyerDevis(true);
    const code = await demanderCode(e.token);
    const geste = () =>
      signerClientDevis(e.token, { choix: CHOIX, declaration: DECLARATION, code });
    const r = await Promise.all([geste(), geste()]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(await signaturesDe(e.pieceId)).toHaveLength(1);
  }, 120_000);

  it("double clic sur la contresignature : une seule ligne axionia, un seul exemplaire", async () => {
    const c = await envoyerConvention();
    expect((await signerClientConvention(c.token)).ok).toBe(true);
    const r = await Promise.all([contresigner(c.pieceId), contresigner(c.pieceId)]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(await signaturesDe(c.pieceId)).toHaveLength(2);
    expect(
      h.courriels.filter(
        (m) => m.a === c.client.contactEmail && m.gabarit === "piece-exemplaire-signe",
      ),
    ).toHaveLength(1);
  }, 120_000);

  it("deux parties à la fois (service) : chaîne sans fourche et statut « signee »", async () => {
    for (let i = 0; i < 5; i++) {
      const c = await envoyerConvention();
      const jeton = await prisma.documentSignatureToken.findFirstOrThrow({
        where: { documentGenereId: c.pieceId, revokedAt: null },
      });
      const commun = {
        documentGenereId: c.pieceId,
        methode: "confirmation_accessible" as const,
        partiesRequises: ["client", "axionia"] as const,
      };
      const r = await Promise.all([
        service.signerDocument({
          ...commun,
          porteur: { type: "signataire_jeton", tokenId: jeton.id, partie: "client" },
        }),
        service.signerDocument({
          ...commun,
          porteur: { type: "organisme_authentifie", adminId: h.adminId, partie: "axionia" },
        }),
      ]);
      expect(r.map((x) => x.ok)).toEqual([true, true]);
      const rapport = await registre.rapportSignatureDocument(c.pieceId);
      expect(rapport!.chaine.valide).toBe(true);
      const piece = await prisma.documentGenere.findUniqueOrThrow({ where: { id: c.pieceId } });
      expect(piece.statutSignature, `essai ${i}`).toBe("signee");
    }
  }, 180_000);
});
