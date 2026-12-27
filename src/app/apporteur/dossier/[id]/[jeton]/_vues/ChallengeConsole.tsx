// Encart, annonce et lien des règlements du challenge, rendus SANS jeton (plan ACCES-ESPACE,
// lot 3). Même contenu que `EncartChallenge` (la règle publiée, rien d'autre), mais le lien
// vers le règlement est un texte inerte : un lien de l'espace porte le jeton de l'apporteur.
// Aucune donnée d'apporteur n'est lue ici.

import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-encart";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";

import { LienInerte } from "./LienInerte";

const CARTE = "border-border bg-paper mt-5 rounded-2xl border p-5 text-[17px] leading-relaxed";

function Carte({
  vue,
  idTitre,
  titre,
}: {
  vue: VueEncartChallenge;
  idTitre: string;
  titre: string;
}): React.JSX.Element {
  const p = phrasesDeLEncart(vue);
  return (
    <section aria-labelledby={idTitre} className={CARTE}>
      <h2 id={idTitre} className="font-serif text-[22px] font-medium">
        {titre}
      </h2>
      <p className="text-fg-soft mt-2">{p.principale}</p>
      <p className="text-fg-soft mt-2">{p.rassurance}</p>
      <p className="mt-3 font-bold">
        <LienInerte texte="Lire le règlement" />
      </p>
    </section>
  );
}

export function EncartChallengeConsole({
  vue,
}: {
  vue: VueEncartChallenge | null;
}): React.JSX.Element | null {
  if (!vue) return null;
  return (
    <>
      {[vue, ...(vue.autres ?? [])].map((v, i) => (
        <Carte
          key={v.id}
          vue={v}
          idTitre={i === 0 ? "titre-challenge" : `titre-challenge-${i + 1}`}
          titre={v.titre}
        />
      ))}
    </>
  );
}

export function AnnonceChallengeConsole({
  vue,
}: {
  vue: VueEncartChallenge | null;
}): React.JSX.Element | null {
  if (!vue) return null;
  return (
    <>
      {[vue, ...(vue.suivants ?? [])].map((v, i) => (
        <Carte
          key={v.id}
          vue={v}
          idTitre={i === 0 ? "titre-annonce-challenge" : `titre-annonce-challenge-${i}`}
          titre={`À venir : ${v.titre}`}
        />
      ))}
    </>
  );
}

export function LienReglementsPassesConsole(): React.JSX.Element | null {
  if (!challengesEspaceActifs()) return null;
  return (
    <p className="mt-3 text-[17px] font-bold">
      <LienInerte texte="Règlements des challenges passés" />
    </p>
  );
}
