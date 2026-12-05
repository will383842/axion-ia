/**
 * Aperçu console des e-mails du fichier `apporteur-demarrage` (finitions, point b) :
 *  - l'aperçu par défaut ne montre aucun champ vide (« » du motif de non-commission) ;
 *  - les variantes qui changent l'objet ou le texte ont leur propre aperçu, relu avant d'être
 *    validé : vigilance (renouvellement, relance), Kbis (relance), régime de TVA (annulation).
 */
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env["DATABASE_URL"] ??= "postgresql://stub:stub@stub.invalid:5432/stub";
  process.env["REDIS_URL"] ??= "redis://stub.invalid:6379";
});

import { renderEmailTemplate } from "@/lib/email/templates";

import { PAYLOAD_EXEMPLE, VARIANTES_EXEMPLE } from "./payloads-exemple";

const rendre = (nom: string, plus: Record<string, unknown> = {}) =>
  renderEmailTemplate(nom as never, "fr", { ...(PAYLOAD_EXEMPLE as object), ...plus } as never);

describe("aperçu — apporteur-demarrage", () => {
  it("la prestation non commissionnée montre un motif, pas des guillemets vides", async () => {
    const r = await rendre("apporteur-non-commissionne");
    expect(r.text).not.toMatch(/«\s*»/);
  });

  const ATTENDUES: ReadonlyArray<[string, string, RegExp]> = [
    ["apporteur-vigilance", "relance", /Petit rappel : deux documents/],
    ["apporteur-vigilance", "renouvellement", /arrive à échéance/],
    ["apporteur-kbis-a-deposer", "relance", /Petit rappel/],
    ["apporteur-regime-tva", "annulation", /est annulé/],
  ];
  for (const [nom, variante, motif] of ATTENDUES) {
    it(`${nom} : variante « ${variante} » présente et différente de l'aperçu par défaut`, async () => {
      const plus = VARIANTES_EXEMPLE[nom]?.[variante];
      expect(plus, `variante ${variante} de ${nom}`).toBeDefined();
      const defaut = await rendre(nom);
      const r = await rendre(nom, plus);
      expect(`${r.subject}\n${r.text}`).toMatch(motif);
      expect(r.text).not.toBe(defaut.text);
    });
  }
});
