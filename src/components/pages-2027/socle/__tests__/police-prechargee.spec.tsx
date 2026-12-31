// @vitest-environment node
/**
 * La police « Manrope 2027 » est préchargée par toute page qui rend le socle v2027, en UNE seule balise même quand la
 * page appelle déjà `preload()` (contact, audit, journée IA, sites web augmentés).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { preload } from "react-dom";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FeuillePages2027, POLICE_2027 } from "../FeuillePages2027";

const balises = (html: string): string[] =>
  (html.match(/<link[^>]*rel="preload"[^>]*>/g) ?? []).filter((l) => l.includes(POLICE_2027));

function PageQuiPrechargeAussi() {
  preload(POLICE_2027, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <div>
      <FeuillePages2027 />
      <FeuillePages2027 />
    </div>
  );
}

describe("préchargement de la police v2027", () => {
  it("le socle précharge la police, en anonyme", () => {
    const l = balises(renderToString(<FeuillePages2027 />));
    expect(l).toHaveLength(1);
    expect(l[0]).toContain('as="font"');
    expect(l[0]).toContain('type="font/woff2"');
    expect(l[0]).toMatch(/crossorigin=""/i);
  });

  it("la page qui précharge aussi n'écrit qu'une balise", () => {
    expect(balises(renderToString(<PageQuiPrechargeAussi />))).toHaveLength(1);
  });

  it("le fichier préchargé est celui des @font-face, et il existe", () => {
    const pub = join(process.cwd(), "public");
    for (const f of ["socle-2027.css", "pages/tarifs.css", "pages/journee-ia.css"]) {
      expect(readFileSync(join(pub, "refonte", f), "utf8")).toContain(`url("${POLICE_2027}")`);
    }
    expect(readFileSync(join(pub, POLICE_2027)).byteLength).toBeGreaterThan(1000);
  });
});
