/**
 * Les 4 accusés de réception ne saluent plus par « Prénom Nom » (décision du
 * fondateur, 17/11/2026) : civilité + nom, sinon prénom, sinon « Bonjour, ».
 * `contactName` reste dans la charge (l'ancien worker en a besoin) mais ne sert
 * jamais à saluer.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "../index";

const GABARITS = [
  "contact-confirmed",
  "audit-confirmed",
  "implementation-confirmed",
  "quote-request-received",
] as const;

const BASE = { contactName: "Michel Dupont", submissionId: "s" };

describe.each(["fr", "en"] as const)("accusés — salutation (%s)", (locale) => {
  const bonjour = locale === "fr" ? "Bonjour" : "Hello";
  const monsieur = locale === "fr" ? "Monsieur" : "Mr";

  it.each(GABARITS)("%s : contactName seul → « %s, » sans nom complet", async (gabarit) => {
    const { html } = await renderEmailTemplate(gabarit, locale, BASE);
    expect(html).toContain(`${bonjour},`);
    expect(html).not.toContain("Michel Dupont");
    expect(html).not.toContain(`${bonjour} Michel`);
  });

  it.each(GABARITS)("%s : civilité + prénom + nom → civilité et nom", async (gabarit) => {
    const { html } = await renderEmailTemplate(gabarit, locale, {
      ...BASE,
      civilite: "monsieur",
      prenom: "Michel",
      nomFamille: "Dupont",
    });
    expect(html).toContain(`${bonjour} ${monsieur} Dupont,`);
    expect(html).not.toContain("Michel Dupont");
  });

  it.each(GABARITS)("%s : prénom seul → le prénom", async (gabarit) => {
    const { html } = await renderEmailTemplate(gabarit, locale, { ...BASE, prenom: "Michel" });
    expect(html).toContain(`${bonjour} Michel,`);
  });
});

describe("S6 — pièces acquittées : salutation, montant, numéro et date figés", () => {
  const charge = {
    clientNom: "Michel Dupont",
    numero: "AXI-FACT-2026-042",
    montantLabel: "2 345,67 € TTC",
    payeeLe: "14/10/2026",
  };
  const rendre = async (locale: "fr" | "en", extra: Record<string, unknown> = {}) => {
    const r = await renderEmailTemplate("facture-pieces-remboursement-opco", locale, {
      ...charge,
      ...extra,
    });
    return { objet: r.subject, texte: r.text.replace(/\s+/g, " ") };
  };

  it("ancienne charge : « Bonjour, », aucun nom ; argent inchangé", async () => {
    const { objet, texte } = await rendre("fr");
    expect(texte).toContain("Bonjour,");
    expect(texte).not.toContain("Michel Dupont");
    expect(objet).toBe("Facture AXI-FACT-2026-042 acquittée");
    expect(texte).toContain("AXI-FACT-2026-042 (2 345,67 € TTC), le 14/10/2026");
  });

  it("identité fournie : civilité et nom, fr et en", async () => {
    const salutation = { civilite: "monsieur", nomFamille: "Dupont" };
    expect((await rendre("fr", { salutation })).texte).toContain("Bonjour Monsieur Dupont,");
    expect((await rendre("en", { salutation })).texte).toContain("Hello Mr Dupont,");
  });
});

describe("garde de source", () => {
  const DOSSIER = join(process.cwd(), "src", "lib", "email", "templates");

  it.each(GABARITS)("%s n'a plus d'intro par le nom complet et importe salutation", (gabarit) => {
    const src = readFileSync(join(DOSSIER, `${gabarit}.tsx`), "utf8");
    expect(src).not.toMatch(/intro:\s*\(n/);
    expect(src).not.toContain("p.contactName");
    expect(src).toMatch(/import \{ salutation \} from "\.\.\/salutation"/);
  });

  /**
   * Cliquet : les gabarits qui écrivent encore `Bonjour ${…}` / `Hello ${…}`.
   * Liste figée le 17/11/2026 (39 fichiers, les 4 accusés en sont sortis) ;
   * elle ne peut que DIMINUER. Un gabarit migré s'en retire ; en ajouter un
   * est refusé.
   */
  const ENCORE_PAR_LE_NOM = new Set([
    "_formateur-independant.tsx",
    "appel-rappel.tsx",
    "apporteur-attribution-confirmee.tsx",
    "apporteur-demarrage.tsx",
    "apporteur-invitation-appel.tsx",
    "apporteur-invitation-relance.tsx",
    "apporteur-issue-echange.tsx",
    "apporteur-lien-espace.tsx",
    "autofacture-transmission.tsx",
    "avis-recu.tsx",
    "candidature-commercial-confirmee.tsx",
    "candidature-entretien-rappel.tsx",
    "devis-envoi.tsx",
    "formateur-mission-proposee.tsx",
    "lead-apporteur-recu.tsx",
    "lead-apporteur-relance.tsx",
    "podcast-demande-recue.tsx",
    "qualiopi-convocation.tsx",
    "questionnaire-avant-audit-confirmation.tsx",
    "questionnaire-avant-audit-relance.tsx",
    "questionnaire-avant-audit.tsx",
    "questionnaire-relance-equipe.tsx",
    "rappel-confirme.tsx",
    "recueil-besoin.tsx",
    "roi-report.tsx",
    "visio-email-suivi.tsx",
    "vivier-information.tsx",
  ]);

  it("aucun nouveau gabarit ne salue par `Bonjour ${…}` (liste figée, décroissante)", () => {
    const motif = /(Bonjour|Hello) \$\{/;
    const trouves = readdirSync(DOSSIER)
      .filter((f) => f.endsWith(".tsx"))
      .filter((f) => motif.test(readFileSync(join(DOSSIER, f), "utf8")));
    const nouveaux = trouves.filter((f) => !ENCORE_PAR_LE_NOM.has(f));
    expect(nouveaux).toEqual([]);
    // Cliquet : la liste figée doit diminuer dès qu'un gabarit est corrigé.
    expect([...ENCORE_PAR_LE_NOM].filter((f) => !trouves.includes(f))).toEqual([]);
  });
});
