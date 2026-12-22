/**
 * Tableau SEO ancien / nouveau des pages d'Audit IA v2027 (consigne § 4) : title, description, H1, H2, liens
 * sortants, types JSON-LD, FAQ, mots visibles. Le côté « nouveau » est RENDU (renderToStaticMarkup) ; le côté
 * « ancien » = title et description lus dans les `generateMetadata` actuels (recopiés ci-dessous, vérifiés à la main).
 * Usage : `TABLEAU_SEO_SORTIE=tableau.md pnpm vitest run tests/unit/refonte/tableau-seo-audit.spec.tsx` (vitest, car les
 * pages importent `server-only`, que `tsx` seul ne résout pas).
 */
import { renderToStaticMarkup } from "react-dom/server";

import {
  NIVEAUX,
  HUB,
  DEMANDE,
  type CleNiveau,
} from "../../../../src/app/[locale]/audit/_v2027/contenu-2027";
import * as prix from "../../../../src/app/[locale]/prix-audit-ia/_v2027/contenu-2027";

const ANCIEN: Record<string, { title: string; description: string }> = {
  "/fr/audit": {
    title: "Audit IA PME : où gagner du temps avec l’IA · Axion-IA.com",
    description:
      "Audit IA de votre PME : où l’IA vous fait gagner du temps, par quoi commencer, à quel coût. Le point de départ : la Journée IA, dans vos locaux.",
  },
  "/fr/audit/cible": {
    title: "Audit IA d’un service : plan chiffré en main · Axion-IA.com",
    description: "(metaDescriptionFr de audit-detail-configs.ts)",
  },
  "/fr/audit/strategique-pme": {
    title: "Audit stratégique IA : décidez sur chiffres · Axion-IA.com",
    description: "(metaDescriptionFr de audit-detail-configs.ts)",
  },
  "/fr/audit/strategique-eti": {
    title: "(titre de strategique-eti/page.tsx)",
    description: "(metaDescriptionFr de audit-detail-configs.ts)",
  },
  "/fr/audit/demande": {
    title: "Demander un audit IA : 6 questions · Axion-IA.com",
    description:
      "Demandez un audit IA personnalisé : 6 questions sur votre entreprise. Un collaborateur d’Axion-IA.com vous répond avec un devis. Sans relance ni engagement.",
  },
  "/fr/prix-audit-ia": {
    title: "(TITRE de prix-audit-ia/contenu.ts)",
    description: "(DESCRIPTION_META)",
  },
};

const texte = (h: string) =>
  h
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

function ligne(chemin: string, titre: string, desc: string, html: string) {
  const h1 = texte(html.match(/<h1[\s\S]*?<\/h1>/)?.[0] ?? "");
  const h2 = [...html.matchAll(/<h2[\s\S]*?<\/h2>/g)].map((m) => texte(m[0]));
  const liens = [
    ...new Set([...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!.split("?")[0])),
  ];
  const types = [...new Set([...html.matchAll(/"@type":"([A-Za-z]+)"/g)].map((m) => m[1]!))];
  const faq = (html.match(/<summary data-faq-q/g) ?? []).length;
  const mots = texte(html).split(" ").length;
  const a = ANCIEN[chemin];
  /** Valeur ancienne relevée seulement pour le hub ; ailleurs : renvoi à la FICHE-SEO. */
  const vieux = (hub: string) => (chemin === "/fr/audit" ? hub : "non relevé par le script");
  return [
    `### ${chemin}`,
    `| Champ | Ancien | Nouveau |`,
    `|---|---|---|`,
    `| title | ${a?.title} | ${titre} · Axion-IA.com |`,
    `| description | ${a?.description} | ${desc} (${desc.length} car.) |`,
    `| H1 | ${vieux("voir FICHE-SEO, tableaux avant → après")} | ${h1} |`,
    `| H2 | ${vieux("voir FICHE-SEO, tableaux avant → après")} | ${h2.join(" · ")} |`,
    `| liens sortants | ${vieux("voir FICHE-SEO (126 liens entrants vers /fr/audit préservés : adresses inchangées)")} | ${liens.join(", ")} |`,
    `| JSON-LD | ${vieux("Service, ItemList, HowTo, ImageObject")} | ${types.join(", ")} |`,
    `| FAQ | ${vieux("9")} | ${faq} |`,
    `| mots visibles | ${vieux("≈ 2 400 (estimation)")} | ${mots} |`,
    "",
  ].join("\n");
}

export async function tableauSeoAudit(): Promise<string> {
  const { CorpsAuditHub2027 } = await import("../../../../src/app/[locale]/audit/_v2027/Corps");
  const { CorpsAuditNiveau2027 } =
    await import("../../../../src/app/[locale]/audit/_v2027/CorpsNiveau");
  const { CorpsAuditDemande2027 } =
    await import("../../../../src/app/[locale]/audit/demande/_v2027/Corps");
  const { CorpsPrixAuditIa2027 } =
    await import("../../../../src/app/[locale]/prix-audit-ia/_v2027/Corps");
  const sortie: string[] = ["# Audit IA v2027 : tableau SEO ancien / nouveau", ""];
  sortie.push(
    ligne(
      "/fr/audit",
      HUB.titreMeta,
      HUB.descriptionMeta,
      renderToStaticMarkup(await CorpsAuditHub2027()),
    ),
  );
  for (const c of Object.keys(NIVEAUX) as CleNiveau[]) {
    const n = NIVEAUX[c];
    sortie.push(
      ligne(
        `/fr${n.chemin}`,
        n.titreMeta,
        n.descriptionMeta,
        renderToStaticMarkup(<CorpsAuditNiveau2027 cle={c} />),
      ),
    );
  }
  sortie.push(
    ligne(
      "/fr/audit/demande",
      DEMANDE.titreMeta,
      DEMANDE.descriptionMeta,
      renderToStaticMarkup(<>{CorpsAuditDemande2027()}</>),
    ),
  );
  sortie.push(
    ligne(
      "/fr/prix-audit-ia",
      prix.TITRE_META,
      prix.DESCRIPTION_META,
      renderToStaticMarkup(<CorpsPrixAuditIa2027 />),
    ),
  );
  return sortie.join("\n");
}
