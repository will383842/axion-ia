/** Bloc « Information sur les demandes » de la fiche console (fiche E11). Composant serveur, formulaire natif. */
import { basculerInformationAction } from "@/server/actions/equipe/information";
import {
  LIBELLES_MOTIF_PAUSE,
  MOTIFS_PAUSE,
  type InformationEtat,
} from "@/server/equipe/demandes/reglages";

function jjmmaaaa(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

export function InformationDemandes({
  memberId,
  locale,
  adminPrefix,
  etat,
  issue,
}: {
  memberId: string;
  locale: string;
  adminPrefix: string;
  etat: InformationEtat;
  issue?: string | undefined;
}) {
  const enPause = etat.etat === "pause";
  return (
    <section className="mt-8" aria-label="Information sur les demandes">
      <h2 className="text-lg font-semibold">Information sur les demandes</h2>
      <p className="mt-1">
        {enPause
          ? `En pause${etat.depuisAt ? ` depuis le ${jjmmaaaa(etat.depuisAt)}` : ""}${etat.motif ? ` — ${LIBELLES_MOTIF_PAUSE[etat.motif]}` : ""}`
          : "Active"}
      </p>
      {issue === "refus" ? (
        <p role="alert">Le changement n&apos;a pas été enregistré : choisissez un motif.</p>
      ) : null}
      <form action={basculerInformationAction} className="mt-2 flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={memberId} />
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="adminPrefix" value={adminPrefix} />
        {enPause ? (
          <>
            <input type="hidden" name="etat" value="reprise" />
            <button type="submit" className="rounded border px-3 py-2">
              Reprendre l&apos;information
            </button>
          </>
        ) : (
          <>
            <input type="hidden" name="etat" value="pause" />
            <label>
              <span className="sr-only">Motif</span>
              <select name="motif" required defaultValue="" className="rounded border px-2 py-2">
                <option value="" disabled>
                  Motif
                </option>
                {MOTIFS_PAUSE.map((m) => (
                  <option key={m} value={m}>
                    {LIBELLES_MOTIF_PAUSE[m]}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="rounded border px-3 py-2">
              Mettre en pause
            </button>
          </>
        )}
      </form>
      <p className="mt-2 text-sm">
        La page reste en ligne. Les demandes arrivent à Axion-IA.com ; le collaborateur n&apos;en
        est pas informé. Cette pause n&apos;est ni un avertissement ni une sanction.
      </p>
    </section>
  );
}
