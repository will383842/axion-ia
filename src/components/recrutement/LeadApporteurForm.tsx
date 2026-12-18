"use client";
// use-client: état du formulaire, validation à la volée, soumission async, brouillon localStorage — intrinsèquement client.
//
// Formulaire COURT du tunnel Facebook — quatre champs, une action.
//
// ── Pourquoi QUATRE et pas cinq (2026-09-03) ────────────────────────────────
// Il portait en plus « Ta situation aujourd'hui » : cinq puces, facultatives.
// Mesuré sur iPhone : 11 éléments interactifs, 957 px de haut. Or le DOSSIER
// COMPLET pose déjà exactement cette question (`STATUT_OPTIONS`, écran 9 du
// wizard). On la demandait donc deux fois, la première fois à quelqu'un qui
// n'a encore rien demandé — et c'était le plus gros bloc du formulaire.
// Retirée : la donnée n'est pas perdue, elle arrive au dossier.
//
// ── Ce qu'il fait au succès, dans l'ordre ───────────────────────────────────
//  1. pose le BROUILLON du wizard (`saveDraft`) avec prénom, e-mail, téléphone,
//     ville, statut et la SOURCE décidée par le serveur (`utm_source` connu,
//     sinon « facebook ») : quand la personne ouvrira le dossier complet depuis
//     l'e-mail, ses coordonnées seront déjà là — et la candidature complète
//     sera attribuée au bon canal sans qu'on le lui demande.
//     Aucune donnée personnelle ne transite dans une URL.
//  2. envoie l'événement Plausible « Lead Apporteur Submitted » (sans cookie,
//     sans consentement), `landing` = le canal réel (`facebook`, `linkedin`…) ;
//  3. navigue vers `/appel/apporteur` (la page merci est supprimée, L5) — le `Lead` Meta part au clic de réservation
//     (`LienReservationApporteur`), plus d'identifiant dans l'URL.
//
// ── Contexte d'attribution posté avec le formulaire ─────────────────────────
// `location.search` (utm_* et fbclid), le cookie `_fbp` s'il existe (donc
// seulement si le pixel a été accepté), et la réponse à la bannière. Le
// serveur ne lit ce bloc que pour l'attribution ; il ne décide de rien avec.
//
// Mobile d'abord : champs de 52 px, texte 16 px (sinon iOS zoome), bouton
// pleine largeur, `autoComplete` sur chaque champ pour que le téléphone
// remplisse tout seul.

import * as React from "react";
import { useLocale } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { submitLeadApporteurAction } from "@/features/commercial-application/lead-actions";
import { CLE_DU_CODE_DE_PARRAINAGE } from "@/lib/commercial-application/parrainage";
import { trackFunnel } from "@/lib/tracking";
import { domaineEmailInexistant, memeDomaineEmail } from "@/lib/forms/domaine-email-inexistant";
import { isStaleServerActionError } from "@/lib/forms/form-errors";
import { lireCookieFbp } from "@/lib/analytics/meta-pixel";
import { readAnalyticsConsent } from "@/components/analytics/CookieConsent";
import { HoneypotField } from "@/components/forms/HoneypotField";
import {
  suiteDuPremierContact,
  type LeadApporteurInput,
} from "@/lib/commercial-application/lead-apporteur";
import { emptyAnswers, saveDraft } from "@/components/forms/commercial-application/wizard-state";
import { PrimaryButton, TextField } from "@/components/forms/commercial-application/ui";
import { FORMULAIRE } from "@/content/recrutement/tunnel-facebook";
import { Link } from "@/i18n/navigation";
import { ROUTES } from "@/lib/routes";

interface Champs {
  prenom: string;
  telephone: string;
  email: string;
  consent: boolean;
}

type Erreurs = Partial<Record<keyof Champs, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TELEPHONE_RE = /^\+?[\d\s().-]{6,}$/;

function valider(c: Champs): Erreurs {
  const e: Erreurs = {};
  // 2026-09-19 (B4) — plus aucun message ne promet d'appel : l'échange de
  // 15 minutes part sur invitation, aux seuls profils retenus.
  if (!c.prenom.trim()) e.prenom = "Votre prénom, pour savoir à qui nous écrivons.";
  if (!c.telephone.trim())
    e.telephone = "Votre numéro, pour vous joindre si nous vous proposons un échange.";
  else if (!TELEPHONE_RE.test(c.telephone.trim()))
    e.telephone = "Ce numéro ne ressemble pas à un téléphone.";
  if (!c.email.trim()) e.email = "Votre e-mail, pour vous envoyer le lien du dossier.";
  else if (!EMAIL_RE.test(c.email.trim())) e.email = "Cet e-mail ne ressemble pas à une adresse.";
  if (!c.consent) e.consent = "Cochez la case pour que nous puissions vous écrire.";
  return e;
}

export function LeadApporteurForm() {
  const locale = useLocale();
  const router = useRouter();
  const [c, setC] = React.useState<Champs>({
    prenom: "",
    telephone: "",
    email: "",
    consent: false,
  });
  const [erreurs, setErreurs] = React.useState<Erreurs>({});
  const [envoi, setEnvoi] = React.useState(false);
  const [erreurServeur, setErreurServeur] = React.useState<string | null>(null);
  const formRef = React.useRef<HTMLFormElement>(null);

  /**
   * Écrit la saisie, et EFFACE l'erreur d'un champ dès qu'elle est réparée.
   *
   * Sans cela, le message rouge posé au blur restait sous les yeux pendant toute
   * la correction : on tape la bonne valeur et on lit encore « ce numéro ne
   * ressemble pas à un téléphone ». On n'AJOUTE jamais d'erreur ici — corriger
   * en direct ne doit pas gronder quelqu'un au deuxième caractère.
   */
  const set = (patch: Partial<Champs>) => {
    const suivant = { ...c, ...patch };
    setC(suivant);
    setErreurs((e) => {
      const tous = valider(suivant);
      let modifie = false;
      const n = { ...e };
      for (const cle of Object.keys(patch) as (keyof Champs)[]) {
        if (n[cle] && !tous[cle]) {
          delete n[cle];
          modifie = true;
        }
      }
      return modifie ? n : e;
    });
  };

  /**
   * Validation À LA VOLÉE, au blur d'un champ et de lui seul.
   *
   * Tout valider au seul envoi fait découvrir quatre erreurs d'un coup, en bas
   * de page, après un clic — c'est le moment où l'on abandonne. Ici chaque champ
   * se signale en le quittant, et rien ne s'affiche sur les champs pas encore
   * touchés.
   */
  // Avertissement (jamais bloquant) : le domaine de l'e-mail n'existe pas.
  const [domaineSuspect, setDomaineSuspect] = React.useState(false);
  const emailCourant = React.useRef(c.email);
  const verifierDomaine = async (email: string) => {
    const inexistant = await domaineEmailInexistant(email);
    // Réponse tardive : le champ a changé de domaine entre-temps, l'avertissement serait périmé.
    if (memeDomaineEmail(emailCourant.current, email)) setDomaineSuspect(inexistant);
  };

  const validerAuBlur = (cle: keyof Champs) => {
    const tous = valider(c);
    setErreurs((e) => {
      const n = { ...e };
      if (tous[cle]) n[cle] = tous[cle];
      else delete n[cle];
      return n;
    });
  };

  const onSubmit = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (envoi) return;
    const e = valider(c);
    setErreurs(e);
    if (Object.keys(e).length > 0) {
      const premier = Object.keys(e)[0];
      formRef.current?.querySelector<HTMLElement>(`[name="${premier}"], #lead-${premier}`)?.focus();
      return;
    }
    setEnvoi(true);
    setErreurServeur(null);

    const payload: LeadApporteurInput = {
      prenom: c.prenom.trim(),
      email: c.email.trim(),
      telephone: c.telephone.trim(),
      consent: true,
      contexte: {
        query: window.location.search.slice(0, 2000),
        ...(lireCookieFbp() ? { fbp: lireCookieFbp() } : {}),
        consentPub: readAnalyticsConsent(),
        ...(document.referrer ? { referrer: document.referrer.slice(0, 300) } : {}),
      },
    };

    const fd = new FormData(formRef.current ?? undefined);
    fd.set("payload", JSON.stringify(payload));
    fd.set("locale", locale);
    // INT-T52-A : le code de parrainage du lien d'arrivée (`?p=`), lu dans l'URL AU MOMENT DE
    // L'ENVOI, transmis tel quel ; le serveur le juge. Il n'est écrit dans aucun stockage, ni dans
    // le brouillon (SEC-21, REQ-JUR-028).
    const codeDuLien = new URLSearchParams(window.location.search).get("p");
    if (codeDuLien !== null) fd.set(CLE_DU_CODE_DE_PARRAINAGE, codeDuLien);

    try {
      const result = await submitLeadApporteurAction({ ok: false, error: "" }, fd);
      if (!result.ok) {
        setErreurServeur(result.error);
        setEnvoi(false);
        return;
      }
      // Source, page merci et libellé Plausible suivent le canal RÉEL (utm_source
      // lu par le serveur) : le `Lead` du pixel Meta ne part que pour Facebook.
      const suite = suiteDuPremierContact(result.submissionId, result.source);
      // Brouillon du dossier complet : coordonnées + source, jamais dans l'URL.
      saveDraft(0, {
        ...emptyAnswers(),
        prenom: payload.prenom,
        email: payload.email,
        telephone: payload.telephone,
        sourceConnaissance: suite.source,
      });
      trackFunnel("Lead Apporteur Submitted", { landing: suite.landing });
      router.push(suite.merci as never);
    } catch (err) {
      setErreurServeur(
        isStaleServerActionError(err)
          ? "Le site vient d'être mis à jour. Rechargez la page et renvoyez le formulaire."
          : "Une erreur est survenue. Réessayez ou écrivez-nous à contact@axion-ia.com.",
      );
      setEnvoi(false);
    }
  };

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      className="mt-6"
      aria-describedby="lead-micro"
    >
      <HoneypotField />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Prénom"
          fieldId="lead-prenom"
          name="prenom"
          requiredField
          value={c.prenom}
          onChange={(e) => set({ prenom: e.target.value })}
          onBlur={() => validerAuBlur("prenom")}
          autoComplete="given-name"
          maxLength={60}
          error={erreurs.prenom}
        />
        <TextField
          label="Téléphone"
          fieldId="lead-telephone"
          name="telephone"
          type="tel"
          inputMode="tel"
          requiredField
          value={c.telephone}
          onChange={(e) => set({ telephone: e.target.value })}
          onBlur={() => validerAuBlur("telephone")}
          autoComplete="tel"
          maxLength={40}
          error={erreurs.telephone}
        />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <TextField
            label="E-mail"
            fieldId="lead-email"
            name="email"
            type="email"
            inputMode="email"
            requiredField
            value={c.email}
            onChange={(e) => {
              emailCourant.current = e.target.value;
              set({ email: e.target.value });
              setDomaineSuspect(false);
            }}
            onBlur={() => {
              validerAuBlur("email");
              void verifierDomaine(c.email);
            }}
            autoComplete="email"
            // Dernier champ depuis le retrait de la ville (2026-09-04) : ici
            // Entrée ENVOIE vraiment. Le défaut « next » promettrait un champ
            // suivant qui n'existe plus — un clavier qui ment sur ce que fait sa
            // touche coûte un aller-retour au pouce, sur le geste final.
            enterKeyHint="send"
            maxLength={180}
            error={erreurs.email}
          />
          {domaineSuspect && !erreurs.email ? (
            <p role="status" className="text-fg-muted mt-1 text-sm">
              {locale === "fr"
                ? "Ce nom de domaine ne semble pas recevoir d'e-mails : vérifiez l'adresse. Vous pouvez quand même envoyer le formulaire."
                : "This domain does not seem to receive e-mail: please check the address. You can still send the form."}
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-5">
        <label className="flex cursor-pointer gap-3">
          <input
            type="checkbox"
            name="consent"
            checked={c.consent}
            onChange={(e) => set({ consent: e.target.checked })}
            aria-invalid={erreurs.consent ? true : undefined}
            aria-describedby={erreurs.consent ? "lead-consent-error" : undefined}
            className="accent-terracotta mt-1 h-5 w-5 shrink-0"
          />
          <span className="text-fg-soft text-sm leading-relaxed">
            {FORMULAIRE.consent}{" "}
            <Link
              href={ROUTES.privacy as never}
              className="text-terracotta-deep underline underline-offset-2"
            >
              Politique de confidentialité
            </Link>
          </span>
        </label>
        {erreurs.consent ? (
          <p id="lead-consent-error" className="text-terracotta-deep mt-1.5 text-sm" role="alert">
            {erreurs.consent}
          </p>
        ) : null}
      </div>

      {erreurServeur ? (
        <p role="alert" className="text-terracotta-deep mt-4 text-sm font-medium">
          {erreurServeur}
        </p>
      ) : null}

      <PrimaryButton
        type="submit"
        disabled={envoi}
        className="mt-6"
        data-cta="facebook-lead-submit"
      >
        {envoi ? "Envoi…" : `${FORMULAIRE.bouton} →`}
      </PrimaryButton>
      <p id="lead-micro" className="text-fg-muted mt-3 text-center text-sm">
        {FORMULAIRE.micro}
      </p>
    </form>
  );
}
