"use client";
// use-client: charge le corps d'une fenêtre à son ouverture (état local, effet).

import { useEffect, useState, type ComponentType, type ReactNode } from "react";

type Corps = ComponentType<{ readonly isFr: boolean }>;

export interface CorpsDiffereProps {
  readonly isFr: boolean;
  /** Référence stable (constante de module), sinon le chargement se relancerait. */
  readonly charger: () => Promise<Corps>;
}

/** Corps déjà reçus : rouvrir une fenêtre ne remontre pas « Chargement… ». */
const dejaCharges = new WeakMap<CorpsDiffereProps["charger"], Corps>();

/**
 * La fenêtre s'ouvre tout de suite ; seul son corps attend. Un échec de chargement s'affiche
 * dans la fenêtre, avec un bouton pour réessayer, sans jamais faire tomber la page.
 */
export function CorpsDiffere({ isFr, charger }: CorpsDiffereProps): ReactNode {
  const [Contenu, setContenu] = useState<Corps | null>(() => dejaCharges.get(charger) ?? null);
  const [echec, setEchec] = useState(false);
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    let actif = true;
    charger().then(
      (charge) => {
        dejaCharges.set(charger, charge);
        if (actif) setContenu(() => charge);
      },
      () => {
        if (actif) setEchec(true);
      },
    );
    return () => {
      actif = false;
    };
  }, [charger, essai]);

  if (Contenu) return <Contenu isFr={isFr} />;

  return (
    <div className="text-fg-soft mt-6 min-h-[50vh] text-[14.5px]">
      <p role="status">
        {echec
          ? isFr
            ? essai > 0
              ? "Le contenu n'a toujours pas pu être chargé. Rechargez la page."
              : "Le contenu n'a pas pu être chargé. Vérifiez votre connexion."
            : essai > 0
              ? "The content still could not be loaded. Reload the page."
              : "The content could not be loaded. Check your connection."
          : isFr
            ? "Chargement…"
            : "Loading…"}
      </p>
      {echec ? (
        <button
          type="button"
          className="text-terracotta-deep mt-2 inline-flex min-h-11 items-center font-semibold underline"
          onClick={() => {
            setEchec(false);
            setEssai((n) => n + 1);
          }}
        >
          {isFr ? "Réessayer" : "Try again"}
        </button>
      ) : null}
    </div>
  );
}
