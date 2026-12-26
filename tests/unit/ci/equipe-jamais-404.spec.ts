/**
 * Garde des codes HTTP sous `/fr/equipe/<slug>`.
 *
 * Décision du 22/12/2026, qui remplace celle du 20/12 (« jamais de 404 ») :
 *  - une adresse d'équipe qui n'a JAMAIS été en ligne répond 404, sous-page `/contact` comprise ;
 *  - une adresse qui a été en ligne (fiche publiée OU page provisoire mise en ligne) garde sa redirection 307
 *    vers le formulaire, même retirée, éteinte ou effacée : jamais de 404, jamais de redirection permanente.
 *
 * Compromis accepté : le code HTTP distingue donc « a existé » (307) de « n'a jamais existé » (404). Il ne dit
 * rien du motif du retrait, et les adresses en ligne étaient déjà publiques.
 *
 * Ce que la garde tient : `notFound()` n'est appelé que pour la locale ou pour `null` (jamais en ligne), rendu par
 * `resoudreFicheEquipe`. Les cas « a été en ligne » sont testés dans `src/lib/equipe/__tests__/collaborateurs.spec.ts`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const EQUIPE = join(RACINE, "src/app/[locale]/equipe");

function lignes(f: string): string[] {
  return readFileSync(join(EQUIPE, f), "utf8").split("\n");
}

function tous(dossier: string): string[] {
  return readdirSync(dossier).flatMap((n) => {
    const c = join(dossier, n);
    return statSync(c).isDirectory() ? tous(c) : [c];
  });
}

/** Lignes qui appellent `notFound()`, sans leur commentaire de fin (il ne prouve rien). */
function appelsNotFound(f: string): string[] {
  return lignes(f)
    .filter((l) => /\bnotFound\(\)/.test(l))
    .map((l) => l.replace(/\/\/.*$/, "").trim());
}

const TESTE_LA_LOCALE = /^if \(.*\blocale\b.*\) notFound\(\);$/;

describe("décision du 22/12 : 404 pour une adresse jamais en ligne, 307 pour une adresse qui l'a été", () => {
  it.each([
    ["[slug]/page.tsx", "if (!resolu) notFound();"],
    ["[slug]/contact/page.tsx", "if (!lecture) notFound();"],
  ])(
    "%s : notFound() pour la locale, et une seule fois pour l'adresse jamais en ligne",
    (f, seul) => {
      const autres = appelsNotFound(f).filter((l) => !TESTE_LA_LOCALE.test(l));
      expect(autres).toEqual([seul]);
    },
  );

  it("aperçu signé : notFound() pour la locale seulement", () => {
    const appels = appelsNotFound("[slug]/apercu/page.tsx");
    expect(appels.length).toBeGreaterThan(0);
    for (const l of appels) expect(l).toMatch(TESTE_LA_LOCALE);
  });

  it("sous-page de contact : `null` seulement pour la locale ou une adresse non résolue ; une panne renvoie", () => {
    const source = readFileSync(join(EQUIPE, "[slug]/contact/page.tsx"), "utf8");
    const nuls = source.split("\n").filter((l) => /\breturn null;/.test(l) && /^ {2}if/.test(l));
    expect(nuls.map((l) => l.trim())).toEqual([
      'if (!hasLocale(routing.locales, locale) || locale !== "fr") return null;',
      "if (!resolu) return null;",
    ]);
    expect(source).not.toMatch(/resoudreFicheEquipe\(slug\)\.catch\(\(\) => null\)/);
  });

  it("la sous-page de contact ne porte jamais de redirection permanente", () => {
    expect(readFileSync(join(EQUIPE, "[slug]/contact/page.tsx"), "utf8")).not.toContain(
      "permanentRedirect",
    );
  });

  it("aucun not-found.tsx sous equipe", () => {
    expect(tous(EQUIPE).filter((f) => /not-found\.tsx$/.test(f))).toEqual([]);
    expect(existsSync(join(EQUIPE, "[slug]/not-found.tsx"))).toBe(false);
  });

  it("aucun loading.tsx sous equipe (la redirection doit partir en en-tête HTTP)", () => {
    expect(tous(EQUIPE).filter((f) => /loading\.tsx$/.test(f))).toEqual([]);
  });

  it("aucun .delete( dans les fichiers du renvoi", () => {
    for (const f of ["src/lib/equipe/repli-fiche-regles.ts", "src/lib/equipe/repli-fiche.ts"])
      expect(readFileSync(join(RACINE, f), "utf8")).not.toMatch(/\.delete\(|\.deleteMany\(/);
  });
});
