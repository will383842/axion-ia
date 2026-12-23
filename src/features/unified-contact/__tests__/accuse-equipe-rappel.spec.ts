// @vitest-environment node

/**
 * [DEM-1h] Interrupteur `equipe.fenetre_rappel` allumé : l'écran de réussite et l'accusé disent le
 * JOUR où Axion-IA.com rappelle (jamais l'appel d'une personne précise). Éteint : rien ne change.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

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
  membreUnique: vi.fn(),
  enregistrer: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": "vitest" }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { create: h.submissionCreate },
    teamMember: { findFirst: h.membreFind, findUnique: h.membreUnique },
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

vi.mock("@/server/equipe/interrupteurs", () => ({
  interrupteurEquipeActif: h.interrupteur,
  CLES_EQUIPE: { gardeDemandes: "equipe.garde_demandes", appelReception: "equipe.appel_reception" },
}));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: h.resoudre }));
vi.mock("@/lib/equipe/depuis-membre", () => ({
  ficheDepuisMembre: () => ({ fiche: { slug: "marie-lyon" } }),
  accordDe: (m: { categoryAnswers: unknown }) => {
    const p = (m.categoryAnswers as { commun?: { presenteeComme?: string } } | null)?.commun
      ?.presenteeComme;
    return p === "collaboratrice" ? "f" : p === "collaborateur" ? "m" : "n";
  },
}));
vi.mock("@/lib/equipe/regles", () => ({ fichePublique: h.fichePublique }));

vi.mock("@/server/equipe/demandes/enregistrer", () => ({ enregistrerDemandePage: h.enregistrer }));
vi.mock("@/server/equipe/demandes/copie-interne", () => ({
  envoyerCopieInterne: async () => ({ mis: true, nom: "" }),
}));

// Apporteur actif : la page rattache la demande (le repli Axion-IA.com est testé dans contact-equipe.spec.ts).
vi.mock("@/server/reviews/collaborateur-actif", () => ({
  collaborateurSollicitable: async () => true,
}));

import { submitContactEquipeAction } from "../actions-equipe";

// Lundi 7 décembre 2026, 10 h 05 à Paris.
const LUNDI_10H05 = new Date(Date.UTC(2026, 11, 7, 9, 5));
const LUNDI_17H30 = new Date(Date.UTC(2026, 11, 7, 16, 30));
const LUNDI_14H = new Date(Date.UTC(2026, 11, 7, 13, 0));
const ETAT = { ok: false as const, error: "" };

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

beforeEach(() => {
  vi.clearAllMocks();
  h.isR2Configured.mockReturnValue(true);
  h.checkRateLimit.mockResolvedValue({ allowed: true });
  h.verifyTurnstile.mockResolvedValue(true);
  h.submissionCreate.mockResolvedValue({ id: "sub-1", submittedAt: LUNDI_10H05 });
  h.notify.mockResolvedValue({ ok: true });
  h.enqueueEmail.mockResolvedValue({ enqueued: true });
  h.syncCrm.mockResolvedValue(undefined);
  h.interrupteur.mockResolvedValue(true);
  h.fichePublique.mockReturnValue({ slug: "marie-lyon" });
  h.resoudre.mockResolvedValue({ type: "membre", membre: { slug: "marie-lyon" } });
  h.membreFind.mockResolvedValue({
    id: "m-1",
    apporteurReseauId: "a-1",
    firstName: "Marie",
    publicationConsentVersion: "team-publication-apporteur-v2",
  });
  h.membreUnique.mockResolvedValue({
    categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
  });
  h.enregistrer.mockResolvedValue({ informe: false, avecCoordonnees: false });
});

describe("jour du rappel [DEM-1h]", () => {
  it("souhait de rappel, pas de fenêtre ouverte : aujourd'hui à l'écran, une date dans l'accusé", async () => {
    const r = await submitContactEquipeAction(
      "marie-lyon",
      ETAT,
      formulaire({ rappelSouhaite: "on" }),
    );
    expect(r.ok && r.equipe?.rappelJour).toBe("aujourd'hui");
    expect(h.enqueueEmail.mock.calls[0]![3].equipe.rappelLe).toBe("lundi 7 décembre");
  });

  it("fenêtre ouverte (avec coordonnées), message à 17 h 30 : demain / mardi 8 décembre", async () => {
    h.submissionCreate.mockResolvedValue({ id: "sub-1", submittedAt: LUNDI_17H30 });
    h.enregistrer.mockResolvedValue({ informe: true, avecCoordonnees: true });
    const r = await submitContactEquipeAction(
      "marie-lyon",
      ETAT,
      formulaire({ rappelSouhaite: "on" }),
    );
    expect(r.ok && r.equipe?.rappelJour).toBe("demain");
    expect(h.enqueueEmail.mock.calls[0]![3].equipe.rappelLe).toBe("mardi 8 décembre");
  });

  it("demande avec coordonnées, pas encore transmise (cas réel à la réception) : la fenêtre de 4 h compte, lundi 14 h → demain", async () => {
    h.submissionCreate.mockResolvedValue({ id: "sub-1", submittedAt: LUNDI_14H });
    h.enregistrer.mockResolvedValue({ informe: false, avecCoordonnees: true });
    const r = await submitContactEquipeAction(
      "marie-lyon",
      ETAT,
      formulaire({ rappelSouhaite: "on" }),
    );
    // Fenêtre de la personne jusqu'à 18 h, puis 2 h ouvrées d'Axion-IA.com : mardi 10 h.
    expect(r.ok && r.equipe?.rappelJour).toBe("demain");
    expect(h.enqueueEmail.mock.calls[0]![3].equipe.rappelLe).toBe("mardi 8 décembre");
  });

  it("personne informée SANS coordonnées : aucune fenêtre, lundi 14 h → aujourd'hui", async () => {
    h.submissionCreate.mockResolvedValue({ id: "sub-1", submittedAt: LUNDI_14H });
    h.enregistrer.mockResolvedValue({ informe: true, avecCoordonnees: false });
    const r = await submitContactEquipeAction(
      "marie-lyon",
      ETAT,
      formulaire({ rappelSouhaite: "on" }),
    );
    expect(r.ok && r.equipe?.rappelJour).toBe("aujourd'hui");
    expect(h.enqueueEmail.mock.calls[0]![3].equipe.rappelLe).toBe("lundi 7 décembre");
  });

  it("transmise SANS coordonnées : l'accusé immédiat ne dit pas que la personne est informée du rappel", async () => {
    h.enregistrer.mockResolvedValue({ informe: true, avecCoordonnees: false });
    await submitContactEquipeAction("marie-lyon", ETAT, formulaire({ rappelSouhaite: "on" }));
    expect(h.enqueueEmail.mock.calls[0]![3].equipe.rappelSouhaite).toBe(false);
  });

  it("sans souhait de rappel : aucun jour promis", async () => {
    const r = await submitContactEquipeAction("marie-lyon", ETAT, formulaire());
    expect(r.ok && r.equipe).not.toHaveProperty("rappelJour");
    expect(h.enqueueEmail.mock.calls[0]![3].equipe).not.toHaveProperty("rappelLe");
  });

  it("interrupteur éteint : ni jour à l'écran, ni champ dans l'accusé", async () => {
    h.interrupteur.mockImplementation(async (cle: string) => cle !== "equipe.fenetre_rappel");
    const r = await submitContactEquipeAction(
      "marie-lyon",
      ETAT,
      formulaire({ rappelSouhaite: "on" }),
    );
    expect(r.ok && r.equipe).not.toHaveProperty("rappelJour");
    expect(h.enqueueEmail.mock.calls[0]![3].equipe).not.toHaveProperty("rappelLe");
  });

  it("lecture de l'interrupteur en échec : textes actuels, la demande part quand même", async () => {
    h.interrupteur.mockImplementation(async (cle: string) => {
      if (cle === "equipe.fenetre_rappel") throw new Error("base indisponible");
      return true;
    });
    const r = await submitContactEquipeAction(
      "marie-lyon",
      ETAT,
      formulaire({ rappelSouhaite: "on" }),
    );
    expect(r.ok).toBe(true);
    expect(h.enqueueEmail.mock.calls[0]![3].equipe).not.toHaveProperty("rappelLe");
  });
});

describe("jour du rappel sous le régime garde + appel [D10]", () => {
  const LUNDI_21_15H30 = new Date(Date.UTC(2026, 11, 21, 14, 30));
  const regime = (promesseClientAt: Date | null) => ({
    informe: true,
    avecCoordonnees: true,
    regimeAppel: { promesseClientAt },
  });

  it("lundi 21/12 15 h 30, client rappelé vers 19 h : mardi 22 décembre, jamais « aujourd'hui »", async () => {
    h.submissionCreate.mockResolvedValue({ id: "sub-1", submittedAt: LUNDI_21_15H30 });
    h.enregistrer.mockResolvedValue(regime(new Date(Date.UTC(2026, 11, 21, 18, 0))));
    const r = await submitContactEquipeAction(
      "marie-lyon",
      ETAT,
      formulaire({ rappelSouhaite: "on" }),
    );
    expect(r.ok && r.equipe?.rappelJour).toBe("demain");
    expect(h.enqueueEmail.mock.calls[0]![3].equipe.rappelLe).toBe("mardi 22 décembre");
  });

  it("rappel annoncé le jour même avant 18 h : aujourd'hui / lundi 21 décembre", async () => {
    // Demande reçue à 8 h (7 h UTC) : à 15 h 30 un rappel « avant 18 h » ne serait plus tenable.
    h.submissionCreate.mockResolvedValue({
      id: "sub-1",
      submittedAt: new Date(Date.UTC(2026, 11, 21, 7, 0)),
    });
    h.enregistrer.mockResolvedValue(regime(new Date(Date.UTC(2026, 11, 21, 11, 0))));
    const r = await submitContactEquipeAction(
      "marie-lyon",
      ETAT,
      formulaire({ rappelSouhaite: "on" }),
    );
    expect(r.ok && r.equipe?.rappelJour).toBe("aujourd'hui");
    expect(h.enqueueEmail.mock.calls[0]![3].equipe.rappelLe).toBe("lundi 21 décembre");
  });

  it("régime inconnu à cet instant (heure non écrite) : phrase sans jour", async () => {
    h.enregistrer.mockResolvedValue(regime(null));
    const r = await submitContactEquipeAction(
      "marie-lyon",
      ETAT,
      formulaire({ rappelSouhaite: "on" }),
    );
    expect(r.ok && r.equipe).not.toHaveProperty("rappelJour");
    expect(h.enqueueEmail.mock.calls[0]![3].equipe).not.toHaveProperty("rappelLe");
  });
  it("enregistrement en échec, réception « appel » en service, lundi 15 h 30 : phrase SANS jour", async () => {
    h.submissionCreate.mockResolvedValue({ id: "sub-1", submittedAt: LUNDI_21_15H30 });
    h.enregistrer.mockRejectedValue(new Error("base indisponible"));
    const r = await submitContactEquipeAction(
      "marie-lyon",
      ETAT,
      formulaire({ rappelSouhaite: "on" }),
    );
    expect(r.ok).toBe(true);
    expect(r.ok && r.equipe).not.toHaveProperty("rappelJour");
    expect(h.enqueueEmail.mock.calls[0]![3].equipe).not.toHaveProperty("rappelLe");
  });

  it("enregistrement en échec, réception « appel » éteinte : comportement inchangé (jour de l'ancien régime)", async () => {
    h.submissionCreate.mockResolvedValue({ id: "sub-1", submittedAt: LUNDI_21_15H30 });
    h.enregistrer.mockRejectedValue(new Error("base indisponible"));
    h.interrupteur.mockImplementation(async (cle: string) => cle !== "equipe.appel_reception");
    const r = await submitContactEquipeAction(
      "marie-lyon",
      ETAT,
      formulaire({ rappelSouhaite: "on" }),
    );
    expect(r.ok && r.equipe?.rappelJour).toBeDefined();
    expect(h.enqueueEmail.mock.calls[0]![3].equipe.rappelLe).toBeDefined();
  });
});
