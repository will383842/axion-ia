// Audit e-mails 2026-12-16, constat 2 : la FAQ client ne dit jamais « mise en relation ».
import { describe, expect, it } from "vitest";

import { faqClient } from "../faq-client";

describe("faqClient : vocabulaire côté client", () => {
  it("n'écrit ni « mise en relation » ni « met en relation » ni « réseau »", () => {
    for (const accord of ["f", "m", "n"] as const) {
      const texte = faqClient("Camille", accord, { ville: "Lyon" }, true)
        .map((q) => `${q.question} ${q.answer}`)
        .join("\n");
      expect(texte).not.toMatch(/mise en relation|met en relation|réseau/i);
      expect(texte).toContain("votre demande");
    }
  });
});
