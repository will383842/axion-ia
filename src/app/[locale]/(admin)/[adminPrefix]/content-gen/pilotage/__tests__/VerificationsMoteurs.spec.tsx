import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { VerificationsMoteurs } from "../_v2/VerificationsMoteurs";

describe("VerificationsMoteurs", () => {
  it("« Non lu » n'est ni « En règle » ni « À configurer »", () => {
    const html = renderToStaticMarkup(
      <VerificationsMoteurs
        verifications={[{ nom: "Bing", ok: false, nonLu: true, detail: "x", lien: "https://x" }]}
      />,
    );
    expect(html).toContain("Non lu");
    expect(html).not.toContain("À configurer");
    expect(html).not.toContain("En règle");
  });
});
