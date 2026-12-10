// « Ma page web » (lot 7) : les modifications demandées pour des pages EN LIGNE, prêtes à valider. Composant SERVEUR,
// formulaires natifs. La page en ligne ne change qu'au clic « Valider et publier » ; « Écarter » ne change rien.
import {
  ecarterModificationAction,
  validerModificationAction,
} from "@/server/actions/equipe/modification-page";
import type { ModificationAffichee } from "@/server/equipe/modification/lecture-console";

export const MESSAGES_MODIFICATION: Readonly<Record<string, string>> = {
  publiee: "Texte mis en ligne. La personne a reçu l'e-mail « votre page web a été mise à jour ».",
  publiee_sans_email: "Texte mis en ligne. L'e-mail à la personne n'est pas parti : écrivez-lui.",
  ecartee: "Demande écartée. La page en ligne n'a pas changé.",
  deja_decidee: "Cette demande a déjà été décidée : rechargez l'écran.",
  pas_en_ligne: "Cette page n'est plus en ligne : rien n'a été publié.",
  rien_a_publier: "Il ne reste aucun texte à publier pour cette demande.",
  introuvable: "Demande introuvable.",
  invalide: "Demande invalide.",
};

export function ModificationsDemandees({
  modifications,
  adminPrefix,
  resultat,
}: {
  modifications: readonly ModificationAffichee[];
  adminPrefix: string;
  /** Valeur de `?modification=`. */
  resultat?: string | undefined;
}) {
  const message = resultat ? MESSAGES_MODIFICATION[resultat] : undefined;
  if (modifications.length === 0 && !message) return null;
  return (
    <section aria-label="Modifications demandées" className="mb-10 space-y-4">
      <h2 className="text-xl font-semibold">Modifications demandées pour des pages en ligne</h2>
      <p>
        La page actuelle reste en ligne. Rien n&apos;est remplacé sans votre clic « Valider et
        publier ».
      </p>
      {message ? <p role="status">{message}</p> : null}
      {modifications.map((m) => (
        <article key={m.chefId} className="border-terracotta space-y-3 border-t-4 pt-3">
          <h3 className="font-semibold">
            {m.prenom} · {m.nature}
          </h3>
          <p className="whitespace-pre-wrap">Demande : {m.demande}</p>
          {m.sections.map((s) => (
            <div key={s.id}>
              <h4 className="font-semibold">{s.libelle}</h4>
              <table className="w-full text-left">
                <thead>
                  <tr>
                    <th>En ligne aujourd&apos;hui</th>
                    <th>Texte proposé</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="align-top whitespace-pre-wrap">{s.actuel || "—"}</td>
                    <td className="align-top whitespace-pre-wrap">{s.propose}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ))}
          <div className="flex flex-wrap gap-4">
            <form action={validerModificationAction}>
              <input type="hidden" name="chefId" value={m.chefId} />
              <input type="hidden" name="adminPrefix" value={adminPrefix} />
              <button
                type="submit"
                className="bg-terracotta rounded-xl px-4 py-2 font-bold text-white"
              >
                Valider et publier
              </button>
            </form>
            <form action={ecarterModificationAction}>
              <input type="hidden" name="chefId" value={m.chefId} />
              <input type="hidden" name="adminPrefix" value={adminPrefix} />
              <button type="submit" className="rounded-xl border px-4 py-2 font-bold">
                Écarter
              </button>
            </form>
          </div>
        </article>
      ))}
    </section>
  );
}
