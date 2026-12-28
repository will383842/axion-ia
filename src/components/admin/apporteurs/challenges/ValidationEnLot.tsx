// Valider plusieurs primes en un geste : le bouton du lot et son rapport (la case : `CaseDuLot`).
// Sans JavaScript : les cases sont dans le tableau, reliées au formulaire par l'attribut `form`.

import { AdminSubmitButton } from "@/components/admin/ui/AdminSubmitButton";
import { validerPrimesEnLotAction } from "@/features/apporteurs-reseau/actions-primes-lot";
import { montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";

import { FORMULAIRE_DU_LOT } from "./formulaire-du-lot";

export function FormulaireDuLot({ challengeId }: { challengeId: string }) {
  return (
    <form
      id={FORMULAIRE_DU_LOT}
      action={validerPrimesEnLotAction}
      className="flex flex-col items-start gap-[var(--space-admin-2)]"
    >
      <input type="hidden" name="challengeId" value={challengeId} />
      <p className="text-[length:var(--text-admin-sm)]">
        Valider plusieurs primes : cochez « Origine contrôlée » sur chaque prime dont vous avez
        contrôlé à la main l&apos;origine de chaque Journée, selon le règlement de ce challenge.
        Chaque prime repasse toutes les vérifications. Une prime refusée n&apos;arrête pas les
        autres. 30 primes au plus en une fois.
      </p>
      <AdminSubmitButton pendingLabel="Validation en cours…">
        Valider les primes cochées
      </AdminSubmitButton>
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
  partiel,
}: {
  partiel?: string | undefined;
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
  const partielles = (partiel ?? "").split(",").flatMap((t) => {
    const [id = "", verse = "", attend = ""] = t.split(":");
    const nom = noms.get(id);
    if (nom === undefined || !/^\d{1,10}$/.test(verse) || !/^\d{1,10}$/.test(attend)) return [];
    return [{ id, nom, verse: Number(verse), attend: Number(attend) }];
  });
  return (
    <div
      role="status"
      className={`admin-alert ${refusees.length ? "admin-alert-error" : "admin-alert-success"}`}
    >
      <div>
        <p>
          Primes validées : {Number(validees)}. Primes refusées : {refusees.length}.
        </p>
        {Number(validees) > 0 ? (
          <p>
            Une prime validée part au prochain passage horaire. Sans mandat accepté, ou si
            l&apos;entreprise a fermé, aucune autofacture ne part : demandez sa facture à la
            personne.
          </p>
        ) : null}
        {partielles.length > 0 ? (
          <ul className="list-disc pl-[var(--space-admin-5)]">
            {partielles.map((p) => (
              <li key={p.id}>
                {p.nom} : {montantEnLettres(p.verse)} HT validés, {montantEnLettres(p.attend)} HT de
                moins que la somme affichée. Si ce niveau est ensuite vérifié, un complément vous
                sera proposé.
              </li>
            ))}
          </ul>
        ) : null}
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
    </div>
  );
}
