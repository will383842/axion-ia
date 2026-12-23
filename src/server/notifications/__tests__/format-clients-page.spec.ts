// @vitest-environment node
// [E2] Telegram « Clients » : la ligne « Page de » d'une demande venue de la page d'un collaborateur.
import { describe, expect, it } from "vitest";
import { lignesDetailClient } from "../format-clients";

const payload = (extra: Record<string, unknown> = {}) => ({
  submissionId: "11111111-1111-4111-8111-111111111111",
  contactName: "Paul Martin",
  contactEmail: "paul@example.invalid",
  source: "equipe:marie-lyon",
  formType: "audit",
  submittedAt: "2026-12-07T09:00:00.000Z",
  locale: "fr",
  ...extra,
});
const lignes = (extra?: Record<string, unknown>) =>
  lignesDetailClient({ category: "CONTACT_FORM_SUBMITTED", payload: payload(extra) } as never);

describe("format-clients : ligne « Page de » [E2]", () => {
  it("avec `pageDe` : la ligne est rendue, juste sous « Source »", () => {
    const l = lignes({ pageDe: "Page de Marie" });
    const i = l.findIndex((x) => x.startsWith("Source"));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(l[i + 1]).toBe("Page de : Page de Marie");
  });
  it("sans `pageDe` : rien ne change", () => {
    const l = lignes();
    expect(l.some((x) => x.startsWith("Page de"))).toBe(false);
    expect(l.some((x) => x.startsWith("Source"))).toBe(true);
  });
});

describe("format-clients : rappel souhaité [ALLUMAGE-2]", () => {
  it("avec `rappelSouhaite` : une ligne « Rappel » sous le téléphone", () => {
    const l = lignes({ contactPhone: "+33612345678", rappelSouhaite: true });
    const i = l.findIndex((x) => x.startsWith("Téléphone"));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(l[i + 1]).toMatch(/^Rappel : souhaité/);
  });
  it("sans `rappelSouhaite` : aucune ligne « Rappel »", () => {
    expect(lignes({ contactPhone: "+33612345678" }).some((x) => x.startsWith("Rappel"))).toBe(
      false,
    );
  });
});
