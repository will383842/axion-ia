"use client";
// use-client: formulaire interactif (état React multi-champs, upload CV, Turnstile, honeypot, soumission async).
// 🔴 2026-09-04 — `autoComplete` et `inputMode` AJOUTÉS sur les champs
// d'identité. Ils manquaient sur les DIX-HUIT champs de ce formulaire, alors
// que le formulaire du tunnel apporteurs les porte tous.
//
// Sans eux, un candidat sur téléphone tape son prénom, son nom, sa ville et
// son numéro à la main, avec le clavier alphabétique par défaut y compris pour
// le numéro. C'est une perte SILENCIEUSE : rien ne casse, rien ne s'affiche,
// et l'abandon ne laisse aucune trace à compter.
//
// `autoComplete` laisse le téléphone REMPLIR ; `inputMode` change le CLAVIER
// (pavé numérique, arobase visible). Le second sert même quand le premier n'a
// rien à proposer : les deux sont nécessaires, pas interchangeables.
//
// ⛔ Gardé par `src/components/forms/__tests__/champs-identite-remplissables.spec.ts`.
// Candidature à une offre d'emploi — mono-page segmenté (PAS de wizard, cf. plan D8) :
// meilleur pour l'upload CV, le budget INP et le sans-JS. Soumet via
// submitJobApplicationAction (multipart) → JobApplication + Telegram + email + RGPD.

import * as React from "react";
import { useLocale } from "next-intl";
import { Check, FileUp, ImageUp, X } from "lucide-react";
import { submitJobApplicationAction } from "@/features/job-application/actions";
import { useTurnstileToken } from "@/components/forms/TurnstileWidget";
import { HoneypotField } from "@/components/forms/HoneypotField";
import { AIDE_ANTI_SPAM_EN, AIDE_ANTI_SPAM_FR } from "@/components/forms/aide-anti-spam";
import { domaineEmailInexistant, memeDomaineEmail } from "@/lib/forms/domaine-email-inexistant";
import { isStaleServerActionError } from "@/lib/forms/form-errors";
import { nouvelIdentifiantEnvoi } from "@/lib/forms/identifiant-envoi";

// 16 px sous `sm` : en dessous, Safari iOS zoome sur le champ dès qu'on le
// touche (garde : `formulaires-mobile-first.spec.ts`).
const FIELD =
  "border-border bg-bg focus:border-terracotta focus:ring-terracotta/20 w-full rounded-lg border px-3.5 py-2.5 text-[16px] sm:text-sm outline-none focus:ring-4";
const LABEL = "text-fg mb-1.5 block text-sm font-medium";
const SECTION = "font-serif text-xl font-semibold border-l-4 border-terracotta pl-3 leading-tight";

const STALE_FR =
  "Cette page a expiré à la suite d'une mise à jour du site. Rechargez-la (Ctrl+R / ⌘+R), puis renvoyez votre candidature.";
const STALE_EN =
  "This page expired after a site update. Reload it (Ctrl+R / ⌘+R), then send your application again.";

/**
 * 🔴 `min-w-0` sur CHAQUE `<fieldset>` — ce n'est pas cosmétique.
 *
 * La feuille de style du navigateur pose `min-inline-size: min-content` sur
 * `fieldset`, et sur lui seul. Un `fieldset` REFUSE donc de descendre sous la
 * largeur minimale de son contenu, quoi qu'en dise son parent.
 *
 * Mesuré le 2026-08-22 sur `/fr/carrieres/<offre>/postuler` en 360 px : le
 * champ `<input type="file">` natif de Chrome mesure 312 px incompressibles
 * (bouton « Choisir un fichier » + « Aucun fichier sélectionné »). Le fieldset
 * se calait donc à 312 px dans un `<form>` de 246 px, et toute la colonne
 * partait 9 px au-delà du bord droit de l'écran — 49 px en 320 px. Comme la
 * `<section>` porte `overflow-hidden`, le débordement n'était pas
 * scrollable : le texte était COUPÉ, pas déplaçable. C'est ce que voit un
 * candidat sur un téléphone d'entrée de gamme.
 *
 * Le champ fichier est corrigé plus bas (patron `sr-only` + label stylé), mais
 * `min-w-0` reste la garde structurelle : le jour où un enfant large revient
 * (tableau, `<pre>`, embed), c'est lui qui empêchera le fieldset de pousser
 * toute la page hors de l'écran.
 */
const FIELDSET = "min-w-0 space-y-4";

/** Ce que l'écran dit quand le serveur n'a pas gardé un fichier joint. */
const PERDUS_FR = {
  cv: "Votre CV n'a pas pu être joint : envoyez-le à contact@axion-ia.com en indiquant la référence ci-dessous.",
  photo:
    "Votre photo n'a pas pu être jointe : envoyez-la à contact@axion-ia.com en indiquant la référence ci-dessous.",
  deux: "Votre CV et votre photo n'ont pas pu être joints : envoyez-les à contact@axion-ia.com en indiquant la référence ci-dessous.",
};
const PERDUS_EN = {
  cv: "Your CV could not be attached: please send it to contact@axion-ia.com with the reference below.",
  photo:
    "Your photo could not be attached: please send it to contact@axion-ia.com with the reference below.",
  deux: "Your CV and photo could not be attached: please send them to contact@axion-ia.com with the reference below.",
};

/**
 * Déclencheur de sélection de fichier — patron repris À L'IDENTIQUE de
 * `ReviewSubmissionForm` (même dépôt, déjà en production).
 *
 * Le `<input type="file">` natif est masqué en `sr-only` (présent pour le
 * clavier et les lecteurs d'écran, invisible et sans largeur imposée), et
 * c'est ce `<label htmlFor>` qui est vu et touché. Deux gains :
 *   1. il se plie à la largeur disponible — plus aucun plancher de 312 px ;
 *   2. c'est une cible tactile pleine largeur au lieu du petit bouton natif,
 *      ce que demande un formulaire pensé pour le téléphone d'abord.
 */
const FILE_TRIGGER =
  "border-terracotta/45 bg-terracotta-soft/40 text-terracotta-deep hover:bg-terracotta-soft hover:border-terracotta focus-within:ring-terracotta/30 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-3.5 text-center text-sm font-semibold shadow-sm transition-colors focus-within:ring-4";

// Une seule définition, partagée avec le serveur (qui refuse une fourchette
// là où la question attend un prix).
export type { ScreeningQuestion } from "@/lib/careers/screening-answers";
import type { ScreeningQuestion } from "@/lib/careers/screening-answers";

interface Props {
  /**
   * L'offre visée, ABSENTE pour une candidature spontanée.
   *
   * 🔑 Optionnelle plutôt qu'une chaîne vide : le type distingue « pas d'offre »
   * de « offre inconnue », et le compilateur oblige chaque consommateur à
   * trancher. Une chaîne vide se serait propagée jusqu'à une requête SQL sur un
   * UUID vide, qui n'échoue pas — elle ne trouve rien.
   */
  offerId?: string;
  requiresDriverLicense: boolean;
  requiresVehicle: boolean;
  screeningQuestions: ScreeningQuestion[];
  /**
   * Offre en freelance : l'exemple de prétention ne parle plus de salaire
   * annuel brut, qui oriente un monteur payé à la vidéo vers une réponse
   * inutilisable.
   */
  freelance?: boolean;
  /**
   * Formulaire COURT (offres vidéo freelance, demande Will 2026-09-26) : ni
   * CV, ni photo, ni lettre de motivation, ni profil (poste actuel,
   * expérience, disponibilité, LinkedIn, prétention). Restent les
   * coordonnées, la ville, et les questions de l'offre — les prix, le
   * matériel et les liens vers ce que le candidat a déjà fait. Tout le reste
   * faisait abandonner pour rien.
   */
  compact?: boolean;
  /**
   * Offre COMMERCIALE (2026-09-29, test de bout en bout) : ses candidats sont
   * orientés vers le réseau d'apporteurs d'affaires INDÉPENDANTS, rémunérés à
   * la commission. Leur demander une prétention salariale annonçait un
   * salaire qui n'existera pas : le champ est retiré.
   */
  sansPretention?: boolean;
}

export function JobApplicationForm({
  offerId,
  requiresDriverLicense,
  requiresVehicle,
  screeningQuestions,
  freelance = false,
  compact = false,
  sansPretention = false,
}: Props) {
  const locale = useLocale();
  const isFr = locale === "fr";
  // Le même d'un essai à l'autre : un renvoi après une coupure ne compte pas double.
  const envoiId = React.useRef<string | null>(null);
  const cvRef = React.useRef<HTMLInputElement>(null);
  const [cvName, setCvName] = React.useState<string>("");
  const photoRef = React.useRef<HTMLInputElement>(null);
  const [photoName, setPhotoName] = React.useState<string>("");
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [consent, setConsent] = React.useState(false);
  // Accord VIVIER — optionnel, et donc `false` au départ. Une case pré-cochée
  // ne serait pas un consentement (RGPD art. 4.11 : « acte positif clair »).
  const [consentVivier, setConsentVivier] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  // Avertissement (jamais bloquant) : le domaine de l'e-mail n'existe pas.
  const [domaineSuspect, setDomaineSuspect] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const [perdus, setPerdus] = React.useState<"cv" | "photo" | "deux" | null>(null);
  const {
    widget: turnstileWidget,
    reset: resetTurnstile,
    blocked: turnstileBlocked,
    attendreJeton,
  } = useTurnstileToken("job-application");

  const showMobility = requiresDriverLicense || requiresVehicle;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!consent) {
      setError(isFr ? "Merci d'accepter le traitement RGPD." : "Please accept the GDPR terms.");
      return;
    }
    const form = e.currentTarget;
    const cvFile = cvRef.current?.files?.[0];
    if (cvFile && cvFile.size > 8 * 1024 * 1024) {
      setError(isFr ? "CV trop volumineux (8 Mo max)." : "CV too large (8 MB max).");
      return;
    }
    const photoFile = photoRef.current?.files?.[0];
    if (photoFile && photoFile.size > 5 * 1024 * 1024) {
      setError(isFr ? "Photo trop volumineuse (5 Mo max)." : "Photo too large (5 MB max).");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData(form);
      // Spontanée : aucun `offerId` n'est posé du tout. Poser une chaîne vide
      // ferait échouer le schéma Zod sur « UUID invalide » et rendrait au
      // candidat « Champs invalides », un message qui n'accuse rien.
      if (offerId) fd.set("offerId", offerId);
      fd.set("locale", locale);
      fd.set("consent", "true");
      fd.set("envoiId", (envoiId.current ??= nouvelIdentifiantEnvoi()));
      // Lot 5 — la page d'où l'on soumet, pour les annonces qui ne savent pas
      // poser de balise UTM. Posé ICI et non dans un champ caché du HTML : un
      // `<input type="hidden">` rempli au rendu serveur porterait la page
      // pré-rendue, pas celle réellement ouverte, et les pages de carrières sont
      // servies en statique.
      //
      // ⚠️ `pathname` SEUL, jamais `href` : la requête peut porter un
      // identifiant de campagne publicitaire, c'est-à-dire un quasi-identifiant
      // qu'on n'a aucune raison de conserver deux ans dans un dossier de
      // candidature. Le serveur re-coupe de toute façon — une garde côté client
      // seul ne garde rien.
      fd.set("landingPath", window.location.pathname);
      // Les cases n'ont pas d'attribut `name` (motif existant du formulaire) :
      // les valeurs sont posées explicitement ici.
      fd.set("consentVivier", consentVivier ? "true" : "false");
      // APRÈS la lecture des champs : ils sont désactivés pendant l'attente, et
      // un champ désactivé n'entre pas dans un `FormData`.
      // Sans jeton au bout de l'attente, la candidature part quand même : le serveur
      // l'enregistre et la marque « anti-spam non vérifié ».
      const jeton = await attendreJeton();
      if (jeton) fd.set("cf-turnstile-response", jeton);

      const result = await submitJobApplicationAction({ ok: false, error: "" }, fd);
      if (!result.ok) {
        resetTurnstile();
        setError(result.error || (isFr ? "Une erreur est survenue." : "Something went wrong."));
        return;
      }
      setPerdus(
        result.fichiersNonEnregistres !== true
          ? null
          : cvFile && photoFile
            ? "deux"
            : photoFile
              ? "photo"
              : "cv",
      );
      setDone(result.applicationId || "");
    } catch (err) {
      // Le jeton a pu être consommé avant la coupure : le renvoyer serait refusé.
      resetTurnstile();
      // Décalage de déploiement : la page a été chargée avant une mise en
      // ligne, la Server Action visée n'existe plus. Remplir ce formulaire
      // prend de longues minutes (CV, lettre) et le site se déploie plusieurs
      // fois par jour — le cas n'a rien de théorique. « Une erreur est
      // survenue » y était une impasse : recharger est la SEULE issue, et rien
      // ne le disait.
      setError(
        isStaleServerActionError(err)
          ? isFr
            ? STALE_FR
            : STALE_EN
          : isFr
            ? "Une erreur est survenue. Réessayez."
            : "Something went wrong. Please retry.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (done !== null) {
    return (
      <div
        className="bg-paper border-terracotta/30 shadow-card rounded-3xl border-2 p-8 sm:p-10"
        role="status"
      >
        <div className="bg-halo-warm border-terracotta/30 mb-5 inline-flex items-center gap-2 rounded-full border px-4 py-1.5">
          <Check aria-hidden="true" strokeWidth={3} className="text-terracotta-deep h-4 w-4" />
          <span className="text-terracotta-deep text-sm font-semibold">
            {isFr ? "Candidature envoyée" : "Application sent"}
          </span>
        </div>
        <p className="text-fg text-lg">
          {isFr
            ? "Merci ! Nous avons bien reçu votre candidature et revenons vers vous rapidement."
            : "Thanks! We've received your application and will get back to you shortly."}
        </p>
        {perdus ? (
          <p className="text-fg mt-3 font-semibold">{(isFr ? PERDUS_FR : PERDUS_EN)[perdus]}</p>
        ) : null}
        {done ? <p className="text-fg-muted mt-2 font-mono text-xs">Réf. {done}</p> : null}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8" encType="multipart/form-data">
      <HoneypotField />
      {offerId ? <input type="hidden" name="offerId" value={offerId} /> : null}

      {/* ── LE POSTE VISÉ — seulement quand aucune offre n'est visée ───────────
          🔑 Ce champ REMPLACE le titre de l'offre : côté base, il alimente
          `offerTitleSnap`, qui reste renseigné dans tous les cas. C'est ce qui
          permet à la console, aux e-mails et à l'export de continuer à dire
          « pour quel poste » sans jamais consulter la table des offres. */}
      {offerId ? null : (
        <fieldset className={FIELDSET}>
          <legend className={SECTION}>{isFr ? "Le poste visé" : "Target role"}</legend>
          <div>
            <label htmlFor="posteVise" className={LABEL}>
              {isFr ? "Quel poste vous intéresse ?" : "Which role are you after?"}{" "}
              <span aria-hidden="true">*</span>
            </label>
            <input
              id="posteVise"
              name="posteVise"
              type="text"
              required
              maxLength={160}
              className={FIELD}
              placeholder={isFr ? "Monteur vidéo, formateur…" : "Video editor, trainer…"}
            />
            <p className="text-fg-muted mt-1.5 text-[16px]">
              {isFr
                ? "Aucune offre ouverte ne correspond ? Dites-nous ce que vous cherchez, on garde votre dossier."
                : "No open role matches? Tell us what you're looking for, we keep your file."}
            </p>
          </div>
        </fieldset>
      )}

      {/* 1. Toi & contact */}
      <fieldset className={FIELDSET}>
        <legend className={SECTION}>{isFr ? "Vous & contact" : "You & contact"}</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          {compact ? null : (
            <div>
              <label htmlFor="civility" className={LABEL}>
                {isFr ? "Civilité" : "Title"}
              </label>
              {/* Facultative, et AUCUNE valeur présélectionnée : la CJUE
                  (Mousse c. SNCF, C-394/23, janvier 2025) a jugé que collecter
                  systématiquement la civilité n'est pas « nécessaire à
                  l'exécution du contrat ». Un champ vide par défaut est la
                  preuve qu'il ne l'est pas.
                  Les valeurs STOCKÉES restent « Mme » et « M. » : les
                  candidatures déjà en base les utilisent, et changer la valeur
                  rendrait les anciennes lignes incohérentes avec les nouvelles.
                  Seuls les libellés affichés sont en toutes lettres. */}
              <select id="civility" name="civility" className={FIELD} disabled={submitting}>
                <option value="">{isFr ? "Non précisé" : "Not specified"}</option>
                <option value="Mme">{isFr ? "Madame" : "Ms"}</option>
                <option value="M.">{isFr ? "Monsieur" : "Mr"}</option>
              </select>
            </div>
          )}
          <div>
            <label htmlFor="firstName" className={LABEL}>
              {isFr ? "Prénom *" : "First name *"}
            </label>
            <input
              id="firstName"
              name="firstName"
              autoComplete="given-name"
              required
              maxLength={100}
              className={FIELD}
              disabled={submitting}
            />
          </div>
          <div>
            <label htmlFor="lastName" className={LABEL}>
              {isFr ? "Nom *" : "Last name *"}
            </label>
            <input
              id="lastName"
              name="lastName"
              autoComplete="family-name"
              required
              maxLength={100}
              className={FIELD}
              disabled={submitting}
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="email" className={LABEL}>
              {isFr ? "Email *" : "Email *"}
            </label>
            <input
              id="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              type="email"
              required
              maxLength={180}
              className={FIELD}
              disabled={submitting}
              onChange={() => setDomaineSuspect(false)}
              onBlur={(e) => {
                const champ = e.currentTarget;
                const saisi = champ.value;
                void domaineEmailInexistant(saisi).then((inexistant) => {
                  // Réponse tardive : le champ a changé de domaine entre-temps.
                  if (memeDomaineEmail(champ.value, saisi)) setDomaineSuspect(inexistant);
                });
              }}
            />
            {domaineSuspect ? (
              <p role="status" className="mt-1 text-sm">
                {isFr
                  ? "Ce nom de domaine ne semble pas recevoir d'e-mails : vérifiez l'adresse. Vous pouvez quand même envoyer votre candidature."
                  : "This domain does not seem to receive e-mail: please check the address. You can still send your application."}
              </p>
            ) : null}
          </div>
          <div>
            <label htmlFor="phone" className={LABEL}>
              {isFr ? "Téléphone *" : "Phone *"}
            </label>
            <input
              id="phone"
              name="phone"
              autoComplete="tel"
              inputMode="tel"
              type="tel"
              required
              maxLength={40}
              className={FIELD}
              disabled={submitting}
            />
          </div>
          <div>
            <label htmlFor="city" className={LABEL}>
              {isFr ? "Ville / code postal *" : "City / ZIP *"}
            </label>
            <input
              id="city"
              name="city"
              autoComplete="address-level2"
              required
              maxLength={120}
              className={FIELD}
              disabled={submitting}
            />
          </div>
        </div>
      </fieldset>

      {/* 2. Mobilité (conditionnel) */}
      {showMobility ? (
        <fieldset className={FIELDSET}>
          <legend className={SECTION}>{isFr ? "Mobilité" : "Mobility"}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {requiresDriverLicense ? (
              <div>
                <label htmlFor="hasDriverLicense" className={LABEL}>
                  {isFr ? "Permis de conduire" : "Driver's license"}
                </label>
                <select
                  id="hasDriverLicense"
                  name="hasDriverLicense"
                  className={FIELD}
                  disabled={submitting}
                >
                  <option value="">{isFr ? "Non précisé" : "Not specified"}</option>
                  <option value="true">{isFr ? "Oui" : "Yes"}</option>
                  <option value="false">{isFr ? "Non" : "No"}</option>
                </select>
              </div>
            ) : null}
            {requiresVehicle ? (
              <div>
                <label htmlFor="hasVehicle" className={LABEL}>
                  {isFr ? "Véhicule personnel" : "Personal vehicle"}
                </label>
                <select id="hasVehicle" name="hasVehicle" className={FIELD} disabled={submitting}>
                  <option value="">{isFr ? "Non précisé" : "Not specified"}</option>
                  <option value="true">{isFr ? "Oui" : "Yes"}</option>
                  <option value="false">{isFr ? "Non" : "No"}</option>
                </select>
              </div>
            ) : null}
          </div>
        </fieldset>
      ) : null}

      {/* 3. Profil + questions de l'offre */}
      <fieldset className={FIELDSET}>
        <legend className={SECTION}>
          {compact
            ? isFr
              ? "Vos prix et ce que vous avez déjà fait"
              : "Your rates and past work"
            : isFr
              ? "Votre profil"
              : "Your profile"}
        </legend>
        {compact ? null : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="currentRole" className={LABEL}>
                {isFr ? "Poste / expérience actuelle" : "Current role / experience"}
              </label>
              <input
                id="currentRole"
                name="currentRole"
                autoComplete="organization-title"
                maxLength={200}
                className={FIELD}
                disabled={submitting}
              />
            </div>
            <div>
              <label htmlFor="experienceBand" className={LABEL}>
                {isFr ? "Années d'expérience" : "Years of experience"}
              </label>
              <select
                id="experienceBand"
                name="experienceBand"
                className={FIELD}
                disabled={submitting}
              >
                <option value="">{isFr ? "Non précisé" : "Not specified"}</option>
                <option value="0-2">0–2</option>
                <option value="2-5">2–5</option>
                <option value="5-10">5–10</option>
                <option value="10+">10+</option>
              </select>
            </div>
            <div>
              <label htmlFor="availability" className={LABEL}>
                {isFr ? "Disponibilité" : "Availability"}
              </label>
              <input
                id="availability"
                name="availability"
                maxLength={120}
                className={FIELD}
                disabled={submitting}
                placeholder={isFr ? "immédiate, préavis…" : "immediate, notice…"}
              />
            </div>
            <div>
              <label htmlFor="linkedinUrl" className={LABEL}>
                {isFr ? "LinkedIn / portfolio" : "LinkedIn / portfolio"}
              </label>
              <input
                id="linkedinUrl"
                name="linkedinUrl"
                autoComplete="url"
                inputMode="url"
                type="url"
                maxLength={255}
                className={FIELD}
                disabled={submitting}
              />
            </div>
            {sansPretention ? null : (
              <div>
                <label htmlFor="salaryExpectation" className={LABEL}>
                  {isFr ? "Prétention de revenus (optionnel)" : "Salary expectation (optional)"}
                </label>
                <input
                  id="salaryExpectation"
                  name="salaryExpectation"
                  maxLength={80}
                  className={FIELD}
                  disabled={submitting}
                  placeholder={
                    freelance
                      ? isFr
                        ? "ex. prix par vidéo, par jour ou par mission"
                        : "e.g. price per video, per day or per project"
                      : isFr
                        ? "ex. 35–42 k€ brut/an" /* price-exempt: fourchette salariale marché candidat, pas un prix Axion-IA.com */
                        : "e.g. 35–42 k€ gross/yr" /* price-exempt: market salary range, not an Axion-IA.com price */
                  }
                />
              </div>
            )}
          </div>
        )}

        {/* Demande Will 2026-09-26 : le candidat sait qu'il est en concurrence :
            c'est ce qui le pousse à donner
            directement son meilleur tarif, sans fermer la porte à l'échange. */}
        {compact && screeningQuestions.some((q) => q.type === "price") ? (
          <p className="border-terracotta/40 bg-terracotta-soft/30 text-fg rounded-lg border px-3.5 py-2.5 text-sm">
            {isFr
              ? "Nous comparons toutes les propositions : indiquez directement votre meilleur prix."
              : "We compare every proposal: give your best price straight away."}
          </p>
        ) : null}
        {screeningQuestions.map((q) => (
          <div key={q.id}>
            <label htmlFor={`answer_${q.id}`} className={LABEL}>
              {(isFr ? q.labelFr : q.labelEn) ?? q.labelFr ?? q.labelEn}
              {q.required ? " *" : ""}
            </label>
            {q.type === "price" ? (
              // UN montant : clavier numérique sur mobile, « € » affiché, et le
              // serveur refuse une fourchette (`prixInvalides`).
              <div className="relative max-w-[12rem]">
                <input
                  id={`answer_${q.id}`}
                  name={`answer_${q.id}`}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required={q.required}
                  maxLength={12}
                  pattern="[0-9 ]+([.,][0-9]{1,2})?"
                  title={
                    isFr
                      ? "Un seul montant en euros, sans fourchette"
                      : "A single amount in euros, no range"
                  }
                  placeholder={isFr ? "ex. 25" : "e.g. 25"}
                  className={`${FIELD} pr-9`}
                  disabled={submitting}
                  value={answers[q.id] ?? ""}
                  onChange={(ev) => setAnswers((p) => ({ ...p, [q.id]: ev.target.value }))}
                />
                <span
                  aria-hidden="true"
                  className="text-fg-muted pointer-events-none absolute inset-y-0 right-3.5 flex items-center"
                >
                  €
                </span>
              </div>
            ) : q.type === "short" ? (
              <input
                id={`answer_${q.id}`}
                name={`answer_${q.id}`}
                type="text"
                required={q.required}
                maxLength={300}
                className={FIELD}
                disabled={submitting}
                value={answers[q.id] ?? ""}
                onChange={(ev) => setAnswers((p) => ({ ...p, [q.id]: ev.target.value }))}
              />
            ) : (
              <textarea
                id={`answer_${q.id}`}
                name={`answer_${q.id}`}
                required={q.required}
                rows={compact ? 2 : 3}
                maxLength={2000}
                className={FIELD}
                disabled={submitting}
                value={answers[q.id] ?? ""}
                onChange={(ev) => setAnswers((p) => ({ ...p, [q.id]: ev.target.value }))}
              />
            )}
          </div>
        ))}
      </fieldset>

      {/* 4. Pour finir */}
      <fieldset className={FIELDSET}>
        <legend className={SECTION}>{isFr ? "Pour finir" : "Finishing up"}</legend>
        {/* Formulaire court (offres vidéo freelance) : ni CV, ni photo, ni mot de
            motivation — les liens vers ce que le candidat a déjà fait les
            remplacent, dans les questions de l'offre. */}
        {compact ? null : (
          <>
            <div>
              {/* `<span>` et non `<label>` : le libellé de section ne doit pas
                  voler le `for` au déclencheur ci-dessous, sinon un clic dessus
                  ouvrirait le sélecteur de fichiers sans qu'on l'ait demandé. */}
              <span className={LABEL}>
                {isFr ? "CV (PDF, DOC, DOCX), optionnel" : "CV (PDF, DOC, DOCX), optional"}
              </span>
              <label
                htmlFor="cv"
                className={`${FILE_TRIGGER} ${submitting ? "pointer-events-none opacity-60" : ""}`}
              >
                <FileUp aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={2} />
                {cvName
                  ? isFr
                    ? "Changer de CV"
                    : "Change CV"
                  : isFr
                    ? "Choisir mon CV"
                    : "Choose my CV"}
              </label>
              <input
                id="cv"
                name="cv"
                type="file"
                accept=".pdf,.doc,.docx"
                ref={cvRef}
                className="sr-only"
                disabled={submitting}
                onChange={(ev) => setCvName(ev.target.files?.[0]?.name ?? "")}
              />
              {cvName ? (
                <p className="text-fg-soft mt-2 flex items-center gap-1.5 text-[16px]">
                  <Check
                    aria-hidden="true"
                    className="text-sage h-3.5 w-3.5 shrink-0"
                    strokeWidth={2.5}
                  />
                  {/* `truncate` + `min-w-0` : un nom de fichier n'a pas d'espace où
                      se couper. Sans ça, « Mon-CV-Prenom-Nom-2026-version-finale.pdf »
                      ressortait de la carte au lieu de s'abréger. */}
                  <span className="min-w-0 truncate font-medium">{cvName}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (cvRef.current) cvRef.current.value = "";
                      setCvName("");
                    }}
                    className="text-fg-muted hover:text-terracotta -my-2 -mr-2 ml-auto inline-flex min-h-11 shrink-0 items-center gap-0.5 px-2"
                    aria-label={isFr ? "Retirer le CV" : "Remove CV"}
                  >
                    <X aria-hidden="true" className="h-3.5 w-3.5" /> {isFr ? "retirer" : "remove"}
                  </button>
                </p>
              ) : null}
            </div>
            <div>
              <span className={LABEL}>
                {isFr
                  ? "Photo (JPG, PNG, WebP, HEIC), facultative"
                  : "Photo (JPG, PNG, WebP, HEIC), optional"}
              </span>
              {/* `accept` aligné sur ce que le serveur valide réellement
                  (`validatePhoto`). Avec `image/*`, le sélecteur laissait choisir
                  un GIF ou un AVIF : le fichier partait, puis était refusé APRÈS
                  le téléversement. Sur mobile, c'est plusieurs mégaoctets envoyés
                  en 4G pour un message d'erreur — le genre de friction qui fait
                  abandonner une candidature.
                  HEIC est explicite : c'est le format par défaut des iPhone. */}
              <label
                htmlFor="photo"
                className={`${FILE_TRIGGER} ${submitting ? "pointer-events-none opacity-60" : ""}`}
              >
                <ImageUp aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={2} />
                {photoName
                  ? isFr
                    ? "Changer la photo"
                    : "Change photo"
                  : isFr
                    ? "Choisir une photo"
                    : "Choose a photo"}
              </label>
              <input
                id="photo"
                name="photo"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                ref={photoRef}
                className="sr-only"
                disabled={submitting}
                onChange={(ev) => setPhotoName(ev.target.files?.[0]?.name ?? "")}
              />
              <p className="text-fg-muted mt-2 text-[16px]">
                {isFr
                  ? "Totalement facultative : ne pas en mettre ne vous pénalise pas."
                  : "Entirely optional: leaving it out won't penalise you."}
              </p>
              {photoName ? (
                <p className="text-fg-soft mt-2 flex items-center gap-1.5 text-[16px]">
                  <Check
                    aria-hidden="true"
                    className="text-sage h-3.5 w-3.5 shrink-0"
                    strokeWidth={2.5}
                  />
                  <span className="min-w-0 truncate font-medium">{photoName}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (photoRef.current) photoRef.current.value = "";
                      setPhotoName("");
                    }}
                    className="text-fg-muted hover:text-terracotta -my-2 -mr-2 ml-auto inline-flex min-h-11 shrink-0 items-center gap-0.5 px-2"
                    aria-label={isFr ? "Retirer la photo" : "Remove photo"}
                  >
                    <X aria-hidden="true" className="h-3.5 w-3.5" /> {isFr ? "retirer" : "remove"}
                  </button>
                </p>
              ) : null}
            </div>
            <div>
              <label htmlFor="motivation" className={LABEL}>
                {isFr ? "Dites-nous un petit mot sur vous" : "Tell us a bit about you"}
              </label>
              <textarea
                id="motivation"
                name="motivation"
                rows={4}
                maxLength={4000}
                className={FIELD}
                disabled={submitting}
              />
            </div>
          </>
        )}
        {/*
          CONSENTEMENTS v2 (lot L4, plan §2.3) — textes VALIDÉS, repris MOT POUR
          MOT. Ne pas les reformuler : c'est la version `careers-v2-2026-08-13`
          qui atteste de ce libellé précis, et le CRM refuse toute fiche portant
          une autre version.

          Deux cases, deux finalités, et c'est tout l'enjeu :
            · la première est OBLIGATOIRE — sans elle, pas d'étude possible ;
            · la seconde est OPTIONNELLE et DÉCOCHÉE PAR DÉFAUT. Elle ne
              conditionne RIEN : on peut postuler en la laissant vide. C'est
              précisément ce qui rend ce consentement libre, donc valide — une
              case pré-cochée ou bloquante ne vaudrait rien juridiquement.

          Texte français uniquement : il a été validé en français et lui seul.
          En produire une traduction reviendrait à fabriquer un second texte
          juridique non validé, sur lequel reposerait la licéité d'un
          traitement. (La locale EN est de toute façon redirigée en 301.)
        */}
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={consent}
            onChange={(ev) => setConsent(ev.target.checked)}
            className="mt-1"
            disabled={submitting}
          />
          <span>
            J&apos;accepte que mes informations soient utilisées pour l&apos;étude de ma
            candidature.
          </span>
        </label>

        <label className="mt-3 flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={consentVivier}
            onChange={(ev) => setConsentVivier(ev.target.checked)}
            className="mt-1"
            disabled={submitting}
          />
          <span className="text-fg-soft">
            J&apos;accepte qu&apos;Axion-IA.com conserve ma candidature dans son vivier pendant 2
            ans afin de me recontacter pour d&apos;autres opportunités correspondant à mon profil.
            Je peux retirer cet accord à tout moment (contact@axion-ia.com ou le lien présent dans
            chaque message). Détails :{" "}
            <a
              href="/fr/politique-confidentialite"
              className="underline underline-offset-2"
              target="_blank"
              rel="noreferrer"
            >
              politique de confidentialité
            </a>
            .
          </span>
        </label>

        {/* INFORMATION, pas un consentement (décision de Will, 2026-10-11) :
            la durée de conservation du dossier lui-même, dite au moment de la
            collecte (RGPD art. 13). Elle est celle du worker de purge
            (`CANDIDATURES_MOIS`) et de la notice — les trois bougent ensemble.
            Ce n'est PAS un texte de case : la version `careers-v2-2026-08-13`
            n'est pas touchée. */}
        <p className="text-fg-muted mt-3 text-[16px]">
          Votre candidature, votre CV et votre photo sont conservés 2 ans après notre dernier
          échange, puis effacés. Vous pouvez en demander l&apos;effacement plus tôt à
          contact@axion-ia.com.
        </p>
      </fieldset>

      {/* Anti-spam Cloudflare. La plupart du temps rien ne s'affiche ici : le
          jeton arrive en silence. Mais quand Cloudflare juge la connexion
          douteuse (VPN, IP partagée, navigateur intégré à une appli mail), une
          case « Vérifiez que vous êtes humain » apparaît À CET ENDROIT, quelques
          secondes après le chargement — et tant qu'elle n'est pas cochée, tout
          envoi est refusé. Le libellé ci-dessous la nomme, pour qu'elle ne
          passe pas pour un élément décoratif entre les consentements et le
          bouton. */}
      <div className="space-y-2">
        {turnstileWidget}
        {turnstileBlocked && !error ? (
          <p className="text-sm text-amber-700">{isFr ? AIDE_ANTI_SPAM_FR : AIDE_ANTI_SPAM_EN}</p>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="bg-terracotta hover:bg-terracotta-deep inline-flex items-center gap-2 rounded-full px-6 py-3 font-medium text-white transition-colors disabled:opacity-60"
      >
        {submitting
          ? isFr
            ? "Envoi…"
            : "Sending…"
          : isFr
            ? "Envoyer ma candidature"
            : "Send my application"}
      </button>
    </form>
  );
}
