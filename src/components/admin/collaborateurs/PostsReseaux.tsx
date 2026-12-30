/**
 * Posts d'une page de collaborateur (fiche G7). Composant serveur, formulaire natif, aucun appel
 * au Studio. Tableau d'état ; bandeau « à retirer à la main » tant qu'un post paru n'est pas coché
 * alors que la page n'est plus en ligne.
 */
import { marquerPostRetireAction } from "@/server/actions/equipe/collaborateurs";
import type { LignePost } from "@/server/equipe/posts/lecture";
import { formatDateFrShort } from "@/lib/format-date-fr";

const LIBELLE_ETAT: Record<string, string> = {
  a_valider: "à valider dans le calendrier du Studio",
  programme: "programmé",
  publie: "paru",
  retire_studio: "retiré par le Studio",
  archive: "annulé",
  echec: "en échec",
};

const LIBELLE_RESEAU: Record<string, string> = {
  linkedin: "LinkedIn",
  instagram: "Instagram",
  facebook: "Facebook",
};

function jour(d: Date | null): string {
  if (!d) return "—";
  return formatDateFrShort(d);
}

/** Un lien n'est rendu cliquable que s'il est en https (il l'est déjà à l'écriture : ceinture). */
function lienSur(lien: string | null): string | null {
  return lien !== null && lien.startsWith("https://") ? lien : null;
}

/** Posts parus, page hors ligne, pas encore cochés. */
export function postsARetirer(lignes: readonly LignePost[], enLigne: boolean): LignePost[] {
  if (enLigne) return [];
  return lignes.filter((l) => l.etat === "publie" && l.retireAMainLe === null);
}

export function PostsReseaux({
  memberId,
  locale,
  adminPrefix,
  enLigne,
  lignes,
}: {
  memberId: string;
  locale: string;
  adminPrefix: string;
  enLigne: boolean;
  lignes: readonly LignePost[];
}) {
  const aRetirer = postsARetirer(lignes, enLigne);
  return (
    <section className="mt-8" aria-label="Posts sur les réseaux">
      <h2 className="text-lg font-semibold">Posts sur les réseaux</h2>
      {aRetirer.length > 0 ? (
        <div role="alert" className="mt-2 rounded border px-3 py-2" data-bandeau="posts-a-retirer">
          <p className="font-medium">Posts déjà parus à retirer à la main : {aRetirer.length}</p>
          <ul className="mt-2 space-y-2">
            {aRetirer.map((p) => {
              const lien = lienSur(p.lienPublic);
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-2">
                  <span>{LIBELLE_RESEAU[p.reseau] ?? p.reseau}</span>
                  {lien ? (
                    <a className="underline" href={lien} target="_blank" rel="noopener noreferrer">
                      Ouvrir le post
                    </a>
                  ) : (
                    <span>Lien non reçu</span>
                  )}
                  <form action={marquerPostRetireAction}>
                    <input type="hidden" name="postId" value={p.id} />
                    <input type="hidden" name="id" value={memberId} />
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="adminPrefix" value={adminPrefix} />
                    <button type="submit" className="rounded border px-3 py-2">
                      Je l&apos;ai retiré
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {lignes.length === 0 ? (
        <p className="mt-2">Aucun post pour cette page.</p>
      ) : (
        <table className="mt-2 w-full text-left">
          <thead>
            <tr>
              <th>Réseau</th>
              <th>État</th>
              <th>Prévu le</th>
              <th>Paru le</th>
              <th>Lien</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((p) => {
              const lien = lienSur(p.lienPublic);
              return (
                <tr key={p.id}>
                  <td>{LIBELLE_RESEAU[p.reseau] ?? p.reseau}</td>
                  <td>
                    {LIBELLE_ETAT[p.etat] ?? p.etat}
                    {p.retireAMainLe ? ` · retiré à la main le ${jour(p.retireAMainLe)}` : ""}
                  </td>
                  <td>{jour(p.prevuLe)}</td>
                  <td>{jour(p.publieLe)}</td>
                  <td>
                    {lien ? (
                      <a
                        className="underline"
                        href={lien}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Ouvrir
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
