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
  crm: vi.fn(),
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
vi.mock("@/server/crm-sync", () => ({ syncFormSubmissionToCrm: h.crm }));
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

import * as Sentry from "@sentry/nextjs";
import { notifyApresReponse } from "@/server/notifications/apres-reponse";
import { destinataireAlertesClients } from "@/lib/destinataires-internes";
import { alerteDemandeClientSubject } from "@/lib/email/templates/alerte-demande-client";
import { sanitizeJobData } from "@/server/queue/lib/sanitize-job-data";
// Apporteur actif : la page rattache la demande (le repli Axion-IA.com est testé dans contact-equipe.spec.ts).
vi.mock("@/server/reviews/collaborateur-actif", () => ({
  collaborateurSollicitable: async () => true,
}));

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
  fd.set("companyName", "Société Exemple");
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
    locationLabel: "Nantes",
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

    const interne = h.enqueueEmail.mock.calls.find((c) => c[0] === "alerte-demande-client");
    expect(interne).toBeDefined();
    expect(h.enqueueEmail.mock.calls.some((c) => c[0] === "qualiopi-alerte-interne")).toBe(false);
    const [, destinataire, , payload, options] = interne!;
    expect(destinataire).toBe(destinataireAlertesClients());
    expect(options.jobId).toBe("equipe-copie-interne-sub-1");
    expect(payload.canal).toBe("message");
    expect(payload.collaborateur).toBe("Gaëlle Martin");
    const lignes = (payload.lignes as string[]).join("\n");
    expect(lignes).toContain("Nom : Camille Exemple");
    expect(lignes).toContain("Entreprise : Société Exemple");
    expect(lignes).toContain("Ville du collaborateur : Nantes");
    expect(lignes).toContain("E-mail : camille@example.invalid");
    expect(lignes).toContain("Téléphone : +33639981234");
    expect(lignes).toContain("Ville du client : Lyon");
    expect(lignes).toContain("Collaborateur : Gaëlle Martin (gaelle-nantes)");
    expect(lignes).toContain("Identifiant de l'apporteur : app-1");
    expect(lignes).toContain("Message :\nBonjour, une question complète.");
    expect(String(payload.consoleUrl)).toContain("apporteurs/app-1");
    expect(vi.mocked(notifyApresReponse).mock.calls[0]![0].payload).toMatchObject({
      pageDe: "Gaëlle Martin · apporteur app-1",
      copieInterneMise: true,
    });
    // Objet : le collaborateur en tête, 45 caractères au plus.
    const objet = alerteDemandeClientSubject("fr", payload);
    expect(objet).toBe("Gaëlle Martin : message client");
    expect(objet.length).toBeLessThanOrEqual(45);
  });

  it("le nom tiré de la base est nettoyé et l'objet reste borné", () => {
    const objet = alerteDemandeClientSubject("fr", {
      canal: "message",
      collaborateur: "Gaëlle\r\nBcc: x Très-Long-Nom-De-Famille-Composé",
    });
    expect(objet).not.toMatch(/[\r\n]/);
    expect(objet.startsWith("Gaëlle")).toBe(true);
    expect(objet.length).toBeLessThanOrEqual(45);
  });

  it("copie non partie => le doublon générique part ; copie partie => un seul e-mail", async () => {
    const { doublerAlerteClient } = await import("@/server/notifications/doublon-client");
    const evenement = (extra: object) =>
      ({
        category: "CONTACT_FORM_SUBMITTED",
        payload: {
          pageDe: "Gaëlle Martin · apporteur app-1",
          contactName: "X",
          contactEmail: "x@example.invalid",
          message: "m",
          ...extra,
        },
      }) as never;
    h.enqueueEmail.mockClear();
    const parti = await doublerAlerteClient(evenement({ copieInterneMise: true }), "sub-2");
    expect(parti.email).toBe("skipped");
    expect(h.enqueueEmail).not.toHaveBeenCalled();
    const secours = await doublerAlerteClient(evenement({}), "sub-3");
    expect(secours.email).not.toBe("skipped");
  });

  it("copie non mise en file (Redis passager) : pageDe posé, copieInterneMise absent", async () => {
    h.enqueueEmail.mockImplementation(async (tpl: string) =>
      tpl === "alerte-demande-client" ? { enqueued: false } : { enqueued: true },
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await submitContactEquipeAction("gaelle-nantes", ETAT, formulaire());
    warn.mockRestore();
    const payload = vi.mocked(notifyApresReponse).mock.calls[0]![0].payload as Record<
      string,
      unknown
    >;
    expect(payload["pageDe"]).toContain("apporteur app-1");
    expect(payload["copieInterneMise"]).toBeUndefined();
  });

  it("repli /contact?depuis=equipe-<slug> : même copie interne, sans plantage si le membre est introuvable", async () => {
    const { traiterContactUnifie } = await import("../traiter");
    const fd = formulaire();
    fd.set("source", "equipe-page:gaelle-nantes");
    h.membreFind.mockResolvedValue({ apporteurReseauId: "app-1" });
    const r = await traiterContactUnifie(fd);
    expect(r.ok).toBe(true);
    const copie = h.enqueueEmail.mock.calls.find((c) => c[0] === "alerte-demande-client");
    expect(copie).toBeDefined();
    expect(copie![4].jobId).toBe("equipe-copie-interne-sub-1");
    expect((copie![3].lignes as string[]).join("\n")).toContain(
      "Identifiant de l'apporteur : app-1",
    );
    expect(vi.mocked(notifyApresReponse).mock.calls[0]![0].payload).toMatchObject({
      pageDe: "Gaëlle Martin · apporteur app-1",
      copieInterneMise: true,
    });
    // CRM : jamais la source (le slug contient le prénom), une origine.
    const crm = h.crm.mock.calls[0]![0];
    expect(crm.payload.origine).toBe("page-collaborateur");
    expect(crm.payload.source).toBeUndefined();

    h.enqueueEmail.mockClear();
    h.membreFind.mockResolvedValue(null);
    const fd2 = formulaire();
    fd2.set("source", "equipe-page:inconnu");
    const r2 = await traiterContactUnifie(fd2);
    expect(r2.ok).toBe(true);
    expect(h.enqueueEmail.mock.calls.some((c) => c[0] === "alerte-demande-client")).toBe(false);
  });

  it("une copie non partie est signalée par son motif seul, sans donnée personnelle", async () => {
    h.enqueueEmail.mockImplementation(async (tpl: string) =>
      tpl === "alerte-demande-client"
        ? { enqueued: false, garePourValidation: true }
        : { enqueued: true },
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const r = await submitContactEquipeAction("gaelle-nantes", ETAT, formulaire());
    expect(r.ok).toBe(true);
    expect(warn).toHaveBeenCalledWith(
      "[equipe-copie-interne] non partie :",
      "garé au lieu de partir",
    );
    const msg = String(vi.mocked(Sentry.captureMessage).mock.calls[0]![0]);
    expect(msg).toContain("garé au lieu de partir");
    expect(msg).not.toContain("Camille");
    warn.mockRestore();
  });

  it("la charge de la copie ne part pas en clair vers Sentry", async () => {
    await submitContactEquipeAction("gaelle-nantes", ETAT, formulaire());
    const c = h.enqueueEmail.mock.calls.find((x) => x[0] === "alerte-demande-client")!;
    const masque = sanitizeJobData({ template: c[0], to: c[1], locale: c[2], payload: c[3] });
    const texte = JSON.stringify(masque);
    expect(masque?.["payload"]).toBe("[REDACTED]");
    for (const interdit of ["Camille", "camille@example", "39 98 12 34", "une question complète"]) {
      expect(texte).not.toContain(interdit);
    }
  });

  it("échec de l'écriture de la ligne : réponse ok, alerte Telegram sans donnée personnelle, copie interne partie", async () => {
    h.demandeCreate.mockRejectedValue(new Error("base indisponible"));
    const r = await submitContactEquipeAction("gaelle-nantes", ETAT, formulaire());
    expect(r.ok).toBe(true);
    const texte = String(h.telegramRaw.mock.calls[0]![0].text);
    expect(texte).toContain("sub-1");
    expect(texte).not.toContain("Camille");
    expect(texte).not.toContain("example.invalid");
    expect(h.enqueueEmail.mock.calls.some((c) => c[0] === "alerte-demande-client")).toBe(true);
  });

  it("l'échec de la mise en file interne ne casse ni la réponse ni l'accusé", async () => {
    h.enqueueEmail.mockImplementation(async (tpl: string) => {
      if (tpl === "alerte-demande-client") throw new Error("redis");
      return { enqueued: true };
    });
    const r = await submitContactEquipeAction("gaelle-nantes", ETAT, formulaire());
    expect(r.ok).toBe(true);
    expect(h.enqueueEmail.mock.calls.some((c) => c[0] === "contact-confirmed")).toBe(true);
  });
});
