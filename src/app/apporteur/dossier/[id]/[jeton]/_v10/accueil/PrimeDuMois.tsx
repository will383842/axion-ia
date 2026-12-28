// « Prime du mois » sur l'Accueil V10 (aguerri) : LA RÈGLE du challenge publié, et rien d'autre. Serveur, zéro
// JavaScript client.
//
// Le montant n'est écrit nulle part ici : il vient de la règle publiée (`phrasesDeLEncart`, même phrase que
// l'ancien accueil). Deux garde-fous, pour qu'aucun montant ne s'affiche sans son interrupteur :
//   1. la lecture (`lireEncartPourEspace`) rend `null` sans rien lire quand `APPORTEUR_CHALLENGES_ESPACE_ENABLED`
//      n'est pas exactement « true » ;
//   2. ce composant re-vérifie l'interrupteur lui-même et ne rend rien s'il est éteint, même si on lui
//      passe une vue.
// Ni barre, ni « où vous en êtes », ni compte à rebours, ni classement : une invitation libre.
// Pas de carte « Présenter un contact » : aucune source ni aucun interrupteur de cooptation n'existe encore, donc
// aucun montant de cooptation n'est affiché.
// Vue administrateur : même texte, le lien vers le règlement est inerte.
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-encart";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";

import { LienInerte } from "../../_vues/LienInerte";
import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { Carte } from "../blocs/Carte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";
import { TEXTES_CHALLENGE_V10 as C } from "../textes-v10/challenge";

const LIEN_LIGNE =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

export function PrimeDuMois({
  vue,
  contexte,
}: {
  vue: VueEncartChallenge | null;
  contexte: ContexteEspace;
}) {
  if (!vue || !challengesEspaceActifs()) return null;
  return [vue, ...(vue.autres ?? [])].map((v) => <Prime key={v.id} vue={v} contexte={contexte} />);
}

function Prime({ vue, contexte }: { vue: VueEncartChallenge; contexte: ContexteEspace }) {
  const p = phrasesDeLEncart(vue);
  const href = lienDocument(contexte, `/challenge/reglement/${vue.id}`);
  return (
    <section className="mt-8" data-prime-du-mois="">
      <EnTeteSection titre={vue.titre} />
      <Carte className="mt-3">
        <p className="text-fg text-[18px] leading-relaxed">{p.principale}</p>
        <p className="text-fg-soft mt-2 text-[18px] leading-relaxed">
          {vue.acceptationRequise ? `${C.rassuranceAccord} ${C.accordDemande}` : p.rassurance}
        </p>
        {href ? (
          <a href={href} className={`${LIEN_LIGNE} mt-2`}>
            {T.lireReglement} →
          </a>
        ) : (
          <p className="mt-2 py-2 text-[18px] font-bold">
            <LienInerte texte={T.lireReglement} />
          </p>
        )}
      </Carte>
    </section>
  );
}
