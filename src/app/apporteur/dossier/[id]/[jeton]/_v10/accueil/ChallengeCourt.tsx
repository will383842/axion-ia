// Le challenge en bref sur l'Accueil : titre, nombre, montant, lien vers le règlement. Les conditions restent
// sur la page du challenge ; le règlement fait foi. Serveur. Chaque valeur vient de la règle publiée.
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { lignesDesNiveaux, MENTION_SUSPENDU } from "@/features/apporteurs-reseau/challenge-encart";
import {
  LIBELLE_PRODUIT,
  LIBELLE_PRODUIT_PLURIEL,
  montantEnLettres,
} from "@/features/apporteurs-reseau/challenge-regles";

import { LienInerte } from "../../_vues/LienInerte";
import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { Trophee } from "../blocs/dessins";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";
import { TEXTES_CHALLENGE_V10 as C } from "../textes-v10/challenge";

export function ChallengeCourt({
  vue,
  contexte,
  sansChiffres = false,
}: {
  vue: VueEncartChallenge;
  contexte: ContexteEspace;
  /** « Premiers pas », carte de l'année : leur règle ne tient pas en un nombre et un montant. */
  sansChiffres?: boolean;
}) {
  const href = lienDocument(contexte, `/challenge/reglement/${vue.id}`);
  const niveaux = vue.niveaux && vue.niveaux.length > 1 ? vue.niveaux : null;
  return (
    <div className="sb-bloc h-full" data-fond="safran" data-challenge-court={vue.id}>
      <h2 className="font-extrabold">{vue.titre}</h2>
      {vue.suspendu ? (
        <p className="leading-relaxed">{MENTION_SUSPENDU}</p>
      ) : sansChiffres ? null : niveaux ? (
        <ul className="grid gap-1 font-bold">
          {lignesDesNiveaux(vue.produit, niveaux).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      ) : (
        <>
          <p className="font-bold">
            {vue.seuil}{" "}
            {vue.seuil === 1 ? LIBELLE_PRODUIT[vue.produit] : LIBELLE_PRODUIT_PLURIEL[vue.produit]}
          </p>
          <p className="text-[length:var(--sb-chiffre)] leading-none font-extrabold">
            {montantEnLettres(vue.primeHtCents)} <small className="text-[18px]">HT</small>
          </p>
        </>
      )}
      <p>{T.reglementFaitFoi}</p>
      {vue.acceptationRequise ? <p>{C.accordDemande}</p> : null}
      {href ? (
        <a
          href={href}
          className="bg-mocha text-mocha-fg focus-visible:outline-mocha inline-flex min-h-[48px] items-center self-start rounded-full px-5 font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid"
        >
          {T.lireReglement} →
        </a>
      ) : (
        <p className="font-bold">
          <LienInerte texte={T.lireReglement} />
        </p>
      )}
      <span className="mt-auto self-end">
        <Trophee className="static! z-0! w-20" />
      </span>
    </div>
  );
}
