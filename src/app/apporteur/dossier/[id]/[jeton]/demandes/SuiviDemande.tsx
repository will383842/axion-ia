// [Partie B, PR 12] « Où en est cette entreprise ? » : formulaire natif (sans JavaScript), jamais obligatoire.
import {
  LIBELLE_AFFECTATION,
  LIBELLE_REFUS_SUIVI,
  LIBELLE_GESTE,
  CHOIX_SUIVI,
} from "@/features/apporteurs-reseau/suivi-demande-page";

import { formulaireSuivi } from "./actions-suivi";
import { hhmm, jjmm, jourLong } from "./format";
import { TEXTES_SUIVI as T } from "./textes-demandes";
import type { DemandeEspace } from "./types";

export function SuiviDemande({ d, id, jeton }: { d: DemandeEspace; id: string; jeton: string }) {
  const s = d.suivi;
  if (!s || s.affectation === "aucune") return null;
  const phrase = LIBELLE_AFFECTATION[s.affectation];
  const refus =
    d.refusSuivi && Object.hasOwn(LIBELLE_REFUS_SUIVI, d.refusSuivi)
      ? LIBELLE_REFUS_SUIVI[d.refusSuivi as keyof typeof LIBELLE_REFUS_SUIVI]
      : null;
  const messageRefus = refus ? (
    <p role="alert" className="text-terracotta-deep mt-3 text-[16px] font-bold">
      {refus}
    </p>
  ) : null;
  if (!d.avecCoordonnees) {
    // Sans coordonnées : aucun geste (rien à rappeler). Seul le SIRET peut être indiqué, s'il n'est pas déjà connu.
    const peutIndiquerSiret =
      !s.siret && (s.affectation === "provisoire" || s.affectation === "gardee");
    return (
      <div className="mt-3">
        <p className="text-[17px]">
          {phrase} {T.sansCoordonnees}
        </p>
        {s.siret ? <p className="text-fg-soft mt-2 text-[15px]">{T.siretRecu}</p> : null}
        {peutIndiquerSiret ? (
          <form action={formulaireSuivi} className="mt-3 space-y-2" aria-label={T.siretSeulTitre}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="jeton" value={jeton} />
            <input type="hidden" name="demandeId" value={d.id} />
            <input type="hidden" name="siretSeul" value="1" />
            <label className="block text-[16px]">
              {T.siretLabel}
              <input
                type="text"
                name="siret"
                inputMode="numeric"
                maxLength={17}
                className="border-border mt-1 block min-h-[44px] rounded-lg border px-3"
              />
              <span className="text-fg-soft block text-[14px]">{T.siretSeulAide}</span>
            </label>
            {messageRefus}
            <button
              type="submit"
              className="bg-terracotta min-h-[48px] rounded-xl px-4 text-[17px] font-bold text-white"
            >
              {T.siretSeulEnvoi}
            </button>
          </form>
        ) : null}
      </div>
    );
  }
  const vivante = s.affectation === "provisoire" || s.affectation === "gardee";
  return (
    <section className="border-border mt-4 rounded-xl border bg-white p-4" aria-label={T.titre}>
      <h3 className="font-serif text-[19px] font-medium">{T.titre}</h3>
      <p className="mt-2 text-[17px] font-bold">{phrase}</p>
      {s.affectation === "provisoire" ? (
        <p className="mt-2 text-[16px]">
          {T.priorite(jourLong(s.finPriorite), hhmm(s.finPriorite))}
        </p>
      ) : null}
      {vivante ? <p className="text-fg-soft mt-2 text-[15px]">{T.unSeulGeste}</p> : null}
      {s.gestes.length > 0 ? (
        <div className="mt-3">
          <p className="text-[16px] font-bold">{T.gestes}</p>
          <ul className="mt-1 space-y-1 text-[16px]">
            {s.gestes.map((g) => (
              <li key={g.id} className="break-words">
                {jjmm(g.gesteAt)} · {LIBELLE_GESTE[g.geste]}
                {g.choix && CHOIX_SUIVI[g.choix] ? ` · ${CHOIX_SUIVI[g.choix]}` : ""}
                {g.rappelPrevuAt ? ` (${T.rappelPrevu(jourLong(g.rappelPrevuAt))})` : ""}
                {g.note ? ` — « ${g.note} »` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {vivante ? (
        <form action={formulaireSuivi} className="mt-4 space-y-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="jeton" value={jeton} />
          <input type="hidden" name="demandeId" value={d.id} />
          <fieldset>
            <legend className="text-[16px] font-bold">{T.geste}</legend>
            {(["joint", "pas_joint", "prevu"] as const).map((g) => (
              <label key={g} className="flex min-h-[44px] items-center gap-2 text-[17px]">
                <input
                  type="radio"
                  name="geste"
                  value={g}
                  required
                  defaultChecked={d.saisieSuivi?.geste === g}
                />{" "}
                {LIBELLE_GESTE[g]}
              </label>
            ))}
          </fieldset>
          <label className="block text-[16px]">
            {T.rappelLabel}
            <input
              type="datetime-local"
              name="rappelPrevu"
              className="border-border mt-1 block min-h-[44px] rounded-lg border px-3"
            />
          </label>
          <p className="text-fg-soft text-[14px]">{T.alerteInfo}</p>
          <label className="block text-[16px]">
            {T.choix}
            <select
              name="choix"
              defaultValue={
                d.saisieSuivi?.choix && CHOIX_SUIVI[d.saisieSuivi.choix] ? d.saisieSuivi.choix : ""
              }
              className="border-border mt-1 block min-h-[44px] rounded-lg border px-3"
            >
              <option value="">{T.choixVide}</option>
              {Object.entries(CHOIX_SUIVI).map(([code, libelle]) => (
                <option key={code} value={code}>
                  {libelle}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-[16px]">
            {T.noteLabel}
            <textarea
              name="note"
              rows={3}
              maxLength={280}
              defaultValue={d.saisieSuivi?.note ?? undefined}
              className="border-border mt-1 block w-full rounded-lg border px-3 py-2"
            />
          </label>
          <p className="text-fg-soft text-[14px]">{T.noteAide}</p>
          {s.siret ? null : (
            <label className="block text-[16px]">
              {T.siretLabel}
              <input
                type="text"
                name="siret"
                inputMode="numeric"
                maxLength={17}
                className="border-border mt-1 block min-h-[44px] rounded-lg border px-3"
              />
              <span className="text-fg-soft block text-[14px]">{T.siretAide}</span>
            </label>
          )}
          {messageRefus}
          <button
            type="submit"
            className="bg-terracotta min-h-[48px] rounded-xl px-4 text-[17px] font-bold text-white"
          >
            {T.enregistrer}
          </button>
        </form>
      ) : null}
    </section>
  );
}
