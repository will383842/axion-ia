"use client";
// use-client: lit le segment actif de l'URL (useSelectedLayoutSegments) ; un layout ne se re-rend pas à la navigation.

/**
 * Sous-navigation commune des pages apporteurs (refonte console, lot 0).
 *
 * Huit sections, toujours au même endroit, sous le menu latéral qu'elle complète
 * sans le remplacer. Île client minimale : elle ne lit que le segment actif
 * (`useSelectedLayoutSegments`) ; l'apparence est celle d'`AdminFilterTabs`.
 *
 * Sous-liens : « Entreprises présentées » porte la file d'attente et les annulations,
 * « Commissions » porte le journal des autofactures. Ils s'affichent quand leur
 * section est ouverte. L'onglet actif porte `aria-current="page"`.
 */

import { useEffect, useRef } from "react";
import { useSelectedLayoutSegments } from "next/navigation";

import { AdminFilterTabs } from "@/components/admin/ui/AdminFilterTabs";

export interface LienSection {
  /** Premier segment d'URL sous /apporteurs (« » pour la liste). */
  segment: string;
  libelle: string;
  /** Chemin relatif sous /apporteurs (« » pour la liste). */
  chemin: string;
  /** Autres premiers segments qui relèvent de la même section. */
  aussi?: ReadonlyArray<string>;
  sousLiens?: ReadonlyArray<{ cle: string; libelle: string; chemin: string }>;
}

export const SECTIONS_APPORTEURS: ReadonlyArray<LienSection> = [
  { segment: "", libelle: "Apporteurs", chemin: "" },
  {
    segment: "entreprises",
    libelle: "Entreprises présentées",
    chemin: "/entreprises",
    sousLiens: [
      { cle: "", libelle: "Présentations", chemin: "/entreprises" },
      { cle: "file-attente", libelle: "File d'attente", chemin: "/entreprises/file-attente" },
      { cle: "annulations", libelle: "Annulations", chemin: "/entreprises/annulations" },
    ],
  },
  {
    segment: "commissions",
    libelle: "Commissions",
    chemin: "/commissions",
    sousLiens: [
      { cle: "", libelle: "Toutes les commissions", chemin: "/commissions" },
      { cle: "journal", libelle: "Journal des autofactures", chemin: "/commissions/journal" },
    ],
  },
  { segment: "releves", libelle: "Relevés", chemin: "/releves" },
  { segment: "challenges", libelle: "Challenges", chemin: "/challenges" },
  {
    segment: "changements-de-compte",
    libelle: "Comptes bancaires",
    chemin: "/changements-de-compte",
    aussi: ["reprise-empreintes-iban"],
  },
  { segment: "modeles-emails", libelle: "Modèles d'e-mails", chemin: "/modeles-emails" },
  { segment: "registre", libelle: "Registre", chemin: "/registre" },
  { segment: "photos", libelle: "Photos récentes", chemin: "/photos" },
];

const CLE_LISTE = "__liste__";

/** Section active d'après le premier segment ; tout segment inconnu (fiche `[id]`) = la liste. */
export function sectionActive(premierSegment: string | undefined): LienSection {
  const trouvee = SECTIONS_APPORTEURS.find(
    (s) =>
      s.segment !== "" && (s.segment === premierSegment || s.aussi?.includes(premierSegment ?? "")),
  );
  return trouvee ?? (SECTIONS_APPORTEURS[0] as LienSection);
}

export function SousNavApporteurs({ base }: { base: string }): React.ReactElement {
  const segments = useSelectedLayoutSegments();
  const active = sectionActive(segments[0]);
  const cleActive = active.segment === "" ? CLE_LISTE : active.segment;
  const sousActif =
    segments[1] === "file-attente" || segments[1] === "annulations" || segments[1] === "journal"
      ? segments[1]
      : "";

  // Neuf onglets : sur un écran étroit la barre défile ; l'onglet actif doit y rester visible.
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const actif = ref.current?.querySelector<HTMLElement>('a[aria-current="page"]');
    actif?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, [cleActive, sousActif]);

  return (
    <nav
      ref={ref}
      aria-label="Sections des apporteurs d'affaires"
      className="mx-auto flex w-full max-w-[1280px] flex-col gap-[var(--space-admin-3)] px-[var(--space-admin-6)] pt-[var(--space-admin-5)]"
    >
      <AdminFilterTabs
        current={cleActive}
        options={SECTIONS_APPORTEURS.map((s) => ({
          value: s.segment === "" ? CLE_LISTE : s.segment,
          label: s.libelle,
          href: `${base}${s.chemin}`,
        }))}
      />
      {active.sousLiens ? (
        <AdminFilterTabs
          current={sousActif}
          options={active.sousLiens.map((l) => ({
            value: l.cle,
            label: l.libelle,
            href: `${base}${l.chemin}`,
          }))}
        />
      ) : null}
    </nav>
  );
}
