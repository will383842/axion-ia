/**
 * Message affiché après l'accord donné depuis l'espace.
 *
 * · Page créée et en ligne (`ok=1` ET adresse lue en base) : « Votre page est en ligne » + lien vers la page.
 * · Accord enregistré sans page (interrupteur éteint, page non créée) : « dès que ce sera possible » seulement.
 * · `ok=1` sans page réellement en ligne (adresse forgée) : jamais d'affirmation fausse, texte prudent.
 */
import { TEXTES_SUR_LE_SITE as T } from "./textes";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

export function MessageApresAccord({ ok, slug }: { ok: string; slug: string | null }) {
  if (ok !== "1" && ok !== "2") return null;
  const enLigne = ok === "1" && slug !== null;
  return (
    <div role="status" className="mt-5">
      <p className="text-[17px] font-bold">{enLigne ? T.ok : T.okSansPage}</p>
      {enLigne ? (
        <a href={`/fr/equipe/${encodeURIComponent(slug)}`} rel="noreferrer" className={LIEN}>
          {T.voirMaPage}
        </a>
      ) : null}
    </div>
  );
}
