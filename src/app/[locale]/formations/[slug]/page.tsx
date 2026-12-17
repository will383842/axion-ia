/**
 * Fiche formation publique — indicateur Qualiopi n°1 (11 champs obligatoires).
 *
 * Déploiement phasé légal (ADR Qualiopi §4) :
 *  - Phase A (défaut) : `OF_PUBLIC_DISCLOSURE_ENABLED` absent / ≠ "true" → notFound().
 *  - Phase B : `OF_PUBLIC_DISCLOSURE_ENABLED=true` (réglé Coolify run scope) → page visible.
 *
 * Contrat build ADR 0026 : early-exit si `DATABASE_URL` contient "stub.invalid"
 * (build GitHub Actions sans DB) → notFound() sans instancier Prisma.
 */

import {
  LIBELLE_MODALITE_HYBRIDE,
  libelleModaliteMinuscule,
} from "@/server/qualiopi/documents/libelles-enumerations";
import { EncartEnVideo } from "@/components/videos/EncartEnVideo";
import { videoPourFormation } from "@/server/videos/encarts";
import type { Metadata } from "next";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { notFound, permanentRedirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

import { Container } from "@/components/layout/Container";
import { JsonLd } from "@/components/marketing/JsonLd";
import { buildCourseJsonLd, buildProductMetadata } from "@/lib/seo";
import { routing, type Locale } from "@/i18n/routing";
import { hasLocale } from "next-intl";
import {
  isQualiopiPublicDisclosureEnabled,
  isQualiopiCertificationObtenue,
} from "@/server/qualiopi/config/flag";
import { QualiopiBadge } from "@/components/qualiopi/QualiopiBadge";
import { getPublicFormationBySlug } from "@/server/qualiopi/formations/formations";
import { LEGAL_MENTIONS } from "@/server/qualiopi/legal/legal-mentions";
import { getQualiopiConfig } from "@/server/qualiopi/config/site-settings";
import { getReferentHandicapPublic } from "@/server/qualiopi/config/referent-handicap-public";
import { isRegimeTva, mentionTva, REGIME_TVA_DEFAUT } from "@/server/qualiopi/legal/tva";
import { resolveOffrePriceLabel } from "@/server/qualiopi/offres/pricing-resolver";
import { FORMATIONS_V2, getFormationV2 } from "@/content/formations/catalog-v2";
import { DELAI_ACCES_VALEUR } from "@/content/formations/delai-acces";
import { FormationDetailPage } from "@/components/formations/FormationDetailPage";
import { getResultatsPublicsFormation } from "@/server/qualiopi/indicateurs/resultats-publics-service";
import { TermesGlossaireLies } from "@/components/marketing/TermesGlossaireLies";
import { termesPourOffre } from "@/content/maillage-glossaire";

// ── Dynamisme & ISR ──────────────────────────────────────────────────────────
// ISR `revalidate=3600` (budget Web Vitals Phase B : éviter un appel DB par requête
// → LCP). Le flag `isQualiopiPublicDisclosureEnabled()` est ré-évalué à chaque
// régénération ISR (acceptable : en Phase B le flag est activé de façon permanente ;
// au basculement Phase A→B, la page se rouvre sous ≤1h). dynamicParams=true permet
// les slugs non pré-rendus (générés à la demande puis cachés). [T17.1 — S9]
export const revalidate = 3600;
export const dynamicParams = true;

// ── Params pré-rendus ────────────────────────────────────────────────────────
export async function generateStaticParams() {
  // Catalogue V2 = pages marketing PUBLIQUES/live (décision Will 2026-06-11),
  // rendues sans DB → toujours pré-rendues (les 17 slugs FR), indépendamment du
  // flag Qualiopi. Les fiches DB legacy (divulgation Qualiopi gatée) restent
  // générées à la demande via dynamicParams=true.
  return FORMATIONS_V2.map((f) => ({ slug: f.slugFr }));
}

// ── Metadata ─────────────────────────────────────────────────────────────────
interface PageParams {
  locale: string;
  slug: string;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<PageParams>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  // Catalogue V2 (SSOT) — PUBLIC/live, prioritaire, aucune DB ni flag requis. Le
  // canonical pointe TOUJOURS vers le slugFr (même si on accède via slugEn/id) →
  // consolidation SEO robuste, indépendante de la redirection runtime.
  const cat = getFormationV2(slug);
  if (cat) {
    if (cat.slugFr === slug && (await pageNouvelle("formation-fiche", locale))) {
      return avecApercu(
        "formation-fiche",
        await (await import("../_v2027/meta-2027")).metaFiche2027(slug),
      );
    }
    // Suffixe Qualiopi/finançable — GATED Phase B (claim illégal avant agrément).
    // Flag lu au runtime ; l'ISR régénère la meta en Phase B (sinon suffixe absent).
    const qualiopiSuffix = isQualiopiCertificationObtenue()
      ? " · Certifié Qualiopi, finançable OPCO et France Travail."
      : "";
    return buildProductMetadata({
      locale,
      path: `/formations/${cat.slugFr}`,
      title: cat.metaTitleFr,
      description: `${cat.metaDescriptionFr}${qualiopiSuffix}`,
    });
  }

  // Fiche Qualiopi DB legacy — gatée phase A.
  if (!isQualiopiPublicDisclosureEnabled()) return {};
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return {};
  const f = await getPublicFormationBySlug(slug);
  if (!f) return {};

  const loc = locale as Locale;
  const title = `${f.titre} — Formation IA · Axion-IA.com`;
  const description =
    `Formation professionnelle continue dispensée par Axion-IA.com — ${f.dureeHeures} h, ` +
    `${libelleModaliteMinuscule(f.modalite)}.`;

  return buildProductMetadata({
    locale: loc,
    path: `/formations/${slug}`,
    title,
    description,
  });
}

// ── Helpers d'affichage ──────────────────────────────────────────────────────

/** Libellé modalité de formation (indicateur 1 — modalités). */
function modaliteLabel(modalite: "presentiel" | "distanciel" | "hybride"): string {
  const MAP: Record<typeof modalite, string> = {
    presentiel: "Présentiel (sur site)",
    distanciel: "À distance (FOAD)",
    hybride: LIBELLE_MODALITE_HYBRIDE,
  };
  return MAP[modalite] ?? modalite;
}

/** Durée ISO 8601 pour JSON-LD Course (ex. 14 h → "PT14H"). */
function iso8601Duration(heures: number): string {
  return `PT${heures}H`;
}

// ── Types défensifs pour champs Json Prisma ──────────────────────────────────

// objectifsPedagogiques — peut être string[] ou { verbe?; description? }[]
type ObjectifItem = string | { verbe?: string; description?: string };

// indicateursPublies — tableau d'indicateurs de résultats publiés (off.1/2)
type IndicateurPublie = {
  libelle: string;
  valeur: number;
  unite: string;
  annee: number;
};

function renderObjectif(item: ObjectifItem, idx: number): React.ReactNode {
  if (typeof item === "string") {
    return (
      <li key={idx} className="text-fg-soft flex items-start gap-2.5 text-[15px] leading-relaxed">
        <span
          aria-hidden="true"
          className="bg-terracotta mt-2 inline-block h-1.5 w-1.5 shrink-0 rounded-full"
        />
        <span>{item}</span>
      </li>
    );
  }
  return (
    <li key={idx} className="text-fg-soft flex items-start gap-2.5 text-[15px] leading-relaxed">
      <span
        aria-hidden="true"
        className="bg-terracotta mt-2 inline-block h-1.5 w-1.5 shrink-0 rounded-full"
      />
      <span>
        {item.verbe ? <strong className="text-fg font-semibold">{item.verbe} </strong> : null}
        {item.description ?? ""}
      </span>
    </li>
  );
}

// ── Section UI helper ─────────────────────────────────────────────────────────
function SectionBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-border rounded-2xl border bg-white p-6 sm:p-8">
      <h2 className="text-fg mb-4 text-lg leading-tight font-semibold tracking-tight">{title}</h2>
      {children}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default async function FormationSlugPage({ params }: { params: Promise<PageParams> }) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  // Catalogue V2 (SSOT) — PUBLIC/live (décision Will 2026-06-11), prioritaire,
  // aucune DB ni flag requis (rend même sous stub.invalid). Canonique = slugFr :
  // un accès via slugEn/id redirige en 308 vers le slugFr (anti-doublon GSC +
  // link-equity consolidé sur l'URL canonique, jamais un soft-404).
  const cat = getFormationV2(slug);
  if (cat) {
    if (cat.slugFr !== slug) permanentRedirect(`/${locale}/formations/${cat.slugFr}`);
    if (await pageNouvelle("formation-fiche", locale)) {
      const { CorpsFormationFiche2027 } = await import("../_v2027/CorpsFiche");
      return <CorpsFormationFiche2027 slug={slug} />;
    }
    // Référent handicap NOMMÉ et JOIGNABLE (ind. 26) — seule lecture de config
    // de cette branche, et elle ne peut pas échouer : sous stub.invalid (build)
    // ou DB indisponible, repli générique, repeuplé par l'ISR.
    // Indicateurs de résultats (ind. 2) — comptes lus en base pour CETTE
    // formation (rattachement par slug, `Formation.slug` @unique), affichés
    // seulement si la console a posé `indicateursPubliesAt` ET qu'au moins une
    // session est réalisée. Ne lève jamais ; sous stub.invalid (build) : `null`,
    // aucun bloc, et l'ISR (`revalidate` ci-dessus) repeuple en production.
    const [referentHandicap, resultats] = await Promise.all([
      getReferentHandicapPublic(),
      getResultatsPublicsFormation(cat.slugFr),
    ]);
    // Encart « En vidéo » (ADR 0070) : soumis au drapeau de divulgation OF — `null` sans lui.
    const videoEncart = await videoPourFormation();
    return (
      <>
        <FormationDetailPage
          formation={cat}
          locale={locale as Locale}
          referentHandicap={referentHandicap}
          resultats={resultats}
        />
        <TermesGlossaireLies locale={locale} termes={termesPourOffre("formation", cat.slugFr)} />
        <EncartEnVideo theme="formations-ia" video={videoEncart} />
      </>
    );
  }

  // Sinon : fiche Qualiopi DB legacy — gatée phase A (divulgation Qualiopi).
  if (!isQualiopiPublicDisclosureEnabled()) {
    notFound();
  }
  // Contrat build ADR 0026 — stub.invalid → notFound().
  if (process.env.DATABASE_URL?.includes("stub.invalid")) {
    notFound();
  }
  const f = await getPublicFormationBySlug(slug);
  if (!f) notFound();
  const referentHandicap = await getReferentHandicapPublic();

  const prixLabel = resolveOffrePriceLabel(f.offreSite.tierId, locale === "en" ? "en" : "fr");

  // 🔴 Audit certification 2026-07-26 (F25). Ces pages affirmaient « Exonérée de
  // TVA (art. 261-4-4° CGI) » en dur, sur les 22 formations du catalogue, alors
  // que `regime_tva` vaut « assujetti » en production. L'exonération 261-4-4°
  // suppose l'attestation DREETS (Cerfa 3511) ; l'annoncer publiquement sans la
  // détenir est une affirmation commerciale fausse — et un prix annoncé hors
  // taxes sans TVA due engage sur le montant final.
  //
  // `mentionTva` rend `null` pour le régime assujetti : aucune mention à porter,
  // ce qui est correct — un prix HT assujetti n'appelle pas de mention spéciale.
  const regimeTvaConfig = await getQualiopiConfig("regime_tva");
  const mentionTvaPublique = mentionTva(
    isRegimeTva(regimeTvaConfig) ? regimeTvaConfig : REGIME_TVA_DEFAUT,
  );

  // Modalités : fusion modalite Formation + modalites[] OffreSite.
  const modalitesOffreSite: string[] = Array.isArray(f.offreSite.modalites)
    ? f.offreSite.modalites
    : [];
  const modalitesDisplay =
    modalitesOffreSite.length > 0 ? modalitesOffreSite.join(", ") : modaliteLabel(f.modalite);

  // Objectifs pédagogiques (Json → tableau défensif).
  const objectifs: ObjectifItem[] = Array.isArray(f.objectifsPedagogiques)
    ? (f.objectifsPedagogiques as ObjectifItem[])
    : [];

  // Indicateurs de résultats publiés (off.1/2 Qualiopi — Json → tableau défensif).
  const indicateursPublies: IndicateurPublie[] = Array.isArray(f.indicateursPublies)
    ? (f.indicateursPublies as IndicateurPublie[])
    : [];

  // JSON-LD Course (indicateur 1 + AEO Google AI Overviews).
  const courseJsonLd = buildCourseJsonLd({
    locale,
    path: `/formations/${slug}`,
    name: f.titre,
    description: f.offreSite.promessePrincipaleFr,
    courseMode:
      f.modalite === "presentiel"
        ? ["Onsite"]
        : f.modalite === "distanciel"
          ? ["Online"]
          : ["Onsite", "Online"],
    duration: iso8601Duration(f.dureeHeures),
    audienceType: f.offreSite.publicViseFr,
    about: "Formation professionnelle IA opérationnelle — Axion-IA.com",
  });

  const videoEncart = await videoPourFormation();

  return (
    <>
      <JsonLd data={courseJsonLd} />

      {/* ── Hero fiche formation ──────────────────────────────────────── */}
      <section className="bg-paper border-border border-b py-14 sm:py-18">
        <Container>
          <div className="max-w-3xl">
            {/* Breadcrumb léger — A4 : /formations n'existe pas → niveau retiré */}
            <nav aria-label="Fil d'Ariane" className="mb-6">
              <ol className="text-fg-muted flex items-center gap-1.5 text-sm">
                <li>
                  <a href={`/${locale}`} className="hover:text-terracotta transition-colors">
                    Accueil
                  </a>
                </li>
                <li aria-hidden="true" className="text-fg-muted">
                  /
                </li>
                <li
                  aria-current="page"
                  className="text-fg max-w-[200px] truncate font-medium sm:max-w-none"
                >
                  {f.titre}
                </li>
              </ol>
            </nav>

            {/* Numéro + badges */}
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="bg-terracotta-soft text-terracotta-deep rounded-full px-3 py-1 text-[12px] font-semibold">
                {f.numero}
              </span>
              <span className="bg-sage-soft text-sage rounded-full px-3 py-1 text-[12px] font-semibold">
                {modaliteLabel(f.modalite)}
              </span>
              <span className="border-border text-fg-muted rounded-full border px-3 py-1 text-[12px] font-semibold">
                {f.dureeHeures} h
              </span>
              {/* Badge certification RS/RNCP (T18) */}
              {f.certificationType != null && f.certificationType !== "aucune" && (
                <span className="rounded-full bg-blue-50 px-3 py-1 text-[12px] font-semibold text-blue-700">
                  {f.certificationType === "rncp" ? "RNCP" : "RS"}
                  {f.codeRncp ? ` ${f.codeRncp}` : f.codeRs ? ` ${f.codeRs}` : ""}
                </span>
              )}
              {/* Badge éligibilité CPF RETIRÉ (2026-07-04) — Axion-IA.com n'a pas
                  l'habilitation CPF ; annoncer publiquement l'éligibilité CPF est
                  illégal. Financements publics affichables : OPCO, France Travail. */}
              {/* Réassurance Qualiopi (Phase B) — pastille texte seul, zéro image
                  (Web Vitals safe). Rend null hors Phase B. */}
              <QualiopiBadge variant="inline" />
            </div>

            {/* Titre principal (indicateur 1 — intitulé) */}
            <h1
              className="text-fg text-[clamp(2rem,4vw,3rem)] leading-tight font-semibold tracking-tight"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {f.titre}
            </h1>

            {/* Promesse principale */}
            <p className="text-fg-soft mt-5 text-lg leading-relaxed">
              {f.offreSite.promessePrincipaleFr}
            </p>

            {/* Prix + exonération TVA */}
            <div className="border-border mt-8 flex flex-wrap items-center gap-4 rounded-2xl border bg-white p-5 sm:gap-6">
              <div>
                <p className="text-fg-muted mb-0.5 text-[11px] font-semibold tracking-wide uppercase">
                  Tarif
                </p>
                <p className="text-fg text-2xl font-semibold">{prixLabel}</p>
              </div>
              {mentionTvaPublique !== null && (
                <>
                  <div className="border-border hidden h-10 border-l sm:block" />
                  <p className="text-fg-muted text-sm leading-snug">{mentionTvaPublique}</p>
                </>
              )}
            </div>
          </div>
        </Container>
      </section>

      {/* ── Corps de la fiche — 11 champs indicateur 1 ────────────────── */}
      <section className="bg-sand py-14 sm:py-18">
        <Container>
          <div className="grid gap-5 lg:grid-cols-3 lg:gap-6">
            {/* Colonne principale : 2/3 */}
            <div className="space-y-5 lg:col-span-2">
              {/* 1. Objectifs pédagogiques */}
              <SectionBlock title="Objectifs pédagogiques">
                {objectifs.length > 0 ? (
                  <ul className="space-y-2.5">
                    {objectifs.map((obj, idx) => renderObjectif(obj, idx))}
                  </ul>
                ) : (
                  <p className="text-fg-soft text-[15px]">
                    Les objectifs pédagogiques sont en cours de rédaction.
                  </p>
                )}
              </SectionBlock>

              {/* 2. Modalités d&apos;évaluation */}
              <SectionBlock title="Modalités d'évaluation">
                {/*
                  ⚠️ 2026-09-17 — DEUX DISPOSITIFS DISTINCTS, NE PAS LES CONFONDRE.

                  Le POSITIONNEMENT en amont existe réellement : questionnaire
                  répondu par la stagiaire de la session du 05/09 à 08:14, pièce
                  AXI-DOC-2026-034. Il est conservé, et nommé « questionnaire » —
                  jamais « quiz », terme que le PDF du programme n'emploie pas non
                  plus et qui rouvrirait la question qu'on vient de fermer.

                  L'ÉVALUATION DES ACQUIS, elle, était annoncée sous forme de quiz
                  individuel de dix questions. Cette FORME n'a jamais existé :
                  mesuré en production le 17/09, aucune formation ne porte une
                  seule question ni un seul corrigé, et le dirigeant l'a confirmé
                  le même jour. Elle est décrite ci-dessous sous sa forme réelle,
                  la grille d'évaluation individuelle (pièce AXI-DOC-2026-041).

                  ⛔ Le « Seuil de réussite » affiché plus bas est un AUTRE sujet,
                  et il n'est pas ce qu'on croyait : lire le commentaire rectifié
                  qui le précède avant d'y toucher — la ligne est du code mort
                  pour les 22 formations, mesuré en production le 2026-09-17.
                */}
                <p className="text-fg-soft text-[15px] leading-relaxed">
                  L&apos;acquisition des compétences est évaluée tout au long de la formation par
                  des exercices pratiques et une évaluation formative continue. Un questionnaire de
                  positionnement est réalisé en amont. En fin de parcours, une grille
                  d&apos;évaluation individuelle est renseignée et commentée en salle. Une
                  évaluation à chaud est conduite à l&apos;issue de la formation.
                </p>
                <p className="text-fg-soft mt-3 text-[15px] leading-relaxed">
                  Une <strong className="text-fg font-semibold">attestation de formation</strong>{" "}
                  est délivrée à l&apos;issue du parcours. {LEGAL_MENTIONS.attestation}
                </p>
                {/*
                  🔴 2026-09-17 — RECTIFICATION. Ce commentaire affirmait, en
                  substance, « CE SEUIL EST VRAI […] le seuil est RÉELLEMENT
                  appliqué », et donnait pour preuve que `evaluations-service.ts`
                  lit `seuil_reussite_pct` EN CONFIGURATION. Il était faux deux
                  fois, et il est remplacé par la mesure.

                  1. La preuve ÉNONÇAIT la divergence qu'elle croyait réfuter.
                     Le moteur lit la config GLOBALE
                     (`evaluations-service.ts:191` → `getQualiopiConfig(
                     "seuil_reussite_pct")`). La ligne ci-dessous affiche
                     `f.seuilReussitePct`, la colonne PAR FORMATION
                     (`schema.prisma`, `formations.seuil_reussite_pct`). Ce ne
                     sont pas la même valeur, et la colonne est éditable d'un
                     clic en console (`FormationForm.tsx`,
                     `actions/qualiopi/formations.ts`). Mesuré en production le
                     2026-09-17 : config globale = 70, et 22 formations sur 22
                     à 70 — la divergence est donc RÉELLE mais INERTE. Elle ne
                     se manifestera qu'au premier clic qui change un seuil.

                  2. ⛔ SURTOUT — CE CODE NE S'EXÉCUTE JAMAIS. Dès l'entrée
                     de `FormationSlugPage`, `const cat =
                     getFormationV2(slug); if (cat) { … return … }` part TOUJOURS
                     pour les 22 formations de la table `formations` : leurs 22
                     slugs ont tous un `slugFr` identique au catalogue statique
                     (`catalog-v2.ts`), vérifié slug par slug. Tout ce bloc
                     — seuil, ratio pratique, objectifs, `indicateursPublies`,
                     `methodeCalculIndicateurs` — est du CODE MORT.
                     Mesuré sur la production live le 2026-09-17 :
                     `GET /fr/formations/ia-pour-l-immobilier` → 200, 2 038 510
                     octets, « réussite » 0 occurrence, « Seuil » 0 occurrence,
                     « Taux de réussite » 0 occurrence, « Méthode de calcul »
                     0 occurrence.

                  3. Conséquence directe, et elle vaut pour l'audit : les
                     valeurs SAISIES dans le formulaire « Publier les
                     indicateurs » (`indicateursPublies`, ex. « Taux de réussite
                     100 % » sur « IA pour l'immobilier » le 2026-08-04)
                     n'apparaissent sur aucune page publique.
                     ✅ Depuis le 2026-10-01 (audit initial, décision du
                     dirigeant), la date `indicateursPubliesAt` posée par ce
                     même bouton vaut ACCORD de publication pour l'encadré
                     « Nos résultats » de la branche CATALOGUE ci-dessus
                     (`getResultatsPublicsFormation`) : des comptes RECALCULÉS
                     en base (sessions réalisées, stagiaires, satisfaction,
                     assiduité), jamais la saisie libre, et rien tant
                     qu'aucune session n'est réalisée.

                  ⛔ NE PAS « RÉPARER » CE CODE MORT ICI. Décision explicite du
                  propriétaire, 2026-09-17 : rebrancher ces ~300 lignes toucherait
                  22 pages publiques à huit jours d'une échéance. On DOCUMENTE, on
                  ne rebranche pas. Un commentaire juste sur du code mort vaut
                  mieux qu'un rebranchement risqué que personne n'a demandé.
                  Le sort de ce bloc — supprimé ou rendu atteignable — est une
                  décision à part, hors de cette PR.

                  🔑 La garde qui tient cette page honnête est
                  `tests/unit/qualiopi/la-fiche-formation-db-est-du-code-mort.spec.ts` :
                  elle vérifie que les 22 slugs de production résolvent tous au
                  catalogue, et que ce commentaire ne réaffirme pas la fausseté
                  ci-dessus. Si un jour un slug cesse de résoudre, la branche
                  redevient vivante et ce commentaire devient faux à son tour —
                  c'est le test qui le dira.
                */}
                <p className="text-fg-muted mt-3 text-[13px] leading-snug">
                  Seuil de réussite : {f.seuilReussitePct} %
                  {f.ratioPratiquePct != null
                    ? ` · Ratio pratique : ${f.ratioPratiquePct} %`
                    : null}
                </p>
              </SectionBlock>

              {/* 3. Accessibilité handicap */}
              <SectionBlock title="Accessibilité et handicap">
                <p className="text-fg-soft text-[15px] leading-relaxed">
                  Axion-IA.com s&apos;engage à rendre ses formations accessibles aux personnes en
                  situation de handicap. Un{" "}
                  <strong className="text-fg font-semibold">référent handicap</strong> est désigné
                  au sein de l&apos;organisme pour étudier toute demande d&apos;adaptation
                  pédagogique ou technique. {LEGAL_MENTIONS.referentHandicap}
                </p>
                <p className="text-fg-soft mt-3 text-[15px] leading-relaxed">
                  Référent handicap : {referentHandicap.nom ? `${referentHandicap.nom} — ` : null}
                  <a
                    href={`mailto:${referentHandicap.email}`}
                    className="text-terracotta font-medium underline-offset-4 hover:underline"
                  >
                    {referentHandicap.email}
                  </a>
                </p>
                <p className="text-fg-soft mt-3 text-[15px] leading-relaxed">
                  Pour toute demande d&apos;adaptation, contactez-nous avant l&apos;inscription afin
                  d&apos;étudier ensemble les aménagements possibles.
                </p>
                {f.accessibleHandicap ? (
                  <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-green-50 px-3 py-1 text-[12px] font-semibold text-green-700">
                    ● Accessible
                  </span>
                ) : null}
              </SectionBlock>

              {/* 4. Indicateurs de résultats (off.1/2 Qualiopi) */}
              <SectionBlock title="Indicateurs de résultats">
                {indicateursPublies.length > 0 ? (
                  <>
                    <ul className="divide-border divide-y">
                      {indicateursPublies.map((ind, idx) => (
                        <li key={idx} className="flex items-center justify-between py-2.5">
                          <span className="text-fg-soft text-[15px]">{ind.libelle}</span>
                          <span className="text-fg font-semibold tabular-nums">
                            {ind.valeur}
                            {ind.unite ? <>&nbsp;{ind.unite}</> : null}
                            <span className="text-fg-muted ml-1 text-[11px] font-normal">
                              ({ind.annee})
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                    {f.methodeCalculIndicateurs ? (
                      <p className="text-fg-muted mt-3 text-[12px] leading-snug">
                        Méthode de calcul : {f.methodeCalculIndicateurs}
                      </p>
                    ) : null}
                    {f.indicateursPubliesAt ? (
                      <p className="text-fg-muted mt-1 text-[11px]">
                        Dernière mise à jour :{" "}
                        {new Date(f.indicateursPubliesAt).toLocaleDateString("fr-FR", {
                          day: "2-digit",
                          month: "long",
                          year: "numeric",
                        })}
                      </p>
                    ) : null}
                  </>
                ) : (
                  <>
                    <p className="text-fg-soft text-[15px] leading-relaxed">
                      Les indicateurs de résultats (taux de satisfaction, taux de réalisation, taux
                      d&apos;insertion professionnelle) sont en cours de constitution sur la base
                      des premières sessions réalisées.
                    </p>
                    <p className="text-fg-muted mt-2 text-[12px]">
                      Mise à jour prévue au fil des sessions — affichage automatique dès que les
                      données sont disponibles.
                    </p>
                  </>
                )}
              </SectionBlock>
            </div>

            {/* Colonne latérale : 1/3 — informations pratiques */}
            <aside className="space-y-5">
              {/* 5. Public visé */}
              <SectionBlock title="Public visé">
                <p className="text-fg-soft text-[15px] leading-relaxed">
                  {f.offreSite.publicViseFr}
                </p>
              </SectionBlock>

              {/* 6. Prérequis */}
              <SectionBlock title="Prérequis">
                <p className="text-fg-soft text-[15px] leading-relaxed">
                  Aucun prérequis technique n&apos;est exigé. Une utilisation courante d&apos;un
                  ordinateur est suffisante.
                </p>
              </SectionBlock>

              {/* 7. Durée */}
              <SectionBlock title="Durée">
                <p className="text-fg text-3xl font-semibold tabular-nums">{f.dureeHeures} h</p>
                <p className="text-fg-muted mt-1 text-[13px]">
                  heure{f.dureeHeures > 1 ? "s" : ""} de formation
                </p>
              </SectionBlock>

              {/* 8. Modalités (pédagogiques + lieu) */}
              <SectionBlock title="Modalités">
                <p className="text-fg-soft text-[15px] leading-relaxed">{modalitesDisplay}</p>
                <p className="text-fg-muted mt-2 text-[13px] leading-snug">
                  {f.offreSite.anglePedagogiqueFr}
                </p>
              </SectionBlock>

              {/* 9. Délai d&apos;accès */}
              <SectionBlock title="Délai d'accès">
                <p className="text-fg-soft text-[15px] leading-relaxed">{DELAI_ACCES_VALEUR}</p>
              </SectionBlock>

              {/* 10. Tarif + exonération TVA (rappel latéral) */}
              <SectionBlock title="Tarif">
                <p className="text-fg text-2xl font-semibold">{prixLabel}</p>
                {mentionTvaPublique !== null && (
                  <p className="text-fg-muted mt-1 text-[12px] leading-snug">
                    {mentionTvaPublique}
                  </p>
                )}
              </SectionBlock>

              {/* 10b. Certification RS/RNCP (T18 — affiché si certifiante) */}
              {f.certificationType != null && f.certificationType !== "aucune" && (
                <SectionBlock title="Certification">
                  <dl className="space-y-2 text-[15px]">
                    <div className="flex items-start justify-between gap-2">
                      <dt className="text-fg-muted shrink-0">Type</dt>
                      <dd className="text-fg text-right font-medium">
                        {f.certificationType === "rncp"
                          ? "RNCP (Répertoire National)"
                          : "RS (Répertoire Spécifique)"}
                      </dd>
                    </div>
                    {f.codeRncp && (
                      <div className="flex items-start justify-between gap-2">
                        <dt className="text-fg-muted shrink-0">Code RNCP</dt>
                        <dd className="text-fg text-right font-medium">{f.codeRncp}</dd>
                      </div>
                    )}
                    {f.codeRs && (
                      <div className="flex items-start justify-between gap-2">
                        <dt className="text-fg-muted shrink-0">Code RS</dt>
                        <dd className="text-fg text-right font-medium">{f.codeRs}</dd>
                      </div>
                    )}
                    {f.certificateurNom && (
                      <div className="flex items-start justify-between gap-2">
                        <dt className="text-fg-muted shrink-0">Certificateur</dt>
                        <dd className="text-fg text-right font-medium">{f.certificateurNom}</dd>
                      </div>
                    )}
                    {f.numeroEnregistrementFc && (
                      <div className="flex items-start justify-between gap-2">
                        <dt className="text-fg-muted shrink-0">N° enregistrement</dt>
                        <dd className="text-fg text-right font-mono text-[13px]">
                          {f.numeroEnregistrementFc}
                        </dd>
                      </div>
                    )}
                    {f.dateEcheanceCertif && (
                      <div className="flex items-start justify-between gap-2">
                        <dt className="text-fg-muted shrink-0">Échéance</dt>
                        <dd className="text-fg text-right text-[13px]">
                          {new Date(f.dateEcheanceCertif).toLocaleDateString("fr-FR", {
                            month: "long",
                            year: "numeric",
                          })}
                        </dd>
                      </div>
                    )}
                  </dl>
                  {/* Badge « Éligible CPF » RETIRÉ (2026-07-04) — pas d'habilitation
                      CPF ; claim public CPF illégal. Cf. OPCO / France Travail. */}
                </SectionBlock>
              )}

              {/* 11. Contact / inscription */}
              <div className="bg-terracotta rounded-2xl p-6">
                <p className="text-paper mb-3 font-semibold">Intéressé·e par cette formation ?</p>
                <a
                  href={`/${locale}/appel`}
                  className="bg-paper text-terracotta hover:bg-paper/90 inline-flex w-full items-center justify-center rounded-xl px-5 py-3 text-[14px] font-semibold transition-colors"
                >
                  Réserver un appel
                </a>
                <a
                  href={`/${locale}/contact`}
                  className="text-paper/85 hover:text-paper mt-2 inline-flex w-full items-center justify-center rounded-xl px-5 py-3 text-[14px] font-medium transition-colors"
                >
                  Nous écrire
                </a>
              </div>
            </aside>
          </div>
        </Container>
      </section>

      <EncartEnVideo theme="formations-ia" video={videoEncart} />
    </>
  );
}
