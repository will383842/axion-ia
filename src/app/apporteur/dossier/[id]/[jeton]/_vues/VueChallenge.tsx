// VUE « CHALLENGE » (plan ACCES-ESPACE-APPORTEUR, lot 5) : la règle d'un challenge publié, et RIEN
// D'AUTRE, partagée entre l'espace de l'apporteur et la vue administrateur (lecture seule).
//
// Mode `apporteur` : rendu identique à l'ancienne page. Mode `console` : la règle affichée est la
// même, mais les liens de règlement (qui portent le jeton) deviennent des `LienInerte`.
// Composant SERVEUR, aucune lecture de donnée d'apporteur.

import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-regles";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";

import { EncartChallenge, LienReglementsPasses } from "../challenge/EncartChallenge";

import { estConsole, type ContexteEspace } from "./contexte";
import { LienInerte } from "./LienInerte";

export function VueChallenge({
  ctx,
  vue,
}: {
  ctx: ContexteEspace;
  vue: VueEncartChallenge | null;
}): React.JSX.Element {
  if (!estConsole(ctx)) {
    return (
      <>
        {vue ? (
          <EncartChallenge vue={vue} id={ctx.id} jeton={ctx.jeton} />
        ) : (
          <p className="text-fg-soft mt-4 text-[16px]">Aucun challenge en cours.</p>
        )}
        <LienReglementsPasses id={ctx.id} jeton={ctx.jeton} />
      </>
    );
  }
  const p = vue ? phrasesDeLEncart(vue) : null;
  return (
    <>
      {vue && p ? (
        <section
          aria-labelledby="titre-challenge"
          className="border-border bg-paper mt-5 rounded-2xl border p-5 text-[17px] leading-relaxed"
        >
          <h2 id="titre-challenge" className="font-serif text-[22px] font-medium">
            {vue.titre}
          </h2>
          <p className="text-fg-soft mt-2">{p.principale}</p>
          <p className="text-fg-soft mt-2">{p.rassurance}</p>
          <p className="mt-3 min-h-[48px] text-[17px] font-bold">
            <LienInerte texte="Lire le règlement →" />
          </p>
        </section>
      ) : (
        <p className="text-fg-soft mt-4 text-[16px]">Aucun challenge en cours.</p>
      )}
      {challengesEspaceActifs() ? (
        <p className="mt-3 min-h-[48px] text-[17px] font-bold">
          <LienInerte texte="Règlements des challenges passés →" />
        </p>
      ) : null}
    </>
  );
}
