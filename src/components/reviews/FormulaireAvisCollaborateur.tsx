"use client";
// use-client: les champs reprennent la saisie rendue par l'action (`CadreFormulaireAvis`).
// Formulaire de la page `/avis/collaborateur/<id>/<jeton>` : le prénom vient de l'invitation quand il est connu.

import { AVIS_COLLABORATEUR_COMMENT_MIN } from "@/lib/schemas/avis-collaborateur-schema";
import { CadreFormulaireAvis, type EnvoiAvis } from "./CadreFormulaireAvis";
import { ChampPhoto } from "./ChampPhoto";
import { NoteEtoiles } from "./NoteEtoiles";

const CHAMP =
  "border-border-strong bg-paper focus:border-terracotta focus:ring-terracotta/25 w-full rounded-lg border px-3.5 py-2.5 text-[16px] sm:text-sm outline-none transition-colors focus:ring-4";
const LABEL = "text-fg mb-1.5 block text-sm font-medium";
const SECTION = "font-serif text-xl font-semibold border-l-4 border-terracotta pl-3 leading-tight";

export function FormulaireAvisCollaborateur({
  prenom,
  ...envoi
}: EnvoiAvis & { prenom: string | null }) {
  return (
    <CadreFormulaireAvis {...envoi}>
      {(saisie) => (
        <>
          <fieldset className="min-w-0 space-y-4">
            <legend className={SECTION}>Votre avis sur la collaboration</legend>
            <NoteEtoiles valeur={saisie?.["rating"]} />
            <div>
              <label htmlFor="comment" className={LABEL}>
                Votre avis *
              </label>
              <textarea
                id="comment"
                name="comment"
                required
                rows={6}
                defaultValue={saisie?.["comment"]}
                minLength={AVIS_COLLABORATEUR_COMMENT_MIN}
                maxLength={1500}
                className={CHAMP}
                aria-describedby="comment-aide"
                placeholder={
                  "Pourquoi nous avoir rejoints ?\nComment se passe la collaboration ?\nÀ qui la conseilleriez-vous ?"
                }
              />
              <p id="comment-aide" className="text-fg-muted mt-1 text-xs">
                {AVIS_COLLABORATEUR_COMMENT_MIN} caractères au minimum. Pour vous aider : pourquoi
                nous avoir rejoints ? Comment se passe la collaboration ? À qui la
                conseilleriez-vous ?
              </p>
            </div>
            <div>
              <label htmlFor="title" className={LABEL}>
                Titre (facultatif)
              </label>
              <input
                id="title"
                name="title"
                maxLength={160}
                defaultValue={saisie?.["title"]}
                className={CHAMP}
                placeholder="En quelques mots…"
              />
            </div>
          </fieldset>

          <fieldset className="min-w-0 space-y-4">
            <legend className={SECTION}>Vous</legend>
            <div className="grid gap-4 md:grid-cols-2">
              {prenom ? (
                <div>
                  <span className={LABEL}>Prénom</span>
                  <p className="text-fg py-2.5 text-sm font-medium">{prenom}</p>
                </div>
              ) : (
                <div>
                  <label htmlFor="firstName" className={LABEL}>
                    Prénom *
                  </label>
                  <input
                    id="firstName"
                    name="firstName"
                    defaultValue={saisie?.["firstName"]}
                    required
                    maxLength={80}
                    autoComplete="given-name"
                    className={CHAMP}
                  />
                </div>
              )}
              <div>
                <label htmlFor="lastName" className={LABEL}>
                  Nom *
                </label>
                <input
                  id="lastName"
                  name="lastName"
                  defaultValue={saisie?.["lastName"]}
                  required
                  maxLength={80}
                  autoComplete="family-name"
                  className={CHAMP}
                />
                <p className="text-fg-muted mt-1 text-xs">
                  Seule l&apos;initiale sera affichée (par exemple « Sami M. »).
                </p>
              </div>
              <div className="md:col-span-2">
                <label htmlFor="city" className={LABEL}>
                  Ville (facultatif)
                </label>
                <input
                  id="city"
                  name="city"
                  defaultValue={saisie?.["city"]}
                  maxLength={120}
                  autoComplete="address-level2"
                  className={CHAMP}
                />
              </div>
            </div>
          </fieldset>

          <ChampPhoto />

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="consent"
              required
              defaultChecked={Boolean(saisie?.["consent"])}
              className="mt-1 h-4 w-4"
            />
            <span>
              Je suis collaborateur d&apos;Axion-IA.com. Cet avis est libre, sans contrepartie, et
              n&apos;a aucun effet sur mon contrat ni mes commissions.
            </span>
          </label>
        </>
      )}
    </CadreFormulaireAvis>
  );
}
