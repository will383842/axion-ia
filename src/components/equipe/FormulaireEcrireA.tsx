"use client";
// use-client: formulaire interactif (état local, validation, envoi de l’action serveur, Turnstile).

/**
 * Formulaire « Écrire à <Prénom> » : natif, sans react-hook-form (peu de JavaScript sur la route).
 * Il envoie à l'action liée au slug (`submitContactEquipeAction`), qui décide seule du rattachement ;
 * la validation serveur est celle du formulaire du site (`schema-equipe.ts`). Anti-spam identique :
 * leurre, Turnstile en échec souple, limite de fréquence côté serveur.
 */
import * as React from "react";
import { Check } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Cta } from "@/components/marketing/Cta";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { HoneypotField } from "@/components/forms/HoneypotField";
import { reporterLeurre } from "@/components/forms/reporter-leurre";
import { useTurnstileToken } from "@/components/forms/TurnstileWidget";
import { isStaleServerActionError } from "@/lib/forms/form-errors";
import { classeEvenementAppel } from "@/lib/appel/evenement-appel";
import { corpsReussiteEquipe, type IssueEquipe } from "@/lib/equipe/reussite-client";
import { motRappele, validerEcrireA, type Erreurs } from "@/lib/equipe/ecrire-a";
import type { AccordPersonne } from "@/lib/equipe/phrase-message-arrive";
import type { UnifiedContactState } from "@/features/unified-contact/traiter";

interface Props {
  action: (prev: UnifiedContactState, fd: FormData) => Promise<UnifiedContactState>;
  prenom: string;
  accord: AccordPersonne;
  depuisAppel: string;
}

/** « Camille Dupont » → prénom « Camille », nom « Dupont ». */
function scinder(nom: string): { prenom: string; nomFamille: string } {
  const [prenom = "", ...reste] = nom.trim().split(/\s+/);
  return { prenom, nomFamille: reste.join(" ") };
}

function Champ({
  id,
  label,
  requis,
  erreur,
  aide,
  children,
}: {
  id: string;
  label: string;
  requis?: boolean | undefined;
  erreur?: string | undefined;
  aide?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>
        {label}
        {requis ? <span className="text-terracotta-deep ml-1 font-bold">*</span> : null}
      </Label>
      {children}
      {aide ? (
        <p id={`${id}-aide`} className="text-fg-muted text-xs">
          {aide}
        </p>
      ) : null}
      {erreur ? (
        <p id={`${id}-err`} role="alert" className="text-accent-red text-xs">
          {erreur}
        </p>
      ) : null}
    </div>
  );
}

export function FormulaireEcrireA({ action, prenom, accord, depuisAppel }: Props) {
  const [erreurs, setErreurs] = React.useState<Erreurs>({});
  const [envoi, setEnvoi] = React.useState(false);
  const [erreurServeur, setErreurServeur] = React.useState<string | null>(null);
  const [issue, setIssue] = React.useState<IssueEquipe | null>(null);
  const [envoye, setEnvoye] = React.useState(false);
  const { token, widget, reset } = useTurnstileToken("unified-contact");
  const lienErreur = (id: string, e?: string) =>
    [e ? `${id}-err` : null, `${id}-aide`].filter(Boolean).join(" ") || undefined;

  async function surEnvoi(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = ev.currentTarget;
    const donnees = new FormData(form);
    const lire = (k: string) => String(donnees.get(k) ?? "");
    const valeurs = {
      nom: lire("nom"),
      entreprise: lire("entreprise"),
      siret: lire("siret"),
      email: lire("email"),
      telephone: lire("telephone"),
      message: lire("message"),
      consent: donnees.get("consent") === "on",
    };
    const e = validerEcrireA(valeurs);
    setErreurs(e);
    setErreurServeur(null);
    const premier = Object.keys(e)[0];
    if (premier) {
      form.querySelector<HTMLElement>(`[name="${premier}"]`)?.focus();
      return;
    }
    setEnvoi(true);
    try {
      const { prenom: p, nomFamille } = scinder(valeurs.nom);
      const fd = new FormData();
      fd.set("type", "autre");
      fd.set("prenom", p);
      fd.set("nomFamille", nomFamille);
      fd.set("companyName", valeurs.entreprise.trim());
      fd.set("siret", valeurs.siret);
      fd.set("email", valeurs.email.trim());
      fd.set("telephone", valeurs.telephone.trim());
      fd.set("message", valeurs.message.trim());
      fd.set("rappelSouhaite", donnees.get("rappel") === "on" ? "true" : "false");
      fd.set("locale", "fr");
      fd.set("consent", "true");
      if (token) fd.set("cf-turnstile-response", token);
      reporterLeurre(fd, form);
      const r = await action({ ok: false, error: "" }, fd);
      if (!r.ok) {
        reset();
        setErreurServeur(r.error || "L'envoi a échoué. Réessayez dans un instant.");
        return;
      }
      setIssue(r.equipe ?? null);
      setEnvoye(true);
    } catch (err) {
      reset();
      setErreurServeur(
        isStaleServerActionError(err)
          ? "Cette page est restée ouverte trop longtemps : rechargez-la, puis réessayez."
          : "L'envoi a échoué. Réessayez dans un instant.",
      );
    } finally {
      setEnvoi(false);
    }
  }

  if (envoye) {
    return (
      <div
        role="status"
        className="border-sage/40 bg-paper shadow-card rounded-3xl border-2 p-6 sm:p-9"
      >
        <span
          aria-hidden="true"
          className="bg-sage text-paper mb-5 flex h-11 w-11 items-center justify-center rounded-2xl"
        >
          <Check strokeWidth={3.5} className="h-6 w-6" />
        </span>
        <p
          className="text-fg text-2xl leading-snug font-medium tracking-tight sm:text-3xl"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          C&apos;est envoyé, merci.
        </p>
        <p className="text-fg-soft mt-3 text-base leading-relaxed">
          {issue
            ? corpsReussiteEquipe(prenom, issue, accord)
            : "Axion-IA.com a bien reçu votre message et vous répond."}
        </p>
        <p className="text-fg-soft mt-2 text-base leading-relaxed">
          Une simple question ? Nous vous répondons par e-mail.
        </p>
        <Cta
          href="/appel"
          variant="terracotta"
          size="lg"
          className={`${classeEvenementAppel(depuisAppel)} mt-4`}
        >
          Réserver un appel (45 min, gratuit)
        </Cta>
      </div>
    );
  }

  return (
    <form onSubmit={surEnvoi} noValidate aria-label={`Écrire à ${prenom}`} className="space-y-5">
      <HoneypotField />
      <Champ id="ecrire-nom" label="Prénom et nom" requis erreur={erreurs.nom}>
        <Input
          id="ecrire-nom"
          name="nom"
          aria-required="true"
          autoComplete="name"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="next"
          aria-invalid={!!erreurs.nom}
          aria-describedby={lienErreur("ecrire-nom", erreurs.nom)}
        />
      </Champ>
      <Champ id="ecrire-entreprise" label="Entreprise" requis erreur={erreurs.entreprise}>
        <Input
          id="ecrire-entreprise"
          name="entreprise"
          aria-required="true"
          autoComplete="organization"
          autoCapitalize="words"
          enterKeyHint="next"
          aria-invalid={!!erreurs.entreprise}
          aria-describedby={lienErreur("ecrire-entreprise", erreurs.entreprise)}
        />
      </Champ>
      <Champ
        id="ecrire-siret"
        label="SIRET (facultatif)"
        erreur={erreurs.siret}
        aide="14 chiffres. Pas de SIRET ? Le nom de l'entreprise suffit."
      >
        <Input
          id="ecrire-siret"
          name="siret"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="next"
          aria-invalid={!!erreurs.siret}
          aria-describedby={lienErreur("ecrire-siret", erreurs.siret)}
        />
      </Champ>
      <Champ id="ecrire-email" label="E-mail" requis erreur={erreurs.email}>
        <Input
          id="ecrire-email"
          name="email"
          type="email"
          inputMode="email"
          aria-required="true"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          aria-invalid={!!erreurs.email}
          aria-describedby={lienErreur("ecrire-email", erreurs.email)}
        />
      </Champ>
      <Champ id="ecrire-telephone" label="Téléphone (facultatif)" erreur={erreurs.telephone}>
        <Input
          id="ecrire-telephone"
          name="telephone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          enterKeyHint="next"
          aria-invalid={!!erreurs.telephone}
          aria-describedby={lienErreur("ecrire-telephone", erreurs.telephone)}
        />
      </Champ>
      <label className="flex items-start gap-3 text-sm" htmlFor="ecrire-rappel">
        <input
          id="ecrire-rappel"
          type="checkbox"
          name="rappel"
          className="accent-terracotta mt-1 h-5 w-5 shrink-0"
        />
        <span>
          Je souhaite, si possible, être {motRappele(accord)} par {prenom}
        </span>
      </label>
      <Champ id="ecrire-message" label="Votre message" requis erreur={erreurs.message}>
        <Textarea
          id="ecrire-message"
          name="message"
          rows={6}
          aria-required="true"
          aria-invalid={!!erreurs.message}
          aria-describedby={lienErreur("ecrire-message", erreurs.message)}
        />
      </Champ>

      <div className="flex items-start gap-3">
        <input
          id="ecrire-consent"
          type="checkbox"
          name="consent"
          aria-describedby="ecrire-consent-texte"
          aria-invalid={!!erreurs.consent}
          className="accent-terracotta mt-1 h-5 w-5 shrink-0"
        />
        <label
          htmlFor="ecrire-consent"
          id="ecrire-consent-texte"
          className="text-fg-soft text-[13px] leading-relaxed"
        >
          J&apos;accepte que mes données servent à traiter ce message, conformément à la{" "}
          <Link
            href="/politique-confidentialite"
            className="text-terracotta-deep underline underline-offset-2"
            onClick={(e) => e.stopPropagation()}
          >
            politique de confidentialité
          </Link>
          .
        </label>
      </div>
      {erreurs.consent ? (
        <p role="alert" className="text-accent-red text-xs">
          {erreurs.consent}
        </p>
      ) : null}

      {erreurServeur ? (
        <Alert variant="danger" role="alert">
          <AlertDescription>{erreurServeur}</AlertDescription>
        </Alert>
      ) : null}
      {widget}
      <Button
        type="submit"
        loading={envoi}
        size="lg"
        className="shadow-elevated w-full whitespace-normal"
        disabled={envoi}
      >
        {envoi ? "Envoi en cours…" : `Envoyer à ${prenom} et à Axion-IA.com`}
      </Button>
      <p className="text-fg-muted text-center text-sm">
        Une question plus simple à poser de vive voix ?{" "}
        <Cta
          href="/appel"
          variant="outline"
          size="sm"
          className={classeEvenementAppel(depuisAppel)}
        >
          Réserver un appel
        </Cta>
      </p>
    </form>
  );
}
