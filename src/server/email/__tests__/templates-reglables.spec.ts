// Complétude : tout gabarit est réglable depuis la console, ou exclu avec une raison écrite.
import { describe, expect, it } from "vitest";
import { EMAIL_TEMPLATE_NAMES } from "@/lib/email/templates";
import {
  EMAILS_A_VALIDER_PAR_DEFAUT,
  EMAILS_AUTOMATIQUES_PAR_DEFAUT,
  libelleTemplateEmail,
  modeParDefaut,
  resoudreModeEnvoi,
} from "@/server/email/outbox-policy";
import {
  TEMPLATES_AJOUTES,
  TEMPLATES_EXCLUS,
  TEMPLATES_REGLABLES,
  TEMPLATES_RETIRES_DU_MENU,
  libelleEmailReglable,
} from "@/server/email/templates-reglables";

const TOUS = EMAIL_TEMPLATE_NAMES as readonly string[];
const CLASSES = [
  ...EMAILS_A_VALIDER_PAR_DEFAUT,
  ...EMAILS_AUTOMATIQUES_PAR_DEFAUT,
  ...TEMPLATES_AJOUTES,
  ...TEMPLATES_EXCLUS.flatMap((g) => g.gabarits),
];

describe("complétude des e-mails réglables", () => {
  it("le recensement n'est pas vide", () => {
    expect(TOUS.length).toBeGreaterThan(200);
  });

  it("aucun gabarit oublié : un nouveau nom fait échouer ce test", () => {
    expect(TOUS.filter((n) => !CLASSES.includes(n))).toEqual([]);
  });

  it("aucun nom classé deux fois, ni inconnu", () => {
    expect(CLASSES.filter((n, i) => CLASSES.indexOf(n) !== i)).toEqual([]);
    expect(CLASSES.filter((n) => !TOUS.includes(n))).toEqual([]);
  });

  it("chaque groupe exclu porte une raison", () => {
    for (const g of TEMPLATES_EXCLUS) expect(g.raison.trim().length).toBeGreaterThan(20);
  });
});

describe.each(TEMPLATES_AJOUTES)("ajout %s", (template) => {
  it("sans réglage : part comme avant", () => {
    expect(modeParDefaut(template)).toBe("auto");
    expect(resoudreModeEnvoi(template, [])).toBe("auto");
  });

  it("tient dans la colonne du réglage et a un libellé à l'écran", () => {
    expect(template.length).toBeLessThanOrEqual(60);
    expect(libelleEmailReglable(template)).not.toBe(`« ${template} »`);
    expect(libelleEmailReglable("devis-envoi")).toBe(libelleTemplateEmail("devis-envoi"));
  });
});

describe("candidature-recue porte un lien personnel", () => {
  it("n'est pas retenable : le lien resterait en clair dans la corbeille", () => {
    expect(TEMPLATES_AJOUTES).not.toContain("candidature-recue");
  });
});

describe("menu des règles d'envoi", () => {
  it("propose exactement les quatre ajouts", () => {
    expect([...TEMPLATES_AJOUTES].sort()).toEqual([
      "avis-recu",
      "chatbot-demande-transmise",
      "podcast-demande-recue",
      "roi-report",
    ]);
    for (const t of TEMPLATES_AJOUTES) expect(TEMPLATES_REGLABLES).toContain(t);
  });

  it.each([
    "audit-confirmed",
    "implementation-confirmed",
    "quote-request-received",
    "contact-confirmed",
    "entreprise-demande-page-relance",
    "candidature-commercial-confirmee",
    "candidature-recue",
    "devis-code-signature",
    "apporteur-email-a-confirmer",
    "email-manuel",
  ])("ne propose pas %s", (template) => {
    expect(TEMPLATES_REGLABLES).not.toContain(template);
  });

  it("garde le reste des deux listes de la politique", () => {
    const attendus = [...EMAILS_A_VALIDER_PAR_DEFAUT, ...EMAILS_AUTOMATIQUES_PAR_DEFAUT].filter(
      (t) => !TEMPLATES_RETIRES_DU_MENU.includes(t),
    );
    expect(attendus.filter((t) => !TEMPLATES_REGLABLES.includes(t))).toEqual([]);
  });
});
