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
import { Bloc } from "../blocs/Bloc";
import { Vitrine } from "../blocs/dessins";
import { Case, Mosaique } from "../blocs/Mosaique";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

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

/** La tête du premier jour : la vitrine, puis « Déclarer ma première entreprise ». Tout en haut de l'écran. */
export function TetePremierJour({ contexte, titre }: { contexte: ContexteEspace; titre: string }) {
  const hrefDeclarer = lienDocument(contexte, "/entreprises#declarer");
  return (
    <div className="mt-4">
      <Mosaique>
        <Case largeur={8}>
          <Bloc fond="encre" decor={<Vitrine />} className="sb-tete min-h-[132px]">
            <h1 className="sb-titre-page font-extrabold">
              {titre.slice(0, titre.indexOf(" ") + 1)}
              <em data-accent="">{titre.slice(titre.indexOf(" ") + 1)}</em>
            </h1>
            <p className="max-w-[55%] leading-relaxed">{T.aVotreRythme}</p>
          </Bloc>
        </Case>
        <Case largeur={4}>
          {hrefDeclarer ? (
            <Bloc fond="safran" href={hrefDeclarer} className="min-h-[132px]">
              <span className="text-[length:var(--sb-carte)] leading-tight font-extrabold">
                {T.declarerPremiere}
              </span>
              <span className="bg-mocha grid size-12 place-items-center rounded-full text-[var(--color-pep-safran)]">
                <Icone nom="declarer" taille={24} />
              </span>
            </Bloc>
          ) : (
            <Bloc fond="sable">
              <p className="font-bold">
                <LienInerte texte={T.declarerPremiere} />
              </p>
            </Bloc>
          )}
        </Case>
      </Mosaique>
    </div>
  );
}

export function AccueilPremierJour({
  contexte,
  fiche,
  carte,
  affiche,
  flyer = false,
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
  /** Le flyer 2027 remplace l'affiche pour cette personne. */
  flyer?: boolean;
  carteBienDemarrer?: ReactNode;
  /** La carte « Premiers pas » de la personne (lot 5-E7) ; absente tant qu'elle n'a pas commencé. */
  premiersPas?: ReactNode;
  /** Un versement est déjà montré : on ne dit pas que l'activité « apparaîtra ». */
  sansActiviteVide?: boolean;
}) {
  const hrefFiche = lienDocument(
    contexte,
    flyer ? "/supports/flyer/journee-ia/pdf" : "/supports/fiche/journee-ia/pdf",
  );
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
      libelle: flyer ? T.imprimerFlyerJourneeIa : T.imprimerFicheJourneeIa,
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

      {raccourcisSecondaires.length === 0 ? null : (
        <section className="mt-3.5">
          <h2 className="text-[length:var(--sb-carte)] font-extrabold">
            {T.raccourcisPremierJourTitre}
          </h2>
          <ul className="mt-3 grid gap-3.5 sm:grid-cols-2">
            {raccourcisSecondaires.map((r, i) => (
              <li key={r.cle} className="flex">
                <Bloc
                  fond={i === 0 ? "pechevif" : "sable"}
                  href={r.href ?? undefined}
                  className="min-h-[112px] w-full"
                >
                  <Icone nom={r.icone} taille={28} />
                  <span className="mt-auto font-extrabold">
                    {r.href ? r.libelle : <LienInerte texte={r.libelle} />}
                  </span>
                </Bloc>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sansActiviteVide ? null : (
        <section className="mt-3.5" data-activite-vide="">
          <div className="sb-bloc" data-fond="blanc">
            <h2 className="font-extrabold">{T.activiteVideTitre}</h2>
            <CourbePointillee />
            <p className="leading-relaxed">{T.activiteVidePhrase}</p>
          </div>
        </section>
      )}

      <section className="mt-3.5" data-premier-jour-liens="">
        <div className="sb-bloc" data-fond="peche">
          <h2 className="font-extrabold">{ACCUEIL.jourTitre}</h2>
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
        </div>
      </section>
    </div>
  );
}
