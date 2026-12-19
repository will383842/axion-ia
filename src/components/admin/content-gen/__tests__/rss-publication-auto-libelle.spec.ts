/**
 * Case « Publication auto » d'un flux RSS : la valeur est enregistrée
 * (`rss_sources.auto_publish`) mais le worker ne la lit pas. La publication
 * d'une actualité ne dépend que du réglage global « actualités en
 * publication automatique » (et de l'autorisation de publier sans relecture).
 * Le libellé doit le dire, et la case ne doit jamais être cochée d'office.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "../../../../..");
const form = readFileSync(
  join(RACINE, "src/components/admin/content-gen/RssFormClient.tsx"),
  "utf8",
).replace(/\s+/g, " ");
const worker = readFileSync(join(RACINE, "src/server/queue/workers/content-gen-worker.ts"), "utf8")
  .split("\n")
  .filter((l) => !l.trim().startsWith("//"))
  .join("\n");

describe("case « Publication auto » du formulaire de flux RSS", () => {
  it("n'est pas cochée par défaut", () => {
    const m = /<input[^>]*name="autoPublish"[^>]*\/>/.exec(form);
    expect(m).not.toBeNull();
    expect(m![0]).not.toMatch(/defaultChecked/);
  });

  it("dit que la publication dépend du réglage global et d'une relecture", () => {
    expect(form).toContain("Ne publie rien seule");
    expect(form).toContain("réglage général des actualités");
  });

  it("le worker décide de la publication RSS sans lire le réglage de la source", () => {
    expect(worker).toMatch(/isRss && newsAutoPublishEnabled/);
    expect(worker).not.toMatch(/inputPayload\.autoPublish/);
  });
});
