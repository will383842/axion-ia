import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { Section } from "@/components/layout/Section";
import { Container } from "@/components/layout/Container";
import { Cta } from "@/components/marketing/Cta";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { buildProductMetadata } from "@/lib/seo";
// Module PUR (node:crypto seulement) : pas de Prisma, pas de files.
import { COOKIE_DESINSCRIPTION } from "@/lib/unsubscribe-cookie";
import { estJetonOpposition } from "@/server/email/opposition-jeton";
import { pageNouvelle } from "@/lib/refonte/choix";

// Unsubscribe landing — RFC 8058 (List-Unsubscribe) + RGPD compliance.
// Public, no-index — accessed via signed token in email footers.
// Sprint 17 wires the actual server action that consumes the token.

interface Props {
  params: Promise<{ locale: string }>;
  // 🔴 Pas de `token` ici : il n'est plus dans l'URL (J2). Un vieil URL `?token=` mis en
  // favori est IGNORÉ — sa valeur n'est jamais relue ni réaffichée.
  searchParams: Promise<{
    status?: "ok" | "fail";
    already?: string;
    reason?: string;
    /** Posé par la route après une opposition réussie : le cookie, lui, est déjà consommé. */
    objet?: string;
  }>;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  // Après le POST, l'onglet (lu en premier par un lecteur d'écran) dit l'état.
  const { status } = await searchParams;
  const isFr = locale === "fr";
  const sujet =
    status === "ok"
      ? isFr
        ? "C'est fait"
        : "Done"
      : status === "fail"
        ? isFr
          ? "Demande non enregistrée"
          : "Request not saved"
        : isFr
          ? "Désabonnement"
          : "Unsubscribe";
  const meta = await buildProductMetadata({
    locale,
    path: "/desabonnement",
    title: `${sujet} · Axion-IA.com`,
    description:
      locale === "fr"
        ? "Confirmer votre désabonnement de la lettre d'Axion-IA.com ou de ses e-mails."
        : "Confirm unsubscription from Axion-IA.com's letter or emails.",
    alternates: { fr: "/desabonnement", en: "/unsubscribe" },
  });
  // Don't index unsubscribe pages.
  return { ...meta, robots: { index: false, follow: false } };
}

export default async function DesabonnementPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { status, already, reason, objet } = await searchParams;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const loc = locale as Locale;
  const isFr = loc === "fr";

  // Bandeau résultat après /api/unsubscribe (P0-5 fix). Affiché AVANT le form
  // pour confirmer ou expliquer l'échec à l'utilisateur. Idempotent : si
  // l'utilisateur reload après confirm, il voit "déjà désinscrit".
  // Une opposition ne coupe pas tout : son texte dit ce qui continue d'arriver.
  const resultBanner =
    status === "ok"
      ? objet === "opposition"
        ? {
            ok: true as const,
            title:
              already === "1"
                ? isFr
                  ? "C'est fait : votre opposition était déjà enregistrée."
                  : "Done: your objection was already recorded."
                : isFr
                  ? "C'est fait : vous ne recevrez plus de sollicitations commerciales."
                  : "Done: you won't receive any more commercial messages.",
            desc: isFr
              ? "Les e-mails liés à un dossier en cours (convocation, facture, accès) continuent d'arriver."
              : "Emails tied to an ongoing file (invitations, invoices, access) keep coming.",
          }
        : {
            ok: true as const,
            title:
              already === "1"
                ? isFr
                  ? "Votre désinscription était déjà enregistrée."
                  : "You were already unsubscribed."
                : isFr
                  ? "Désabonnement confirmé."
                  : "Unsubscribe confirmed.",
            desc: isFr
              ? "Vous ne recevrez plus notre lettre d'information. Les e-mails liés à un dossier en cours continuent d'arriver."
              : "You won't receive our newsletter any more. Emails tied to an ongoing file keep coming.",
          }
      : status === "fail"
        ? {
            ok: false as const,
            title:
              reason === "missing_token"
                ? isFr
                  ? "Lien invalide."
                  : "Invalid link."
                : reason === "invalid_token"
                  ? isFr
                    ? "Lien expiré ou inconnu."
                    : "Link expired or unknown."
                  : isFr
                    ? "Erreur interne."
                    : "Internal error.",
            desc: isFr
              ? "Votre demande n'a pas été enregistrée. Pour recommencer, rouvrez le lien de désabonnement dans l'e-mail reçu, puis cliquez sur le bouton. Vous pouvez aussi nous écrire à contact@axion-ia.com."
              : "Your request was not saved. To try again, reopen the unsubscribe link in the email you received, then click the button. You can also email contact@axion-ia.com.",
          }
        : null;

  // Breadcrumb visuel + JSON-LD intégré (composant unique). L'item "Accueil"
  // est ajouté automatiquement par le composant.
  const breadcrumbItems = [
    { href: "/desabonnement", label: isFr ? "Désabonnement" : "Unsubscribe" },
  ];

  // Le jeton vient du cookie court posé par `GET /api/unsubscribe`, jamais de l'URL.
  const token = (await cookies()).get(COOKIE_DESINSCRIPTION)?.value;
  const hasToken = typeof token === "string" && token.length > 0;
  // Lot 1b (2026-09-02) : un jeton `op1.` ou `op2.` porte une OPPOSITION aux sollicitations
  // commerciales (depuis n'importe quel e-mail), pas un désabonnement de liste.
  // La page dit lequel des deux elle confirme.
  const estOpposition = hasToken && estJetonOpposition(token);

  // Refonte 2027 : nouvelle présentation derrière la clé « desabonnement » (éteinte = page actuelle, inchangée).
  if (await pageNouvelle("desabonnement", locale)) {
    const { Desabonnement2027 } = await import("./_v2027/Desabonnement2027");
    return (
      <Desabonnement2027
        bandeau={resultBanner}
        hasToken={hasToken}
        status={status}
        estOpposition={estOpposition}
      />
    );
  }

  return (
    <>
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>
      <Section
        titleAs="h1"
        eyebrow={isFr ? "RGPD · RFC 8058" : "GDPR · RFC 8058"}
        title={
          status === "ok"
            ? isFr
              ? "C'est"
              : "All"
            : status === "fail"
              ? isFr
                ? "Demande"
                : "Request"
              : isFr
                ? "Confirmer"
                : "Confirm"
        }
        titleEm={
          status === "ok"
            ? isFr
              ? "fait"
              : "done"
            : status === "fail"
              ? isFr
                ? "non enregistrée"
                : "not saved"
              : estOpposition
                ? isFr
                  ? "l'arrêt des sollicitations commerciales"
                  : "the end of commercial messages"
                : isFr
                  ? "le désabonnement"
                  : "unsubscribe"
        }
        description={
          isFr
            ? "Conformément au RGPD et à la RFC 8058 (List-Unsubscribe en un clic), vous pouvez retirer votre consentement à tout moment."
            : "In accordance with GDPR and RFC 8058 (One-Click List-Unsubscribe), you can withdraw your consent at any time."
        }
      />

      <Section>
        <Container className="text-fg-soft max-w-2xl space-y-6 text-base leading-relaxed">
          {resultBanner ? (
            <div
              role={resultBanner.ok ? "status" : "alert"}
              className={
                resultBanner.ok
                  ? "border-sage/40 bg-sage/10 rounded-xl border-2 p-5"
                  : "border-accent-red/40 bg-accent-red/10 rounded-xl border-2 p-5"
              }
            >
              <p className="text-fg text-base font-semibold">{resultBanner.title}</p>
              <p className="text-fg-soft mt-2 text-sm leading-relaxed">{resultBanner.desc}</p>
            </div>
          ) : null}
          {hasToken && status !== "ok" ? (
            <>
              <p>
                {isFr
                  ? estOpposition
                    ? "Cliquez sur le bouton ci-dessous pour ne plus recevoir de sollicitations commerciales d'Axion-IA.com. Les e-mails liés à un dossier en cours (convocation, facture, accès) continuent d'arriver."
                    : "Cliquez sur le bouton ci-dessous pour confirmer votre désabonnement. Le traitement est instantané et définitif pour la liste concernée."
                  : estOpposition
                    ? "Click the button below to stop receiving commercial messages from Axion-IA.com. Emails tied to an ongoing file (invitations, invoices, access) keep coming."
                    : "Click the button below to confirm your unsubscription. Processing is instant and final for the relevant list."}
              </p>
              <form
                action="/api/unsubscribe"
                method="POST"
                className="flex flex-wrap items-center gap-3"
              >
                <button
                  type="submit"
                  className="bg-primary text-primary-fg cta-lift hover:bg-primary-hover focus-visible:ring-primary inline-flex items-center gap-2 rounded-md px-5 py-3 text-base font-medium focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  {estOpposition
                    ? isFr
                      ? "Ne plus être sollicité"
                      : "Stop commercial messages"
                    : isFr
                      ? "Confirmer le désabonnement"
                      : "Confirm unsubscribe"}{" "}
                  →
                </button>
                <Cta href="/" variant="outline">
                  {isFr ? "Annuler" : "Cancel"}
                </Cta>
              </form>
              <p className="text-fg-muted text-xs">
                {isFr
                  ? "Vous pouvez toujours nous écrire à contact@axion-ia.com pour exercer vos droits RGPD (accès, rectification, effacement, portabilité, opposition)."
                  : "You can always email contact@axion-ia.com to exercise your GDPR rights (access, rectification, erasure, portability, objection)."}
              </p>
            </>
          ) : (
            <>
              <p>
                {isFr
                  ? "Cette page nécessite un lien de désabonnement présent dans nos emails. Sans ce lien, nous ne pouvons pas identifier votre adresse."
                  : "This page requires the unsubscribe link from our emails. Without it, we can't identify your address."}
              </p>
              <p>
                {isFr
                  ? "Pour exercer vos droits RGPD ou demander un retrait manuel, écrivez-nous à"
                  : "To exercise your GDPR rights or request a manual removal, email us at"}{" "}
                {/* 🔴 a11y 2026-08-21 — `link-in-text-block` (serious). Au milieu d'un
                    paragraphe, ce lien n'était distingué QUE par sa couleur jusqu'au
                    survol : WCAG 1.4.1 l'interdit, et c'est l'adresse par laquelle on
                    exerce ses droits RGPD. Le soulignement devient permanent. */}
                <a className="text-primary underline" href="mailto:contact@axion-ia.com">
                  contact@axion-ia.com
                </a>
                .
              </p>
              <Cta href="/" size="lg">
                {isFr ? "Retour à l'accueil" : "Back to home"} →
              </Cta>
            </>
          )}
        </Container>
      </Section>
    </>
  );
}
