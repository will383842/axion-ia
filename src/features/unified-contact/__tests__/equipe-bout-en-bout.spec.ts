// @vitest-environment node

/**
 * Bout en bout de l'action de la sous-page d'un collaborateur : la Submission est rattachée
 * (`equipe:<slug>`), la ligne `team_member_demandes` porte le collaborateur ET l'apporteur, et
 * Axion-IA.com reçoit TOUJOURS une copie interne complète, quel que soit le motif « informé ».
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  submissionCreate: vi.fn(),
  demandeCreate: vi.fn(),
  eventCreate: vi.fn(),
  apporteurFind: vi.fn(),
  membreFind: vi.fn(),
  enqueueEmail: vi.fn(),
  telegramRaw: vi.fn(),
  interrupteur: vi.fn(),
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
    teamMemberDemande: { create: h.demandeCreate },
    teamMemberEvent: { create: h.eventCreate },
    teamPageAvenant: { findFirst: async () => null },
    apporteurReseau: { findUnique: h.apporteurFind },
    submissionAttachment: {
      createMany: vi.fn(),
      aggregate: async () => ({ _sum: { tailleOctets: 0 } }),
    },
  },
}));
vi.mock("@/lib/redis", () => ({ redis: { set: async () => "OK" } }));
vi.mock("@/lib/r2-storage", () => ({ signerEnvoiDirectR2: vi.fn(), isR2Configured: () => false }));
vi.mock("@/server/careers/clamav", () => ({ analyserFlux: vi.fn() }));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));
vi.mock("@/server/notifications/apres-reponse", () => ({ notifyApresReponse: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: h.enqueueEmail }));
vi.mock("@/server/crm-sync", () => ({ syncFormSubmissionToCrm: vi.fn() }));
vi.mock("@/lib/consents", () => ({
  CONSENT_FORM_REFS: { unifiedContact: "unified-contact" },
  recordConsentEvent: vi.fn(),
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: async () => true }));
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
vi.mock("@/server/notifications/channels/telegram", () => ({ sendTelegramRaw: h.telegramRaw }));
vi.mock("@/server/notifications/dedup", () => ({
  isDuplicate: async () => false,
  libererDedup: vi.fn(),
}));
vi.mock("@/server/notifications/routing", () => ({
  resolveTelegramTarget: () => ({ chatId: "c", botToken: "t" }),
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { informerCollaborateur: "equipe.informer_collaborateur" },
  interrupteurEquipeActif: h.interrupteur,
}));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  resoudreFicheEquipe: async () => ({ type: "membre", membre: { slug: "gaelle-nantes" } }),
}));
vi.mock("@/lib/equipe/depuis-membre", () => ({
  ficheDepuisMembre: () => ({ fiche: { slug: "gaelle-nantes" } }),
}));
vi.mock("@/lib/equipe/regles", () => ({ fichePublique: () => ({ slug: "gaelle-nantes" }) }));
vi.mock("@/server/equipe/demandes/reglages", () => ({
  lireInformation: async () => ({ etat: "defaut" }),
}));
vi.mock("@/server/email/opposition", () => ({ estOpposee: async () => false }));
vi.mock("@/server/equipe/demandes/entreprise-libre", () => ({ entrepriseLibre: async () => null }));
vi.mock("@/server/equipe/demandes/informer", () => ({
  informerCollaborateur: async () => ({ informe: false }),
}));
vi.mock("@/server/equipe/demandes/fenetre", () => ({ reprendreSansFenetre: vi.fn() }));
vi.mock("@/server/contact/accuse-contact", async (orig) => ({
  ...(await orig<typeof import("@/server/contact/accuse-contact")>()),
  accordDuMembre: async () => null,
  fenetreRappelAllumee: async () => false,
}));

import { destinataireAlertesInternes } from "@/lib/destinataires-internes";
import { submitContactEquipeAction } from "../actions-equipe";

const ETAT = { ok: false as const, error: "" };

function formulaire(): FormData {
  const fd = new FormData();
  fd.set("type", "audit");
  fd.set("prenom", "Camille");
  fd.set("nomFamille", "Exemple");
  fd.set("email", "camille@example.invalid");
  fd.set("telephone", "+33 6 39 98 12 34");
  fd.set("ville", "Lyon");
  fd.set("message", "Bonjour, une question complète.");
  fd.set("locale", "fr");
  fd.set("consent", "true");
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.interrupteur.mockResolvedValue(true);
  h.submissionCreate.mockResolvedValue({ id: "sub-1", submittedAt: new Date() });
  h.demandeCreate.mockResolvedValue({ id: "dem-1" });
  h.eventCreate.mockResolvedValue({});
  h.enqueueEmail.mockResolvedValue({ enqueued: true });
  h.telegramRaw.mockResolvedValue(true);
  h.apporteurFind.mockResolvedValue({
    prenom: "Gaëlle",
    nom: "Martin",
    email: "g@example.invalid",
  });
  h.membreFind.mockResolvedValue({
    id: "m-1",
    apporteurReseauId: "app-1",
    firstName: "Gaëlle",
    publicationConsentVersion: null,
  });
});

describe("message écrit depuis la page d'un collaborateur : de bout en bout", () => {
  it("rattache la Submission, écrit la ligne avec memberId ET apporteurId, met la copie interne en file", async () => {
    const r = await submitContactEquipeAction("gaelle-nantes", ETAT, formulaire());
    expect(r.ok).toBe(true);

    expect(h.submissionCreate.mock.calls[0]![0].data.details.source).toBe("equipe:gaelle-nantes");
    expect(h.demandeCreate.mock.calls[0]![0].data).toMatchObject({
      submissionId: "sub-1",
      memberId: "m-1",
      apporteurId: "app-1",
    });

    const interne = h.enqueueEmail.mock.calls.find((c) => c[0] === "qualiopi-alerte-interne");
    expect(interne).toBeDefined();
    const [, destinataire, , payload, options] = interne!;
    expect(destinataire).toBe(destinataireAlertesInternes());
    expect(options.jobId).toBe("equipe-copie-interne-sub-1");
    expect(payload.cibleId).toBe("app-1");
    expect(payload.message).toContain("Bonjour, une question complète.");
    expect(payload.message).toContain("Gaëlle Martin");
    expect(payload.message).toContain("gaelle-nantes");
    expect(payload.message).toContain("app-1");
    expect(payload.message).toContain("collaborateurs/demandes");
  });

  it("échec de l'écriture de la ligne : réponse ok, alerte Telegram sans donnée personnelle, copie interne partie", async () => {
    h.demandeCreate.mockRejectedValue(new Error("base indisponible"));
    const r = await submitContactEquipeAction("gaelle-nantes", ETAT, formulaire());
    expect(r.ok).toBe(true);
    const texte = String(h.telegramRaw.mock.calls[0]![0].text);
    expect(texte).toContain("sub-1");
    expect(texte).not.toContain("Camille");
    expect(texte).not.toContain("example.invalid");
    expect(h.enqueueEmail.mock.calls.some((c) => c[0] === "qualiopi-alerte-interne")).toBe(true);
  });

  it("l'échec de la mise en file interne ne casse ni la réponse ni l'accusé", async () => {
    h.enqueueEmail.mockImplementation(async (tpl: string) => {
      if (tpl === "qualiopi-alerte-interne") throw new Error("redis");
      return { enqueued: true };
    });
    const r = await submitContactEquipeAction("gaelle-nantes", ETAT, formulaire());
    expect(r.ok).toBe(true);
    expect(h.enqueueEmail.mock.calls.some((c) => c[0] === "contact-confirmed")).toBe(true);
  });
});
