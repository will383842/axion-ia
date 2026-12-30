// Le challenge en bref sur l'Accueil : titre, nombre, montant, lien vers le règlement. Les conditions restent
// sur la page du challenge ; le règlement fait foi. Serveur. Chaque valeur vient de la règle publiée.
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { lignesDesNiveaux, MENTION_SUSPENDU } from "@/features/apporteurs-reseau/challenge-encart";
import {
  jourEnLettres,
  LIBELLE_PRODUIT,
  LIBELLE_PRODUIT_PLURIEL,
  montantEnLettres,
} from "@/features/apporteurs-reseau/challenge-regles";

import { LienInerte } from "../../_vues/LienInerte";
import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { Trophee } from "../blocs/dessins";
import { primeTient } from "../challenge/avancement";
import type { ChallengeVu } from "../challenge/lecture";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";
import { TEXTES_CHALLENGE_V10 as C } from "../textes-v10/challenge";

export function ChallengeCourt({
  vue,
  contexte,
  c = null,
}: {
  vue: VueEncartChallenge;
  contexte: ContexteEspace;
  /** Ce qui est arrivé à cette personne ; nul : suivi éteint, la règle publiée seule. */
  c?: ChallengeVu | null;
}) {
  const href = lienDocument(contexte, `/challenge/reglement/${vue.id}`);
  const niveaux = vue.niveaux && vue.niveaux.length > 1 ? vue.niveaux : null;
  // Mêmes conditions que la page du challenge (`VueChallengeV10`) : le montant publié n'est montré que tant
  // que rien n'est arrivé et que la prime reste à portée ; ensuite, le total enregistré, lu tel quel.
  const ligne = c && c.avancement !== "indisponible" ? c.avancement : null;
  const fini = !!c && (c.moment === "fini" || c.arreteLe !== null);
  const publiee =
    !vue.suspendu &&
    c?.genre === undefined &&
    ligne?.typeLigne !== "etapes_passees" &&
    !fini &&
    !ligne?.prime;
  const total =
    ligne && ["enregistree", "validee", "versee"].includes(ligne.prime?.etat ?? "")
      ? ligne.totalEnregistreHtCents
      : null;
  const finPrevue = (c?.genre === "premiers_pas" ? ligne?.periode.finLe : undefined) ?? vue.finLe;
  const etat = !c
    ? null
    : c.arreteLe
      ? C.arrete(jourEnLettres(c.arreteLe, true))
      : vue.suspendu
        ? null
        : c.moment === "fini"
          ? C.fini(jourEnLettres(finPrevue, true))
          : c.moment === "a_venir"
            ? C.aVenir
            : C.enCours;
  const alertes = [
    ligne?.prime?.etat === "non_retenue" ? C.refusee : null,
    ligne?.prime?.etat === "en_verification" && !ligne.avenantRequis ? C.enVerification : null,
    primeTient(ligne) && c?.recompenses?.length ? C.recompenseRegle : null,
    ligne?.suspendue ? C.suspendue : null,
    ligne?.corrigee ? C.corrigee : null,
    c?.avancement === "indisponible" ? C.indisponible : null,
  ].filter((x) => x !== null);
  return (
    <div className="sb-bloc h-full" data-fond="safran" data-challenge-court={vue.id}>
      <h2 className="font-extrabold">{vue.titre}</h2>
      {etat ? <p>{etat}</p> : null}
      {vue.suspendu ? (
        <p className="leading-relaxed">{MENTION_SUSPENDU}</p>
      ) : !publiee ? null : niveaux ? (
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
      {total === null ? null : <p className="font-extrabold">{C.total(montantEnLettres(total))}</p>}
      {alertes.map((a) => (
        <p key={a}>{a}</p>
      ))}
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
