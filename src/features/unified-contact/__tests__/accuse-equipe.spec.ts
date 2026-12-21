// @vitest-environment node

/**
 * [E2] L'accusé fusionné d'une demande venue d'une page : toujours `contact-confirmed` avec `equipe`
 * (quel que soit le type), après l'enregistrement de la demande ; ligne Telegram « Page de ».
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

vi.mock("@/server/equipe/interrupteurs", () => ({ interrupteurEquipeActif: h.interrupteur }));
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
import { submitUnifiedContactAction } from "../actions";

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
  h.submissionCreate.mockResolvedValue({ id: "sub-1", submittedAt: new Date() });
  h.notify.mockResolvedValue({ ok: true });
  h.enqueueEmail.mockResolvedValue({ enqueued: true });
  h.syncCrm.mockResolvedValue(undefined);
  // `equipe.fenetre_rappel` éteint : les textes de l'accusé (E2) restent à l'identique.
  h.interrupteur.mockImplementation(async (cle: string) => cle !== "equipe.fenetre_rappel");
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
  h.enregistrer.mockResolvedValue({ informe: false });
});

describe("accusé fusionné d'une demande venue d'une page [E2]", () => {
  it("type `audit` depuis la sous-page : contact-confirmed avec `equipe`, après l'enregistrement", async () => {
    const ordre: string[] = [];
    h.enregistrer.mockImplementation(async () => {
      ordre.push("enregistrer");
      return { informe: false, avecCoordonnees: false };
    });
    h.enqueueEmail.mockImplementation(async () => {
      ordre.push("accuse");
      return { enqueued: true };
    });
    const r = await submitContactEquipeAction(
      "marie-lyon",
      ETAT,
      formulaire({ rappelSouhaite: "on" }),
    );
    expect(r.ok).toBe(true);
    expect(ordre).toEqual(["enregistrer", "accuse"]);
    const [gabarit, , , payload] = h.enqueueEmail.mock.calls[0]!;
    expect(gabarit).toBe("contact-confirmed");
    expect(payload.equipe).toEqual({
      prenom: "Marie",
      accord: "f",
      informe: false,
      rappelSouhaite: false,
      depuis: "equipe-marie-lyon-email",
    });
  });

  it("l'accusé reflète la valeur rendue par l'enregistrement (`informe`)", async () => {
    h.enregistrer.mockResolvedValue({ informe: true });
    await submitContactEquipeAction("marie-lyon", ETAT, formulaire());
    expect(h.enqueueEmail.mock.calls[0]![3].equipe.informe).toBe(true);
  });

  it("accord inconnu : `equipe` sans `accord`", async () => {
    h.membreUnique.mockResolvedValue({ categoryAnswers: null });
    await submitContactEquipeAction("marie-lyon", ETAT, formulaire());
    expect(h.enqueueEmail.mock.calls[0]![3].equipe).not.toHaveProperty("accord");
  });

  it("demande ordinaire de /contact : gabarit du type, aucun champ `equipe`", async () => {
    await submitUnifiedContactAction(ETAT, formulaire());
    const [gabarit, , , payload] = h.enqueueEmail.mock.calls[0]!;
    expect(gabarit).toBe("audit-confirmed");
    expect(payload).not.toHaveProperty("equipe");
    expect(h.notify.mock.calls[0]![0].payload).not.toHaveProperty("pageDe");
  });

  it("avec pièces jointes : l'accusé est différé, et c'est contact-confirmed qui est rangé", async () => {
    const fd = formulaire({
      piecesAnnoncees: JSON.stringify([{ nom: "cahier.pdf", taille: 1000 }]),
    });
    await submitContactEquipeAction("marie-lyon", ETAT, fd);
    const d = h.submissionCreate.mock.calls[0]![0].data.details;
    expect(d.accuseDiffere).toBe("contact-confirmed");
    expect(h.enqueueEmail).not.toHaveBeenCalled();
  });

  it("Telegram : `pageDe` = prénom (le libellé « Page de » vient du format) + identifiant réseau, sans coordonnées", async () => {
    await submitContactEquipeAction("marie-lyon", ETAT, formulaire());
    const p = h.notify.mock.calls[0]![0].payload;
    expect(p.pageDe).toBe("Marie · apporteur a-1");
    expect(JSON.stringify(p)).not.toMatch(/m-1/);
  });
});
