"use client";
// use-client: formulaire interactif (état de soumission, consentement, Turnstile,
// honeypot). Envoie la demande de tournage → submitPodcastRequestAction →
// PodcastRequest (status "new") + notification Telegram.
//
// Volontairement sobre : 7 champs natifs, aucune librairie de formulaire, aucun
// state lourd — budget perf AGENTS.md (INP ≤ 100 ms, First Load ≤ 75 KB gz).

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, Mic } from "lucide-react";
import { submitPodcastRequestAction } from "@/features/podcast-request/actions";
import { useTurnstileToken } from "@/components/forms/TurnstileWidget";
import { HoneypotField } from "@/components/forms/HoneypotField";
import { PODCAST_ACTIVITY_MAX } from "@/lib/schemas/podcast-request-schema";
import Link from "next/link";
import { isStaleServerActionError } from "@/lib/forms/form-errors";
import { telephoneEstLisible } from "@/lib/telephone";

// 16 px sous `sm` : en dessous, Safari iOS zoome sur le champ dès qu'on le
// touche (garde : `formulaires-mobile-first.spec.ts`).
const FIELD =
  "border-border-strong bg-paper focus:border-terracotta focus:ring-terracotta/25 w-full rounded-lg border px-3.5 py-2.5 text-[16px] sm:text-sm outline-none transition-colors focus:ring-4";
const LABEL = "text-fg mb-1.5 block text-sm font-medium";

/**
 * Origine du lead, lue à la soumission depuis `?src=` (le QR du flyer papier
 * pointe sur `/qr/podcast`, dont la destination configurée en console peut être
 * `…/fr/podcast?src=qr`). Lu à la volée plutôt que via `searchParams` côté page :
 * ça garderait la page dynamique et casserait son ISR (`revalidate = 86400`).
 * Valeurs inconnues → ignorées côté serveur (allow-list dans l'action).
 */
function readSourceParam(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("src");
}

export function PodcastRequestForm() {
  const locale = useLocale();
  const t = useTranslations("podcast.form");
  const [consent, setConsent] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);
  const {
    token: turnstileToken,
    widget: turnstileWidget,
    reset: resetTurnstile,
  } = useTurnstileToken("podcast");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!consent) {
      setError(t("errorConsent"));
      return;
    }
    const form = e.currentTarget;
    setSubmitting(true);
    try {
      const fd = new FormData(form);
      fd.set("locale", locale);
      fd.set("consent", "true");
      const src = readSourceParam();
      if (src) fd.set("source", src);
      if (turnstileToken) fd.set("cf-turnstile-response", turnstileToken);
      const result = await submitPodcastRequestAction({ ok: false, error: "" }, fd);
      if (!result.ok) {
        resetTurnstile();
        setError(result.error || t("errorGeneric"));
        return;
      }
      setDone(true);
    } catch {
      setError(t("errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div
        className="bg-paper border-terracotta/30 shadow-card rounded-3xl border-2 p-8 sm:p-10"
        role="status"
      >
        <div className="bg-halo-warm border-terracotta/30 mb-5 inline-flex items-center gap-2 rounded-full border px-4 py-1.5">
          <Check aria-hidden="true" strokeWidth={3} className="text-terracotta-deep h-4 w-4" />
          <span className="text-terracotta-deep text-sm font-semibold">{t("successTitle")}</span>
        </div>
        <p className="text-fg text-lg">{t("successBody")}</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <HoneypotField />

      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <label htmlFor="companyName" className={LABEL}>
            {t("companyName")}
          </label>
          <input
            id="companyName"
            name="companyName"
            required
            maxLength={200}
            autoComplete="organization"
            className={FIELD}
            disabled={submitting}
          />
        </div>
        <div>
          <label htmlFor="leaderName" className={LABEL}>
            {t("leaderName")}
          </label>
          <input
            id="leaderName"
            name="leaderName"
            required
            maxLength={120}
            autoComplete="name"
            className={FIELD}
            disabled={submitting}
          />
        </div>
        <div>
          <label htmlFor="email" className={LABEL}>
            {t("email")}
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            maxLength={180}
            autoComplete="email"
            className={FIELD}
            disabled={submitting}
          />
        </div>
        <div>
          <label htmlFor="phone" className={LABEL}>
            {t("phone")}
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            required
            maxLength={30}
            autoComplete="tel"
            className={FIELD}
            disabled={submitting}
          />
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <div>
            <label htmlFor="city" className={LABEL}>
              {t("city")}
            </label>
            <input
              id="city"
              name="city"
              required
              maxLength={120}
              autoComplete="address-level2"
              className={FIELD}
              disabled={submitting}
            />
          </div>
          <div className="w-28">
            <label htmlFor="postalCode" className={LABEL}>
              {t("postalCode")}
            </label>
            <input
              id="postalCode"
              name="postalCode"
              required
              maxLength={10}
              inputMode="numeric"
              autoComplete="postal-code"
              className={FIELD}
              disabled={submitting}
            />
          </div>
        </div>
        <p className="text-fg-muted -mt-2 text-xs md:col-span-2">{t("locationHint")}</p>
        <div className="md:col-span-2">
          <label htmlFor="activity" className={LABEL}>
            {t("activity")}
          </label>
          <textarea
            id="activity"
            name="activity"
            required
            rows={4}
            maxLength={PODCAST_ACTIVITY_MAX}
            className={FIELD}
            disabled={submitting}
            placeholder={t("activityPlaceholder")}
          />
        </div>
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={consent}
          onChange={(ev) => setConsent(ev.target.checked)}
          className="mt-1 h-4 w-4"
          disabled={submitting}
        />
        <span>{t("consent")}</span>
      </label>

      {turnstileWidget}

      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="bg-terracotta hover:bg-terracotta-deep shadow-card inline-flex h-12 items-center gap-2 rounded-full px-8 text-base font-semibold text-white transition-all hover:-translate-y-0.5 hover:shadow-lg disabled:translate-y-0 disabled:opacity-60"
      >
        {submitting ? t("submitting") : t("submit")}
        {submitting ? null : <Mic aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
      </button>
      <p className="text-fg-muted text-xs">{t("privacyNote")}</p>
    </form>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Formulaire v2027 (refonte, éteint). Vit dans CE module client : l'ancienne page le charge déjà (garde de
// `pages-socle.spec.tsx` : aucun îlot client nouveau côté `_v2027/`).
// ---------------------------------------------------------------------------------------------------------

/**
 * Formulaire de « Podcast dirigeants » v2027 (maquette 39) : QUATRE champs visibles (entreprise, dirigeant, e-mail,
 * ville) ; téléphone et activité repliés et facultatifs ; case de consentement obligatoire. Le code postal n'est plus
 * demandé (la ville suffit).
 *
 * Même Server Action que l'ancien formulaire (`submitPodcastRequestAction`, même table, aucune migration) ; il se
 * déclare par `forme=court` : le serveur rend alors téléphone, activité et code postal facultatifs. Honeypot, limite de
 * fréquence, Turnstile (soft-fail) et `?src=` (flyer / QR) sont inchangés.
 */
type Etat = "repos" | "erreur" | "envoi" | "envoye";
type Champ =
  "entreprise" | "dirigeant" | "email" | "ville" | "telephone" | "activite" | "consentement";

const IDS: Record<Champ, string> = {
  entreprise: "f-ent",
  dirigeant: "f-nom",
  email: "f-mail",
  ville: "f-ville",
  telephone: "f-tel",
  activite: "f-act",
  consentement: "f-consent",
};
const LIBELLES: Record<Champ, string> = {
  entreprise: "entreprise",
  dirigeant: "dirigeant",
  email: "e-mail",
  ville: "ville",
  telephone: "téléphone",
  activite: "activité",
  consentement: "consentement",
};
const MSG: Record<Champ, string> = {
  entreprise: "Indiquez le nom de l’entreprise.",
  dirigeant: "Indiquez le nom du dirigeant.",
  email: "Indiquez une adresse e-mail valide.",
  ville: "Indiquez votre ville.",
  telephone: "Indiquez un numéro lisible, par exemple 06 12 34 56 78.",
  activite: "Écrivez au moins 20 caractères, ou laissez ce champ vide.",
  consentement: "Cochez la case pour que nous puissions vous recontacter.",
};
const SERVEUR = "Une erreur est survenue. Réessayez ou écrivez à contact@axion-ia.com.";
const EXPIRE =
  "Cette page a expiré suite à une mise à jour du site. Rechargez la page puis renvoyez votre demande.";
const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function valider(fd: FormData): Partial<Record<Champ, string>> {
  const t = (k: string) => String(fd.get(k) ?? "").trim();
  const e: Partial<Record<Champ, string>> = {};
  if (t("companyName").length < 2) e.entreprise = MSG.entreprise;
  if (t("leaderName").length < 2 || !/\p{L}/u.test(t("leaderName"))) e.dirigeant = MSG.dirigeant;
  if (!EMAIL_VALIDE.test(t("email"))) e.email = MSG.email;
  if (t("city").length < 2) e.ville = MSG.ville;
  if (t("phone") !== "" && !telephoneEstLisible(t("phone"))) e.telephone = MSG.telephone;
  if (t("activity") !== "" && t("activity").length < 20) e.activite = MSG.activite;
  if (!fd.get("consent_case")) e.consentement = MSG.consentement;
  return e;
}

function IconeErreur() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path
        d="M12 7v6M12 16.5h.01"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

function Erreur({ id, texte }: { id: string; texte: string | undefined }) {
  if (!texte) return null;
  return (
    <p className="cr-err" id={id}>
      <IconeErreur />
      {texte}
    </p>
  );
}

export function FormulairePodcast2027() {
  const [etat, setEtat] = React.useState<Etat>("repos");
  const [erreurs, setErreurs] = React.useState<Partial<Record<Champ, string>>>({});
  const [erreurServeur, setErreurServeur] = React.useState<string | null>(null);
  const [detailsOuverts, setDetailsOuverts] = React.useState(false);
  const [refus, setRefus] = React.useState(0);
  const resumeRef = React.useRef<HTMLDivElement>(null);
  const recuRef = React.useRef<HTMLHeadingElement>(null);
  const {
    token: turnstileToken,
    widget: turnstileWidget,
    reset: resetTurnstile,
  } = useTurnstileToken("podcast");

  React.useEffect(() => {
    if (etat === "erreur") resumeRef.current?.focus();
    if (etat === "envoye") recuRef.current?.focus();
  }, [etat, refus]);

  async function envoyer(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (etat === "envoi") return;
    const fd = new FormData(ev.currentTarget);
    const trouvees = valider(fd);
    setErreurs(trouvees);
    setErreurServeur(null);
    if (Object.keys(trouvees).length > 0) {
      if (trouvees.telephone || trouvees.activite) setDetailsOuverts(true);
      setEtat("erreur");
      setRefus((n) => n + 1);
      return;
    }
    setEtat("envoi");
    try {
      fd.delete("consent_case");
      fd.set("consent", "true");
      fd.set("forme", "court");
      fd.set("locale", "fr");
      const src = new URLSearchParams(window.location.search).get("src");
      if (src) fd.set("source", src);
      if (turnstileToken) fd.set("cf-turnstile-response", turnstileToken);
      const res = await submitPodcastRequestAction({ ok: false, error: "" }, fd);
      if (!res.ok) {
        resetTurnstile();
        setErreurServeur(res.error || SERVEUR);
        setEtat("erreur");
        setRefus((n) => n + 1);
        return;
      }
      setEtat("envoye");
    } catch (err) {
      resetTurnstile();
      setErreurServeur(isStaleServerActionError(err) ? EXPIRE : SERVEUR);
      setEtat("erreur");
    }
  }

  const enFaute = (Object.keys(erreurs) as Champ[]).filter((c) => erreurs[c]);
  const enErreur = etat === "erreur";

  if (etat === "envoye") {
    return (
      <div className="cr-form" data-etat="envoye">
        <div className="cr-fok" role="status">
          <span className="cr-coche" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path
                d="M5 12.5l4.5 4.5L19 7.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <h2 className="cr-fok-t" tabIndex={-1} id="t-recu" ref={recuRef}>
            Demande reçue.
          </h2>
          <p className="cr-fok-s">
            Une personne de l’équipe vous rappelle pour convenir d’une date.
          </p>
          <Link className="cr-lien-bas" href="/fr" prefetch={false}>
            Retour à l’accueil
          </Link>
        </div>
      </div>
    );
  }

  const champ = (c: Champ) => ({
    id: IDS[c],
    "aria-invalid": erreurs[c] ? (true as const) : undefined,
    "aria-describedby": erreurs[c] ? `e-${IDS[c]}` : undefined,
  });

  return (
    <div className="cr-form" data-etat={etat}>
      <form onSubmit={envoyer} noValidate aria-labelledby="t-form" aria-busy={etat === "envoi"}>
        <p className="cr-req">
          <span className="cr-ast" aria-hidden="true">
            *
          </span>{" "}
          obligatoire
        </p>
        <div ref={resumeRef} className="cr-errsum" id="errsum" tabIndex={-1} role="alert">
          {enErreur && enFaute.length > 0 ? (
            <>
              {enFaute.length} champ{enFaute.length > 1 ? "s" : ""} à corriger :{" "}
              {enFaute.map((c, i) => (
                <React.Fragment key={c}>
                  {i > 0 ? <span aria-hidden="true">, </span> : null}
                  <a href={`#${IDS[c]}`}>{LIBELLES[c]}</a>
                </React.Fragment>
              ))}
              .
            </>
          ) : null}
          {enErreur && erreurServeur ? erreurServeur : null}
        </div>

        <div className="pc-champs2">
          <div className="cr-champ">
            <label htmlFor="f-ent">
              Entreprise{" "}
              <span className="cr-ast" aria-hidden="true">
                *
              </span>
            </label>
            <input
              {...champ("entreprise")}
              name="companyName"
              type="text"
              maxLength={200}
              autoComplete="organization"
              required
              aria-required="true"
            />
            <Erreur id="e-f-ent" texte={erreurs.entreprise} />
          </div>
          <div className="cr-champ">
            <label htmlFor="f-nom">
              Nom du dirigeant{" "}
              <span className="cr-ast" aria-hidden="true">
                *
              </span>
            </label>
            <input
              {...champ("dirigeant")}
              name="leaderName"
              type="text"
              maxLength={120}
              autoComplete="name"
              required
              aria-required="true"
              placeholder="Prénom et nom"
            />
            <Erreur id="e-f-nom" texte={erreurs.dirigeant} />
          </div>
        </div>
        <div className="pc-champs2">
          <div className="cr-champ">
            <label htmlFor="f-mail">
              E-mail{" "}
              <span className="cr-ast" aria-hidden="true">
                *
              </span>
            </label>
            <input
              {...champ("email")}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              aria-required="true"
              placeholder="vous@entreprise.fr"
            />
            <Erreur id="e-f-mail" texte={erreurs.email} />
          </div>
          <div className="cr-champ">
            <label htmlFor="f-ville">
              Ville{" "}
              <span className="cr-ast" aria-hidden="true">
                *
              </span>
            </label>
            <input
              {...champ("ville")}
              name="city"
              type="text"
              maxLength={120}
              autoComplete="address-level2"
              required
              aria-required="true"
            />
            <Erreur id="e-f-ville" texte={erreurs.ville} />
          </div>
        </div>

        <details
          className="cr-opt"
          open={detailsOuverts}
          onToggle={(e) => setDetailsOuverts(e.currentTarget.open)}
        >
          <summary>
            Ajouter un téléphone, une activité <span className="cr-sr-tel">(facultatif)</span>
          </summary>
          <div>
            <div className="cr-champ">
              <label htmlFor="f-tel">Téléphone</label>
              <input
                {...champ("telephone")}
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="06 00 00 00 00"
              />
              <Erreur id="e-f-tel" texte={erreurs.telephone} />
            </div>
            <div className="cr-champ">
              <label htmlFor="f-act">Votre activité, en quelques mots</label>
              <textarea {...champ("activite")} name="activity" rows={3} maxLength={800} />
              <Erreur id="e-f-act" texte={erreurs.activite} />
            </div>
          </div>
        </details>

        <div className="cr-champ">
          <label className="cr-cb pc-consent" htmlFor="f-consent">
            <input
              {...champ("consentement")}
              type="checkbox"
              name="consent_case"
              required
              aria-required="true"
            />
            J’accepte qu’Axion-IA.com conserve ces informations pour me recontacter au sujet de ce
            tournage.
          </label>
          <Erreur id="e-f-consent" texte={erreurs.consentement} />
        </div>

        <HoneypotField />
        <p className="cr-sr" role="status" id="etat-envoi">
          {etat === "envoi" ? "Envoi en cours…" : ""}
        </p>
        <button className="cr-envoi" type="submit" disabled={etat === "envoi"}>
          <span>{etat === "envoi" ? "Envoi en cours…" : "Demander un tournage"}</span>
          {etat === "envoi" ? (
            <span className="cr-spin" aria-hidden="true" />
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path
                d="M5 12h14M13 6l6 6-6 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </button>
        {turnstileWidget}
        <p className="cr-note">
          Vos données ne servent qu’à vous répondre.{" "}
          <Link href="/fr/politique-confidentialite" prefetch={false}>
            Politique de confidentialité
          </Link>
        </p>
      </form>
    </div>
  );
}
