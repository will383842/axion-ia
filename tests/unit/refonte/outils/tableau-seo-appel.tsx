/**
 * Tableau SEO ancien / nouveau du parcours de rendez-vous v2027 (consigne § 4) : title, description, H1, H2, liens
 * sortants, types JSON-LD, FAQ, mots visibles. Le côté « nouveau » est RENDU (renderToStaticMarkup) ; le côté « ancien »
 * est relevé dans `appel/page.tsx` de `main` (title, description, H1, H2, liens, JSON-LD).
 * Usage : `TABLEAU_SEO_SORTIE=tableau.md pnpm vitest run tests/unit/refonte/tableau-seo-appel.spec.tsx`.
 */
import { renderToStaticMarkup } from "react-dom/server";

import * as c from "../../../../src/app/[locale]/appel/_v2027/contenu-2027";
import { CorpsAppel2027 } from "../../../../src/app/[locale]/appel/_v2027/Corps";
import { CorpsReserver2027 } from "../../../../src/app/[locale]/appel/_v2027/Ecrans";

const ANCIEN = {
  title: "Diagnostic IA gratuit : par où commencer · Axion-IA.com",
  description:
    "Vous ne savez plus par où commencer avec l’IA ? Diagnostic IA gratuit de 45 minutes, en visio ou par téléphone : vous repartez avec des pistes concrètes.",
  h1: "Diagnostic IA gratuit : 45 minutes pour savoir par où commencer (écran du choix) ; titre du type après le clic",
  h2: "Calendrier de réservation (invisible) · Comment ça marche (h3) · Vous préférez écrire d’abord ?",
  liens: "/fr/journee-ia, /fr/contact, /fr/appel?rdv=diagnostic",
  jsonld: "Service, BreadcrumbList",
  faq: "0",
};

const texte = (h: string) =>
  h
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

function ligne(chemin: string, titre: string, desc: string, html: string, ancien: boolean): string {
  const h1 = texte(html.match(/<h1[\s\S]*?<\/h1>/)?.[0] ?? "");
  const h2 = [...html.matchAll(/<h2[\s\S]*?<\/h2>/g)].map((m) => texte(m[0]));
  const liens = [
    ...new Set([...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!.split("?")[0])),
  ];
  const types = [...new Set([...html.matchAll(/"@type":"([A-Za-z]+)"/g)].map((m) => m[1]!))];
  const faq = (html.match(/<summary data-faq-q/g) ?? []).length;
  const mots = texte(html).split(" ").length;
  const v = (x: string) => (ancien ? x : "écran sans équivalent : voir `/fr/appel`");
  return [
    `### ${chemin}`,
    "| Champ | Ancien | Nouveau |",
    "|---|---|---|",
    `| title | ${v(ANCIEN.title)} | ${titre} \\| Axion-IA.com |`,
    `| description | ${v(ANCIEN.description)} | ${desc} (${desc.length} car.) |`,
    `| H1 | ${v(ANCIEN.h1)} | ${h1} |`,
    `| H2 | ${v(ANCIEN.h2)} | ${h2.join(" · ") || "aucun"} |`,
    `| liens sortants | ${v(ANCIEN.liens)} | ${liens.join(", ")} |`,
    `| JSON-LD | ${v(ANCIEN.jsonld)} | ${types.join(", ") || "aucun"} |`,
    `| FAQ | ${v(ANCIEN.faq)} | ${faq} |`,
    `| mots visibles | ${v("non relevé")} | ${mots} |`,
    "",
  ].join("\n");
}

export function tableauSeoAppel(): string {
  const jours = [
    {
      dateKey: "2026-12-18",
      slots: [{ startIso: "2026-12-18T09:00:00.000Z", schedulingUrl: "x" }],
    },
  ];
  const ecran1 = (porte: c.Porte) =>
    renderToStaticMarkup(
      <>
        {CorpsAppel2027({
          porte,
          jours,
          parametresCreneau: "rdv=diagnostic",
          suiteDesPortes: "",
          locale: "fr",
        })}
      </>,
    );
  const ecran2 = renderToStaticMarkup(
    <>
      {CorpsReserver2027({
        porte: "rendez-vous",
        debutIso: "2026-12-18T09:00:00.000Z",
        creneau: "Vendredi 18 décembre, 10 h",
        questions: [],
        formats: ["visio", "telephone"],
        action: async () => {},
        locale: "fr",
        champLocale: "locale",
        champLeurre: "website",
        retourAuCalendrier: "/fr/appel",
      })}
    </>,
  );
  return [
    "# Parcours de rendez-vous v2027 : tableau SEO ancien / nouveau",
    "",
    ligne("/fr/appel", c.TITRE_META, c.DESCRIPTION_META, ecran1("rendez-vous"), true),
    ligne(
      "/fr/appel/demande-diagnostic (noindex, canonique /fr/appel)",
      c.TITRE_META,
      c.DESCRIPTION_META,
      ecran1("demande-diagnostic"),
      false,
    ),
    ligne(
      "/fr/appel/reserver (noindex,follow)",
      "Vos coordonnées",
      "(aucune : noindex)",
      ecran2,
      false,
    ),
  ].join("\n");
}
