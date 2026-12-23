/**
 * AuditWhyAudit — « Pourquoi commencer par un audit », en contraste visuel.
 *
 * Refonte 2026-05-31 (Will) — message : foncer sans diagnostic coûte cher ;
 * l'audit Axion-IA.com transforme le flou en plan rentable. Posture assumée de
 * approche rigoureuse. Rendu très visuel : bande de preuves, opposition
 * « foncer tête baissée » ❌ vs « la méthode Axion-IA.com » ✅ (carte mise en
 * avant), claim de leadership. Écriture propre à Axion-IA.com (pas de paraphrase
 * du marché).
 *
 * Server Component pur, zéro JS (budget Web Vitals). FR canonique — EN =
 * miroir (locale 301→FR, règle Will 2026-05-16).
 */

import type { ReactNode } from "react";
import {
  X,
  Check,
  Target,
  Filter,
  Coins,
  Lock,
  Cpu,
  MapPin,
  ScrollText,
  Workflow,
  ArrowRight,
  type LucideIcon,
} from "lucide-react";
import { Section } from "@/components/layout/Section";

interface Row {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly sub: string;
}

export interface AuditWhyAuditProps {
  readonly isFr: boolean;
}

export function AuditWhyAudit({ isFr }: AuditWhyAuditProps): ReactNode {
  // Bande de preuves — positionnement défendable, sans chiffres inventés.
  const proofs: ReadonlyArray<{ icon: LucideIcon; label: string }> = [
    { icon: Cpu, label: isFr ? "100 % dédié à l'IA" : "100% AI-focused" },
    { icon: MapPin, label: isFr ? "Partout en France" : "Across France" },
    { icon: ScrollText, label: isFr ? "Repères AI Act 2026 intégrés" : "AI Act 2026 ready" },
    { icon: Workflow, label: isFr ? "Du diagnostic à l'exécution" : "From diagnosis to delivery" },
  ];

  // « Foncer tête baissée » — le coût de l'impasse (voix Axion-IA.com).
  const risks: ReadonlyArray<Pick<Row, "title" | "sub">> = [
    {
      title: isFr ? "Des mois de bricolage" : "Months of tinkering",
      sub: isFr
        ? "Essais sans fin, budget qui file, aucun cap."
        : "Endless trials, budget bleeding, no direction.",
    },
    {
      title: isFr ? "Vos données exposées" : "Your data exposed",
      sub: isFr
        ? "Des outils branchés sans le moindre garde-fou."
        : "Tools plugged in with zero guardrails.",
    },
    {
      title: isFr ? "Un ROI au doigt mouillé" : "A finger-in-the-air ROI",
      sub: isFr
        ? "On investit en espérant. Jamais en sachant."
        : "You invest hoping. Never knowing.",
    },
  ];

  // « La méthode Axion-IA.com » — ce qu'on verrouille (voix Axion-IA.com, pas le
  // découpage du marché).
  const wins: ReadonlyArray<Row> = [
    {
      icon: Target,
      title: isFr ? "Vos vrais leviers" : "Your real levers",
      sub: isFr
        ? "Les process où l'IA déplace l'aiguille — pas les gadgets."
        : "The processes where AI moves the needle — not gadgets.",
    },
    {
      icon: Filter,
      title: isFr ? "Le tri des usages" : "Use cases, filtered",
      sub: isFr
        ? "Ce qui colle à votre métier, la hype écartée."
        : "What fits your business, hype removed.",
    },
    {
      icon: Coins,
      title: isFr ? "Des euros, pas des promesses" : "Euros, not promises",
      sub: isFr
        ? "Chaque gain estimé, en heures et en cash."
        : "Each gain estimated, in hours and in cash.",
    },
    {
      icon: Lock,
      title: isFr ? "Risques verrouillés" : "Risks locked down",
      sub: isFr
        ? "Données, règles, dépendances : cadrées d'entrée."
        : "Data, compliance, dependencies: framed upfront.",
    },
  ];

  return (
    <Section tone="canvas" className="py-16 sm:py-20 lg:py-24">
      {/* Ligne du haut — titre à gauche, bandeau « chaîne IA » à droite
          (gain de hauteur, Will 2026-05-31). */}
      <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-12">
        {/* Titre */}
        <div>
          <p className="text-fg-muted text-[13px] font-medium tracking-[0.16em] uppercase">
            <span
              aria-hidden="true"
              className="bg-terracotta mr-3 inline-block h-1.5 w-1.5 rounded-full align-middle"
            />
            {isFr ? "Audit IA · partout en France" : "AI audit · across France"}
          </p>
          <h2 className="text-fg mt-5 text-[clamp(2.25rem,4.5vw,4rem)] leading-[1.04] font-semibold tracking-tight">
            {isFr ? "L'IA, tout le monde en parle." : "Everyone talks about AI."}
            <span
              className="text-terracotta mx-2 italic"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {isFr ? "Nous, on la rend rentable" : "We make it pay off"}
            </span>
            .
          </h2>
          <p className="text-fg-soft mt-5 max-w-xl text-lg leading-relaxed">
            {isFr
              ? "Foncer sans diagnostic, c'est payer pour apprendre. Nos audits transforment le flou en plan : les bons usages, chiffrés et sécurisés, avant le premier euro engagé."
              : "Diving in without a diagnosis means paying to learn. Our audits turn the fog into a plan: the right use cases, costed and secured, before the first euro is committed."}
          </p>
        </div>

        {/* Bandeau chaîne IA — l'audit comme point d'entrée (à droite du titre) */}
        <div className="bg-mocha-rich text-mocha-fg shadow-card rounded-3xl px-6 py-7 text-center sm:px-8">
          <ul className="mb-5 flex list-none flex-wrap items-center justify-center gap-2.5 p-0">
            {[
              { label: isFr ? "Formation" : "Training", active: false },
              { label: "Audit", active: true },
              { label: isFr ? "Intégration" : "Integration", active: false },
            ].map((step, i) => (
              <li key={step.label} className="flex items-center gap-2.5">
                {i > 0 ? (
                  <ArrowRight
                    aria-hidden="true"
                    className="text-mocha-fg/40 h-4 w-4"
                    strokeWidth={2}
                  />
                ) : null}
                <span
                  className={
                    step.active
                      ? "bg-terracotta text-mocha-fg rounded-full px-4 py-1.5 text-[13px] font-bold tracking-wide"
                      : "border-mocha-fg/25 text-mocha-fg/80 rounded-full border px-4 py-1.5 text-[13px] font-semibold"
                  }
                >
                  {step.label}
                </span>
              </li>
            ))}
          </ul>
          <p
            className="text-[clamp(1.1rem,2vw,1.45rem)] leading-snug font-medium"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {isFr
              ? "De la formation à l'intégration, nous maîtrisons toute la chaîne de l'IA. "
              : "From training to integration, we master the entire AI chain. "}
            <span className="text-terracotta-soft italic">
              {isFr
                ? "Et tout commence ici, par un audit à votre échelle — du diagnostic ciblé sur un besoin précis à l'analyse globale de toute l'entreprise."
                : "And it all starts here, with an audit at your scale — from a focused diagnosis on a single need to a company-wide deep dive."}
            </span>
          </p>
        </div>
      </div>

      {/* Bande de preuves — positionnement leader, visuel */}
      <ul className="mt-12 mb-8 flex list-none flex-wrap justify-center gap-3 p-0">
        {proofs.map((p) => {
          const Icon = p.icon;
          return (
            <li
              key={p.label}
              className="border-terracotta/30 bg-terracotta-soft/40 text-terracotta-deep inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-semibold"
            >
              <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
              {p.label}
            </li>
          );
        })}
      </ul>

      {/* Opposition visuelle — « foncer » ❌ vs « Axion-IA.com » ✅ */}
      <div className="relative mx-auto grid max-w-4xl gap-5 lg:grid-cols-2 lg:gap-6">
        {/* Badge VS centré (desktop) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 hidden items-center justify-center lg:flex"
        >
          <span className="bg-fg text-bg shadow-card flex h-14 w-14 items-center justify-center rounded-full text-sm font-black tracking-wide">
            VS
          </span>
        </div>

        {/* Colonne FROIDE — foncer tête baissée */}
        <div className="bg-sand border-border-strong/40 rounded-3xl border p-5 sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            <span className="bg-bg border-border text-fg-muted flex h-10 w-10 items-center justify-center rounded-2xl border">
              <X aria-hidden="true" className="h-6 w-6" strokeWidth={2.5} />
            </span>
            <p className="text-fg-muted text-[13px] font-bold tracking-[0.16em] uppercase">
              {isFr ? "Foncer tête baissée" : "Diving in head first"}
            </p>
          </div>
          <ul className="list-none space-y-4 p-0">
            {risks.map((r) => (
              <li key={r.title} className="flex items-start gap-3">
                <X
                  aria-hidden="true"
                  className="text-fg-muted mt-0.5 h-4 w-4 shrink-0"
                  strokeWidth={2.5}
                />
                <div className="min-w-0">
                  <p className="text-fg text-[15px] leading-tight font-semibold">{r.title}</p>
                  <p className="text-fg-soft mt-0.5 text-[13px] leading-snug">{r.sub}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Colonne CHAUDE — la méthode Axion-IA.com (mise en avant) */}
        <div className="border-terracotta bg-paper shadow-card relative rounded-3xl border-2 p-5 sm:p-6">
          <span className="bg-terracotta text-mocha-fg absolute -top-3 right-6 rounded-full px-3 py-1 text-[11px] font-bold tracking-[0.14em] uppercase">
            {isFr ? "La méthode Axion-IA.com" : "The Axion-IA.com method"}
          </span>
          <div className="mb-5 flex items-center gap-3">
            <span className="bg-terracotta-soft text-terracotta-deep flex h-10 w-10 items-center justify-center rounded-2xl">
              <Check aria-hidden="true" className="h-6 w-6" strokeWidth={2.5} />
            </span>
            <p className="text-terracotta-deep text-[13px] font-bold tracking-[0.16em] uppercase">
              {isFr ? "Commencer par l'audit" : "Start with the audit"}
            </p>
          </div>
          <ul className="grid list-none gap-4 p-0 sm:grid-cols-2">
            {wins.map((w) => {
              const Icon = w.icon;
              return (
                <li key={w.title} className="flex items-start gap-3">
                  <span className="bg-terracotta-soft text-terracotta-deep flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
                    <Icon aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-fg text-[14.5px] leading-tight font-semibold">{w.title}</p>
                    <p className="text-fg-soft mt-0.5 text-[12.5px] leading-snug">{w.sub}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </Section>
  );
}
