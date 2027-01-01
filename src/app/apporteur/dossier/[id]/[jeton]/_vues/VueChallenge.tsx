// VUE « CHALLENGE » (plan ACCES-ESPACE-APPORTEUR, lot 5 ; affiche : plan challenge-affiche, B3).
//
// L'AFFICHE du challenge en cours, puis, dès le 20, celle du challenge à venir sous l'intertitre
// « À venir ». Partagée entre l'espace de l'apporteur et la vue administrateur (lecture seule).
// Mode `apporteur` : liens vers le règlement et la page A4. Mode `console` : les liens (qui
// portent le jeton) deviennent des `LienInerte`. Composant SERVEUR, aucune donnée d'apporteur.

import { Fragment } from "react";

import { modeleAffiche } from "@/features/apporteurs-reseau/challenge-affiche";
import { LIBELLES_AFFICHE } from "@/features/apporteurs-reseau/challenge-affiche-libelles";
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-encart";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";

import { LienReglementsPasses, type AfficheEspace } from "../challenge/EncartChallenge";

import { AfficheChallenge, type LiensAffiche } from "./AfficheChallenge";
import { estConsole, type ContexteEspace } from "./contexte";
import { LienInerte } from "./LienInerte";

function afficher(ctx: ContexteEspace, v: VueEncartChallenge, idTitre: string): React.JSX.Element {
  // Suspendu : la mention, aucune affiche (elle promettrait un montant).
  if (v.suspendu) {
    const p = phrasesDeLEncart(v);
    return (
      <section
        aria-labelledby={idTitre}
        className="border-border bg-paper mt-5 rounded-2xl border p-5 text-[17px] leading-relaxed"
      >
        <h2 id={idTitre} className="font-serif text-[22px] font-medium">
          {v.titre}
        </h2>
        <p className="text-fg-soft mt-2">{p.principale}</p>
        {estConsole(ctx) ? null : (
          <a
            href={`${ctx.base}/challenge/reglement/${v.id}`}
            className="text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center gap-2 font-bold underline underline-offset-4"
          >
            Lire le règlement →
          </a>
        )}
      </section>
    );
  }
  const liens: LiensAffiche = estConsole(ctx)
    ? { reglement: null, a4: null }
    : {
        reglement: `${ctx.base}/challenge/reglement/${v.id}`,
        a4: `${ctx.base}/challenge/affiche/${v.id}`,
        pdf: `${ctx.base}/challenge/affiche/${v.id}/pdf`,
      };
  return <AfficheChallenge modele={modeleAffiche(v)} liens={liens} idTitre={idTitre} />;
}

export function VueChallenge({
  ctx,
  affiche,
  autreMontre = false,
}: {
  ctx: ContexteEspace;
  affiche: AfficheEspace | null;
  /** Un challenge est déjà montré au-dessus (« Premiers pas ») : ne pas écrire qu'il n'y en a aucun. */
  autreMontre?: boolean;
}): React.JSX.Element {
  const enCours = affiche?.enCours ?? null;
  const aVenir = affiche?.aVenir ?? null;
  return (
    <>
      {enCours
        ? [enCours, ...(enCours.autres ?? [])].map((v, i) => (
            <Fragment key={v.id}>
              {afficher(ctx, v, i === 0 ? "titre-challenge" : `titre-challenge-${i + 1}`)}
            </Fragment>
          ))
        : null}
      {aVenir ? (
        <div className="mt-8">
          <p className="font-serif text-[22px] font-medium">{LIBELLES_AFFICHE.avenir}</p>
          {[aVenir, ...(aVenir.suivants ?? [])].map((v, i) => (
            <Fragment key={v.id}>
              {afficher(ctx, v, i === 0 ? "titre-challenge-avenir" : `titre-challenge-avenir-${i}`)}
            </Fragment>
          ))}
        </div>
      ) : null}
      {affiche?.indisponible ? (
        <p className="text-fg-soft mt-4 text-[16px]">{LIBELLES_AFFICHE.indisponible}</p>
      ) : !enCours && !aVenir && !autreMontre ? (
        <p className="text-fg-soft mt-4 text-[16px]">{LIBELLES_AFFICHE.aucun}</p>
      ) : null}
      {estConsole(ctx) ? (
        challengesEspaceActifs() ? (
          <p className="mt-3 min-h-[48px] text-[17px] font-bold">
            <LienInerte texte="Règlements des challenges passés →" />
          </p>
        ) : null
      ) : (
        <LienReglementsPasses id={ctx.id} jeton={ctx.jeton} />
      )}
    </>
  );
}
