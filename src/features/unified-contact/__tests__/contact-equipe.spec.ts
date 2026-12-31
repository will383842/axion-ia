// @vitest-environment node

/**
 * [E1a] Le formulaire de la sous-page : rattachement décidé par le serveur, `source` écrasé,
 * SIRET invalide ignoré, interrupteur lu.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { luhnValid } from "@/lib/siret";

const h = vi.hoisted(() => ({
  submissionCreate: vi.fn(),
  attachmentCreateMany: vi.fn(),
  signerEnvoiDirectR2: vi.fn(),
  isR2Configured: vi.fn(() => true),
  notify: vi.fn(),
  enqueueEmail: vi.fn(),
  checkRateLimit: vi.fn(),
  verifyTurnstile: vi.fn(),
  syncCrm: vi.fn(),
  interrupteur: vi.fn(),
  resoudre: vi.fn(),
  membreFind: vi.fn(),
  fichePublique: vi.fn(),
  sollicitable: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": "vitest" }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { create: h.submissionCreate },
    teamMember: { findFirst: h.membreFind },
    submissionAttachment: {
      createMany: h.attachmentCreateMany,
      aggregate: async () => ({ _sum: { tailleOctets: 0 } }),
    },
  },
}));
vi.mock("@/lib/redis", () => ({ redis: { set: async () => "OK" } }));
vi.mock("@/lib/r2-storage", () => ({
  signerEnvoiDirectR2: h.signerEnvoiDirectR2,
  isR2Configured: h.isR2Configured,
}));
vi.mock("@/server/careers/clamav", () => ({ analyserFlux: vi.fn() }));
vi.mock("@/server/notifications", () => ({ notify: h.notify }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: h.enqueueEmail }));
vi.mock("@/server/crm-sync", () => ({ syncFormSubmissionToCrm: h.syncCrm }));
vi.mock("@/lib/consents", () => ({
  CONSENT_FORM_REFS: { unifiedContact: "unified-contact" },
  recordConsentEvent: vi.fn(),
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: h.checkRateLimit }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: h.verifyTurnstile }));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string) => `enc:${v}`,
  decryptPii: (v: string) => v,
  PII_DECRYPT_PLACEHOLDER: "[encrypted — key missing]",
  isDecryptedEmailUsable: () => true,
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "iphash" }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "emailhash" }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.7" }));
vi.mock("@/lib/security/honeypot-observable", () => ({ signalerHoneypot: vi.fn() }));

vi.mock("@/server/equipe/interrupteurs", () => ({ interrupteurEquipeActif: h.interrupteur }));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: h.resoudre }));
vi.mock("@/lib/equipe/depuis-membre", () => ({
  ficheDepuisMembre: () => ({ fiche: { slug: "marie-lyon" } }),
}));
vi.mock("@/lib/equipe/regles", () => ({ fichePublique: h.fichePublique }));
vi.mock("@/server/reviews/collaborateur-actif", () => ({
  collaborateurSollicitable: h.sollicitable,
}));

import { submitContactEquipeAction } from "../actions-equipe";
import { submitUnifiedContactAction } from "../actions";

vi.mock("@/server/securite/envois-pieges", () => ({
  MESSAGE_NON_GARDE: "non gardé",
  retenirEnvoiPiege: vi.fn(async () => true),
}));

function siretDeTest(): string {
  for (let i = 0; i < 10; i++) {
    const c = `1234567890123${i}`;
    if (luhnValid(c)) return c;
  }
  throw new Error("aucun SIRET de test");
}

function formulaire(extra: Record<string, string> = {}): FormData {
  const fd = new FormData();
  fd.set("type", "audit");
  fd.set("prenom", "Camille");
  fd.set("nomFamille", "Exemple");
  fd.set("email", "camille@example.invalid");
  fd.set("telephone", "+33 6 39 98 12 34");
  fd.set("ville", "Lyon");
  fd.set("companyName", "Société Exemple");
  fd.set("message", "Bonjour, une question.");
  fd.set("locale", "fr");
  fd.set("consent", "true");
  for (const [k, v] of Object.entries(extra)) fd.set(k, v);
  return fd;
}

const ETAT = { ok: false as const, error: "" };

beforeEach(() => {
  vi.clearAllMocks();
  h.isR2Configured.mockReturnValue(true);
  h.checkRateLimit.mockResolvedValue({ allowed: true });
  h.verifyTurnstile.mockResolvedValue(true);
  h.submissionCreate.mockResolvedValue({ id: "sub-1", submittedAt: new Date() });
  h.notify.mockResolvedValue({ ok: true });
  h.enqueueEmail.mockResolvedValue({ enqueued: true });
  h.syncCrm.mockResolvedValue(undefined);
  h.interrupteur.mockResolvedValue(true);
  h.fichePublique.mockReturnValue({ slug: "marie-lyon" });
  h.sollicitable.mockResolvedValue(true);
  h.resoudre.mockResolvedValue({ type: "membre", membre: { slug: "marie-lyon" } });
  h.membreFind.mockResolvedValue({
    id: "m-1",
    apporteurReseauId: "a-1",
    firstName: "Marie",
    publicationConsentVersion: "team-publication-apporteur-v2",
  });
});

/** Construit le FormData EXACTEMENT comme FormulaireEcrireA : mêmes clés, aucune autre (ni ville, ni civilite). */
function formulaireEcrireA(telephone: string): FormData {
  const fd = new FormData();
  fd.set("type", "autre");
  fd.set("prenom", "Camille");
  fd.set("nomFamille", "Exemple");
  fd.set("companyName", "Société Exemple");
  fd.set("siret", "");
  fd.set("email", "camille@example.invalid");
  fd.set("telephone", telephone);
  fd.set("message", "Bonjour, une question.");
  fd.set("rappelSouhaite", "false");
  fd.set("locale", "fr");
  fd.set("consent", "true");
  return fd;
}

describe("formulaire « Écrire à » : FormData sans ville ni civilité", () => {
  it.each([
    ["avec téléphone", "+33 6 39 98 12 34"],
    ["sans téléphone", ""],
  ])("%s : demande acceptée par le chemin équipe", async (_n, tel) => {
    const r = await submitContactEquipeAction("marie-lyon", ETAT, formulaireEcrireA(tel));
    expect(r.ok).toBe(true);
    expect(h.submissionCreate).toHaveBeenCalledTimes(1);
  });

  it("téléphone absent du FormData (null) : acceptée aussi", async () => {
    const fd = formulaireEcrireA("");
    fd.delete("telephone");
    expect((await submitContactEquipeAction("marie-lyon", ETAT, fd)).ok).toBe(true);
  });

  it("le formulaire du site (hors équipe) reste strict : sans ville, refusé", async () => {
    const r = await submitUnifiedContactAction(ETAT, formulaireEcrireA("+33 6 39 98 12 34"));
    expect(r.ok).toBe(false);
    expect(h.submissionCreate).not.toHaveBeenCalled();
  });
});

describe("contact depuis la page d'un collaborateur", () => {
  /** Le repli : la demande arrive à Axion-IA.com seule, sans rattachement à une personne. */
  function verifierRepli(r: Awaited<ReturnType<typeof submitContactEquipeAction>>) {
    expect(r).toEqual({ ok: true, submissionId: "sub-1" });
    expect(h.submissionCreate).toHaveBeenCalledTimes(1);
    const d = h.submissionCreate.mock.calls[0]![0].data.details;
    expect(d.source).toBe("relais-equipe");
    expect(d).not.toHaveProperty("equipe");
    expect(JSON.stringify(d)).not.toMatch(/marie-lyon|a-1|m-1/);
    // Accusé neutre : le gabarit du type, jamais « contact-confirmed » de la page, aucune charge « equipe ».
    const charge = h.enqueueEmail.mock.calls[0]?.[3] as Record<string, unknown> | undefined;
    expect(h.enqueueEmail.mock.calls[0]?.[0]).not.toBe("contact-confirmed");
    expect(charge).not.toHaveProperty("equipe");
  }

  it("(1) slug inconnu : repli Axion-IA.com, demande enregistrée", async () => {
    h.resoudre.mockResolvedValue(null);
    verifierRepli(await submitContactEquipeAction("inconnu", ETAT, formulaire()));
  });

  it("(2) page retirée après ouverture (aucune ligne publiée) : repli, jamais attribuée", async () => {
    h.membreFind.mockResolvedValue(null);
    const r = await submitContactEquipeAction("marie-lyon", ETAT, formulaire());
    verifierRepli(r);
    expect(h.membreFind.mock.calls[0]![0].where).toMatchObject({
      slug: "marie-lyon",
      status: "publie",
      erasureRequestedAt: null,
    });
  });

  it("(2 retirée) la résolution rend « retire » ou « déplacé » : repli", async () => {
    h.resoudre.mockResolvedValue({ type: "retire" });
    verifierRepli(await submitContactEquipeAction("marie-lyon", ETAT, formulaire()));
    h.submissionCreate.mockClear();
    h.enqueueEmail.mockClear();
    h.resoudre.mockResolvedValue({ type: "deplace", slug: "marie-paris" });
    verifierRepli(await submitContactEquipeAction("marie-lyon", ETAT, formulaire()));
  });

  it("(2 bis) fiche que la page publique refuse (fichePublique null ou slug réécrit) : repli", async () => {
    h.fichePublique.mockReturnValue(null);
    verifierRepli(await submitContactEquipeAction("marie-lyon", ETAT, formulaire()));
    h.submissionCreate.mockClear();
    h.enqueueEmail.mockClear();
    h.fichePublique.mockReturnValue({ slug: "autre" });
    verifierRepli(await submitContactEquipeAction("marie-lyon", ETAT, formulaire()));
  });

  it("(2 ter) contrat résilié (préavis), retrait du réseau, compte bloqué ou lecture en échec : repli", async () => {
    h.sollicitable.mockResolvedValue(false);
    verifierRepli(await submitContactEquipeAction("marie-lyon", ETAT, formulaire()));
    h.submissionCreate.mockClear();
    h.enqueueEmail.mockClear();
    h.sollicitable.mockRejectedValue(new Error("lecture"));
    verifierRepli(await submitContactEquipeAction("marie-lyon", ETAT, formulaire()));
  });

  it("(2 quater) repli : mêmes champs que la page, SIRET et rappel ignorés, entreprise toujours obligatoire", async () => {
    h.resoudre.mockResolvedValue(null);
    const r = await submitContactEquipeAction(
      "inconnu",
      ETAT,
      formulaire({ siret: siretDeTest(), rappelSouhaite: "on" }),
    );
    verifierRepli(r);
    const fd = formulaire();
    fd.set("companyName", "");
    h.submissionCreate.mockClear();
    expect((await submitContactEquipeAction("inconnu", ETAT, fd)).ok).toBe(false);
    expect(h.submissionCreate).not.toHaveBeenCalled();
  });

  it("(3) `source=equipe:autre` sur /contact : la chaîne reste une chaîne, rien n'est rattaché", async () => {
    const r = await submitUnifiedContactAction(ETAT, formulaire({ source: "equipe:autre" }));
    expect(r).toEqual({ ok: true, submissionId: "sub-1" });
    const d = h.submissionCreate.mock.calls[0]![0].data.details;
    expect(d.source).toBe("equipe:autre");
    expect(d).not.toHaveProperty("equipe");
    expect(h.membreFind).not.toHaveBeenCalled();
  });

  it("(4) slug valide : source forcée, SIRET valide rangé, invalide absent", async () => {
    const siret = siretDeTest();
    const r = await submitContactEquipeAction(
      "marie-lyon",
      ETAT,
      formulaire({
        source: "equipe:pirate",
        siret: siret.replace(/(\d{3})(\d{3})(\d{3})(\d{5})/, "$1 $2 $3 $4"),
        rappelSouhaite: "on",
      }),
    );
    expect(r).toMatchObject({
      ok: true,
      equipe: { prenom: "Marie", informe: false, avecCoordonnees: false, rappelSouhaite: false },
    });
    const d = h.submissionCreate.mock.calls[0]![0].data.details;
    expect(d.source).toBe("equipe:marie-lyon");
    expect(d.equipe).toEqual({ slug: "marie-lyon", siret, rappelSouhaite: true });

    h.submissionCreate.mockClear();
    await submitContactEquipeAction("marie-lyon", ETAT, formulaire({ siret: "123" }));
    const d2 = h.submissionCreate.mock.calls[0]![0].data.details;
    expect(d2.equipe).toEqual({ slug: "marie-lyon", rappelSouhaite: false });
    expect(d2.equipe).not.toHaveProperty("siret");
  });

  it("(5) interrupteur éteint : repli vers Axion-IA.com, la demande n'est pas perdue", async () => {
    h.interrupteur.mockResolvedValue(false);
    verifierRepli(await submitContactEquipeAction("marie-lyon", ETAT, formulaire()));
    expect(h.interrupteur).toHaveBeenCalledWith("equipe.contact_page");
  });

  it("(5 bis) slug mal formé : échec sobre, aucune demande enregistrée", async () => {
    const r = await submitContactEquipeAction("Pas Un Slug", ETAT, formulaire());
    expect(r).toEqual({ ok: false, error: "L'envoi a échoué. Réessayez dans un instant." });
    expect(h.submissionCreate).not.toHaveBeenCalled();
  });

  it("(6) leurre rempli : succès muet, aucune écriture", async () => {
    const r = await submitContactEquipeAction("marie-lyon", ETAT, formulaire({ website: "x" }));
    expect(r).toEqual({ ok: true, submissionId: "" });
    expect(h.submissionCreate).not.toHaveBeenCalled();
  });

  it("le formulaire reçu n'est pas modifié et aucune coordonnée du collaborateur n'est rendue", async () => {
    const fd = formulaire({ source: "equipe:pirate" });
    const r = await submitContactEquipeAction("marie-lyon", ETAT, fd);
    expect(fd.get("source")).toBe("equipe:pirate");
    expect(JSON.stringify(r)).not.toMatch(/a-1|m-1|apporteur/);
  });
});
