// « drapeaux-lecture » (V0 SEO) : les interrupteurs du pilotage SEO lus par le code doivent être
// posables (coolify-drapeau.yml) ET lisibles (coolify-lire-drapeaux.yml), et la lecture ne doit
// jamais afficher la valeur d'un jeton.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const drapeau = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const runbook = readFileSync("docs/runbooks/R37-pilotage-seo-interrupteurs.md", "utf8");

function cles(): string[] {
  const m = lire.match(/cles='(\[[^\n]*\])'/);
  if (!m) throw new Error("liste fermée introuvable");
  return JSON.parse(m[1]!) as string[];
}
/** Les clés de la liste fermée de `coolify-drapeau.yml` (options du choix « cle »). */
function posables(): string[] {
  const bloc = drapeau.match(/^ {6}cle:\n[\s\S]*?^ {8}options:\n([\s\S]*?)^ {6}valeur:/m);
  if (!bloc) throw new Error("liste posable introuvable");
  return [...bloc[1]!.matchAll(/^\s+- "([A-Z0-9_]+)"$/gm)].map((m) => m[1]!);
}
function programmeJq(): string {
  const m = lire.match(/jq -r --argjson cles "\$cles" '\n([\s\S]*?)'\n\s+done/);
  if (!m) throw new Error("programme jq introuvable");
  return m[1]!;
}
function afficher(envs: Array<{ key: string; value: string | null }>): string {
  return execFileSync("jq", ["-r", "--argjson", "cles", JSON.stringify(cles()), programmeJq()], {
    input: JSON.stringify(envs.map((e) => ({ ...e, is_preview: false }))),
    encoding: "utf8",
  });
}
function fichiersSource(dir: string): string[] {
  const sortie: string[] = [];
  for (const nom of readdirSync(dir)) {
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) {
      if (nom !== "__tests__") sortie.push(...fichiersSource(chemin));
    } else if (chemin.endsWith(".ts")) sortie.push(chemin);
  }
  return sortie;
}

const NOUVEAUX_WORKER = ["SEO_INSPECTION_HORS_LISTE_ENABLED", "EXPLORATION_SONDEUR_ROBOTS_ENABLED"];
const NOUVEAU_LES_DEUX = "GOOGLE_INDEXING_API_ENABLED";
const JETONS = ["CLOUDFLARE_ANALYTICS_TOKEN", "PLAUSIBLE_API_KEY"];

describe("coolify-drapeau.yml : trois noms existants ajoutés, une seule fois", () => {
  it.each([...NOUVEAUX_WORKER, NOUVEAU_LES_DEUX])("%s est dans la liste fermée", (cle) => {
    expect(drapeau.match(new RegExp(`^\\s+- "${cle}"$`, "gm"))?.length).toBe(1);
  });
  it("les deux interrupteurs du pilotage se posent sur « worker » seulement", () => {
    for (const cle of NOUVEAUX_WORKER) {
      expect(drapeau).toMatch(
        new RegExp(`\\^\\([^)]*\\b${cle}\\b[^)]*\\)\\$ \\]\\] && \\[ "\\$CIBLE" != "worker" \\]`),
      );
    }
  });
  it("GOOGLE_INDEXING_API_ENABLED se pose sur « les-deux » seulement", () => {
    expect(drapeau).toMatch(
      /\^GOOGLE_INDEXING_API_ENABLED\$ \]\] && \[ "\$CIBLE" != "les-deux" \]/,
    );
  });
});

describe("coolify-lire-drapeaux.yml : liste fermée complétée", () => {
  /** Noms en toutes lettres (pas seulement `env.X` : un nom passé en chaîne ou en constante compte). */
  function nomsDuCode(): Set<string> {
    const lus = new Set<string>();
    for (const f of fichiersSource("src/server/seo-pilotage")) {
      for (const m of readFileSync(f, "utf8").matchAll(
        /\b([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*_ENABLED|CONTENT_PILOTAGE_ALERTES|CONTENT_PILOTAGE_SEO)\b/g,
      ))
        lus.add(m[1]!);
    }
    return lus;
  }
  it("lit chaque interrupteur du pilotage SEO que le code lit", () => {
    const lus = nomsDuCode();
    expect(lus.size).toBeGreaterThan(15);
    lus.delete("EN_LOCALE_ENABLED"); // posable, mais lu par le site : hors de la lecture du pilotage
    const manquants = [...lus].filter((c) => !cles().includes(c));
    expect(manquants).toEqual([]);
  });
  it("chaque interrupteur que le code lit se POSE aussi (liste de coolify-drapeau.yml)", () => {
    const manquants = [...nomsDuCode()].filter((c) => !posables().includes(c));
    expect(manquants).toEqual([]);
  });
  it.each([...NOUVEAUX_WORKER, NOUVEAU_LES_DEUX, "CONTENT_PILOTAGE_SEO", "GSC_APPARENCES_ENABLED"])(
    "%s est lisible",
    (cle) => {
      expect(cles()).toContain(cle);
    },
  );
  it("aucun doublon dans la liste", () => {
    expect(new Set(cles()).size).toBe(cles().length);
  });
  it.each(JETONS)("🔴 %s : présent / absent seulement, jamais la valeur", (jeton) => {
    expect(cles()).toContain(jeton);
    const present = afficher([{ key: jeton, value: "SENTINELLE-JETON-1234" }]);
    expect(present).not.toContain("SENTINELLE");
    expect(present).toContain(`${jeton} = présent`);
    expect(afficher([])).toContain(`${jeton} = absent`);
  });
  it("une valeur true/false s'affiche, rien d'autre", () => {
    const sortie = afficher([
      { key: "SEO_INSPECTION_HORS_LISTE_ENABLED", value: "true" },
      { key: "GOOGLE_INDEXING_API_ENABLED", value: "SENTINELLE" },
    ]);
    expect(sortie).toContain("SEO_INSPECTION_HORS_LISTE_ENABLED = true");
    expect(sortie).not.toContain("SENTINELLE");
  });
});

describe("R37 décrit les interrupteurs ajoutés", () => {
  it.each(NOUVEAUX_WORKER)("%s est au tableau, cible worker", (cle) => {
    expect(runbook).toMatch(new RegExp(`^\\|\\s*\`${cle}\`\\s*\\|\\s*worker\\s*\\|`, "m"));
  });
  it("GOOGLE_INDEXING_API_ENABLED est au tableau, cible les-deux", () => {
    expect(runbook).toMatch(
      new RegExp(`^\\|\\s*\`${NOUVEAU_LES_DEUX}\`\\s*\\|\\s*les-deux\\s*\\|`, "m"),
    );
  });
});
