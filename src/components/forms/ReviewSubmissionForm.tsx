"use client";
// use-client: envoi asynchrone, Turnstile (dépôt spontané) et écran de remerciement sans rechargement.
// Les champs eux-mêmes viennent de `ChampsAvisClient` (sans JS), partagé avec la page à jeton.
// Dépose un avis client → submitReviewAction → CustomerReview (status "pending") + Telegram + e-mail.
// L'avis N'EST PAS publié : il attend la relecture de l'équipe.

import * as React from "react";
import { useLocale } from "next-intl";
import { Check, Star } from "lucide-react";
import { submitReviewAction } from "@/features/review-submission/actions";
import { useTurnstileToken } from "@/components/forms/TurnstileWidget";
import { HoneypotField } from "@/components/forms/HoneypotField";
import { ChampsAvisClient } from "@/components/reviews/ChampsAvisClient";
import { BoutonGoogleAvis } from "@/components/reviews/BoutonGoogleAvis";

export function ReviewSubmissionForm({ replie = false }: { replie?: boolean } = {}) {
  const locale = useLocale();
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<{
    lienGoogle: string | null;
    photoEcartee: boolean;
  } | null>(null);
  const {
    widget: turnstileWidget,
    reset: resetTurnstile,
    attendreJeton,
  } = useTurnstileToken("review");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = e.currentTarget;
    const photoFile = (form.elements.namedItem("photo") as HTMLInputElement | null)?.files?.[0];
    if (photoFile && photoFile.size > 5 * 1024 * 1024) {
      setError("La photo est trop lourde (5 Mo au plus).");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData(form);
      fd.set("locale", locale);
      fd.set("consent", "true");
      // Sans jeton après l'attente, l'envoi part quand même : le serveur le marque.
      const jeton = await attendreJeton();
      if (jeton) fd.set("cf-turnstile-response", jeton);
      const result = await submitReviewAction({ ok: false, error: "" }, fd);
      if (!result.ok) {
        resetTurnstile();
        setError(result.error || "Une erreur est survenue.");
        return;
      }
      setDone({
        lienGoogle: result.lienGoogle ?? null,
        photoEcartee: result.photoEcartee ?? false,
      });
    } catch {
      setError("Une erreur est survenue. Réessayez.");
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
          <span className="text-terracotta-deep text-sm font-semibold">Avis reçu. Merci !</span>
        </div>
        <p className="text-fg text-lg">
          Votre avis est bien enregistré. Notre équipe le relit avant de le publier.
        </p>
        {done.photoEcartee ? (
          <p className="text-fg mt-3">
            Votre photo n&apos;a pas été enregistrée. Envoyez-la à contact@axion-ia.com.
          </p>
        ) : null}
        <BoutonGoogleAvis lien={done.lienGoogle} />
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8" encType="multipart/form-data">
      <HoneypotField />
      <ChampsAvisClient avecEmail desactive={submitting} replie={replie} />
      {turnstileWidget}

      {error ? (
        <p role="alert" className="text-error text-sm">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="bg-terracotta hover:bg-terracotta-deep shadow-card inline-flex h-12 items-center gap-2 rounded-full px-8 text-base font-semibold text-white transition-all hover:-translate-y-0.5 hover:shadow-lg disabled:translate-y-0 disabled:opacity-60"
      >
        {submitting ? "Envoi…" : "Envoyer mon avis"}
        {submitting ? null : <Star aria-hidden="true" className="h-4 w-4 fill-current" />}
      </button>
      <p className="text-fg-muted text-xs">Notre équipe relit votre avis avant de le publier.</p>
    </form>
  );
}
