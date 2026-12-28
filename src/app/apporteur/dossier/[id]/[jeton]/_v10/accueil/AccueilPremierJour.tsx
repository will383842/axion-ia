// L'Accueil V10 au PREMIER JOUR (écran E-02, aucune entreprise déclarée) : trois raccourcis, une activité
// vide avec une illustration en pointillé, et l'équivalent restylé de « Votre premier jour » (mêmes liens
// que l'ancien accueil). JAMAIS d'anneau, de « n sur N » ni de décompte. Serveur, zéro JavaScript client.
//
// Emplacement prévu pour la carte « Bien démarrer » (lot DS-16) : la propriété `carteBienDemarrer` n'est
// renseignée que par ce lot, quand `APPORTEUR_ESPACE_DEMARRAGE_ENABLED` est vrai. Absente = rien.
// Vue administrateur : mêmes textes, aucun lien d'action (texte inerte).
import type { ReactNode } from "react";

import { LienInerte } from "../../_vues/LienInerte";
import { ACCUEIL } from "../../_vues/textes-accueil";
import { lienDocument, lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { BoutonPrincipal } from "../blocs/BoutonPrincipal";
import { Carte } from "../blocs/Carte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

const LIEN_SECONDAIRE =
  "bg-paper border-border focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 rounded-full border px-5 text-[18px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";
const LIEN_LIGNE =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

/** Courbe en pointillé : illustration SVG serveur, décorative (aucune donnée, aucune bibliothèque). */
function CourbePointillee() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 96"
      width="320"
      height="96"
      className="text-terracotta h-24 w-full max-w-[320px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeDasharray="2 9"
    >
      <path d="M6 80 C 50 80, 70 48, 110 52 S 170 76, 210 44 S 280 16, 314 14" />
    </svg>
  );
}

export function AccueilPremierJour({
  contexte,
  fiche,
  carte,
  affiche,
  carteBienDemarrer = null,
  premiersPas = null,
  sansActiviteVide = false,
}: {
  contexte: ContexteEspace;
  /** La fiche Journée IA est proposée (interrupteur des fiches allumé). */
  fiche: boolean;
  /** La carte de visite est proposée (interrupteur de la carte allumé). */
  carte: boolean;
  /** L'affiche Journée IA est allumée : sinon son PDF répond « introuvable ». */
  affiche: boolean;
  carteBienDemarrer?: ReactNode;
  /** La carte « Premiers pas » de la personne (lot 5-E7) ; absente tant qu'elle n'a pas commencé. */
  premiersPas?: ReactNode;
  /** Un versement est déjà montré : on ne dit pas que l'activité « apparaîtra ». */
  sansActiviteVide?: boolean;
}) {
  const hrefFiche = lienDocument(contexte, "/supports/fiche/journee-ia/pdf");
  const hrefCarte = lienDocument(contexte, "/supports/carte/pdf?format=complet&dl=1");
  const hrefDeclarer = lienDocument(contexte, "/entreprises#declarer");
  const hrefGuide = lienDocument(contexte, "/guide");
  const raccourcisSecondaires: {
    cle: string;
    libelle: string;
    icone: NomIcone;
    href: string | null;
  }[] = [];
  if (fiche && affiche)
    raccourcisSecondaires.push({
      cle: "fiche",
      libelle: T.imprimerFicheJourneeIa,
      icone: "imprimer",
      href: hrefFiche,
    });
  if (carte)
    raccourcisSecondaires.push({
      cle: "carte",
      libelle: T.telechargerCarte,
      icone: "telecharger",
      href: hrefCarte,
    });

  return (
    <div data-premier-jour-v10="">
      {carteBienDemarrer}
      {premiersPas}

      <section className="mt-4">
        <EnTeteSection titre={T.raccourcisPremierJourTitre} />
        <ul className="mt-3 flex flex-wrap gap-3">
          {raccourcisSecondaires.map((r) => (
            <li key={r.cle}>
              {r.href ? (
                <a href={r.href} className={LIEN_SECONDAIRE}>
                  <Icone nom={r.icone} taille={22} />
                  {r.libelle}
                </a>
              ) : (
                <p className="inline-flex min-h-[48px] items-center text-[18px] font-semibold">
                  <LienInerte texte={r.libelle} />
                </p>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-3">
          {hrefDeclarer ? (
            <BoutonPrincipal href={hrefDeclarer} className="w-full md:w-auto">
              <Icone nom="declarer" taille={22} />
              {T.declarerPremiere}
            </BoutonPrincipal>
          ) : (
            <p className="text-[18px] font-bold">
              <LienInerte texte={T.declarerPremiere} />
            </p>
          )}
        </div>
      </section>

      {sansActiviteVide ? null : (
        <section className="mt-8" data-activite-vide="">
          <EnTeteSection titre={T.activiteVideTitre} />
          <Carte className="mt-3 flex flex-col items-start gap-4">
            <CourbePointillee />
            <p className="text-fg text-[18px] leading-relaxed">{T.activiteVidePhrase}</p>
          </Carte>
        </section>
      )}

      <section className="mt-8" data-premier-jour-liens="">
        <EnTeteSection titre={ACCUEIL.jourTitre} />
        <Carte className="mt-3">
          <ol className="grid gap-1">
            <li>
              {hrefGuide ? (
                <a href={hrefGuide} target="_blank" rel="noopener" className={LIEN_LIGNE}>
                  {ACCUEIL.jour1}
                </a>
              ) : (
                <p className="py-2 text-[18px]">
                  <LienInerte texte={ACCUEIL.jour1} />
                </p>
              )}
            </li>
            {fiche ? (
              <li>
                <a href={lienOnglet(contexte, "/supports#fiches")} className={LIEN_LIGNE}>
                  {ACCUEIL.jour2}
                </a>
              </li>
            ) : null}
            <li>
              {hrefDeclarer ? (
                <a href={hrefDeclarer} className={LIEN_LIGNE}>
                  {ACCUEIL.jour3}
                </a>
              ) : (
                <p className="py-2 text-[18px]">
                  <LienInerte texte={ACCUEIL.jour3} />
                </p>
              )}
            </li>
          </ol>
        </Carte>
      </section>
    </div>
  );
}
