"use client";
// use-client: écran affiché après l'envoi, chargé à la demande (import dynamique) pour alléger la route.

import { Check } from "lucide-react";
import { Cta } from "@/components/marketing/Cta";
import { classeEvenementAppel } from "@/lib/appel/evenement-appel";
import { corpsReussiteEquipe, type IssueEquipe } from "@/lib/equipe/reussite-client";
import type { AccordPersonne } from "@/lib/equipe/phrase-message-arrive";

export function EcranEnvoyeEcrireA({
  prenom,
  accord,
  issue,
  depuisAppel,
  rappelSouhaite = false,
}: {
  /** La case de rappel était cochée ET un numéro a été saisi (décidé par le formulaire) : l'écran le confirme, sans délai. */
  rappelSouhaite?: boolean;
  prenom: string;
  accord: AccordPersonne;
  issue: IssueEquipe | null;
  depuisAppel: string;
}) {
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
      {rappelSouhaite ? (
        <p className="text-fg-soft mt-2 text-base leading-relaxed">
          Vous acceptez d&apos;être rappelé(e) : c&apos;est noté.
        </p>
      ) : null}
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
