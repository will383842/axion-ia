// R37 et R40 suivent le code : un interrupteur posable par coolify-drapeau.yml n'y est plus dit
// « à poser à la main », et les cadences écrites sont celles du planificateur.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  PATTERN_SEO_BING_RELEVE,
  PATTERN_SEO_BING_RELEVE_JOUR,
  PATTERN_SEO_LIENS,
  PATTERN_SEO_SONDES,
} from "@/server/seo-pilotage/planification";

const lire = (f: string) => readFileSync(f, "utf8");
const r37 = lire("docs/runbooks/R37-pilotage-seo-interrupteurs.md");
const r40 = lire("docs/runbooks/R40-allumer-les-videos.md");
const drapeau = lire(".github/workflows/coolify-drapeau.yml");
const posables = new Set([...drapeau.matchAll(/^\s+- "([A-Z0-9_]+)"$/gm)].map((m) => m[1]!));

/** Cellules de la première ligne de tableau d'une clé. */
function ligne(cle: string): string[] {
  const l = r37.split("\n").find((x) => x.startsWith(`| \`${cle}\``));
  expect(l, cle).toBeDefined();
  return l!.split("|").map((c) => c.trim());
}
const cadence = (cle: string) => ligne(cle)[6]!;

describe("R37 et R40 : pose des interrupteurs", () => {
  it("un interrupteur que rien ne lit n'annonce aucun horaire", () => {
    expect(cadence("SEO_DEPLOIEMENTS_RELEVE_ENABLED")).toMatch(/^Jamais/);
  });

  it("aucun passage ne dit « pas posable » ou « à la main » pour un interrupteur posable", () => {
    const fautifs: string[] = [];
    for (const [nom, texte] of [
      ["R37", r37],
      ["R40", r40],
    ] as const) {
      // « collé à la main » parle d'un jeton, pas de l'interrupteur.
      // Une ligne de tableau est un passage à elle seule ; ailleurs, un paragraphe ou un titre.
      for (const p of texte.split(/\n\n|\n(?=[|#])/)) {
        if (
          !/pas (encore )?posables?|(?<!collé )à la main dans\s+Coolify|\*\*pas\*\* dans la liste/i.test(
            p,
          )
        ) {
          continue;
        }
        const sujet = p.startsWith("|") ? p.split("|")[1]! : p;
        for (const m of sujet.matchAll(/`([A-Z][A-Z0-9_]+)`/g)) {
          if (posables.has(m[1]!)) fautifs.push(`${nom} : ${m[1]!}`);
        }
      }
    }
    expect(fautifs).toEqual([]);
  });
});

describe("R37 : pose des clés", () => {
  const poser = lire(".github/workflows/coolify-poser-variable.yml");
  const clesPosables = new Set(
    [...poser.matchAll(/^ {10}- ([A-Z][A-Z0-9_]+)$/gm)].map((m) => m[1]!),
  );
  const section = r37.split("\n## ").find((s) => s.startsWith("Poser une clé"));

  it("aucune clé posable par le workflow n'est dite à coller à la main", () => {
    const fautifs: string[] = [];
    for (const p of r37.split(/\n\n|\n(?=[|#]|\d\. |- )/)) {
      if (!/(collé|poser)e?s? (à la main )?dans\s+Coolify/i.test(p)) continue;
      for (const m of p.matchAll(/`([A-Z][A-Z0-9_]+)`/g)) {
        if (clesPosables.has(m[1]!)) fautifs.push(m[1]!);
      }
    }
    expect(fautifs).toEqual([]);
  });

  it("liens sortants : posable, sur le worker seulement", () => {
    expect(posables.has("EXTERNAL_LINKS_MONITOR_ENABLED")).toBe(true);
    expect(drapeau).toContain(
      '[ "$CLE" = "EXTERNAL_LINKS_MONITOR_ENABLED" ] && [ "$CIBLE" != "worker" ]',
    );
    expect(r37).toContain("-f cle=EXTERNAL_LINKS_MONITOR_ENABLED -f valeur=true -f cible=worker");
    expect(r37).not.toMatch(/\*\*pas\*\* traités ici : `EXTERNAL_LINKS_MONITOR_ENABLED`/);
  });

  it("la section dit OUI exact, la zone avec les deux jetons, et les clés Zoho", () => {
    expect(section).toBeDefined();
    expect(section).toMatch(/`OUI` exact/);
    const zone = section!.split("\n- ").find((l) => l.startsWith("`CLOUDFLARE_ZONE_ID`"));
    expect(zone).toContain("`CLOUDFLARE_ANALYTICS_TOKEN`");
    expect(zone).toContain("`CLOUDFLARE_LECTURE_TOKEN`");
    for (const c of ["CLIENT_ID", "CLIENT_SECRET", "REFRESH_TOKEN", "ACCOUNT_ID"]) {
      expect(clesPosables.has(`GSC_BOITE_ZOHO_${c}`)).toBe(true);
    }
    const zoho = r37.split("\n").find((l) => l.startsWith("4. ") && l.includes("ZOHO"));
    expect(zoho).toContain("coolify-poser-variable.yml");
  });
});

describe("R37 : cadences et effets", () => {
  it("sondes : tous les jours, les lentes le mardi", () => {
    expect(PATTERN_SEO_SONDES).toBe("7 9 * * *");
    expect(cadence("SEO_SONDES_ENABLED")).toMatch(/^Tous les jours 09 h 07.*mardi/);
  });

  it("liens : six passages par jour", () => {
    expect(PATTERN_SEO_LIENS).toBe("37 0,4,8,12,16,20 * * *");
    expect(cadence("LIENS_PILOTAGE_ENABLED")).toMatch(/^Toutes les 4 h, minute 37/);
  });

  it("Bing : relevé du lundi et relevé quotidien", () => {
    expect(PATTERN_SEO_BING_RELEVE).toBe("37 8 * * 1");
    expect(PATTERN_SEO_BING_RELEVE_JOUR).toBe("41 8 * * *");
    expect(cadence("BING_RELEVE_ENABLED")).toMatch(/Lundi 08 h 37.*tous les jours 08 h 41/);
  });

  it("volumes Bing : change l'ordre des sujets, car le tirage trie toujours par volume", () => {
    // Le tri par volume n'est derrière aucun interrupteur : écrire le volume suffit à agir.
    expect(lire("src/server/content-gen/keyword-selector.ts")).toMatch(
      /k\.last_used_at ASC NULLS FIRST,\s*k\.search_volume DESC NULLS LAST,/,
    );
    expect(ligne("BING_VOLUMES_ENABLED")[4]).toMatch(/ordre des sujets/);
  });
});
