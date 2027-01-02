/**
 * IMAGES-119 et IMAGES-126 — le plan des images et les données structurées ne disent que ce que l'image montre.
 *
 *  1. Aucun libellé du manifeste ne parle de mission, de client, de preuve, de résultat, de ROI, de temps
 *     gagné, de témoignage ni de « proof social » (Axion-IA.com n'a pas de mission livrée à montrer).
 *  2. Toute image annoncée pour « /cas-concrets » est affichée par la page.
 */
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

// La page lit les réglages des vagues en base : adresse bouchon (contrat `stub.invalid`).
vi.hoisted(() => {
  process.env["DATABASE_URL"] ??= "postgresql://stub:stub@stub.invalid:5432/stub";
});

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _p, ...reste }: Record<string, unknown>) => (
    <a href={String(href)} {...reste}>
      {children as React.ReactNode}
    </a>
  ),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children: React.ReactNode }) => (
    <a href={String(href)}>{children}</a>
  ),
  usePathname: () => "/cas-concrets",
  useRouter: () => ({}),
  redirect: () => {},
  getPathname: () => "/fr/cas-concrets",
}));
vi.mock("next-intl/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl/server")>()),
  setRequestLocale: () => {},
}));

import Page from "@/app/[locale]/cas-concrets/page";
import { getPageImages, PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";

const INTERDITS: ReadonlyArray<RegExp> = [
  /\bmissions?\b/i,
  /\bassignments?\b/i,
  /\bclients?\b/i,
  /\bpreuves?\b/i,
  /\bproofs?\b/i,
  /\brésultats?\b/i,
  /\bresults?\b/i,
  /\bmesuré/i,
  /\bmeasured\b/i,
  /\bdocumented\b/i,
  // IMAGES-126 : ni chiffre de gain, ni temps rendu, ni témoignage, ni formule refusée.
  /\bROI\b/i,
  /retrouve du temps/i,
  /regaining time/i,
  /time freed/i,
  /hours returned/i,
  /témoignage/i,
  /testimonial/i,
  /vrais dossiers/i,
  // IMAGES-131 : formule qui ne s'écrit plus.
  /un seul interlocuteur/i,
  /single point of contact/i,
];

/** Emplois relus et légitimes : [page, champ, extrait exact retiré avant le contrôle]. */
const ADMIS: ReadonlyArray<readonly [string, string, string]> = [
  // Texte écrit dans l'infographie.
  ["/audit", "altFr", "du cadrage de la mission"],
  // Critère du référentiel Qualiopi, pas un résultat obtenu.
  ["/certification-qualiopi", "nameFr", "évaluation des résultats"],
  ["/certification-qualiopi", "nameEn", "results assessment"],
  // Condition de l'offre : « à la demande du client ».
  ["/implementation/no-code", "altEn", "on client request only"],
  // La méthode s'applique dans l'entreprise : aucune mission passée n'est citée (à trancher).
  ["/methodologie", "nameFr", "chez le client"],
  ["/methodologie", "nameEn", "on the client's own ground"],
  // Ce que l'offre produit (la qualité des données est écrite), pas un résultat passé.
  ["/implementation/structuration", "altEn", "documented quality"],
  // Ce que l'audit chiffrera chez l'entreprise : ni chiffre, ni résultat déjà obtenu.
  // Le texte vient de `content/faq/faq-images.ts`, affiché par la FAQ.
  ["/faq/par-thematique/audit", "altEn", "quantify the ROI"],
  // Déroulé d'une future mission (FAQ « déroulement »).
  ["/faq/par-thematique/process", "altEn", "how an AI mission unfolds"],
  // La photo montre un commerçant et la personne qu'il sert.
  ["/memo-isere", "altFr", "servant un client"],
  // Prospects à démarcher par le commercial recruté.
  ["/memo-isere", "nameFr", "clients à démarcher"],
  // Flyer dessiné : « Clients perdus » est le sujet traité, ni un client ni un résultat montrés.
  ["/affiches-ia", "nameFr", "Flyer Clients perdus : vos bons clients s’en vont"],
  ["/affiches-ia", "nameEn", "Flyer Clients perdus : vos bons clients s’en vont"],
  ["/affiches-ia", "altFr", "Flyer Clients perdus : un tableau de fiches clients"],
  ["/affiches-ia", "altEn", "Flyer Clients perdus : un tableau de fiches clients"],
  // Mots écrits dans le dessin : la réponse à un client, préparée par l'IA.
  ["/catalogue", "altFr", "réponse client et devis"],
  ["/catalogue", "altEn", "réponse client et devis"],
];

const CHAMPS = ["nameFr", "nameEn", "altFr", "altEn"] as const;

describe("libellés d'images : ni mission, ni client, ni preuve, ni résultat", () => {
  it("aucun libellé du manifeste ne porte un de ces mots", () => {
    const fautes: string[] = [];
    for (const page of PAGE_IMAGES_MANIFEST) {
      for (const image of page.images) {
        for (const champ of CHAMPS) {
          const texte = ADMIS.filter(([p, c]) => p === page.path && c === champ).reduce(
            (t, [, , extrait]) => t.replace(extrait, ""),
            image[champ],
          );
          if (INTERDITS.some((re) => re.test(texte))) {
            fautes.push(`${page.path} ${champ} : ${image[champ]}`);
          }
        }
      }
    }
    expect(fautes).toEqual([]);
  });
});

describe("/cas-concrets : on n'annonce que ce que la page affiche", () => {
  it("chaque image annoncée est dans le rendu de la page", async () => {
    // Base bouchon (ADR 0026) : la page rend le plancher du code, sans lire la base.
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    const element = await Page({ params: Promise.resolve({ locale: "fr" }) });
    const html = renderToStaticMarkup(element as ReactElement);
    expect(html).toContain('data-page="cas-concrets"');
    // Seules les balises <img> comptent : une adresse dans les données structurées n'affiche rien.
    const affichees = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => decodeURIComponent(m[0]));
    const absentes = getPageImages("/cas-concrets")
      .map((image) => image.src)
      .filter((src) => !affichees.some((balise) => balise.includes(src)));
    expect(absentes).toEqual([]);
    vi.unstubAllEnvs();
  });
});
