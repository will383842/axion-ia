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
