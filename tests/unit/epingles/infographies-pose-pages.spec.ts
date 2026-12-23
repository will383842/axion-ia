import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROUTES_AVEC_INFOGRAPHIES } from "../../../src/server/epingles/routes-avec-infographies";

/**
 * Pose du composant (plan § 3.2) : chaque route de la liste fermée le rend avec SON chemin, et
 * seulement dans sa version française. Le chemin est lu dans le code : un chemin faux (faute de
 * frappe, `/fr/secteur`) rendrait le bloc muet sans que rien n'échoue.
 */
const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

/** Fichiers où se trouve le JSX du composant pour chaque motif (pied commun pour les 9 sous-pages). */
function fichiersDePose(motif: string, fichierPage: string): string[] {
  return /^\/fr\/implementation\/[a-z-]+$/.test(motif) &&
    motif !== "/fr/implementation/par-fonction"
    ? ["src/components/services/implementation/ImplementationSubPageExtras.tsx"]
    : [fichierPage];
}

/** Valeur de l'attribut `chemin` du premier `<InfographiesDeLaPage …>` du fichier. */
function cheminPose(code: string): string | null {
  const jsx = /<InfographiesDeLaPage\b([\s\S]*?)\/>/.exec(code)?.[1];
  if (!jsx) return null;
  const litteral = /chemin="([^"]+)"/.exec(jsx)?.[1];
  if (litteral) return litteral;
  const modele = /chemin=\{`([^`]+)`\}/.exec(jsx)?.[1];
  return modele ?? null;
}

describe("pose de InfographiesDeLaPage sur les routes de la liste fermée", () => {
  for (const r of ROUTES_AVEC_INFOGRAPHIES) {
    it(`${r.motif}`, () => {
      const fichiers = fichiersDePose(r.motif, r.fichierPage);
      for (const f of fichiers) {
        expect(existsSync(join(process.cwd(), f)), f).toBe(true);
        const code = lire(f);
        const chemin = cheminPose(code);
        expect(chemin, `${f} : attribut chemin`).not.toBeNull();
        // Le préfixe fixe du chemin posé est celui du motif (avant le premier segment dynamique).
        const prefixe = r.motif.split("[")[0]!.replace(/\/$/, "");
        const pose = chemin!.split("${")[0]!.replace(/\/$/, "");
        expect(pose.startsWith(prefixe) || prefixe.startsWith(pose), `${chemin} ↔ ${r.motif}`).toBe(
          true,
        );
        expect(chemin!.startsWith("/fr/"), chemin!).toBe(true);
        expect(code).toMatch(/<InfographiesDeLaPage[\s\S]*?locale=/);
      }
    });
  }

  it("la page `equipe/[slug]` ne rend le bloc que dans la branche `williams`", () => {
    const code = lire("src/app/[locale]/equipe/[slug]/page.tsx");
    const pos = code.indexOf("<InfographiesDeLaPage");
    expect(pos).toBeGreaterThan(-1);
    expect(code.match(/<InfographiesDeLaPage/g)).toHaveLength(1);
    const debutWilliams = code.indexOf('if (slug === "williams")', code.indexOf("export default"));
    expect(debutWilliams).toBeGreaterThan(-1);
    // Le JSX est dans la branche williams : il précède la première `return` d'une autre branche.
    const finBranche = code.indexOf("\n  }\n", debutWilliams);
    expect(pos).toBeGreaterThan(debutWilliams);
    expect(pos).toBeLessThan(finBranche);
  });
});
