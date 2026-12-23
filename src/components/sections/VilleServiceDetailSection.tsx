// Server Component — section détaillée d'un service à la ville (Sprint 14.10.1).
//
// Réutilisé sur :
//   - /implantations/[region]/[ville]   (3 sections empilées audit/interv/impl)
//   - /audit/[ville]                    (1 section pleine page) ← Commit B
//   - /interventions/[ville]            (1 section pleine page) ← Commit B
//   - /implementation/[ville]           (1 section pleine page) ← Commit B
//
// Cap : perfection extrême — chaque service développé sur ~500-700 mots avec
// hero + raisons + méthodologie + tarifs par taille INSEE + témoignages + FAQ
// + garanties. Anti-doorway HCU 2024 (data localisée vraiment unique).

import { ArrowUpRight, Check, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

import { Section } from "@/components/layout/Section";
import { Cta } from "@/components/marketing/Cta";
import { Link } from "@/i18n/navigation";
import type { VilleServiceCopyLocale } from "@/content/villes/copy/types";
import { filtrerTarifsParTailleAffichee } from "@/content/villes/filtre-tailles-affichees";
import {
  AUDIT_TIERS,
  INTERVENTION_TIERS,
  UN_A_UN_TIERS,
  getEntryTier,
  getTierById,
  formatTierPrice,
  prixAffichable,
} from "@/content/pricing";

export interface VilleServiceDetailSectionProps {
  /** Locale courante. */
  isFr: boolean;
  /** Type de service — pilote l'accent visuel + libellés. */
  service: "audit" | "interventions" | "implementation" | "un-a-un" | "sites-web-augmentes";
  /** Nom de la ville (h2 + JSON-LD). */
  villeNameFr: string;
  /** Slug ville pour data-attributes tracking. */
  villeSlug: string;
  /** Slug région pour tracking + breadcrumbs. */
  regionSlug: string;
  /** Copy long-form du service à la ville. */
  copy: VilleServiceCopyLocale;
  /** Tone éditorial — `paper` (clair) ou `sand` (ivoire chaud). */
  tone?: "paper" | "sand" | "canvas";
}

// Sprint 14.10.5 — CTAs prix dérivés du SSOT pricing.ts (zéro hardcode).
// Will 2026-07-17 — le tier audit-flash est `isFromPrice` : on passe par
// `formatTierPrice` (et non `formatAmount(amount)`) pour rendre « À partir
// de 1 190 € » comme partout ailleurs sur les audits.
const auditFlashTier = getTierById(AUDIT_TIERS, "audit-flash");
// R7 (ordre de Williams du 08/11/2026) : les CTA ne portent plus de montant — on passe
// le PALIER à `formatTierPrice`, qui lit l'interrupteur de pricing.ts (« Sur devis »).
const formationJourTier = getTierById(INTERVENTION_TIERS, "formation-generale-1j");
const unAUnTier = getEntryTier(UN_A_UN_TIERS);

const SERVICE_META = {
  audit: {
    accent: "primary" as const,
    href: "/audit" as const,
    labelFr: "Audit IA",
    labelEn: "AI audit",
    eyebrowFr: "Audit IA opérationnel",
    eyebrowEn: "Operational AI audit",
    ctaFr: prixAffichable(auditFlashTier)
      ? `Demander un audit Flash · ${formatTierPrice(auditFlashTier, "fr", { compact: true })}`
      : "Demander un audit Flash",
    ctaEn: prixAffichable(auditFlashTier)
      ? `Request a Flash audit · ${formatTierPrice(auditFlashTier, "en", { compact: true })}`
      : "Request a Flash audit",
  },
  interventions: {
    accent: "terracotta" as const,
    href: "/formations" as const,
    labelFr: "Interventions IA",
    labelEn: "AI sessions",
    eyebrowFr: "Interventions IA en entreprise",
    eyebrowEn: "Corporate AI sessions",
    ctaFr: prixAffichable(formationJourTier)
      ? `Voir le calendrier · ${formatTierPrice(formationJourTier, "fr", { compact: true })}`
      : "Voir le calendrier",
    ctaEn: prixAffichable(formationJourTier)
      ? `View the calendar · ${formatTierPrice(formationJourTier, "en", { compact: true })}`
      : "View the calendar",
  },
  implementation: {
    accent: "sage" as const,
    href: "/implementation" as const,
    labelFr: "Implémentation IA",
    labelEn: "AI implementation",
    eyebrowFr: "Implémentation IA opérationnelle",
    eyebrowEn: "Operational AI implementation",
    ctaFr: "Discuter d'un projet",
    ctaEn: "Discuss a project",
  },
  "un-a-un": {
    accent: "terracotta" as const,
    href: "/un-a-un" as const,
    labelFr: "Coaching IA 1-to-1",
    labelEn: "1-to-1 AI coaching",
    eyebrowFr: "Coaching IA individuel",
    eyebrowEn: "Individual AI coaching",
    ctaFr: prixAffichable(unAUnTier)
      ? `Démarrer mon accompagnement · ${formatTierPrice(unAUnTier, "fr", { compact: true })}`
      : "Démarrer mon accompagnement",
    ctaEn: prixAffichable(unAUnTier)
      ? `Start my coaching · ${formatTierPrice(unAUnTier, "en", { compact: true })}`
      : "Start my coaching",
  },
  // 2026-06-04 — 5e verticale sites web & SaaS augmentés IA. CTA sans montant
  // (devis sur mesure 48 h, comme implementation) pour rester agnostique du
  // format de prix CODAGE_TIERS.
  "sites-web-augmentes": {
    accent: "terracotta" as const,
    href: "/sites-web-augmentes" as const,
    labelFr: "Site web & SaaS IA",
    labelEn: "AI website & SaaS",
    eyebrowFr: "Agence web & IA",
    eyebrowEn: "Web & AI agency",
    ctaFr: "Décrire mon projet · devis écrit",
    ctaEn: "Describe my project · written quote",
  },
} as const;

const ACCENT_BG: Record<"primary" | "terracotta" | "sage", string> = {
  primary: "bg-primary-soft text-primary",
  terracotta: "bg-terracotta-soft text-terracotta-deep",
  sage: "bg-sand-deep text-sage",
};

const ACCENT_BORDER: Record<"primary" | "terracotta" | "sage", string> = {
  primary: "border-primary/40",
  terracotta: "border-terracotta/40",
  sage: "border-sage/40",
};

export function VilleServiceDetailSection({
  isFr,
  service,
  villeNameFr,
  villeSlug,
  regionSlug,
  copy,
  tone = "paper",
}: VilleServiceDetailSectionProps): ReactNode {
  const meta = SERVICE_META[service as keyof typeof SERVICE_META];
  const eyebrow = isFr ? meta.eyebrowFr : meta.eyebrowEn;
  const labelService = isFr ? meta.labelFr : meta.labelEn;
  // Public TPE/PME : les lignes ETI et Grande entreprise ne sont plus affichées.
  const tarifsAffiches = filtrerTarifsParTailleAffichee(copy.pricing);

  return (
    <Section
      eyebrow={eyebrow}
      title={isFr ? `${labelService} à` : `${labelService} in`}
      titleEm={villeNameFr}
      description={copy.hero}
      tone={tone}
    >
      {/* WHY HERE — 4-6 raisons spécifiques ville × service */}
      {copy.whyHere.length > 0 ? (
        <div className="mb-14">
          <h2
            className="text-fg mb-6 text-2xl leading-tight font-semibold tracking-tight"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {isFr ? "Pourquoi" : "Why"}{" "}
            <span className="text-terracotta italic" style={{ fontFamily: "var(--font-serif)" }}>
              {isFr
                ? `${labelService.toLowerCase()} à ${villeNameFr}`
                : `${labelService.toLowerCase()} in ${villeNameFr}`}
            </span>
          </h2>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {copy.whyHere.map((reason, idx) => (
              <li
                key={idx}
                className={`bg-bg flex items-start gap-3 rounded-2xl border-2 p-5 ${ACCENT_BORDER[meta.accent]}`}
              >
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${ACCENT_BG[meta.accent]}`}
                >
                  <Check aria-hidden="true" className="h-4 w-4" strokeWidth={2.5} />
                </span>
                <p className="text-fg-soft text-sm leading-relaxed">{reason}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* METHODOLOGY — étapes pas à pas */}
      {copy.methodology.length > 0 ? (
        <div className="mb-14">
          <h2
            className="text-fg mb-6 text-2xl leading-tight font-semibold tracking-tight"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {isFr ? "Méthodologie" : "Methodology"}{" "}
            <span className="text-terracotta italic" style={{ fontFamily: "var(--font-serif)" }}>
              {isFr ? "pas à pas" : "step by step"}
            </span>
          </h2>
          <ol className="space-y-4">
            {copy.methodology.map((step, idx) => (
              <li
                key={idx}
                className={`bg-bg shadow-subtle relative flex gap-4 rounded-2xl border-2 p-5 ${ACCENT_BORDER[meta.accent]}`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-sm font-bold tabular-nums ${ACCENT_BG[meta.accent]}`}
                  aria-hidden="true"
                >
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0">
                  <p className="text-fg text-base leading-tight font-bold sm:text-lg">
                    {step.step}
                  </p>
                  <p className="text-fg-soft mt-2 text-sm leading-relaxed">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {/* PRICING — grille tarifaire par taille INSEE */}
      {tarifsAffiches.length > 0 ? (
        <div className="mb-14">
          <h2
            className="text-fg mb-6 text-2xl leading-tight font-semibold tracking-tight"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {isFr ? "Tarifs par" : "Pricing by"}{" "}
            <span className="text-terracotta italic" style={{ fontFamily: "var(--font-serif)" }}>
              {isFr ? "taille d'entreprise" : "company size"}
            </span>
          </h2>
          <p className="text-fg-soft mb-6 text-sm leading-relaxed">
            {isFr
              ? "Classification INSEE officielle. Devis adapté à la taille de votre entreprise, sans surfacturation."
              : "Official INSEE classification. Quote tailored to your company size, no overbilling."}
          </p>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {tarifsAffiches.map((tier, idx) => (
              <li
                key={idx}
                className={`bg-bg shadow-subtle rounded-2xl border-2 p-6 ${ACCENT_BORDER[meta.accent]}`}
              >
                <p className="text-fg-muted text-[11px] font-semibold tracking-[0.16em] uppercase">
                  {tier.sizeLabel}
                </p>
                <p
                  className={`mt-2 text-2xl leading-tight font-semibold tracking-tight ${
                    meta.accent === "primary"
                      ? "text-primary"
                      : meta.accent === "terracotta"
                        ? "text-terracotta-deep"
                        : "text-sage"
                  }`}
                  style={{ fontFamily: "var(--font-serif)" }}
                >
                  {tier.price}
                </p>
                <p className="text-fg-soft mt-3 text-sm leading-relaxed">{tier.detail}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* TESTIMONIALS ville×service RETIRÉS (2026-07-06) — étaient des avis
          fabriqués (non consentis, non vérifiables → risque E-E-A-T/DGCCRF).
          Remplacés par le vrai système d'avis clients modérés : /avis (+ facettes
          par ville /avis/ville/[ville] et par service /avis/service/[service]).
          Le champ `copy.testimonials` a été SUPPRIMÉ des fichiers villes et de
          leur type le 2026-10-09 : aucune donnée fausse ne peut revenir. */}

      {/* GUARANTEES — engagement contractuel */}
      {copy.guarantees ? (
        <div className={`bg-halo-warm border-terracotta/40 mb-12 rounded-2xl border-2 p-6 sm:p-8`}>
          <p className="text-terracotta-deep mb-3 inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] uppercase">
            <ShieldCheck aria-hidden="true" className="h-4 w-4" />
            {isFr ? "Garanties contractuelles" : "Contractual guarantees"}
          </p>
          <p
            className="text-fg text-base leading-relaxed sm:text-lg"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {copy.guarantees}
          </p>
        </div>
      ) : null}

      {/* CTA + lien canonique service */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Cta
          href={meta.href}
          variant={meta.accent === "terracotta" ? "terracotta" : "primary"}
          size="lg"
          shape="pill"
          track={`ville_service_detail_${service}_canonical`}
          data-source-ville={villeSlug}
          data-source-region={regionSlug}
        >
          {isFr ? `Voir tout sur ${meta.labelFr}` : `See all on ${meta.labelEn}`}
          <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
        </Cta>
        <Link
          prefetch={false}
          href="/appel"
          data-cta-tracking={`ville_service_detail_${service}_book`}
          data-source-ville={villeSlug}
          className="text-terracotta hover:text-terracotta-deep focus-visible:ring-terracotta inline-flex items-center gap-1.5 rounded-full px-5 py-3 text-sm font-semibold underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          {isFr ? meta.ctaFr : meta.ctaEn}
        </Link>
      </div>
    </Section>
  );
}
