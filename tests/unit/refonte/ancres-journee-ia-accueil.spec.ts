/**
 * Garde des deux ancres entre l'accueil et la Journée IA :
 *  - /fr → « conditions de remboursement » doit viser /fr/journee-ia#conditions (et non #prix, absente) ;
 *  - /fr/journee-ia → « Voir le Bras droit IA » doit viser /fr#bras-droit (et non /fr nu).
 * Chaque ancre doit exister sur la page visée.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(__dirname, "../../../src/app/[locale]");
const lire = (f: string) => readFileSync(resolve(SRC, f), "utf8");

describe("ancres accueil ↔ Journée IA", () => {
  it("l'accueil renvoie les conditions de remboursement vers #conditions, qui existe", () => {
    const accueil = lire("_v2027/Corps.tsx");
    // `<a>` et non `Link` : la navigation interne de Next n'ouvre pas le bloc replié qui contient l'ancre.
    expect(accueil).toMatch(/<a className="ast" href="\/fr\/journee-ia#conditions">/);
    expect(accueil).not.toContain("/fr/journee-ia#prix");
    expect(lire("journee-ia/_v2027/Corps.tsx")).toContain('id="conditions"');
  });

  it("la Journée IA renvoie « Voir le Bras droit IA » vers /fr#bras-droit, qui existe", () => {
    const contenu = lire("journee-ia/_v2027/contenu-2027.ts");
    expect(contenu).toMatch(
      /lien:\s*\{\s*href:\s*"\/fr#bras-droit",\s*libelle:\s*"Voir le Bras droit IA"/,
    );
    const accueil = lire("_v2027/Corps.tsx");
    expect(accueil).toContain("<BlocBrasDroit />");
    const bloc = readFileSync(
      resolve(SRC, "../../components/pages-2027/socle/BlocBrasDroit.tsx"),
      "utf8",
    );
    expect(bloc).toContain('id = "bras-droit"');
  });
});
