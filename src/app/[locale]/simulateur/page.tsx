// Variante TUNNEL du simulateur de gains (`/[locale]/simulateur`).
//
// Même moteur, même rapport que `/roi` — mais sans en-tête, sans pied de page,
// sans maillage interne et sans FAQ. Un visiteur venu d'une publicité a une
// seule chose à faire ici : répondre, voir son résultat, demander la suite.
//
// Tout le contenu éditorial (mode d'emploi, hypothèses détaillées, secteurs,
// villes, FAQ) reste sur `/roi`, qui est la page canonique et la seule
// indexée. Cette page-ci est `noindex` (cf. `layout.tsx`) et retirée du
// sitemap (cf. `EXCLUDED_FROM_INDEX` dans `app/sitemap.ts`).
//
// Server Component pur ; seul `SimulatorFlow` porte du JS.

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { routing, type Locale } from "@/i18n/routing";
import { isEnLocaleDisabled } from "@/lib/i18n/en-to-fr-redirect";
import { Container } from "@/components/layout/Container";
import { SimulatorFlow } from "@/components/roi/v2/SimulatorFlow";
import { decodeAnswers, REPORT_QUERY_PARAM, ROI_QUERY_PARAM } from "@/lib/roi/encode";
import { AUTOMATABLE_TASKS } from "@/content/roi/model/tasks";
import { pageNouvelle } from "@/lib/refonte/choix";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export const revalidate = 3600;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const isFr = locale === "fr";
  return {
    // `{ absolute }` : le titre porte DÉJÀ la marque, et le layout racine
    // applique `title.template = "%s · Axion-IA.com"` — sans ce bypass le SERP
    // affichait « … · Axion-IA.com · Axion-IA.com » (GEO-057).
    title: {
      absolute: isFr
        ? "Quelles tâches automatiser en premier ? · Axion-IA.com"
        : "Which tasks to automate first? · Axion-IA.com",
    },
    description: isFr
      ? "Dix questions, un rapport nominatif : vos premières tâches à automatiser, le temps et l'argent récupérables, la feuille de route."
      : "Ten questions, a tailored report: your first tasks to automate, the time and money recoverable, the roadmap.",
    // GEO-138 — canonical auto-référent EXPLICITE. Le layout ne fuite plus son
    // `alternates` : sans ce bloc la page n'annoncerait plus rien du tout, alors
    // qu'elle reçoit du trafic payant. EN désactivé (301→FR) → toujours FR.
    alternates: {
      canonical: isEnLocaleDisabled() ? "/fr/simulateur" : `/${locale}/simulateur`,
    },
    // Le layout porte déjà `noindex`. Répété ici pour que la règle survive à un
    // éventuel déplacement du fichier.
    robots: { index: false, follow: false },
  };
}

export default async function SimulateurFunnelPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Refonte 2027 : nouveau corps (serveur seulement) si la clé vaut « nouvelle » ou en aperçu admin. L'ancien code suit, inchangé.
  if (await pageNouvelle("simulateur-tunnel", locale)) {
    const { CorpsTunnel2027 } = await import("./_v2027/CorpsTunnel");
    return <CorpsTunnel2027 searchParams={searchParams} />;
  }
  const loc = locale as Locale;
  const isFr = loc === "fr";

  const sp = await searchParams;
  const rawDiagnostic = typeof sp[ROI_QUERY_PARAM] === "string" ? sp[ROI_QUERY_PARAM] : null;
  const initialAnswers = decodeAnswers(rawDiagnostic);
  const initialShowReport = sp[REPORT_QUERY_PARAM] === "1" && initialAnswers !== null;

  return (
    <div className="axion-vsl-shell bg-vsl min-h-screen">
      <Container className="max-w-2xl px-5 py-8 sm:py-12">
        {/* Marque rendue EXACTEMENT comme sur `/diagnostic` : c'est la seule
            chose qui reste à l'écran d'une page à l'autre, donc le seul repère
            qui dit au visiteur qu'il n'a pas changé de site en cliquant sur la
            publicité. Toute divergence ici se lit comme une redirection
            douteuse. */}
        <p className="text-mocha-fg text-center text-[15px] font-bold tracking-[0.2em] uppercase">
          Axion<span className="text-terracotta-on-mocha">-</span>IA
        </p>
        <h1 className="text-mocha-fg mt-6 text-[28px] leading-[1.12] font-bold tracking-tight text-balance sm:text-[36px]">
          {isFr ? (
            <>
              Quelles tâches votre entreprise{" "}
              <em className="text-terracotta-on-mocha not-italic">doit automatiser</em> en premier ?
            </>
          ) : (
            <>
              Which tasks should your company{" "}
              <em className="text-terracotta-on-mocha not-italic">automate</em> first?
            </>
          )}
        </h1>
        {/* Introduction volontairement COURTE. La version longue repoussait la
            première question sous la ligne de flottaison au mobile — sur une
            page de tunnel, tout ce qui précède la première question est du
            temps pendant lequel on peut perdre le visiteur. Le détail du modèle
            est reporté sous le questionnaire, où il rassure ceux qui le
            cherchent sans retarder ceux qui veulent commencer. */}
        <p className="text-mocha-fg-muted mt-3 text-[16px] leading-relaxed text-pretty">
          {isFr
            ? "Une dizaine de questions sur vos volumes réels. Trois minutes, sans inscription."
            : "A dozen questions about your real volumes. Three minutes, no sign-up."}
        </p>

        {/* Le simulateur hérite de l'habillage sombre par `tone="dark"` : mêmes
            composants que sur `/roi`, seules les variables de `.sim-scope`
            changent. */}
        <div className="border-border-on-mocha bg-mocha/40 mt-6 rounded-3xl border p-5 sm:p-8">
          <SimulatorFlow
            locale={loc}
            initialAnswers={initialAnswers}
            initialShowReport={initialShowReport}
            funnel
            tone="dark"
          />
        </div>

        <p className="text-mocha-fg-muted mt-8 flex items-start gap-2 text-[13px] leading-relaxed">
          <ShieldCheck
            aria-hidden="true"
            className="text-terracotta-on-mocha mt-0.5 h-4 w-4 shrink-0"
          />
          <span>
            {isFr
              ? `Modèle ouvert : ${AUTOMATABLE_TASKS.length} tâches de référence, chacune avec son temps et la justification de son taux. Rien n'est transmis tant que vous ne le demandez pas.`
              : `Open model: ${AUTOMATABLE_TASKS.length} reference tasks, each with its time and the reasoning behind its rate. Nothing is transmitted unless you ask.`}
          </span>
        </p>

        <p className="text-mocha-fg-muted mt-4 text-center text-[12.5px] leading-relaxed">
          {isFr
            ? "Estimation issue d'un modèle dont les hypothèses sont publiées. Ni un devis, ni un audit, ni un engagement de résultat."
            : "Estimate from a model whose assumptions are published. Neither a quote, nor an audit, nor a performance guarantee."}
        </p>
      </Container>
    </div>
  );
}
