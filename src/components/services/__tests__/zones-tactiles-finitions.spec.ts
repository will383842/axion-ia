import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("zones tactiles ≥ 44 px (finitions)", () => {
  it("bandeau de parcours : liens et page courante à min-h-11", () => {
    const s = lire("src/components/services/ServiceJourneyBand.tsx");
    expect(s.match(/inline-flex min-h-11 items-center/g)?.length).toBeGreaterThanOrEqual(3);
  });
  it("carte d'audience : lien de détail à min-h-11", () => {
    expect(lire("src/components/services/audit/AuditAudience.tsx")).toMatch(
      /mt-1 inline-flex min-h-11/,
    );
  });
  it("landings : pastille de FAQ 44 px et lien « en détail » 44 px", () => {
    const css = lire("src/components/recrutement/landings/landings.css");
    const fin = css.slice(css.lastIndexOf("Finitions tactiles"));
    expect(fin).toMatch(/details\.faq summary \.ico[^}]*width: 44px;[^}]*height: 44px/s);
    expect(fin).toMatch(/\.en-bref \.maj a[^}]*min-height: 44px/s);
  });
});
