/** Lien « À lire aussi » d'une page de cas enrichie vers un article du blog (`liens.article`). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _p, ...reste }: Record<string, unknown>) => (
    <a href={String(href)} {...reste}>
      {children as React.ReactNode}
    </a>
  ),
}));

import { PageCas } from "@/app/[locale]/cas-concrets/_v2027/PageCas";
import { articleLie } from "@/lib/cas-concrets/articles-lies";
import { tousLesCas } from "@/lib/cas-concrets/chargeur";
import { enrichiParId } from "@/lib/cas-concrets/chargeur-enrichis";
import { avecTextesReecrits } from "@/lib/cas-concrets/enrichi";

const DOSSIER = path.resolve(__dirname, "../../../../../content/articles-manuels");
const dates = { publication: "2027-01-12", modification: "2027-01-12" };

const rendre = (article: string | null) => {
  const modele = enrichiParId("AA-09")!;
  const enrichi = { ...modele, liens: { ...modele.liens, article } };
  const cas = avecTextesReecrits(
    tousLesCas().find((c) => c.id === "AA-09")!,
    enrichi,
  );
  return renderToStaticMarkup(
    <PageCas cas={cas} enrichi={enrichi} dates={dates} proches={[]} />,
  ).replace(/&#x27;/g, "'");
};

describe("lien vers un article du blog", () => {
  it("slug connu : le lien porte l'adresse de l'article et son titre", () => {
    const html = rendre("recruter-ou-se-faire-accompagner-ia-pme");
    expect(html).toMatch(
      /À lire aussi\u00a0: <a href="\/fr\/blog\/recruter-ou-se-faire-accompagner-ia-pme" class="cc-lien">Recruter ou se faire accompagner pour l'IA en PME \?<\/a>/,
    );
    expect(html).not.toMatch(/<h2[^>]*>[^<]*À lire aussi/);
  });

  it.each([null, "slug-inconnu", "constructor"])("%s : rien", (slug) => {
    const html = rendre(slug);
    expect(html).not.toContain("À lire aussi");
    expect(html).not.toContain("/fr/blog/");
  });

  // Liste fermée : un article ajouté au dossier sans être cité par un cas ne doit pas faire rougir ce test.
  it.each([
    "accompagnement-ia-pme-dans-la-duree",
    "agence-ia-consultant-ou-cabinet-pme",
    "entreprises-accompagnement-ia-tpe-pme-gestion",
    "former-equipes-ia-ou-faire-automatiser",
    "questions-prestataire-ia-avant-de-signer",
    "recruter-ou-se-faire-accompagner-ia-pme",
    "risques-automatiser-ia-petite-entreprise",
  ])("la table reprend le titre du fichier de %s", (slug) => {
    const fichier = readFileSync(path.join(DOSSIER, `${slug}.json`), "utf8");
    const { title } = JSON.parse(fichier) as { title: string };
    expect(articleLie(slug)).toEqual({ href: `/fr/blog/${slug}`, titre: title });
  });
});
