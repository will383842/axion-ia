/** Message de sécurité : une ligne par champ, jamais le JSON brut. */
import { describe, expect, it } from "vitest";

import { formatNotification, markdownV2ToPlain } from "../format";
import type { NotificationEvent } from "../types";

function texte(payload: unknown): string {
  const event = { category: "SECURITY_ALERT", payload } as NotificationEvent;
  return markdownV2ToPlain(formatNotification(event, "critical").text);
}

describe("SECURITY_ALERT", () => {
  it("écrit chaque champ sur sa ligne", () => {
    const t = texte({
      kind: "Fichier reçu refusé par l'antivirus",
      details: { nombre: 2, origine: "CV (candidature)", heure: "30/12/2026 20:05" },
    });
    expect(t).toContain("• *Nombre* : 2");
    expect(t).toContain("• *Origine* : CV (candidature)");
    expect(t).toContain("• *Heure* : 30/12/2026 20:05");
    expect(t).not.toMatch(/[{}"]|Détails/);
  });

  it("rend le texte d'un émetteur ancien tel quel", () => {
    const t = texte({ kind: "ERREUR", details: { legacyBody: "Une ligne\nUne autre" } });
    expect(t).toContain("Une ligne\nUne autre");
    expect(t).not.toContain("legacyBody");
  });

  it("borne une valeur très longue", () => {
    expect(texte({ kind: "k", details: { raison: "a".repeat(5000) } }).length).toBeLessThan(600);
  });
});
