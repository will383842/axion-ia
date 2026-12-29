// Page principale des apporteurs d'affaires — `/devenir-commercial-ia` (l'URL historique est
// gardée : elle est indexée).
//
// Refonte du 09/11/2026 : page générée depuis la maquette validée par Williams
// (`components/recrutement/landings/SectionsPrincipale.tsx`). Elle vend UNE seule chose, la Journée
// IA, avec UNE seule commission indicative par journée payée. Depuis le 25/11/2026 (décision de
// Will), tous les boutons mènent à la réservation d'un échange de 15 minutes
// (`/appel/apporteur?depuis=…`). La page `/candidature` reste en place (liens de relance e-mail).
//
// ⚠️ B5 levée pour CETTE SEULE page par décision de Will du 25/11/2026 (risques juridique et Google
// assumés) : un JobPosting prudent, construit hors des dossiers apporteurs
// (`lib/seo/job-posting-apporteur.ts`). `/memo-isere` reste exclue ; la spec
// `plus-d-offre-d-emploi-google-pour-les-apporteurs` verrouille les deux faces.
//
// 🔴 Aucun montant en dur : tout vient de `pricing.ts` (`landings/chiffres.ts`).
// Vocabulaire : « apporteur d'affaires » ; le mot « commercial » ne reste que dans l'adresse.

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";

import { routing, type Locale } from "@/i18n/routing";
import { Container } from "@/components/layout/Container";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/marketing/JsonLd";
import { StickyMobileCta } from "@/components/marketing/StickyMobileCta";
import { buildCommercialKeywords } from "@/content/recrutement/commercial-offer";
import { isQualiopiCertificationObtenue } from "@/server/qualiopi/config/flag";
import { buildProductMetadata } from "@/lib/seo";
import { buildApporteurJobPostingJsonLd } from "@/lib/seo/job-posting-apporteur";
import { CreditsPhotos } from "@/components/recrutement/landings/CreditsPhotos";
import { ListeFaq, faqPrincipale } from "@/components/recrutement/landings/faq";
import { faqApporteurs, webPageApporteurs } from "@/components/recrutement/landings/jsonld";
import { chiffresApporteurs } from "@/components/recrutement/landings/chiffres";
import { SectionsPrincipale } from "@/components/recrutement/landings/SectionsPrincipale";
import { ShellLanding } from "@/components/recrutement/landings/ShellLanding";
import { BlocAvisCollaborateurs } from "@/components/reviews/BlocAvisCollaborateurs";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { PageRejoindre } from "@/components/recrutement/rejoindre/PageRejoindre";
import { chargerPresenceRegions } from "@/components/recrutement/rejoindre/chargement";
import { jsonLdRejoindre } from "@/components/recrutement/rejoindre/jsonld";
import {
  DESCRIPTION_PAGE as DESCRIPTION_REJOINDRE,
  TITRE_PAGE as TITRE_REJOINDRE,
} from "@/components/recrutement/rejoindre/contenu";

export const revalidate = 3600;

const PATH = "/devenir-commercial-ia";
const RESERVATION = "/appel/apporteur?depuis=mobile";
const LANDING_MESURE = "apporteur-principale";

interface Props {
  params: Promise<{ locale: string }>;
}

/**
 * Titre et description, les mêmes que la page « Rejoindre l'équipe » et la refonte 2027.
 * Aucun montant : le titre tient en 60 caractères avec la marque, la description en 155.
 */
const TITRE_META = "Devenir apporteur d’affaires IA · Axion-IA.com";
const DESCRIPTION_META =
  "Devenez apporteur d’affaires indépendant pour Axion-IA.com : une commission sur chaque Journée IA payée, sans exclusivité ni frais d’entrée. Postulez.";

/** Description de l'annonce (données structurées) : distincte de la description de la page. */
function descriptionAnnonce(): string {
  const p = chiffresApporteurs();
  return p.commissionPublique
    ? `Devenez commercial IA indépendant : présentez la Journée IA aux dirigeants de PME, nous faisons le reste. ${p.commission} HT indicatifs par journée payée. Sans CV.`
    : "Devenez commercial IA indépendant : présentez la Journée IA aux dirigeants de PME, nous faisons le reste. Une commission sur chaque journée payée. Sans CV.";
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  // F3 : interrupteur allumé = textes de la page « Rejoindre l'équipe » (adresse et canonical inchangés).
  if (await interrupteurEquipeActif(CLES_EQUIPE.pageRejoindre)) {
    return {
      ...(await buildProductMetadata({
        locale,
        path: PATH,
        title: TITRE_REJOINDRE,
        description: DESCRIPTION_REJOINDRE,
      })),
      title: { absolute: TITRE_REJOINDRE },
    };
  }
  // Refonte 2027 : métadonnées de la nouvelle landing si la clé vaut « nouvelle » ou en aperçu admin (noindex).
  if (await pageNouvelle("landing-apporteurs", locale)) {
    const { metaLandingApporteurs2027 } = await import("./_v2027/meta-2027");
    return avecApercu(
      "landing-apporteurs",
      await metaLandingApporteurs2027(isQualiopiCertificationObtenue()),
    );
  }
  return {
    ...(await buildProductMetadata({
      locale,
      path: PATH,
      title: TITRE_META,
      description: DESCRIPTION_META,
    })),
    title: { absolute: TITRE_META },
    keywords: buildCommercialKeywords({ financementAffichable: isQualiopiCertificationObtenue() }),
  };
}

export default async function DevenirCommercialHub({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const loc = locale as Locale;

  // F3 : nouvelle page derrière `equipe.page_rejoindre` (éteint par défaut = page actuelle, inchangée).
  if (await interrupteurEquipeActif(CLES_EQUIPE.pageRejoindre)) {
    const presence = await chargerPresenceRegions();
    const jobPostingRejoindre = buildApporteurJobPostingJsonLd(locale);
    return (
      <>
        <div className="p27">
          <Container className="border-border border-b py-3">
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Équipe", href: "/equipe" },
                { nom: "Rejoindre l'équipe", href: PATH },
              ]}
            />
          </Container>
        </div>
        <PageRejoindre presence={presence} />
        {jsonLdRejoindre(loc).map((d, i) => (
          <JsonLd key={i} data={d} scriptId={`jsonld-rejoindre-${i}`} />
        ))}
        {jobPostingRejoindre ? (
          <JsonLd data={jobPostingRejoindre} scriptId="jsonld-commercial-jobposting" />
        ) : null}
      </>
    );
  }

  // Refonte 2027 : nouveau corps (serveur seulement) derrière la clé « landing-apporteurs », APRÈS le choix de la page
  // « Rejoindre l'équipe » ci-dessus (interrupteur équipe, lecture seule). L'ancien code suit, inchangé.
  if (await pageNouvelle("landing-apporteurs", locale)) {
    const { CorpsLandingApporteurs2027 } = await import("./_v2027/Corps");
    return <CorpsLandingApporteurs2027 />;
  }

  const p = chiffresApporteurs();
  const faq = faqPrincipale(p);
  const description = descriptionAnnonce();
  const jobPosting = buildApporteurJobPostingJsonLd(locale);

  return (
    <>
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={[{ href: PATH, label: "Devenir apporteur d'affaires" }]} />
      </Container>

      <ShellLanding landing={LANDING_MESURE}>
        <SectionsPrincipale p={p} faq={<ListeFaq items={faq} />} />
      </ShellLanding>
      <BlocAvisCollaborateurs />
      <CreditsPhotos />

      <JsonLd
        data={webPageApporteurs({
          locale: loc,
          path: PATH,
          name: "Devenir commercial IA indépendant · Axion-IA.com",
          description,
          speakable: [".en-bref p:not(.maj)", "h1"],
          ariane: true,
        })}
        scriptId="jsonld-commercial-webpage"
      />
      <JsonLd data={faqApporteurs(faq)} scriptId="jsonld-commercial-faq" />
      {jobPosting ? <JsonLd data={jobPosting} scriptId="jsonld-commercial-jobposting" /> : null}

      <StickyMobileCta
        href={RESERVATION}
        label="Réserver mon échange"
        track="commercial-sticky-apply"
        threshold={500}
        suivi={{ landing: LANDING_MESURE }}
        couleur="terracotta"
      />
    </>
  );
}
