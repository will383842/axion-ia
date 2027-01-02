"use client";
// use-client: la touche Entrée sur une case enverrait le lot (envoi implicite du navigateur) ; elle est
// arrêtée ici. Sans JavaScript, la case reste utilisable.

/**
 * La case d'une prime, dans le formulaire de SON challenge. Même valeur et mêmes mots que sur la page
 * des primes (`CaseDuLot`, liée elle à un formulaire unique) : la cocher, c'est attester l'origine.
 */
export function CaseMonMois({
  id,
  nom,
  nbJournees,
  montantCents,
}: {
  id: string;
  nom: string;
  nbJournees: number;
  montantCents: number | null;
}) {
  return (
    <label className="flex min-h-[48px] cursor-pointer items-center gap-3">
      <input
        type="checkbox"
        name="prime"
        value={`${id}:${nbJournees}:${montantCents ?? ""}`}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
        aria-label={`Valider en lot la prime de ${nom} : origine contrôlée à la main`}
        className="size-6 shrink-0"
      />
      Origine contrôlée
    </label>
  );
}
