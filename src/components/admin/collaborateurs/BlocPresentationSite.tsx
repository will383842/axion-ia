"use client";
// use-client: choix à état local, appel à l'action serveur, message conservé au rechargement de la fiche.

import { useEffect, useId, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";

import { AdminButton } from "@/components/admin/ui/AdminButton";
import { appelSurErreur } from "@/features/apporteurs-reseau/appel-sur";
import { paletteDe, type PaletteFiche } from "@/lib/equipe/palette";
import { choisirAccordCollaborateur } from "@/server/actions/equipe/collaborateurs";

import type { FicheInitiale } from "./CollaborateurForm";

/*
 * L'enregistrement change la version de la fiche : la page recharge et REMONTE le formulaire (clé =
 * version). Sans précaution, la saisie pas encore enregistrée et le message disparaîtraient. Les deux
 * sont gardés ici, hors du composant, le temps du remontage.
 */
const DUREE_MS = 60_000;

let saisieGardee: {
  saisie: FicheInitiale;
  versionEcrite?: string | undefined;
  expire: number;
} | null = null;

/** La saisie à reprendre par le formulaire remonté avec la nouvelle version, sinon `null`. */
export function reprendreSaisie(initial: FicheInitiale): FicheInitiale | null {
  const g = saisieGardee;
  if (!g || g.saisie.id !== initial.id || Date.now() > g.expire) return null;
  if (initial.version === g.saisie.version) return null;
  if (g.versionEcrite !== undefined && initial.version !== g.versionEcrite) return null;
  const { version, categoryAnswers, status } = initial;
  return { ...g.saisie, categoryAnswers, status, ...(version ? { version } : {}) };
}

export function consommerSaisie(initial: FicheInitiale): void {
  if (reprendreSaisie(initial)) saisieGardee = null;
}

type Message = { id: string; texte: string; erreur: boolean; poseA: number };
let message: Message | null = null;
let abonnes: ReadonlyArray<() => void> = [];
function poserMessage(m: Message | null): void {
  message = m;
  for (const a of abonnes) a();
}
function abonner(a: () => void): () => void {
  abonnes = [...abonnes, a];
  return () => {
    abonnes = abonnes.filter((x) => x !== a);
  };
}

const CHOIX: ReadonlyArray<readonly [PaletteFiche, string]> = [
  ["collaboratrice", "Une femme (collaboratrice)"],
  ["collaborateur", "Un homme (collaborateur)"],
];
const ETAT: Record<PaletteFiche, string> = {
  collaboratrice: "Actuellement : une femme (collaboratrice).",
  collaborateur: "Actuellement : un homme (collaborateur).",
};

function avecAccord(categoryAnswers: unknown, choix: PaletteFiche): unknown {
  const objet = (v: unknown) =>
    typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const r = objet(categoryAnswers);
  return { ...r, commun: { ...objet(r["commun"]), presenteeComme: choix } };
}

export function BlocPresentationSite({
  saisie,
  disabled,
  onEnregistre,
}: {
  saisie: FicheInitiale;
  disabled: boolean;
  onEnregistre: (version: string | undefined, categoryAnswers: unknown) => void;
}) {
  const router = useRouter();
  const nom = useId();
  const aide = useId();
  const actuel = paletteDe(saisie.categoryAnswers);
  const [choix, setChoix] = useState<PaletteFiche | null>(actuel);
  const [enCours, demarrer] = useTransition();
  const lu = useSyncExternalStore(
    abonner,
    () => message,
    () => null,
  );
  const visible = lu && lu.id === saisie.id ? lu : null;
  // Un message ancien ne ressort pas quand on revient sur la fiche.
  useEffect(() => {
    if (message && Date.now() - message.poseA > 10_000) poserMessage(null);
  }, []);

  const enregistrer = () => {
    const id = saisie.id;
    if (!id || !choix) return;
    demarrer(async () => {
      poserMessage(null);
      saisieGardee = { saisie, expire: Date.now() + DUREE_MS };
      const r = await appelSurErreur(() => choisirAccordCollaborateur(id, choix, saisie.version));
      if (!r.ok) {
        saisieGardee = null;
        poserMessage({ id, texte: r.erreur, erreur: true, poseA: Date.now() });
        return;
      }
      if (saisieGardee) saisieGardee.versionEcrite = r.version;
      onEnregistre(r.version, avecAccord(saisie.categoryAnswers, choix));
      poserMessage({
        id,
        texte: "Présentation enregistrée.",
        erreur: false,
        poseA: Date.now(),
      });
      router.refresh();
    });
  };

  return (
    <fieldset className="space-y-2 rounded border p-4">
      <legend>Présentation sur le site</legend>
      <p id={aide}>
        {actuel ? ETAT[actuel] : "Pas encore précisé."} Ce choix de présentation accorde les textes
        de la page (collaboratrice ou collaborateur).
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
        {CHOIX.map(([valeur, libelle]) => (
          <label key={valeur} className="flex items-center gap-2 py-1">
            <input
              type="radio"
              name={nom}
              value={valeur}
              checked={choix === valeur}
              disabled={disabled || enCours}
              onChange={() => setChoix(valeur)}
            />
            {libelle}
          </label>
        ))}
      </div>
      <AdminButton
        type="button"
        variant="secondary"
        loading={enCours}
        disabled={disabled || choix === null}
        aria-describedby={aide}
        onClick={enregistrer}
      >
        Enregistrer
      </AdminButton>
      {visible ? (
        <p
          role={visible.erreur ? "alert" : "status"}
          {...(visible.erreur ? { className: "text-[color:var(--color-admin-destructive)]" } : {})}
        >
          {visible.texte}
        </p>
      ) : null}
    </fieldset>
  );
}
