"use client";
// use-client: convention Next — une page d'erreur de segment est un composant client.

// L'envoi (ou l'affichage) du questionnaire en ligne a échoué : panne de base,
// clé de chiffrement absente… Sans cette page, le client tomberait sur la page
// générique du site (`global-error.tsx`). Ici, il garde la même coquille, et
// apprend que ses réponses sont toujours sur son appareil : le brouillon local
// n'est effacé qu'à l'écran « Merci, c'est reçu » (avis de l'architecte, C5).

import { REFONTE, type ChoixRefonte } from "@/lib/refonte/pages";

import { FicheVisuel } from "./_v2027/visuels";
import { Coquille } from "./Coquille";
import { ADRESSE_CONTACT, TEXTES_ERREUR } from "./textes";

/** Même clé que la page voisine (`page.tsx`), lue sans l'aperçu admin : un composant client n'y a pas accès. */
const V2027 = (REFONTE.pages["questionnaire-client"] as ChoixRefonte) === "nouvelle";

export default function ErreurQuestionnaire({ retry }: { error: Error; retry: () => void }) {
  return (
    <Coquille>
      {/* Refonte 2027 : la feuille de l'écran précédent est démontée avec lui (`feuille-en-ligne.tsx`), cet écran la
          redemande donc lui-même. Si elle ne se charge pas : l'écran d'avant, complet, sans le dessin. */}
      {V2027 ? (
        // eslint-disable-next-line @next/next/no-css-tags -- fichier statique de `public/refonte/`, jamais importé
        <link rel="stylesheet" href="/refonte/pages/questionnaire-client.css" />
      ) : null}
      <figure className="qe-fig hidden">
        <FicheVisuel etat="erreur" />
      </figure>
      <section
        aria-labelledby="erreur-titre"
        className="qe bg-paper bg-halo-warm shadow-card rounded-3xl p-7 sm:p-10"
      >
        <h1
          id="erreur-titre"
          className="font-serif text-[34px] leading-tight font-medium tracking-tight sm:text-[40px]"
        >
          {TEXTES_ERREUR.titre}
        </h1>
        <p className="text-fg-soft mt-3 text-[20px] leading-relaxed">
          {TEXTES_ERREUR.ligne}{" "}
          <a
            href={`mailto:${ADRESSE_CONTACT}`}
            className="text-terracotta-deep font-semibold whitespace-nowrap underline underline-offset-4"
          >
            {ADRESSE_CONTACT}
          </a>
          .
        </p>
        <button
          type="button"
          onClick={() => retry()}
          className="bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta mt-6 inline-flex min-h-[56px] items-center justify-center rounded-full px-8 text-[19px] font-bold text-white focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid"
        >
          {TEXTES_ERREUR.reessayer}
        </button>
      </section>
    </Coquille>
  );
}
