/** PR S2 — garde-fous statiques : arbre article-v2 retiré, messages alignés, en-tête du site intact. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GABARITS_ARTICLE } from "@/server/content-gen/blog/gabarits";
import { CODES_MESSAGES_GABARITS, chargerMessagesGabarits } from "@/i18n/messages-gabarits";

const RACINE = process.cwd();
const lire = (rel: string) => fs.readFileSync(path.join(RACINE, rel), "utf-8");

describe("gabarits d'articles : l'arbre article-v2 est retiré", () => {
  it("les huit gabarits du blog sont dans _v2027, avec leur feuille", () => {
    for (const code of GABARITS_ARTICLE) {
      expect(
        fs.existsSync(path.join(RACINE, `src/app/[locale]/blog/_v2027/gabarits/${code}.tsx`)),
      ).toBe(true);
      expect(
        fs.existsSync(path.join(RACINE, `public/refonte/pages/blog-gabarit-${code}.css`)),
      ).toBe(true);
    }
  });

  it("globals.css n'importe AUCUNE feuille d'article (PLAN §15.7) et n'a reçu aucun jeton", () => {
    const css = lire("src/app/globals.css");
    expect(css).not.toContain("article-v2");
    expect(css).not.toContain("--article-");
  });
});

type Json = Record<string, unknown>;
function aplatir(o: Json, prefixe = ""): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? aplatir(v as Json, `${prefixe}${k}.`)
      : [`${prefixe}${k}`],
  );
}

describe("messages des gabarits", () => {
  it("un couple fr/en par code, mêmes clés", () => {
    expect(CODES_MESSAGES_GABARITS).toEqual(["commun"]);
    for (const code of CODES_MESSAGES_GABARITS) {
      const fr = JSON.parse(lire(`src/messages/gabarits/${code}.fr.json`)) as Json;
      const en = JSON.parse(lire(`src/messages/gabarits/${code}.en.json`)) as Json;
      expect(aplatir(en).sort(), code).toEqual(aplatir(fr).sort());
    }
  });

  it("le chargeur fusionne tous les fichiers sous articleGabarits, par langue", async () => {
    for (const langue of ["fr", "en"]) {
      const m = (await chargerMessagesGabarits(langue)) as { articleGabarits: Json };
      expect(Object.keys(m.articleGabarits).sort()).toEqual([...CODES_MESSAGES_GABARITS].sort());
    }
    const fr = (await chargerMessagesGabarits("fr")) as { articleGabarits: { commun: Json } };
    const en = (await chargerMessagesGabarits("en")) as { articleGabarits: { commun: Json } };
    expect(fr.articleGabarits.commun.reponseDirecte).toBe("En bref");
    expect(en.articleGabarits.commun.reponseDirecte).toBe("In brief");
  });
});

describe("textes des gabarits : mots interdits et typographie", () => {
  const INTERDITS =
    /grenoble|prix|frais de déplacement|témoignage|avocat|réserv|€|\d\s?(euros?|eur)\b/i;
  const textes = (o: unknown): string[] =>
    typeof o === "string"
      ? [o]
      : Array.isArray(o)
        ? o.flatMap(textes)
        : o && typeof o === "object"
          ? Object.values(o).flatMap(textes)
          : [];
  it.each(["fr", "en"])("aucun mot interdit dans les messages (%s)", (langue) => {
    for (const code of CODES_MESSAGES_GABARITS) {
      const d = JSON.parse(lire(`src/messages/gabarits/${code}.${langue}.json`));
      for (const t of textes(d)) expect(t, `${code}.${langue}`).not.toMatch(INTERDITS);
    }
  });
  it("l'apostrophe est typographique (’) et l'espace avant « ? » est insécable en français", () => {
    for (const code of CODES_MESSAGES_GABARITS) {
      const d = JSON.parse(lire(`src/messages/gabarits/${code}.fr.json`));
      for (const t of textes(d)) {
        expect(t, t).not.toContain("'");
        expect(t, t).not.toMatch(/ [?!;:]/);
      }
    }
  });
});

describe("photos de repli (retirées, charte v3.4)", () => {
  it("aucune photo `axion-ia-photo-*` n'est référencée par la table des gabarits", () => {
    const table = lire("src/lib/blog/photos-repli.ts");
    expect(table.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")).not.toContain("axion-ia-photo-");
  });
});

describe("en-tête du site intact", () => {
  it("aucun fichier de src/components/nav/ modifié, sauf Breadcrumbs.tsx et l’arbre v2027", async () => {
    const { execSync } = await import("node:child_process");
    let diff = "";
    try {
      diff = execSync("git diff --name-only origin/main...HEAD -- src/components/nav/", {
        encoding: "utf-8",
      });
    } catch {
      return; // pas de référence git (clone superficiel) : contrôlé par la revue
    }
    const touches = diff.split("\n").filter(Boolean);
    // `nav/v2027/` est l’arbre de la refonte, éteint tant que la page reste « ancienne ».
    const autorise = (f: string) =>
      f.endsWith("Breadcrumbs.tsx") || f.startsWith("src/components/nav/v2027/");
    expect(touches.filter((f) => !autorise(f))).toEqual([]);
  });
});

describe("exigences du chantier verrouillées", () => {
  it("encart vidéo v2 : ni lecteur ni iframe, mention IA conservée", () => {
    const src = lire("src/components/videos/EncartEnVideo.tsx");
    const v2 = src.slice(src.indexOf("function EncartArticleV2"));
    expect(v2).not.toMatch(/<iframe|<video|VideoObject/);
    expect(v2).toContain("mentionIa(video)");
  });
});
