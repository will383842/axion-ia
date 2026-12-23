import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import { classeEvenementAppel } from "@/lib/appel/evenement-appel";
import { getLocale, getTranslations } from "next-intl/server";
import { useId } from "react";
import NextLink from "next/link";
import { LogIn } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { QualiopiBadge } from "@/components/qualiopi/QualiopiBadge";
import { isQualiopiCertificationObtenue } from "@/server/qualiopi/config/flag";
import { MENTION_NON_AGREMENT, NDA_NUMERO } from "@/server/qualiopi/legal/legal-mentions";
import { BRAND } from "@/lib/brand";
import { EMAIL_LEGAL } from "@/lib/email/legal-footer";
import { ROUTES } from "@/lib/routes";
import { avisPublies } from "@/server/reviews/presence";
import { AI_ACT_NAV, PRESTATIONS_NAV } from "./prestations-nav";

const EMAIL_CONTACT = EMAIL_LEGAL.contactEmail;

/**
 * Pied de page v6 — refonte du 2026-11-11 d'après la maquette validée par Williams
 * (`_chantier-entete-pied/maquette-entete-pied.html`).
 *
 * - Quatre colonnes : Nos prestations · Ressources (sorties de l'en-tête) · Axion-IA.com ·
 *   Informations légales. Les 18 régions sortent des colonnes : une seule ligne
 *   « toutes nos régions » mène au hub `/implantations`.
 * - Fond sable clair (il était mocha sombre) : la palette [d1] ne veut qu'un seul
 *   bloc sombre par page, et c'est le contenu qui le porte.
 * - Mentions : déclaration d'activité AVEC sa phrase obligatoire (art. L.6352-12 C.
 *   trav., constantes de `legal-mentions.ts`), « Prix hors taxes. Prestations
 *   réservées aux professionnels. », e-mail, LinkedIn, Facebook.
 * - ⚠️ Pas de ligne « Page mise à jour le … » : le dépôt n'a aucune constante de
 *   fraîcheur À L'ÉCHELLE DU SITE (seulement des dates par page, comme
 *   `DATE_MISE_A_JOUR_JOURNEE_IA`). Une date écrite en dur sur ~17 600 routes
 *   mentirait dès le lendemain : la ligne est omise.
 * - Conservé du pied précédent : espaces formateur et apporteur, logo et liens
 *   Qualiopi sous drapeau, avis et cas concrets sous interrupteur,
 *   charte éditoriale / transparence / corrections / plan du site, `prefetch={false}`.
 */
export async function Footer() {
  const t = await getTranslations();
  const locale = await getLocale();
  const isFr = locale === "fr";
  const year = new Date().getFullYear();
  // Mention « organisme de formation certifié Qualiopi » du pied de page.
  // Découplé le 2026-07-25 (audit F13) : la visibilité des pages OF ne vaut plus
  // attestation de certification — cette mention exige la certification RÉELLE.
  const ofPublic = isQualiopiCertificationObtenue();
  // Lien « Avis clients » : présent dès qu'au moins un avis est publié (règle
  // automatique, src/content/preuves-sociales.ts ; compte en cache 5 min).
  const avisEnLigne = await avisPublies();

  // Les prestations : la Journée IA en tête, puis la même liste que le méga-menu de
  // l'en-tête (`prestations-nav.ts` — libellés de la maquette, `href` du SSOT
  // `services.ts`), la page AI Act, et Tarifs en clôture.
  const services = [
    { href: "/journee-ia", label: isFr ? "La Journée IA : audit et formation" : "The AI Day" },
    ...PRESTATIONS_NAV.map((p) => ({ href: p.href, label: isFr ? p.labelFr : p.labelEn })),
    { href: AI_ACT_NAV.href, label: isFr ? AI_ACT_NAV.labelFr : AI_ACT_NAV.labelEn },
    { href: "/tarifs", label: isFr ? "Tarifs" : "Pricing" },
  ];

  // Les ressources, sorties de l'en-tête (décision de Williams du 08/11/2026).
  const resources = [
    { href: "/guide-ia", label: isFr ? "Guide IA entreprise" : "Enterprise AI guide" },
    { href: "/roi", label: isFr ? "Simulateur de gains" : "Savings simulator" },
    { href: "/faq", label: isFr ? "Questions fréquentes" : "FAQ" },
    { href: "/blog", label: t("nav.blog") },
    { href: "/secteurs", label: isFr ? "L'IA par secteur" : "AI by sector" },
    { href: "/comparaisons", label: isFr ? "Comparatifs" : "Comparisons" },
    { href: "/glossaire", label: isFr ? "Glossaire" : "Glossary" },
    { href: ROUTES.barometre, label: isFr ? "Observatoire IA" : "AI Observatory" },
    ...(CAS_CONCRETS_AFFICHES ? [{ href: "/cas-concrets", label: t("nav.caseStudies") }] : []),
  ];

  // Identité + contact.
  const company = [
    { href: "/a-propos", label: t("nav.about") },
    // Fiche fondateur (E-E-A-T / Knowledge Panel — audit 2026-07-06). FR only
    // (page `/equipe/williams` servie uniquement en FR).
    ...(isFr ? [{ href: "/equipe/williams", label: "Williams Jullin, fondateur" }] : []),
    { href: "/methodologie", label: isFr ? "Méthodologie" : "Methodology" },
    // Hub /avis — absent tant qu'aucun avis n'est publié (le hub rend alors 404).
    ...(avisEnLigne ? [{ href: "/avis", label: isFr ? "Avis clients" : "Client reviews" }] : []),
    { href: "/presse", label: isFr ? "Presse" : "Press" },
    // « Rejoindre l'équipe » (décision Will B5, 2026-09-19) : une collaboratrice ou un collaborateur
    // n'est pas un salarié, ce lien n'est donc PAS rangé sous « Carrières ». Cible
    // `/devenir-commercial-ia` (page indexée), et non la landing de canal publicitaire de la maquette.
    // Le lien « Vous êtes collaboratrice ou collaborateur d'Axion-IA.com ? » plus bas mène, lui, à
    // l'espace des personnes déjà dans l'équipe.
    {
      href: "/devenir-commercial-ia",
      label: isFr ? "Rejoindre l'équipe" : "Join the team",
    },
    { href: "/contact", label: isFr ? "Nous écrire" : "Email us", cta: "footer-contact" },
    {
      href: "/appel",
      label: isFr ? "Réserver un appel" : "Book a call",
      classe: classeEvenementAppel("pied"),
      cta: "footer-appel",
    },
  ];

  // Sous-groupe « Carrières » de la colonne Axion-IA.com : les seuls emplois salariés.
  const careers = {
    title: isFr ? "Carrières" : "Careers",
    items: [{ href: "/carrieres", label: isFr ? "Nos offres d'emploi" : "Our job openings" }],
  };

  const legal = [
    { href: "/mentions-legales", label: isFr ? "Mentions légales" : "Legal notice" },
    { href: "/conditions-generales", label: isFr ? "CGV" : "Terms" },
    { href: "/politique-confidentialite", label: isFr ? "Confidentialité" : "Privacy" },
    { href: "/cookies", label: "Cookies" },
    { href: "/accessibilite", label: isFr ? "Accessibilité" : "Accessibility" },
    { href: "/reclamations", label: isFr ? "Réclamations" : "Complaints" },
    { href: "/reglement-interieur", label: isFr ? "Règlement intérieur" : "Internal regulations" },
    { href: "/sous-processeurs", label: isFr ? "Sous-traitants" : "Subprocessors" },
  ];

  // Liens utilitaires de la barre du bas (conservés du pied précédent).
  const utilitaires = [
    { href: "/charte-editoriale", label: isFr ? "Charte éditoriale" : "Editorial policy" },
    { href: "/transparence", label: isFr ? "Transparence IA" : "AI transparency" },
    { href: "/corrections", label: "Corrections" },
    { href: "/centre-aide", label: isFr ? "Centre d'aide" : "Help center" },
  ];

  const lienTexteCn =
    "text-fg hover:text-terracotta focus-visible:ring-terracotta focus-visible:ring-offset-sand inline-flex min-h-11 items-center rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none";
  const boutonEspaceCn =
    "border-fg-muted text-fg hover:border-terracotta hover:text-terracotta focus-visible:ring-terracotta focus-visible:ring-offset-sand inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none";

  return (
    <footer
      data-chrome="pied-public"
      className="bg-sand text-fg border-border relative isolate border-t text-sm"
      style={{
        // V-04 P0h (Sprint Correctif 2026-05-22) — CSS containment : isole les
        // décalages internes du pied (bascule de police) du CLS de la page.
        contain: "layout style",
      }}
    >
      {/* Même largeur que l'en-tête (`max-w-[1920px]`, rembourrage `lg:px-10`). */}
      <div className="mx-auto w-full max-w-[1920px] px-4 pt-12 pb-6 sm:px-6 lg:px-10 lg:pt-16">
        <nav
          aria-label={t("nav.footerLabel")}
          className="grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4"
        >
          <FooterColumn title={t("footer.services")} items={services} />
          <FooterColumn title={t("footer.resources")} items={resources} />
          <FooterColumn title={t("footer.company")} items={company} subgroup={careers} />
          <FooterColumn title={t("footer.legal")} items={legal} />
        </nav>

        <p className="border-border-strong mt-10 border-t pt-4">
          {isFr
            ? "Partout en France, dans vos locaux ou à distance : "
            : "Everywhere in France, at your premises or remotely: "}
          <Link href="/implantations" prefetch={false} className={`${lienTexteCn} font-semibold`}>
            {isFr ? "toutes nos régions" : "all our regions"}
          </Link>
        </p>

        <div className="border-border-strong text-fg-soft mt-6 grid gap-2 border-t pt-4">
          <p className="text-fg m-0 inline-flex flex-wrap items-baseline gap-x-3">
            <span
              className="text-xl leading-none font-medium tracking-tight"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              Axion
              <span aria-hidden="true" className="text-fg/70 mx-0.5">
                -
              </span>
              <span className="text-terracotta italic" style={{ fontFamily: "var(--font-serif)" }}>
                IA
              </span>
              <span
                className="text-fg-soft text-[0.55em] font-semibold tracking-normal"
                style={{ fontFamily: "var(--font-sans)" }}
              >
                .com
              </span>
            </span>
            <span className="text-fg-soft text-xs font-semibold">
              {isFr ? "Partenaire IA des PME et TPE" : "AI partner for SMEs"}
            </span>
          </p>
          {/* Déclaration d'activité : numéro et phrase obligatoire SOUDÉS (art.
              L.6352-12 C. trav.). Français seulement, comme la phrase légale. */}
          {isFr ? (
            <p className="m-0">{`Enregistré sous le numéro ${NDA_NUMERO}. ${MENTION_NON_AGREMENT}`}</p>
          ) : null}
          <p className="m-0">
            {isFr
              ? "Prix hors taxes. Prestations réservées aux professionnels."
              : "Prices exclude VAT. Services for professionals only."}
          </p>
          <div className="flex flex-wrap items-center gap-x-4">
            <span className="text-fg font-medium">{`© ${year} ${BRAND.legalName}`}</span>
            <a href={`mailto:${EMAIL_CONTACT}`} className={lienTexteCn} data-cta="footer-email">
              {EMAIL_CONTACT}
            </a>
            <SocialLinks lienCn={lienTexteCn} />
          </div>
          <ul className="flex flex-wrap items-center gap-x-4">
            {utilitaires.map((u) => (
              <li key={u.href}>
                <Link
                  href={u.href as never}
                  prefetch={false}
                  className={`${"classe" in u ? u.classe : ""} ${lienTexteCn}`}
                >
                  {u.label}
                </Link>
              </li>
            ))}
            <li>
              <a href="/sitemap-index.xml" className={lienTexteCn}>
                {t("footer.siteMap")}
              </a>
            </li>
          </ul>

          {/*
            Espace formateur — ajouté 2026-07-28, REMONTÉ EN CTA le 2026-08-01.
            Le lien magique reçu par e-mail vaut 15 minutes : sans cette porte,
            un formateur qui revenait la semaine suivante n'avait aucun chemin de
            retour. Bouton bordé et question adressée au formateur : trouvable d'un
            coup d'œil, sans concurrencer « Réserver un appel ».

            `rel="nofollow"` : la cible est `noindex`, et ce pied est rendu sur
            ~17 600 routes. `prefetch={false}` : inutile de précharger un espace
            que la quasi-totalité des visiteurs n'ouvrira jamais. La cible reste
            `/espace-formateur` (le garde redirige vers la connexion si besoin).
          */}
          <div className="mt-2 flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span>{isFr ? "Vous êtes formateur ?" : "Are you a trainer?"}</span>
              {/*
                `as never` : l'espace formateur n'est pas déclaré dans les
                `pathnames` de next-intl (outil interne, hors routage localisé).
              */}
              <Link
                href={"/espace-formateur" as never}
                prefetch={false}
                rel="nofollow"
                className={boutonEspaceCn}
              >
                <LogIn aria-hidden="true" className="h-3.5 w-3.5" />
                {isFr ? "Accéder à mon espace" : "Access my area"}
              </Link>
            </div>
            {/*
              Lien pour les collaboratrices et collaborateurs — ajouté 2026-10-10, même raison. Français
              seulement (la page d'arrivée n'existe pas en anglais ; c'est un texte adressé aux collaborateurs). `NextLink` et NON le `Link` de
              `@/i18n/navigation` : `/apporteur/*` est HORS du routage localisé.
            */}
            {isFr && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span>Vous êtes collaboratrice ou collaborateur d&apos;Axion-IA.com ?</span>
                <NextLink
                  href="/apporteur/dossier/retrouver"
                  prefetch={false}
                  rel="nofollow"
                  className={boutonEspaceCn}
                >
                  <LogIn aria-hidden="true" className="h-3.5 w-3.5" />
                  Accéder à mon espace
                </NextLink>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {/* Logo officiel Qualiopi seul (sans texte) — rendu uniquement en
                Phase B (OF_PUBLIC_DISCLOSURE_ENABLED + certificat renseigné),
                sinon null. Communication générale autorisée (jamais sur les
                PDF/attestations). */}
            <QualiopiBadge variant="logo" className="mt-4" />
          </div>
          {/* Liens réassurance OF — Phase B uniquement (pages gatées, sinon 404). */}
          {ofPublic ? (
            <ul className="flex flex-wrap gap-x-4">
              <li>
                <Link href={"/certification-qualiopi" as never} className={lienTexteCn}>
                  {isFr ? "Certification Qualiopi" : "Qualiopi certification"}
                </Link>
              </li>
            </ul>
          ) : null}
        </div>
      </div>
    </footer>
  );
}

interface FooterColumnProps {
  title: string;
  items: LienPied;
  // Sous-section optionnelle sous la liste principale (intertitre + liens),
  // ex. « Carrières » dans la colonne Axion-IA.com.
  subgroup?: { title: string; items: LienPied };
}
function FooterColumn({ title, items, subgroup }: FooterColumnProps) {
  const titreId = useId();
  const sousTitreId = useId();
  return (
    <div>
      {/* F0 (2026-11) — des `<p>`, et non des titres : le pied de page ne doit
          injecter aucun h1-h6 dans la hiérarchie des titres de chaque page.
          Chaque liste est nommée par son intitulé visible (`aria-labelledby`). */}
      <p
        id={titreId}
        className="text-fg-soft mb-2 text-[13px] font-semibold tracking-[0.06em] uppercase"
      >
        {title}
      </p>
      <FooterLinkList items={items} labelledBy={titreId} />
      {subgroup ? (
        <>
          <p
            id={sousTitreId}
            className="text-fg-soft mt-4 mb-1 text-xs font-semibold tracking-[0.06em] uppercase"
          >
            {subgroup.title}
          </p>
          <FooterLinkList items={subgroup.items} labelledBy={sousTitreId} />
        </>
      ) : null}
    </div>
  );
}

// Cibles tactiles de 44 px (`min-h-11`), WCAG 2.5.5.
type LienPied = ReadonlyArray<{ href: string; label: string; cta?: string }>;
function FooterLinkList({ items, labelledBy }: { items: LienPied; labelledBy: string }) {
  return (
    <ul aria-labelledby={labelledBy}>
      {items.map((item) => (
        <li key={item.href}>
          {/*
            🔴 `prefetch={false}` — POSÉ LE 2026-09-24, SUR MESURE.

            Le HTML servi par `/fr` répétait les mêmes URL (menu bureau, menu
            mobile, pied de page, corps), et chaque occurrence déclenchait son
            propre préchargement RSC : une cinquantaine de requêtes doublées par
            visite. (Le « 503 » relevé à l'époque n'était pas une réponse du
            serveur mais un artefact de l'outil de relevé — établi le 2026-09-25 ;
            le doublon, lui, était réel.) Un lien de pied de page est le moins
            probable des clics suivants. L'en-tête, lui, garde son préchargement :
            c'est par là qu'on navigue.
          */}
          <Link
            href={item.href as never}
            prefetch={false}
            {...(item.cta ? { "data-cta": item.cta } : {})}
            className="text-fg hover:text-terracotta focus-visible:ring-terracotta focus-visible:ring-offset-sand inline-flex min-h-11 items-center rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

// LinkedIn et Facebook en liens texte (maquette) : lisibles sans icône, et la même
// cible de 44 px que les autres liens de la barre du bas.
function SocialLinks({ lienCn }: { lienCn: string }) {
  return (
    <>
      <a
        href="https://www.linkedin.com/company/axion-ia-france/"
        target="_blank"
        rel="me noopener noreferrer external"
        className={lienCn}
      >
        LinkedIn
      </a>
      <a
        href="https://www.facebook.com/axioniacom"
        target="_blank"
        rel="me noopener noreferrer external"
        className={lienCn}
      >
        Facebook
      </a>
    </>
  );
}
