// Écran « Mes absences » (lot L6) : deux dates, un bouton, la liste à venir avec « Annuler ». Serveur, sans JavaScript
// client : de vrais champs date et de vrais boutons, donc le clavier et le lecteur d'écran fonctionnent d'origine.
import { TEXTES_GARDE as T } from "../demandes/textes-garde";
import type { AbsenceAVenir } from "../demandes/garde-lecture";
import { formulaireAbsence, formulaireAnnulerAbsence } from "./actions";

const FOCUS =
  "focus-visible:outline-mocha focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

/** « 2027-01-04 » → « 04/01/2027 » (jour civil, sans fuseau). */
export function jourFr(iso: string): string {
  const [a, m, j] = iso.split("-");
  return `${j}/${m}/${a}`;
}

export function nombreDeJours(debut: string, fin: string): number {
  return (
    Math.round((Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${debut}T00:00:00Z`)) / 86_400_000) + 1
  );
}

export function VueAbsences({
  id,
  jeton,
  base,
  absences,
  resultat = null,
}: {
  id: string;
  jeton: string;
  base: string;
  absences: AbsenceAVenir[];
  resultat?: "ok" | "invalide" | "echec" | null;
}) {
  return (
    <div className="mt-4 space-y-6">
      {resultat ? (
        <p
          role="status"
          className={`rounded-xl border-2 px-4 py-3 text-[18px] font-bold ${
            resultat === "ok"
              ? "border-border bg-sand text-fg"
              : "border-terracotta-deep text-terracotta-deep bg-white"
          }`}
        >
          {resultat === "ok"
            ? T.absencesEnregistree
            : resultat === "echec"
              ? T.absencesEchec
              : T.absencesInvalide}
        </p>
      ) : null}
      <form
        action={formulaireAbsence}
        className="bg-paper border-border grid gap-3 rounded-2xl border p-5"
      >
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="jeton" value={jeton} />
        <h2 className="text-fg text-[22px] font-extrabold">{T.absencesQuestion}</h2>
        <label className="grid gap-1 text-[18px] font-bold">
          {T.absencesDu}
          <input
            type="date"
            name="debut"
            required
            className={`border-border min-h-[52px] rounded-xl border-2 bg-white px-3 text-[18px] font-bold ${FOCUS}`}
          />
        </label>
        <label className="grid gap-1 text-[18px] font-bold">
          {T.absencesAu}
          <input
            type="date"
            name="fin"
            required
            className={`border-border min-h-[52px] rounded-xl border-2 bg-white px-3 text-[18px] font-bold ${FOCUS}`}
          />
        </label>
        <button
          type="submit"
          className={`bg-terracotta min-h-[56px] rounded-xl px-4 text-[18px] font-bold text-white ${FOCUS}`}
        >
          {T.absencesEnregistrer}
        </button>
        <p className="text-fg-soft text-[18px]">{T.absencesRegle}</p>
      </form>

      <section aria-labelledby="absences-a-venir">
        <h2 id="absences-a-venir" className="text-fg text-[20px] font-extrabold">
          {T.absencesAVenir}
        </h2>
        {absences.length === 0 ? (
          <p className="text-fg-soft mt-2 text-[18px]">{T.absencesAucune}</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {absences.map((a) => (
              <li
                key={a.id}
                className="border-border flex items-center justify-between gap-3 rounded-xl border bg-white px-4 py-2 text-[18px]"
              >
                <span>
                  <b>{T.absencesPeriode(jourFr(a.debutJour), jourFr(a.finJour))}</b>{" "}
                  <span className="text-fg-soft">
                    {T.absencesJours(nombreDeJours(a.debutJour, a.finJour))}
                  </span>
                </span>
                <form action={formulaireAnnulerAbsence}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="jeton" value={jeton} />
                  <input type="hidden" name="absenceId" value={a.id} />
                  <button
                    type="submit"
                    className={`text-terracotta-deep min-h-[48px] px-2 font-bold underline underline-offset-4 ${FOCUS}`}
                  >
                    {T.absencesAnnuler}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-[18px] font-bold">
        <a
          href={`${base}/demandes`}
          className={`text-terracotta-deep inline-flex min-h-[48px] items-center underline underline-offset-4 ${FOCUS}`}
        >
          {T.absencesRetour}
        </a>
      </p>
    </div>
  );
}
