/**
 * La page merci du tunnel apporteur est supprimée (L5, PR 2744) :
 * `/facebook/merci` mène à `/fr/appel/apporteur` en UN saut, donc la règle
 * dédiée précède la règle générique `/facebook/:rest*` (sinon : merci →
 * apporteur-affaires/merci → appel/apporteur, deux sauts).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const conf = readFileSync(
  join(__dirname, "..", "..", "..", "src/lib/redirections/regles-next.ts"),
  "utf8",
);

describe("/facebook/merci", () => {
  it("redirige en permanent vers /fr/appel/apporteur", () => {
    expect(conf).toMatch(
      /source: "\/:locale\(fr\|en\)\/facebook\/merci",\s*destination: "\/fr\/appel\/apporteur\?depuis=ancien-merci",\s*permanent: true/,
    );
  });

  it("la règle dédiée est AVANT la règle générique :rest*", () => {
    const dedie = conf.indexOf('"/:locale(fr|en)/facebook/merci"');
    const generique = conf.indexOf('"/:locale(fr|en)/facebook/:rest*"');
    expect(dedie).toBeGreaterThan(-1);
    expect(generique).toBeGreaterThan(dedie);
  });
});
