/**
 * Fiche d'un accompagnement individuel, version v2027. Idée visuelle : LE FIL DES CINQ LIVRABLES. Sous le portrait
 * (initiales du bénéficiaire sur un disque), cinq disques numérotés disent où en est le suivi : cartographie,
 * optimisations, plan, comptes rendus, journal (frise D18 de la charte, permise dans un parcours).
 *
 * Présentation seulement : la séance est lue par `page.tsx` (garde de propriété inchangée) ; l'éditeur est le
 * composant existant, passé tel quel en enfant. SERVEUR, aucun JavaScript client ajouté.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { FORMATEUR_BASE_PATH } from "@/server/formateur/routes";

import { Vue } from "../../../_v2027/commun";
import { Picto } from "../../../_v2027/pictos";

function initiales(nom: string | null): string {
  if (!nom) return "";
  return nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m.charAt(0).toUpperCase())
    .join("");
}

export interface EtapesSuivi {
  cartographie: boolean;
  optimisations: number;
  plan: boolean;
  comptesRendus: number;
  journaux: number;
}

export function Suivi2027({
  titre,
  beneficiaireNom,
  beneficiaireEntreprise,
  dateLisible,
  etapes,
  children,
}: {
  titre: string;
  beneficiaireNom: string | null;
  beneficiaireEntreprise: string | null;
  dateLisible: string;
  etapes: EtapesSuivi;
  /** L'éditeur de la séance (`SeanceEditor`), inchangé. */
  children: ReactNode;
}) {
  const fil: Array<{ nom: string; fait: boolean; detail: string }> = [
    {
      nom: "Cartographie",
      fait: etapes.cartographie,
      detail: etapes.cartographie ? "remplie" : "à remplir",
    },
    {
      nom: "Optimisations",
      fait: etapes.optimisations > 0,
      detail: String(etapes.optimisations),
    },
    { nom: "Plan", fait: etapes.plan, detail: etapes.plan ? "rédigé" : "à rédiger" },
    {
      nom: "Comptes rendus",
      fait: etapes.comptesRendus > 0,
      detail: String(etapes.comptesRendus),
    },
    { nom: "Journal", fait: etapes.journaux > 0, detail: String(etapes.journaux) },
  ];
  const ini = initiales(beneficiaireNom);

  return (
    <Vue feuille="formateur-suivi" classe="fd">
      <Link href={`${FORMATEUR_BASE_PATH}/seances`} className="fv-retour">
        <Picto nom="fleche" />
        Accompagnements
      </Link>
      <header className="fd-hero">
        <span className="fd-portrait" aria-hidden="true">
          {ini !== "" ? ini : <Picto nom="personne" />}
        </span>
        <div className="fd-hero-t">
          {/* Le point médian reste avec le mot qui le précède : jamais seul en début de ligne. */}
          <h1 className="fv-h1 fd-h1">{titre.replaceAll(" · ", "\u00a0· ")}</h1>
          <p className="fd-qui">
            {beneficiaireNom ?? "Bénéficiaire non renseigné"}
            {beneficiaireEntreprise ? ` · ${beneficiaireEntreprise}` : ""}
          </p>
          <p className="fd-date">
            <Picto nom="calendrier" />
            {dateLisible}
          </p>
        </div>
        <ol className="fd-fil" aria-label="Les cinq livrables du suivi">
          {fil.map((e, i) => (
            <li key={e.nom} className={e.fait ? "fd-etape fd-etape--fait" : "fd-etape"}>
              <span className="fd-disque" aria-hidden="true">
                {e.fait ? <Picto nom="coche" /> : i + 1}
              </span>
              <span className="fd-etape-n">{e.nom}</span>
              <span className="fd-etape-d">{e.detail}</span>
            </li>
          ))}
        </ol>
      </header>
      <section className="fv-sec fd-editeur" aria-labelledby="fd-editeur-t">
        <h2 id="fd-editeur-t" className="fv-h2 fd-t">
          Remplir le suivi
        </h2>
        {children}
      </section>
    </Vue>
  );
}
