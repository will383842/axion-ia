// Briques des formulaires natifs de la carte « appel réel » : vrais fieldset / legend / label. Serveur.
import { useId, type ReactNode } from "react";

import { TEXTES_APPEL } from "./textes-appel";

const C = TEXTES_APPEL.formulaires.commun;
export const FOCUS_CHAMP =
  "focus-visible:outline-mocha focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";
const CHAMP = `border-border min-h-[48px] w-full rounded-xl border bg-white px-3 text-[18px] ${FOCUS_CHAMP}`;

const MESSAGE = "text-terracotta-deep text-[18px] font-bold";

/**
 * Une question et, dessous, son message d'erreur en français (caché tant que la personne n'a pas essayé d'envoyer ; l'îlot de
 * la feuille l'affiche et le relie par `aria-describedby`). Sans JavaScript, la bulle du navigateur reste le filet.
 */
export function Groupe({
  legende,
  children,
  message = C.choisir,
}: {
  legende: string;
  children: ReactNode;
  message?: string;
}) {
  const id = `err-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <fieldset data-champ={id} className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
      <legend className="text-fg mb-1 w-full p-0 text-[18px] font-extrabold">{legende}</legend>
      {children}
      <p id={id} hidden role="alert" className={MESSAGE}>
        {message}
      </p>
    </fieldset>
  );
}

/** Case à cocher obligatoire avec son message d'erreur (même mécanique que `Groupe`). */
export function CaseObligatoire({
  nom,
  valeur,
  libelle,
  message = C.cocher,
}: {
  nom: string;
  valeur: string;
  libelle: string;
  message?: string;
}) {
  const id = `err-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <div data-champ={id} className="grid gap-1">
      <Choix type="checkbox" nom={nom} valeur={valeur} libelle={libelle} requis />
      <p id={id} hidden role="alert" className={MESSAGE}>
        {message}
      </p>
    </div>
  );
}

export function Choix({
  type,
  nom,
  valeur,
  libelle,
  requis = false,
  coche = false,
}: {
  type: "radio" | "checkbox";
  nom: string;
  valeur: string;
  libelle: string;
  requis?: boolean;
  coche?: boolean;
}) {
  return (
    <label className="flex min-h-[48px] cursor-pointer items-center gap-3 text-[18px]">
      <input
        type={type}
        name={nom}
        value={valeur}
        required={requis}
        defaultChecked={coche}
        className={`accent-terracotta h-6 w-6 shrink-0 ${FOCUS_CHAMP}`}
      />
      {libelle}
    </label>
  );
}

/** « Comment ? » : un seul choix, obligatoire. */
export function Comment({
  legende,
  moyens,
}: {
  legende: string;
  moyens: ReadonlyArray<readonly [string, string]>;
}) {
  return (
    <Groupe legende={legende}>
      {moyens.map(([valeur, libelle]) => (
        <Choix key={valeur} type="radio" nom="comment" valeur={valeur} libelle={libelle} requis />
      ))}
    </Groupe>
  );
}

/** « Quand ? » : à l'instant (coché) ou à un autre moment, avec date et heure. */
export function Quand() {
  return (
    <Groupe legende={C.quand}>
      <div className="group grid gap-1">
        <Choix type="radio" nom="quand" valeur="maintenant" libelle={C.instant} coche />
        <Choix type="radio" nom="quand" valeur="autre" libelle={C.autreMoment} />
        <label className="text-fg-soft hidden min-h-[48px] gap-1 text-[18px] not-supports-[selector(:has(a))]:grid group-has-[input[value=autre]:checked]:grid">
          {C.dateHeure}
          <input type="datetime-local" name="quandAt" className={CHAMP} />
        </label>
      </div>
    </Groupe>
  );
}

/** Champs communs à tous les envois : la demande et la clé qui évite un double envoi. */
export function Cachés({
  demandeId,
  cleEnvoi,
  prolongationsVues,
  dossier,
}: {
  demandeId: string;
  cleEnvoi: string;
  prolongationsVues?: number;
  /** Le dossier et son lien : l'action les relit pour retrouver la personne (jamais l'identité du formulaire). */
  dossier?: { id: string; jeton: string } | undefined;
}) {
  return (
    <>
      {dossier ? (
        <>
          <input type="hidden" name="id" value={dossier.id} />
          <input type="hidden" name="jeton" value={dossier.jeton} />
        </>
      ) : null}
      <input type="hidden" name="demandeId" value={demandeId} />
      <input type="hidden" name="cleEnvoi" value={cleEnvoi} />
      {prolongationsVues !== undefined ? (
        <input type="hidden" name="prolongationsVues" value={prolongationsVues} />
      ) : null}
    </>
  );
}

export { CHAMP };
