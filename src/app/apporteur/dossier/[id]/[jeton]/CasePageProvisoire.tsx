"use client";
// use-client: case à cocher et choix du lieu (état local avant l'envoi de la signature)

/**
 * Case FACULTATIVE « page sur le site dès la signature » (conception « page provisoire », PR 3).
 *
 * · Non cochée au départ ; ne pas la cocher n'empêche jamais de signer, et aucun libellé ne la recommande.
 * · Le lieu n'apparaît que si la case est cochée ; le département est CHOISI par la personne, jamais déduit de
 *   l'adresse du registre ; la ville est facultative.
 * · Textes : `page-provisoire-textes.ts` (À VALIDER par Will). Affichée seulement si `equipe.accord_provisoire_signature`
 *   est allumé (la page serveur ne monte pas ce composant sinon).
 */
import { useId } from "react";

import { ACCORD_PROVISOIRE } from "@/features/apporteurs-reseau/page-provisoire-textes";

export interface ChoixPageProvisoire {
  accepte: boolean;
  departement: string;
  ville: boolean;
  commune: string;
}

export const CHOIX_PAGE_PROVISOIRE_VIDE: ChoixPageProvisoire = {
  accepte: false,
  departement: "",
  ville: false,
  commune: "",
};

/** Le choix est-il complet pour être envoyé ? (case non cochée : toujours bon, rien n'est envoyé) */
export function choixPageProvisoireComplet(c: ChoixPageProvisoire): boolean {
  if (!c.accepte) return true;
  if (!c.departement) return false;
  return !c.ville || c.commune.trim().length >= 2;
}

export function CasePageProvisoire({
  choix,
  onChange,
  departements,
  carte,
}: {
  choix: ChoixPageProvisoire;
  onChange: (c: ChoixPageProvisoire) => void;
  departements: ReadonlyArray<{ code: string; nom: string }>;
  /** Classes de la carte de l'écran (même habillage que les autres blocs). */
  carte: string;
}) {
  const uid = useId();
  const maj = (p: Partial<ChoixPageProvisoire>) => onChange({ ...choix, ...p });
  return (
    <section aria-labelledby={`${uid}-titre`} className={`${carte} mt-4`}>
      <h2 id={`${uid}-titre`} className="text-[18px] font-bold">
        {ACCORD_PROVISOIRE.titre}
      </h2>
      <label className="hover:bg-sand mt-3 flex cursor-pointer items-start gap-3 rounded-xl">
        <input
          type="checkbox"
          name="pageProvisoire"
          value="1"
          checked={choix.accepte}
          onChange={(e) => maj({ accepte: e.target.checked })}
          className="accent-terracotta mt-1 h-6 w-6 shrink-0"
        />
        <span className="text-[17px] leading-snug font-bold">{ACCORD_PROVISOIRE.caseLibelle}</span>
      </label>
      <ul className="text-fg-soft mt-3 grid gap-2 text-[16px] leading-snug">
        {ACCORD_PROVISOIRE.paragraphes.map((p) => (
          <li key={p.titre}>
            <span className="text-fg font-semibold">{p.titre}</span> {p.texte}
          </li>
        ))}
      </ul>
      <p className="text-fg-soft mt-3 text-[16px]">{ACCORD_PROVISOIRE.separe}</p>

      {choix.accepte ? (
        <fieldset className="mt-4 grid gap-3">
          <legend className="text-[17px] font-bold">{ACCORD_PROVISOIRE.choixLieuTitre}</legend>
          <label className="grid gap-1 text-[16px]">
            <span>{ACCORD_PROVISOIRE.choixDepartement}</span>
            <select
              name="provisoireDepartement"
              value={choix.departement}
              onChange={(e) => maj({ departement: e.target.value })}
              className="border-border bg-paper min-h-[48px] rounded-xl border px-3 text-[17px]"
            >
              <option value="">Choisissez un département</option>
              {departements.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} · {d.nom}
                </option>
              ))}
            </select>
          </label>
          <label className="flex cursor-pointer items-center gap-3 text-[16px]">
            <input
              type="checkbox"
              name="provisoireVille"
              value="1"
              checked={choix.ville}
              onChange={(e) => maj({ ville: e.target.checked })}
              className="accent-terracotta h-6 w-6 shrink-0"
            />
            <span>{ACCORD_PROVISOIRE.choixVille}</span>
          </label>
          {choix.ville ? (
            <label className="grid gap-1 text-[16px]">
              <span className="sr-only">Commune</span>
              <input
                type="text"
                name="provisoireCommune"
                autoComplete="off"
                maxLength={120}
                value={choix.commune}
                onChange={(e) => maj({ commune: e.target.value })}
                className="border-border bg-paper min-h-[48px] rounded-xl border px-3 text-[17px]"
              />
            </label>
          ) : null}
          <p className="text-fg-soft text-[15px]">{ACCORD_PROVISOIRE.aideVille}</p>
        </fieldset>
      ) : null}
    </section>
  );
}
