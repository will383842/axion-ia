"use client";
// use-client: abonnement au bilan gardé en mémoire du navigateur (useSyncExternalStore).

/**
 * Ce que l'écran dit après une mise en ligne réussie. Sur « À valider », la fiche publiée quitte la liste et son
 * formulaire disparaît : le bilan est aussi gardé ici, et `BilanMiseEnLigne`, posé au niveau de la page, le montre.
 */
import { useSyncExternalStore } from "react";

export interface MiseEnLigneReussie {
  readonly slug: string;
  readonly moteurs?: { readonly indexnow: string; readonly bing: string } | undefined;
  readonly annonceEteinte?: boolean | undefined;
  readonly avis?: ReadonlyArray<string> | undefined;
  readonly adresseCorrigee?: boolean | undefined;
}

function phraseAnnonce(r: MiseEnLigneReussie): string {
  if (r.annonceEteinte) {
    return "Annonce non envoyée : le réglage « Signalement aux moteurs » est éteint.";
  }
  const acceptes = [
    ...(r.moteurs?.bing === "accepte" ? ["Bing"] : []),
    ...(r.moteurs?.indexnow === "accepte" ? ["IndexNow"] : []),
  ];
  return acceptes.length > 0
    ? `Moteurs prévenus : ${acceptes.join(" et ")}.`
    : "Annonce non confirmée. Si elle a échoué, nouvel essai automatique demain.";
}

export function phrasesDuBilan(r: MiseEnLigneReussie): string {
  return [
    `Page en ligne : /fr/equipe/${r.slug}.`,
    ...(r.adresseCorrigee
      ? ["Adresse corrigée : la ville n'y figure plus, la personne ne l'a pas acceptée."]
      : []),
    phraseAnnonce(r),
    "Google : la page est dans le plan du site. Il passe de lui-même, souvent en quelques jours.",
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
const abonnes = new Set<() => void>();

export function annoncerMiseEnLigne(b: BilanAffiche | null): void {
  courant = b;
  for (const a of abonnes) a();
}

function abonner(a: () => void): () => void {
  abonnes.add(a);
  return () => {
    abonnes.delete(a);
    // La page est quittée : le bilan ne reparaît pas à la prochaine visite.
    if (abonnes.size === 0) courant = null;
  };
}

export function BilanMiseEnLigne() {
  const b = useSyncExternalStore(
    abonner,
    () => courant,
    () => null,
  );
  if (!b) return null;
  return (
    <div role="status" className="mb-4 space-y-1 rounded border p-4">
      <p>
        <strong>{b.prenom}.</strong> {b.bilan}
      </p>
      {b.conseils ? <p>{b.conseils}</p> : null}
      {b.avertissement ? <p>{b.avertissement}</p> : null}
    </div>
  );
}
