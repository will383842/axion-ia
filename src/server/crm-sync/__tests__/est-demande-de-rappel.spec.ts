import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { estDemandeDeRappel } from "../reconcile";

describe("estDemandeDeRappel", () => {
  it("reconnaît une demande de rappel, et elle seule", () => {
    expect(estDemandeDeRappel({ unifiedType: "rappel" })).toBe(true);
    for (const d of [{ unifiedType: "contact" }, {}, null, undefined, "rappel", ["rappel"]]) {
      expect(estDemandeDeRappel(d)).toBe(false);
    }
  });
});
