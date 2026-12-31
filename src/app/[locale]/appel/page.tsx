import type { Metadata } from "next";
import Image from "next/image";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import {
  hotesDuSite,
  pageOrigineDepuisReferer,
  suiviOrigineActif,
} from "@/server/calendly/page-origine";
import { routing } from "@/i18n/routing";
import { Container } from "@/components/layout/Container";
import { Link } from "@/i18n/navigation";
import { ROUTES } from "@/lib/routes";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { JsonLd } from "@/components/marketing/JsonLd";
import {
  buildBreadcrumbJsonLd,
  buildProductMetadata,
  buildServiceJsonLd,
  SITE_URL,
} from "@/lib/seo";
import { CalendlyInlineWidget } from "@/components/booking/CalendlyInlineWidget";
import { CHAMPS, reservationDirecteActive } from "@/server/calendly/formulaire-reservation";
import { CalendlyEventCapture } from "@/components/booking/CalendlyEventCapture";
import { ArriveeReservationMesure } from "@/components/lp/ArriveeReservationMesure";
import { ArrowLeft, ArrowRight, Clock, Shield, CheckCircle, Calendar, Target } from "lucide-react";
import {
  lireChoixRendezVous,
  lireDepuis,
  lireSuiviArrivee,
  utmSourceParDefaut,
  lienDuCalendrier,
  parametresDuChoix,
  parametresDuRetour,
  resoudreChoix,
  resoudreLesDeuxChoix,
  utmContentDuChoix,
  PARAM_DEPUIS,
  PARAM_RDV,
  type ChoixRendezVous,
  type ChoixPublic,
  type ChoixResolu,
  type SuiviArrivee,
} from "@/server/calendly/choix-rendez-vous";
import { lireJetonDemande } from "@/features/tour-de-france/jeton-demande";
import { configDuChoix, estUnChoixPublic } from "@/server/calendly/types-reservables";
import { nosEmailsPourEchangeFormateur } from "@/server/calendly/annonces-echange-formateur";
import { candidatureDuJetonReservation } from "@/server/qualiopi/formateurs-independants/jeton-reservation";
import {
  jetonVslValide,
  PARAM_JETON_VSL,
} from "@/features/commercial-application/identite-reservation-vsl";

import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { BlocAvis } from "@/components/reviews/BlocAvis";
import { PORTEES } from "@/lib/reviews/portees";
import { partageCarte } from "@/lib/images/cartes";
/**
 * 15 minutes — la fraîcheur des CRÉNEAUX, pas celle du texte. Aligné sur
 * `SLOTS_REVALIDATE_SECONDS` (`src/server/calendly/availability.ts`) ; la valeur
 * doit être un littéral, Next exige qu'elle soit analysable statiquement.
 *
 * 🔴 CET EXPORT EST INERTE : la route est rendue DYNAMIQUEMENT, parce qu'elle `await`
 * `searchParams` (extraction UTM, plus bas). Il n'y a AUCUNE entrée de page à revalider, et la
 * fraîcheur des créneaux vient du cache de données du `fetch` (`CALENDLY_SLOTS_TAG` et chemin).
 *
 * Ce que reçoit le visiteur se décide dans `src/proxy.ts` :
 *  - par défaut : `Cache-Control: private, no-cache, no-store` (Cloudflare ne garde rien) ;
 *  - `APPEL_CACHE_COURT="true"` (pic de visiteurs) : `public, max-age=0, s-maxage=60`, sans
 *    `Set-Cookie`, pour le seul GET anonyme de `/fr/appel` sans paramètre
 *    (`src/lib/http/cache-court-appel.ts`). Tout ce que cette page lit du visiteur (cookie,
 *    en-tête, paramètre) doit donc être écarté par cette fonction, sinon la copie d'un visiteur
 *    serait servie à un autre. Et un créneau pris peut y rester affiché 60 s de plus.
 *
 * ⚠️ ON GARDE L'EXPORT QUAND MÊME, et c'est délibéré : il est inerte SOUS CONDITION.
 * Le jour où quelqu'un déplace l'extraction UTM côté client, la page redevient
 * prérendable et cet export reprend son sens — l'avoir retiré ferait alors
 * servir un repli figé.
 *
 * ⚠️ RÈGLE D'ORDRE : tout lot qui touche ce fichier rejoue la mesure en GET
 * (`curl -s -D - -o /dev/null -H 'Accept: text/html' https://axion-ia.com/fr/appel`)
 * AVANT de fusionner. La prémisse de l'invalidation des créneaux repose sur elle.
 */
export const revalidate = 900;

interface Props {
  params: Promise<{ locale: string }>;
  /**
   * Sprint Notif Infra 2026-05-26 / fix P1-5 audit 2026-05-27 — searchParams
   * UTM extraits côté Server Component et passés au CalendlyEventCapture
   * pour attribution analytics.
   */
  searchParams: Promise<Record<string, string | undefined>>;
}

/**
 * UN SEUL rendez-vous gratuit, l’« Diagnostic IA » de 45 minutes (règle r10
 * du Brain, décidée par Williams le 07/11/2026 ; avant : deux rendez-vous au choix,
 * chantier « Types de rendez-vous », L2, 2026-10-04).
 *
 * `?rdv=diagnostic` ouvre directement le calendrier ; sans paramètre, la page montre
 * la carte unique. Un ancien lien `?rdv=projet` (ou `/appel/echange-projet`) est
 * rabattu sur `diagnostic` à l'AFFICHAGE, `depuis` et les UTM conservés ; le report
 * et l'annulation d'un échange projet déjà réservé ne passent pas par cette page
 * (ils lisent le type d'origine du rendez-vous). Les URL Calendly ne sont plus lues ici : elles
 * passent TOUTES par `server/calendly/choix-rendez-vous.ts`, qui porte aussi le
 * repli silencieux du diagnostic sur le type appel quand il est introuvable.
 * `?depuis=<emplacement>`, nettoyé par `lireDepuis`, est recopié dans le `utm_content` de notre
 * capture (`diagnostic:accueil-hero`) ; vers Calendly, il part dans `utm_term`.
 *
 * Le choix est rendu CÔTÉ SERVEUR, en liens simples : aucun JavaScript ajouté,
 * aucun saut de mise en page (CLS 0).
 */

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const isFr = locale === "fr";
  // Un rendez-vous « En privé » (échange apporteur, salon) ne s'indexe JAMAIS :
  // son lien est secret, et cette page n'est que son calendrier.
  const choixDemande = lireChoixRendezVous((await searchParams)[PARAM_RDV]);
  if (choixDemande && !estUnChoixPublic(choixDemande)) {
    return {
      title: { absolute: `${configDuChoix(choixDemande).nom} · réservation · Axion-IA.com` },
      robots: { index: false, follow: false },
    };
  }
  // Refonte 2027 : même adresse, même canonique ; porte 2 (`?rdv=demande-diagnostic`) en noindex, canonique /appel.
  if (
    isFr &&
    (!choixDemande || estUnChoixPublic(choixDemande)) &&
    (await pageNouvelle("appel", locale))
  ) {
    const { metaAppel2027 } = await import("./_v2027/meta-2027");
    const { porteDemandee } = await import("./_v2027/rendre");
    return avecApercu("appel", await metaAppel2027(porteDemandee((await searchParams)[PARAM_RDV])));
  }
  // Le titre reprend l'ancre nav/footer « Réserver un appel » pour aligner le
  // label sitelink sur l'intention de recherche (audit sitelinks 2026-07-06).
  const titleStr = isFr
    ? "Un premier échange gratuit : par où commencer · Axion-IA.com"
    : "Book a call · your AI project · Axion-IA.com";
  return {
    ...(await buildProductMetadata({
      locale,
      path: "/appel",
      title: titleStr,
      // 2026-11-08 : UN seul rendez-vous gratuit (Diagnostic IA, 45 minutes) — sous
      // `META_DESCRIPTION_MAX` (158), donc servie ENTIÈRE.
      // 2026-09-25 : « Sans engagement ni pression commerciale » → « Gratuit et
      // sans engagement ». Règle de Will : le diagnostic est GRATUIT, et
      // « sans engagement » seul laisse croire qu'il est payant.
      // Avant le 2026-08-31 elle en faisait 212 : la prod s'arrêtait sur
      // « …SaaS web… » et perdait la clause finale, qui est la seule promesse
      // différenciante de la page. Elle figurait à ce titre dans la `DETTE` du
      // garde-fou `meta-description-longueur.spec.ts`, d'où sa ligne a été
      // retirée en même temps que ce raccourcissement — le cliquet exige que le
      // chiffre reste exact, il rougit donc si l'un bouge sans l'autre.
      description: isFr
        ? "Vous ne savez plus par où commencer avec l’IA ? Un premier échange gratuit, en visio ou au téléphone : vous repartez avec des pistes concrètes."
        : "A free first call, by video or phone: we take stock of your AI project with the Axion-IA.com team.",
      // Image de partage : carte « offre » du système d'images (`/api/og/images/diagnostic-ia`).
      ...partageCarte("diagnostic-ia", SITE_URL),
    })),
    title: { absolute: titleStr },
  };
}

export default async function AppelPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const sp = await searchParams;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const isFr = locale === "fr";

  const choixBrut = lireChoixRendezVous(sp[PARAM_RDV]);
  // Un seul rendez-vous public (règle r10 du Brain) : l'ancien échange projet s'affiche
  // comme le Diagnostic IA.
  const choix = choixBrut === "projet" ? "diagnostic" : choixBrut;
  const depuis = lireDepuis(sp[PARAM_DEPUIS]);
  // Les UTM d'ARRIVÉE (L5a) : lus une fois, bornés, puis recopiés par chaque
  // lien du parcours — sans quoi le premier clic effaçait l'attribution.
  const suivi = lireSuiviArrivee(sp);
  // C12 : première page du parcours, l'article d'où vient le visiteur se lit côté serveur dans le
  // `Referer`, puis voyage avec les autres paramètres de suivi (jamais en `utm_content`). Éteint
  // par défaut : sans le drapeau, le `Referer` n'est même pas lu.
  if (!suivi.po && suiviOrigineActif()) {
    const po = pageOrigineDepuisReferer((await headers()).get("referer"), hotesDuSite(SITE_URL));
    if (po) suivi.po = po;
  }
  // Échange apporteur ouvert depuis l'e-mail « C'est noté » (`?j=<jeton>`) : le
  // jeton, s'il est VALIDE, est recopié dans chaque créneau pour que le formulaire
  // de réservation reconnaisse la personne (comme la page merci). Faux, expiré ou
  // sur un autre type de rendez-vous : ignoré, jamais recopié.
  const jetonApporteur =
    choix === "apporteur" ? (jetonVslValide(sp[PARAM_JETON_VSL]) ?? undefined) : undefined;
  // Lot B (M25) : échange formateur ouvert depuis F1 ou F7 (`?j=<jeton>`). Le jeton
  // signé, s'il est VALIDE, est recopié dans chaque créneau pour préremplir le
  // formulaire ; faux ou échu : ignoré, jamais recopié.
  const jetonFormateur =
    choix === "formateur" && candidatureDuJetonReservation(sp[PARAM_JETON_VSL], new Date())
      ? String(sp[PARAM_JETON_VSL])
      : undefined;
  // Visio du Tour France IA ouverte depuis la mini-demande (`?j=<jeton>`, domaine
  // `tour-demande-v1`, distinct du jeton de la page vidéo) : recopié dans chaque créneau pour
  // préremplir le formulaire. Faux, expiré ou sur un autre choix : ignoré, jamais recopié.
  const jetonTour =
    choix === "tour" && lireJetonDemande(sp[PARAM_JETON_VSL])
      ? String(sp[PARAM_JETON_VSL])
      : undefined;
  // Nos e-mails (F3, F4) ne sont annoncés que s'ils partent vraiment.
  const nosEmails = choix === "formateur" ? await nosEmailsPourEchangeFormateur() : false;
  // Une seule lecture de la liste des types (en cache 24 h) pour les deux.
  const resolus = await resoudreLesDeuxChoix();
  // Les deux types privés (apporteur, salon) ne sont pas dans `resolus` : ils se
  // résolvent à part, avec la même règle (`resoudreChoix`).
  const resolu: ChoixResolu = !choix
    ? resolus.diagnostic
    : estUnChoixPublic(choix)
      ? resolus[choix]
      : await resoudreChoix(choix);
  // Un type privé n'a ni description structurée ni fil d'Ariane de référencement.
  const referencable = !choix || estUnChoixPublic(choix);

  // Refonte 2027 : le nouveau corps (deux portes, créneaux, FAQ) remplace SEUL le bloc ci-dessous, pour les rendez-vous
  // publics. Interrupteur éteint : jamais atteint. Les rendez-vous privés (apporteur, salon, formateur, tour) : juste après.
  if (isFr && referencable && (await pageNouvelle("appel", locale))) {
    const { porteDemandee, rendreAppel2027 } = await import("./_v2027/rendre");
    return rendreAppel2027({
      locale,
      porte: porteDemandee(sp[PARAM_RDV]),
      resolu,
      depuis,
      suivi,
      creneauIndisponible: sp["creneau"] === "indisponible",
    });
  }

  const jeton = jetonApporteur ?? jetonFormateur ?? jetonTour;

  // Même gabarit pour un rendez-vous privé, avec les libellés de son type. Ses créneaux mènent à NOTRE formulaire :
  // réservation directe éteinte, ils tourneraient en rond (`/reserver` renvoie ici), l'ancien corps reste donc servi.
  if (
    isFr &&
    choix &&
    !referencable &&
    reservationDirecteActive() &&
    (await pageNouvelle("appel", locale))
  ) {
    const { rendrePrive2027 } = await import("./_v2027/rendre");
    return (
      <>
        {choix === "tour" ? (
          <ArriveeReservationMesure landing="tour-france-ia" placement={depuis} />
        ) : null}
        {await rendrePrive2027({
          locale,
          config: configAffichee(choix, nosEmails),
          resolu,
          parametresCreneau: parametresDuCreneau(choix, depuis, suivi, jeton),
        })}
      </>
    );
  }

  // Sprint Notif Infra 2026-05-26 / fix P1-5 — extraction UTM côté Server.
  const trackingContext: {
    pageUrl: string;
    utmSource?: string;
    utmCampaign?: string;
    utmMedium?: string;
    utmContent?: string;
    referrer?: string;
  } = {
    pageUrl: `${SITE_URL}${choix ? lienDuCalendrier(locale, choix, depuis, suivi) : `/${locale}/appel`}`,
  };
  const sourceDefaut = choix ? utmSourceParDefaut(choix) : null;
  if (suivi.utm_source) trackingContext.utmSource = suivi.utm_source;
  else if (sourceDefaut) trackingContext.utmSource = sourceDefaut;
  if (suivi.utm_campaign) trackingContext.utmCampaign = suivi.utm_campaign;
  if (suivi.utm_medium) trackingContext.utmMedium = suivi.utm_medium;
  if (suivi.ref) trackingContext.referrer = suivi.ref;
  if (choix) trackingContext.utmContent = utmContentDuChoix(choix, depuis);

  const jsonLd = buildServiceJsonLd({
    locale: locale as "fr" | "en",
    path: "/appel",
    name: isFr ? "Un premier échange gratuit · Axion-IA.com" : "A free first call · Axion-IA.com",
    description: isFr
      ? "Un premier échange gratuit, en visioconférence Google Meet ou au téléphone, avec un collaborateur d’Axion-IA.com : on fait le point sur votre besoin — audit, formation, intégration et automatisation, coaching."
      : "A free first call, by Google Meet video or phone, with the Axion-IA.com team: we take stock of your need — audit, training, integration and automation, coaching.",
  });

  const breadcrumbJsonLd = buildBreadcrumbJsonLd({
    locale: locale as "fr" | "en",
    items: [
      { name: isFr ? "Accueil" : "Home", href: "/" },
      { name: "Réserver un appel", href: "/appel" },
    ],
  });

  return (
    <>
      {referencable ? <JsonLd data={jsonLd} /> : null}
      {referencable ? <JsonLd data={breadcrumbJsonLd} /> : null}
      {/* Le composant préfixe déjà « Accueil » (fullItems) : le repasser ici
          affichait « Accueil / Accueil / … » à l'écran. */}
      <Breadcrumbs items={[{ label: "Réserver un appel", href: "/appel" }]} emitJsonLd={false} />
      {/* GEO-123 (audit GEO/AEO 2026-08-14) — `<div>` et NON `<main>` : le
          layout `[locale]` porte deja `<main id="main">`, cible du lien
          d'evitement. Un second `<main>` imbrique rend le contenu principal
          non identifiable pour les technologies d'assistance ET pour les
          extracteurs de contenu principal des moteurs. */}
      <div>
        {/* Tour France IA (2026-10-26) : l'arrivée ici EST le clic « Participer »
            de la landing, qui ne porte aucune mesure. Console : Tunnels → Tour. */}
        {/* `/fr/appel?rdv=tour` monte aussi ce composant, mais `funnelKeyFromPath`
            ne reconnaît que `/appel/tour-france-ia` : l'arrivée y est perdue.
            Accepté — aucun lien interne ne mène à cette URL. */}
        {choix === "tour" ? (
          <ArriveeReservationMesure landing="tour-france-ia" placement={depuis} />
        ) : null}
        {choix ? (
          <Calendrier
            choix={choix}
            resolu={resolu}
            depuis={depuis}
            suivi={suivi}
            jeton={jeton}
            nosEmails={nosEmails}
            locale={locale}
            isFr={isFr}
            trackingContext={trackingContext}
          />
        ) : (
          <ChoixDuRendezVous depuis={depuis} suivi={suivi} locale={locale} />
        )}

        {/* CTA fallback bas de page — pour les visiteurs qui préfèrent un autre
            canal que le calendrier (ex : DSI qui veut un échange par e-mail
            avant de bloquer un créneau). */}
        <section aria-labelledby="appel-cta-h2" className="bg-terracotta py-16 sm:py-20">
          <Container>
            <div className="mx-auto max-w-2xl text-center">
              <h2
                id="appel-cta-h2"
                className="text-paper text-2xl font-semibold tracking-tight sm:text-3xl"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                {isFr ? "Vous préférez écrire d'abord ?" : "Prefer to write first?"}
              </h2>
              <p className="text-paper mt-4 text-base leading-relaxed">
                {isFr
                  ? "Décrivez votre projet par message — nous vous répondons avec une proposition de créneau ou une réponse écrite directe."
                  : "Describe your project by message — we reply with a proposed slot or a direct written answer."}
              </p>
              <Link
                href={"/contact" as never}
                data-cta="appel_footer_contact"
                className="bg-paper text-terracotta hover:bg-paper/90 focus-visible:ring-paper focus-visible:ring-offset-terracotta mt-8 inline-flex h-14 items-center gap-2 rounded-full px-8 text-base font-semibold transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                {isFr ? "Écrire un message" : "Send a message"}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {isFr ? (
                <p className="text-paper/90 mt-6 text-sm">
                  <Link href="/journee-ia" className="underline underline-offset-4">
                    Voir comment se passe la Journée IA : audit le matin, formation l’après-midi
                  </Link>
                </p>
              ) : null}
            </div>
          </Container>
        </section>
      </div>
      {/* Le bandeau mobile « Premier contact » a été RETIRÉ (2026-10-04) : il
          pointait vers cette même page, donc, en mode calendrier, il aurait
          ramené au choix. Le choix tient dans le premier écran ; le calendrier
          EST la page. Un composant client de moins. */}
    </>
  );
}

/** `/fr/appel?rdv=diagnostic&depuis=…&utm_source=…` — lien simple, rendu serveur. */
function lienDuChoix(
  locale: string,
  choix: ChoixRendezVous,
  depuis: string | null,
  suivi: SuiviArrivee,
): string {
  return `/${locale}/appel?${parametresDuChoix(choix, depuis, suivi)}`;
}

/** Les libellés du type ; l'étape 2 annonce nos e-mails seulement s'ils partent (échange formateur, M25). */
function configAffichee(choix: ChoixRendezVous, nosEmails: boolean) {
  const base = configDuChoix(choix);
  return nosEmails && base.deuxiemeEtapeAvecNosEmails
    ? { ...base, deuxiemeEtape: base.deuxiemeEtapeAvecNosEmails }
    : base;
}

/** Recopié dans chaque lien de créneau : le choix, le suivi, et le jeton de préremplissage déjà vérifié. */
function parametresDuCreneau(
  choix: ChoixRendezVous,
  depuis: string | null,
  suivi: SuiviArrivee,
  jeton: string | undefined,
): string {
  return (
    parametresDuChoix(choix, depuis, suivi) +
    (estUnChoixPublic(choix) ? `&${CHAMPS.profil}=client` : "") +
    (jeton ? `&${PARAM_JETON_VSL}=${encodeURIComponent(jeton)}` : "")
  );
}

/**
 * Le clic sur une carte devient l'événement Plausible « Appel choix », sans JS
 * dans la page : `surveillerClics` (`mesure-plausible.ts`) lit les classes
 * `plausible-event-*` du lien cliqué. Propriétés : `rdv` (la carte) et `depuis`
 * (l'emplacement, déjà nettoyé par `lireDepuis` : minuscules, chiffres, tirets).
 */
function classeDepuis(depuis: string | null): string {
  return depuis ? `plausible-event-depuis=${depuis}` : "";
}

/** Les choix que l'écran d'entrée PROPOSE : un seul (le diagnostic est rabattu sur lui). */
const CHOIX_AFFICHES: readonly ChoixPublic[] = ["diagnostic"];

/** « 45 min », lue chez Calendly ; rien si la durée est inconnue. */
function libelleDuree(resolu: ChoixResolu): string | null {
  return resolu.dureeMinutes ? `${resolu.dureeMinutes} min` : null;
}

/**
 * L'ÉCRAN D'ENTRÉE — UNE SEULE carte : le Diagnostic IA de 45 minutes
 * (audit harmonie A08, décision n° 12 ; règle r10 du Brain).
 *
 * 🔑 Elle mène au type `diagnostic`. Le type `projet` reste joignable par
 * `?rdv=projet` (anciens liens, e-mails déjà partis) mais s'affiche comme lui.
 * La durée de la carte est la PROMESSE du site (45 minutes, en dur) ; l'écran du
 * calendrier lit toujours la durée réelle chez Calendly.
 */
function ChoixDuRendezVous({
  depuis,
  suivi,
  locale,
}: {
  depuis: string | null;
  suivi: SuiviArrivee;
  locale: string;
}) {
  return (
    <section aria-labelledby="appel-hero-h1" className="bg-canvas pt-6 pb-12 sm:pt-10 sm:pb-16">
      <Container>
        {/* CLS : hauteurs réservées sous 640 px (rem, mesurées sur le build de production, valeur la plus haute entre police web et replis), pour que le bouton du Diagnostic ne bouge pas à l'échange de police. */}
        <div className="mx-auto min-h-[14.25rem] max-w-3xl text-center min-[360px]:min-h-[12.2rem] min-[390px]:min-h-[11.3rem] sm:min-h-0">
          <p className="text-terracotta mb-2 inline-flex items-center gap-2 text-[11px] font-semibold tracking-widest uppercase sm:text-xs">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            Visio ou téléphone · gratuit
          </p>
          <h1
            id="appel-hero-h1"
            className="text-fg text-[clamp(1.625rem,4vw,2.5rem)] leading-tight font-semibold tracking-tight"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            Un premier échange gratuit pour savoir par où commencer
          </h1>
          <p className="text-fg-soft mt-3 text-[15px]">
            {locale === "fr" ? "Juste une question ? " : "Just a question? "}
            <Link
              href={{ pathname: ROUTES.contact, query: { depuis: "appel" } }}
              className="text-terracotta-deep plausible-event-name=Appel+question inline-flex min-h-11 items-center font-semibold underline underline-offset-2"
            >
              {locale === "fr" ? "Écrivez-nous" : "Write to us"}
            </Link>
          </p>
        </div>

        <ul className="mx-auto mt-6 max-w-xl sm:mt-8">
          <li className="border-terracotta bg-paper shadow-terracotta/10 relative flex min-h-[46.4rem] flex-col rounded-3xl border-2 p-5 shadow-xl min-[360px]:min-h-[44.5rem] min-[390px]:min-h-[38.7rem] sm:min-h-0 sm:p-7">
            <span
              className="bg-terracotta text-mocha-fg flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
              aria-hidden="true"
            >
              <Target className="h-5 w-5" />
            </span>
            <h2
              className="text-fg mt-4 text-2xl font-semibold tracking-tight"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              Un premier échange gratuit
            </h2>
            <p className="text-terracotta-deep mt-1 text-sm font-semibold">
              Gratuit · En visio ou au téléphone
            </p>
            <p className="text-fg mt-4 text-base font-medium">
              Un premier échange gratuit, en visio ou au téléphone, avec un collaborateur
              d’Axion-IA.com.
            </p>
            <p className="text-fg-soft mt-1 text-[15px] leading-relaxed">
              Vous décrivez votre activité et ce qui vous prend du temps ; vous repartez avec des
              pistes concrètes pour savoir par où commencer. Vous décidez ensuite de la suite.
            </p>
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Sujets possibles">
              {["Audit", "Formation", "Intégration et automatisation", "Coaching"].map((sujet) => (
                <li
                  key={sujet}
                  className="border-border text-fg-soft rounded-full border px-3 py-1 text-[13px]"
                >
                  {sujet}
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-6">
              <a
                href={lienDuChoix(locale, "diagnostic", depuis, suivi)}
                data-cta="appel_choix_diagnostic"
                className={`plausible-event-name=Appel+choix plausible-event-rdv=diagnostic ${classeDepuis(depuis)} bg-terracotta text-mocha-fg hover:bg-terracotta-deep focus-visible:ring-terracotta inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-base font-semibold transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none max-[429px]:min-h-[3.8125rem]`}
              >
                Réserver un appel
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </li>
        </ul>

        <p className="text-fg-soft mx-auto mt-6 flex max-w-4xl flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center text-[13px]">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle className="text-sage h-4 w-4" aria-hidden="true" />
            Confirmation immédiate
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Shield className="text-sage h-4 w-4" aria-hidden="true" />
            Annulable en un clic
          </span>
        </p>
      </Container>
    </section>
  );
}

/**
 * L'ÉCRAN DU CALENDRIER — celui d'avant, sur le type choisi.
 *
 * Les libellés propres à chaque type (nom, titre, promesse, trois étapes) viennent
 * de la table `types-reservables.ts` : un cinquième type s'y règle en une entrée,
 * sans toucher à cette page.
 */
function Calendrier({
  choix,
  resolu,
  depuis,
  suivi,
  jeton,
  nosEmails = false,
  locale,
  isFr,
  trackingContext,
}: {
  choix: ChoixRendezVous;
  resolu: ChoixResolu;
  depuis: string | null;
  suivi: SuiviArrivee;
  /** Jeton de l'étape 1 de la page vidéo, ou de F1 / F7 (formateur), déjà vérifié. */
  jeton?: string | undefined;
  /** Lot B (M25) : nos e-mails de l'échange formateur partent (F3, F4). */
  nosEmails?: boolean;
  locale: string;
  isFr: boolean;
  trackingContext: {
    pageUrl: string;
    utmSource?: string;
    utmCampaign?: string;
    utmMedium?: string;
    utmContent?: string;
    referrer?: string;
  };
}) {
  const config = configAffichee(choix, nosEmails);
  const duree = libelleDuree(resolu);
  const utmContent = utmContentDuChoix(choix, depuis);
  const retour = parametresDuRetour(depuis, suivi);
  const parametresCreneau = parametresDuCreneau(choix, depuis, suivi, jeton);
  const retourAuChoix = retour ? `/${locale}/appel?${retour}` : `/${locale}/appel`;
  return (
    <>
      {/* Hero ultra-compact — l'utilisateur est ici pour réserver, pas lire.
          Texte condensé pour que le calendrier soit visible above-the-fold
          (sans scroll initial sur desktop 1366x768+ et mobile iPhone 12+). */}
      <section aria-labelledby="appel-hero-h1" className="bg-canvas pt-6 pb-4 sm:pt-10 sm:pb-6">
        <Container>
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-terracotta mb-2 inline-flex items-center gap-2 text-[11px] font-semibold tracking-widest uppercase sm:text-xs">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              {config.nom} · {config.promesse}
            </p>
            <h1
              id="appel-hero-h1"
              className="text-fg text-[clamp(1.625rem,4vw,2.5rem)] leading-tight font-semibold tracking-tight"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {config.titre}
            </h1>
            {/* Lien DISCRET pour changer d'avis : le choix n'enferme pas. Il ramène
                à l'écran du choix PUBLIC — donc il n'existe pas pour un rendez-vous
                « En privé », qui n'y figure pas et que le visiteur n'a pas « choisi ». */}
            {config.public && CHOIX_AFFICHES.length > 1 ? (
              <a
                href={retourAuChoix}
                data-cta="appel_changer_de_rendez_vous"
                className="text-fg-soft hover:text-terracotta-deep focus-visible:ring-terracotta mt-1 inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-sm underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:outline-none"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Changer de rendez-vous
              </a>
            ) : null}
          </div>
        </Container>
      </section>

      {/* Section calendrier Calendly — layout mobile-first :
          - Mobile (<lg) : widget Calendly EN PREMIER (above-the-fold prio),
            sidebar (portrait + steps + trust) empilée DESSOUS.
          - Desktop (≥lg) : grid 2 cols, sidebar à gauche sticky, widget à
            droite (réordonnés via lg:order-1/lg:order-2).
          Depuis ADR 0038 le contenu de ce cadre est rendu côté serveur
          (créneaux en HTML statique) : plus rien de Calendly n'est chargé par
          le navigateur tant que le visiteur ne clique pas un créneau. */}
      <section aria-labelledby="appel-calendar-h2" className="bg-canvas pb-12 sm:pb-16">
        <Container>
          <h2 id="appel-calendar-h2" className="sr-only">
            Calendrier de réservation
          </h2>
          <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(280px,1fr)_minmax(0,2fr)] lg:gap-10">
            <aside className="order-2 space-y-5 lg:sticky lg:top-24 lg:order-1 lg:self-start">
              {/* Portrait Williams */}
              <div className="bg-sand flex items-center gap-4 rounded-2xl p-5">
                <div className="ring-paper relative h-14 w-14 shrink-0 overflow-hidden rounded-full ring-2">
                  <Image
                    src="/images/axion-ia-fondateur-williams-jullin-portrait-professionnel.jpg"
                    alt="Williams Jullin, fondateur d'Axion-IA.com, en veste beige et chemise blanche, devant un feuillage vert"
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                </div>
                <div>
                  <p className="text-fg-soft text-[11px] tracking-widest uppercase">Avec</p>
                  <p
                    className="text-fg leading-tight font-semibold"
                    style={{ fontFamily: "var(--font-serif)" }}
                  >
                    L&apos;équipe Axion-IA.com
                  </p>
                  <p className="text-fg-soft mt-0.5 text-xs">Consultants IA</p>
                </div>
              </div>

              {/* Steps "Comment ça marche" */}
              <div className="bg-paper border-border rounded-2xl border p-5">
                <h3
                  className="text-fg mb-4 text-sm font-semibold"
                  style={{ fontFamily: "var(--font-serif)" }}
                >
                  Comment ça marche
                </h3>
                <ol className="space-y-3">
                  {[
                    // 🔴 Le CHOIX DU FORMAT s'annonce ici (étape 1), et pas
                    // ailleurs : c'est le moment où l'on s'apprête à cliquer.
                    // Chantier visio (B5, Will 28/09) : « Discutons » se tient en
                    // Google Meet SEULEMENT (`DISCUTONS_MEET_SEUL`). Les trois
                    // textes viennent de la table des types (`types-reservables.ts`),
                    // où chacun dit ce que le code envoie vraiment pour CE type.
                    config.premiereEtape,
                    config.deuxiemeEtape,
                    config.troisiemeEtape,
                  ].map((step, i) => (
                    <li key={step} className="flex gap-3">
                      <span className="bg-terracotta text-paper flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
                        {i + 1}
                      </span>
                      <p className="text-fg-soft text-sm leading-relaxed">{step}</p>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Trust signals 3 cols — la durée vient de Calendly (jamais écrite
                  en dur : elle a déjà divergé une fois, le 2026-08-27). */}
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-paper border-border rounded-xl border p-3 text-center">
                  <Clock className="text-terracotta mx-auto mb-1 h-4 w-4" aria-hidden="true" />
                  <p className="text-fg-soft text-[11px] leading-tight">
                    {config.public ? "Google Meet ou téléphone" : (duree ?? "Google Meet")}
                  </p>
                </div>
                <div className="bg-paper border-border rounded-xl border p-3 text-center">
                  <Shield className="text-terracotta mx-auto mb-1 h-4 w-4" aria-hidden="true" />
                  <p className="text-fg-soft text-[11px] leading-tight">{config.promesse}</p>
                </div>
                <div className="bg-paper border-border rounded-xl border p-3 text-center">
                  <CheckCircle
                    className="text-terracotta mx-auto mb-1 h-4 w-4"
                    aria-hidden="true"
                  />
                  <p className="text-fg-soft text-[11px] leading-tight">Confirmation immédiate</p>
                </div>
              </div>
            </aside>

            {/* Widget Calendly — cadre moderne (glow + shadow + ring)
                - Mobile : order-1 (en premier, above-the-fold prio)
                - Desktop : order-2 (à droite) */}
            <div className="relative order-1 lg:order-2">
              <div
                className="from-terracotta/15 to-terracotta/5 pointer-events-none absolute -inset-3 rounded-3xl bg-gradient-to-br via-transparent opacity-60 blur-2xl"
                aria-hidden="true"
              />
              <div className="bg-paper ring-border shadow-terracotta/10 relative rounded-3xl p-1.5 shadow-2xl ring-1">
                {/* 🔑 LE DRAPEAU EST LU ICI, ET NULLE PART AILLEURS DANS CE
                    PARCOURS. Le sélecteur et le formulaire le reçoivent ;
                    deux lectures indépendantes finiraient par diverger. */}
                <CalendlyInlineWidget
                  calendlyUrl={resolu.url}
                  isFr={isFr}
                  height={720}
                  reservationDirecte={reservationDirecteActive()}
                  sansDuree={config.public}
                  locale={locale}
                  utmContent={utmContent}
                  parametresDuChoix={parametresCreneau}
                  suivi={suivi}
                />
              </div>
              {/* Capture client des `event_scheduled` émis par l'iframe
                  Calendly du REPLI (`CalendlyConsentGate`) : sans iframe, aucun
                  postMessage ne lui parvient — d'où sa conservation après
                  ADR 0038. Elle reçoit l'URL RÉSOLUE (slug du bon type) et le
                  bouton (`utmContent`). */}
              <CalendlyEventCapture calendlyUrl={resolu.url} trackingContext={trackingContext} />
            </div>
          </div>
        </Container>
      </section>

      <BlocAvis portee={PORTEES.appel} />
    </>
  );
}
