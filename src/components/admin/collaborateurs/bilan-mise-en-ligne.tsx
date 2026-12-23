"use client";
// use-client: abonnement au bilan gardé en mémoire du navigateur (useSyncExternalStore).

/**
 * Ce que l'écran dit après une mise en ligne réussie. Sur « À valider », la fiche publiée quitte la liste et son
 * formulaire disparaît : le bilan est aussi gardé ici, et `BilanMiseEnLigne`, posé au niveau de la page, le montre.
 */
import { useEffect, useRef, useSyncExternalStore } from "react";

export interface MiseEnLigneReussie {
  readonly slug: string;
  readonly moteurs?: { readonly indexnow: string; readonly bing: string } | undefined;
  readonly annonceEteinte?: boolean | undefined;
  readonly avis?: ReadonlyArray<string> | undefined;
  readonly adresseCorrigee?: boolean | undefined;
  /** La fiche figure vraiment au plan du site. */
  readonly planDuSite?: boolean | undefined;
}

function phraseAnnonce(r: MiseEnLigneReussie): string {
  if (r.annonceEteinte) {
    return "Annonce non envoyée : le réglage « Signalement aux moteurs » est éteint.";
  }
  const acceptes = [
    ...(r.moteurs?.bing === "accepte" ? ["Bing"] : []),
    ...(r.moteurs?.indexnow === "accepte" ? ["IndexNow"] : []),
  ];
  if (acceptes.length > 0) return `Page annoncée aux moteurs : ${acceptes.join(" et ")}.`;
  // « Inconnu » (pas de réponse à temps) compte comme envoyé : le passage quotidien ne le rejoue pas.
  if ([r.moteurs?.bing, r.moteurs?.indexnow].includes("inconnu")) return "Annonce non confirmée.";
  return "Annonce en échec. Nouvel essai automatique demain.";
}

export function phrasesDuBilan(r: MiseEnLigneReussie): string {
  return [
    `Page en ligne : /fr/equipe/${r.slug}.`,
    ...(r.adresseCorrigee
      ? ["Adresse corrigée : la ville n'y figure plus, la personne ne l'a pas acceptée."]
      : []),
    phraseAnnonce(r),
    ...(r.planDuSite
      ? [
          "Google : la page est dans le plan du site. Il passe de lui-même, souvent en quelques jours.",
        ]
      : []),
  ].join(" ");
}

export function phraseDesConseils(r: MiseEnLigneReussie): string | null {
  return r.avis && r.avis.length > 0 ? `Conseils, sans bloquer : ${r.avis.join(" ")}` : null;
}

export interface BilanAffiche {
  readonly prenom: string;
  readonly bilan: string;
  readonly conseils: string | null;
  readonly avertissement: string | null;
}

let courant: BilanAffiche | null = null;
let abonnes: ReadonlyArray<() => void> = [];

export function annoncerMiseEnLigne(b: BilanAffiche | null): void {
  courant = b;
  for (const a of abonnes) a();
}

function abonner(a: () => void): () => void {
  abonnes = [...abonnes, a];
  return () => {
    abonnes = abonnes.filter((x) => x !== a);
    // La page est quittée : le bilan ne reparaît pas à la prochaine visite.
    if (abonnes.length === 0) courant = null;
  };
}

export function BilanMiseEnLigne() {
  const b = useSyncExternalStore(
    abonner,
    () => courant,
    () => null,
  );
  const conteneur = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!b) return;
    conteneur.current?.focus({ preventScroll: true });
    conteneur.current?.scrollIntoView?.({ block: "start" });
  }, [b]);
  // Toujours rendu : une zone d'annonce ajoutée avec son texte n'est pas lue par un lecteur d'écran.
  return (
    <div
      ref={conteneur}
      role="status"
      tabIndex={-1}
      className={b ? "mb-4 space-y-1 rounded border p-4" : undefined}
    >
      {b ? (
        <>
          <p>
            <strong>{b.prenom}.</strong> {b.bilan}
          </p>
          {b.conseils ? <p>{b.conseils}</p> : null}
          {b.avertissement ? <p>{b.avertissement}</p> : null}
        </>
      ) : null}
    </div>
  );
}
