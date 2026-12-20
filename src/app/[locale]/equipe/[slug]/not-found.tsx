/**
 * 404 de `/equipe/[slug]` : une page retirée, déplacée sans suite ou jamais existée répond 404 (décision B3,
 * désindexation rapide) et, au lieu de la page d'erreur générale, propose d'écrire à Axion-IA.com.
 *
 * Texte unique pour tous les cas : aucun nom, aucune raison du départ, jamais la mention d'une personne.
 * `noindex, nofollow` conservé (le même que `generateMetadata` pour une page retirée).
 */
import type { Metadata } from "next";
import { Section } from "@/components/layout/Section";
import { Cta } from "@/components/marketing/Cta";

export const metadata: Metadata = {
  title: "Page retirée · Axion-IA.com",
  robots: { index: false, follow: false },
  alternates: {},
};

const MESSAGE_PAGE_RETIREE = "Cette page n'est plus en ligne. Écrivez directement à Axion-IA.com.";

export default function EquipePageRetiree() {
  return (
    <div className="min-h-[60vh]">
      <Section
        titleAs="h1"
        title="Cette page n'est plus en ligne"
        description={MESSAGE_PAGE_RETIREE}
      >
        <Cta href="/contact?depuis=equipe" size="lg">
          Écrire à Axion-IA.com
        </Cta>
      </Section>
    </div>
  );
}
