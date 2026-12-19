import { describe, expect, it } from "vitest";
import { z } from "zod";

import { MESSAGES_CHAMPS_RSS, refusDeSaisie } from "../_refus-saisie";

describe("refusDeSaisie", () => {
  it("rend le message d'une règle personnalisée tel quel, sinon la phrase du champ", () => {
    const r = z
      .object({
        url: z
          .string()
          .superRefine((_v, ctx) =>
            ctx.addIssue({ code: "custom", message: "Hôte privé refusé." }),
          ),
      })
      .safeParse({ url: "x" });
    expect(!r.success && refusDeSaisie(r.error, MESSAGES_CHAMPS_RSS)).toBe("Hôte privé refusé.");
    const n = z.object({ name: z.string().min(2) }).safeParse({ name: "a" });
    expect(!n.success && refusDeSaisie(n.error, MESSAGES_CHAMPS_RSS)).toBe(
      MESSAGES_CHAMPS_RSS.name,
    );
  });

  it("traduit les codes métier et jamais un code brut", () => {
    expect(refusDeSaisie(new Error("url_already_added"))).toMatch(/déjà dans la liste/);
    expect(refusDeSaisie(new Error("boom"))).not.toMatch(/boom/);
  });
});
