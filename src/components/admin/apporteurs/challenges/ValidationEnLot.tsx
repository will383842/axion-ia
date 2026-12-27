// Valider plusieurs primes en un geste : la case d'une ligne, le bouton du lot et son rapport.
// Sans JavaScript : les cases sont dans le tableau, reliées au formulaire par l'attribut `form`.

import { validerPrimesEnLotAction } from "@/features/apporteurs-reseau/actions-primes-lot";

const FORMULAIRE = "lot-primes";

/** La case d'une prime. La cocher, c'est attester le contrôle d'origine de CETTE prime. */
export function CaseDuLot({ id, nom }: { id: string; nom: string }) {
  return (
    <label className="inline-flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
      <input
        type="checkbox"
        name="prime"
        value={id}
        form={FORMULAIRE}
        aria-label={`Valider en lot la prime de ${nom} : origine contrôlée à la main`}
      />
      Origine contrôlée
    </label>
  );
}

export function FormulaireDuLot({ challengeId }: { challengeId: string }) {
  return (
    <form
      id={FORMULAIRE}
      action={validerPrimesEnLotAction}
      className="flex flex-col items-start gap-[var(--space-admin-2)]"
    >
      <input type="hidden" name="challengeId" value={challengeId} />
      <p className="text-[length:var(--text-admin-sm)]">
        Valider plusieurs primes : cochez « Origine contrôlée » sur chaque prime dont vous avez
        contrôlé à la main l&apos;origine de chaque Journée, selon le règlement de ce challenge.
        Chaque prime repasse toutes les vérifications. Une prime refusée n&apos;arrête pas les
        autres.
      </p>
      <button type="submit" className="admin-button">
        Valider les primes cochées
      </button>
    </form>
  );
}

const ENTIER = /^\d{1,2}$/;

/** Le rapport lu dans l'adresse : seuls les noms et les motifs connus de la page sont affichés. */
export function RapportDuLot({
  validees,
  refus,
  noms,
  messages,
}: {
  validees: string | undefined;
  refus: string | undefined;
  noms: ReadonlyMap<string, string>;
  messages: Readonly<Record<string, string>>;
}) {
  if (validees === undefined || !ENTIER.test(validees)) return null;
  const refusees = (refus ?? "").split(",").flatMap((paire) => {
    const [id = "", code = ""] = paire.split(":");
    const nom = noms.get(id);
    if (nom === undefined) return [];
    return [{ id, nom, motif: Object.hasOwn(messages, code) ? messages[code]! : null }];
  });
  return (
    <div
      role="status"
      className={`admin-alert ${refusees.length ? "admin-alert-error" : "admin-alert-success"}`}
    >
      <p>
        Primes validées : {Number(validees)}. Primes refusées : {refusees.length}.
      </p>
      {refusees.length > 0 ? (
        <ul className="list-disc pl-[var(--space-admin-5)]">
          {refusees.map((r) => (
            <li key={r.id}>
              {r.nom} : {r.motif ?? "Validation impossible. Réessayez."}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
