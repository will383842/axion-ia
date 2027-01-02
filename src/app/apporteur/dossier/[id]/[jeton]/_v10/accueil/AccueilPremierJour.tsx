// L'Accueil V10 au PREMIER JOUR (écran E-02) : aucune entreprise déclarée et 30 jours au plus depuis la
// contresignature. La tête, « Comment commencer » en trois étapes et le message à envoyer ; « Votre première
// prime » suit (`challenge/PremiersPas`). Ensuite, sans entreprise, l'accueil normal montre
// `EntreprisesAVenir` à la place d'un bloc vide. JAMAIS d'anneau, de « n sur N » ni de décompte. Serveur ;
// seul le bouton « Copier le message » vit chez le client. Vue administrateur : mêmes textes, aucun geste.
import type { ReactNode } from "react";

import { jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";

import { BoutonCopier } from "../../ma-page/BoutonCopier";
import { LienInerte } from "../../_vues/LienInerte";
import { estConsole, lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { Bloc } from "../blocs/Bloc";
import { Vitrine } from "../blocs/dessins";
import { Case, Mosaique } from "../blocs/Mosaique";
import { Icone } from "../icones";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

/** Jours civils (Paris) après la contresignature pendant lesquels, sans entreprise, c'est le premier jour. */
export const JOURS_PREMIER_JOUR = 30;

/** Sans contresignature connue : premier jour. Le 30e jour est compris. */
export function estPremierJour(
  declarations: number,
  signeLe: Date | null | undefined,
  maintenant: Date,
): boolean {
  if (declarations > 0) return false;
  if (!signeLe) return true;
  const minuit = (d: Date) => Date.parse(`${jourParisDe(d)}T00:00:00Z`);
  return (minuit(maintenant) - minuit(signeLe)) / 86_400_000 <= JOURS_PREMIER_JOUR;
}

/** La tête du premier jour : « Bienvenue » et, à côté, la tuile « Déclarer une entreprise ». Tout en haut. */
export function TetePremierJour({ contexte, titre }: { contexte: ContexteEspace; titre: string }) {
  const hrefDeclarer = lienDocument(contexte, "/entreprises#declarer");
  return (
    <div className="mt-4">
      <Mosaique>
        <Case largeur={8}>
          <Bloc fond="encre" className="sb-tete min-h-[132px]">
            <h1 className="sb-titre-page font-extrabold">
              {titre.slice(0, titre.indexOf(" ") + 1)}
              <em data-accent="">{titre.slice(titre.indexOf(" ") + 1)}</em>
            </h1>
            <p className="leading-relaxed">{T.uneSeulePersonne}</p>
          </Bloc>
        </Case>
        <Case largeur={4}>
          {hrefDeclarer ? (
            <Bloc fond="safran" href={hrefDeclarer} decor={<Vitrine />} className="min-h-[132px]">
              <span className="max-w-[70%] text-[length:var(--sb-carte)] leading-tight font-extrabold">
                {T.declarer}
              </span>
              <span className="bg-mocha grid size-12 place-items-center rounded-full text-[var(--color-pep-safran)]">
                <Icone nom="declarer" taille={24} />
              </span>
            </Bloc>
          ) : (
            <Bloc fond="sable">
              <p className="font-bold">
                <LienInerte texte={T.declarer} />
              </p>
            </Bloc>
          )}
        </Case>
      </Mosaique>
    </div>
  );
}

/** Le rond du numéro : décoratif, la liste ordonnée porte déjà le rang. */
function Numero({ n }: { n: number }) {
  return (
    <span
      aria-hidden="true"
      className="bg-sand text-mocha grid size-12 shrink-0 place-items-center rounded-full text-[24px] font-extrabold"
    >
      {n}
    </span>
  );
}

export function AccueilPremierJour({
  contexte,
  prime = null,
}: {
  contexte: ContexteEspace;
  /** « Votre première prime » (ou la carte « Premiers pas » entière) ; absente : rien. */
  prime?: ReactNode;
}) {
  return (
    <div data-premier-jour-v10="">
      <div className="mt-3.5" data-comment-commencer="">
        <Bloc fond="blanc">
          <h2 className="font-extrabold">{T.commentCommencer}</h2>
          <ol className="grid gap-5">
            <li className="flex gap-3">
              <Numero n={1} />
              <p className="min-w-0 self-center leading-relaxed">
                <b>{T.etapeDirigeant}</b> {T.etapeDirigeantSuite}
              </p>
            </li>
            <li className="flex gap-3">
              <Numero n={2} />
              <div className="min-w-0 flex-1">
                <p className="flex min-h-12 items-center font-bold">{T.etapeEcrire}</p>
                <p data-message="" className="bg-sand rounded-2xl p-4 leading-relaxed select-all">
                  {T.messageAuDirigeant}
                </p>
                {estConsole(contexte) ? null : (
                  <BoutonCopier
                    texte={T.messageAuDirigeant}
                    libelle={T.copierMessage}
                    copie={T.messageCopie}
                  />
                )}
              </div>
            </li>
            <li className="flex gap-3">
              <Numero n={3} />
              <p className="min-w-0 self-center leading-relaxed">{T.etapeDeclarer}</p>
            </li>
          </ol>
        </Bloc>
      </div>
      {prime}
    </div>
  );
}

/** Accueil normal, aucune entreprise : ni liste vide ni zéro, une phrase et le geste. */
export function EntreprisesAVenir({ contexte }: { contexte: ContexteEspace }) {
  const href = lienDocument(contexte, "/entreprises#declarer");
  return (
    <div className="mt-3.5" data-entreprises-a-venir="">
      <Bloc fond="blanc">
        <h2 className="font-extrabold">{T.entreprisesTitre}</h2>
        <p className="leading-relaxed">{T.entreprisesVide}</p>
        {href ? (
          <a
            href={href}
            className="border-terracotta text-terracotta-deep hover:bg-terracotta-soft focus-visible:outline-terracotta inline-flex min-h-[48px] items-center self-start rounded-2xl border-2 px-5 font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid"
          >
            {T.declarer}
          </a>
        ) : (
          <p className="font-bold">
            <LienInerte texte={T.declarer} />
          </p>
        )}
      </Bloc>
    </div>
  );
}

/** Aucune entreprise mais de l'argent versé (parrainage) : le montant seul, sans compteur à zéro. */
export function VerseSansEntreprise({
  montant,
  detail,
}: {
  montant: string;
  detail: string | null;
}) {
  return (
    <Bloc fond="vert" className="h-full">
      <h2 className="font-extrabold">{T.verseDouzeMois}</h2>
      <p className="text-[length:var(--sb-chiffre)] leading-tight font-extrabold">{montant}</p>
      {detail ? <p>{detail}</p> : null}
    </Bloc>
  );
}
