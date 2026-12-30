/**
 * Données structurées de la landing apporteurs v2027 : WebPage, FAQPage (texte visible = JSON-LD) et le JobPosting
 * prudent de l'ancienne page (décision de Will du 25/11/2026, construit par `buildApporteurJobPostingJsonLd`).
 * Le BreadcrumbList est émis par `FilAriane`.
 *
 * `/apporteur-affaires` (annexe `facebook`, la seule indexable) a les siennes : WebPage, BreadcrumbList et FAQPage,
 * JAMAIS de JobPosting (spec `plus-d-offre-d-emploi-google-pour-les-apporteurs`).
 */
import { webPageApporteurs, faqApporteurs } from "@/components/recrutement/landings/jsonld";
import { TUNNEL_FACEBOOK_META } from "@/content/recrutement/tunnel-facebook";
import { buildBreadcrumbJsonLd } from "@/lib/seo";
import { buildApporteurJobPostingJsonLd } from "@/lib/seo/job-posting-apporteur";

import { ANNEXES } from "./annexes-2027";
import {
  CHEMIN,
  DATE_MAJ_ISO,
  DESCRIPTION_META,
  FAQ,
  FAQ_FACEBOOK,
  TITRE_META,
  type QuestionApporteur,
} from "./contenu-2027";
import { TEXTES_APPORTEUR } from "./textes-apporteur-2027";

/** Les questions affichées par la page : le même texte que la liste visible. */
const faqVisible = (questions: ReadonlyArray<QuestionApporteur>, dateMaj = DATE_MAJ_ISO) =>
  faqApporteurs(
    questions.map((f) => ({ question: f.q, reponse: f.r })),
    dateMaj,
  );

export function jsonLdLandingApporteurs2027() {
  const webPage = webPageApporteurs({
    locale: "fr",
    path: CHEMIN,
    name: TITRE_META,
    description: DESCRIPTION_META,
    speakable: ["h1", "[data-en-bref]"],
    ariane: true,
    dateModified: DATE_MAJ_ISO,
  });
  return [webPage, faqVisible(FAQ), buildApporteurJobPostingJsonLd("fr")] as const;
}

export function jsonLdAnnexeFacebook2027() {
  const { chemin } = ANNEXES.facebook;
  return [
    webPageApporteurs({
      locale: "fr",
      path: chemin,
      name: TUNNEL_FACEBOOK_META.title,
      description: TUNNEL_FACEBOOK_META.description,
      speakable: ["h1", "[data-en-bref]"],
      ariane: true,
      dateModified: TEXTES_APPORTEUR.dateMajIso,
    }),
    buildBreadcrumbJsonLd({
      locale: "fr",
      items: [
        { name: "Accueil", href: "/" },
        { name: "Apporteurs d’affaires", href: chemin },
      ],
    }),
    faqVisible(FAQ_FACEBOOK, TEXTES_APPORTEUR.dateMajIso),
  ] as const;
}
