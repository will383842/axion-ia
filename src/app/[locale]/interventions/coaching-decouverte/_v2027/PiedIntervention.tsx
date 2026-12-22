/**
 * Bas de page commun aux quatre pages de coaching v2027 : « En bref », questions, maillage, appel final, JSON-LD.
 * Composants SERVEUR, aucun JavaScript client. Chaque page garde son premier écran, ses sections et sa feuille
 * (`public/refonte/pages/interventions-<page>.css`) ; seul ce qui doit rester identique d'une page à l'autre est ici.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { Maillage2027 } from "@/components/pages-2027/maillage/Maillage2027";
import { FaqPliee } from "@/components/pages-2027/offres/PliTel";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { getIndexableRegions } from "@/content/regions";

import type { ConfigIntervention } from "./config-intervention";
import {
  COMPARER,
  DATE_MAJ_INTERVENTIONS_ISO,
  DATE_MAJ_INTERVENTIONS_LISIBLE,
  FIN_INTERVENTION,
  PRIX_JOURNEE_IA,
} from "./comparer";
import { grapheIntervention2027 } from "./jsonld-intervention";

/** Remplace `{prix}` par le prix public de la Journée IA (aucun montant écrit dans les textes). */
export const avecPrix = (t: string): string => t.replaceAll("{prix}", PRIX_JOURNEE_IA);

/**
 * H1 d'une intervention : l'espace devant les deux-points devient insécable, pour que le signe ne commence jamais
 * une ligne (sans effet si le texte le porte déjà).
 */
export function h1Insecable(h1: ConfigIntervention["h1"]): TexteAccent {
  if (typeof h1 === "string") return h1.replace(" :", "\u00a0:");
  return h1.avant === undefined ? h1 : { ...h1, avant: h1.avant.replace(" :", "\u00a0:") };
}

/** Pages d'intervention voisines (liens de l'ancienne page, gardés) ; l'audit en dernier. */
const VOISINES: ReadonlyArray<{ slug: ConfigIntervention["slug"]; href: string; nom: string }> = [
  {
    slug: "coaching-decouverte",
    href: "/fr/interventions/coaching-decouverte",
    nom: "Coaching découverte",
  },
  { slug: "individuel", href: "/fr/interventions/individuel", nom: "Coaching individuel" },
  { slug: "dirigeants", href: "/fr/interventions/dirigeants", nom: "Coaching pour dirigeants" },
  {
    slug: "dirigeant-vision-strategique",
    href: "/fr/interventions/dirigeant-vision-strategique",
    nom: "Vision IA stratégique",
  },
];

/** Les deux boutons du premier écran : l'échange (principal) et la demande de cette journée (discret). */
export function ActionsIntervention({ config: c }: { config: ConfigIntervention }): ReactNode {
  return (
    <>
      <BoutonAppel depuis={c.depuis} />
      <Link
        className="ivx-btn-s"
        href={`/fr/interventions/demande?objet=${c.objet}`}
        prefetch={false}
      >
        Demander cette journée
      </Link>
    </>
  );
}

/**
 * « En bref » : la réponse courte de la page, juste après le premier écran. Repliée au téléphone, ouverte à
 * l'ordinateur (règle `::details-content` de la feuille de la page) ; le texte est toujours dans le HTML.
 */
export function EnBrefIntervention({ config: c }: { config: ConfigIntervention }): ReactNode {
  return (
    <div className="ivx-bref-b">
      <div className="p27-in">
        <details className="ivx-bref">
          <summary>En bref</summary>
          <p data-en-bref>{c.enBref}</p>
        </details>
      </div>
    </div>
  );
}

/** Silhouettes : une tête par personne, pour dire la taille d'un coup d'œil. */
function Tetes({ n }: { n: number }) {
  return (
    <svg
      className="ivx-tetes"
      viewBox={`0 0 ${n * 22 + 4} 34`}
      width={n * 22 + 4}
      height={34}
      aria-hidden="true"
      focusable="false"
    >
      {Array.from({ length: n }, (_, i) => (
        <g key={i} transform={`translate(${i * 22 + 2} 0)`}>
          <circle cx="10" cy="9" r="7" />
          <path d="M0 34c0-9 4-14 10-14s10 5 10 14z" />
        </g>
      ))}
    </svg>
  );
}

const TAILLES = [1, 5, 8] as const;

/** « Une personne, ou toute l'équipe ? » : trois cases, la taille dessinée en silhouettes. */
export function ComparerIntervention({ fond }: { fond?: "sable" | "peche" }): ReactNode {
  return (
    <Section fond={fond ?? "ivoire"} id="comparer" etiquette="t-comparer">
      <Titre niveau={2} texte={COMPARER.titre} large id="t-comparer" />
      <div className="ivx-vs">
        {COMPARER.cases.map((k, i) => (
          <div key={k.titre} className={k.ici ? "ivx-case ivx-ici" : "ivx-case"}>
            <Tetes n={TAILLES[i] ?? 1} />
            <b>{k.titre}</b>
            <span className="ivx-nb">{k.nombre}</span>
            <span className="ivx-s">
              {k.texte}
              {"lien" in k ? (
                <>
                  {" · "}
                  <Link href={k.lien.href} prefetch={false}>
                    {k.lien.libelle}
                  </Link>
                </>
              ) : null}
            </span>
            {k.ici ? <span className="ivx-vous">Vous êtes ici</span> : null}
          </div>
        ))}
      </div>
    </Section>
  );
}

/** Questions, maillage, appel final et JSON-LD : identiques sur les quatre pages. */
export function PiedIntervention({
  config: c,
  fondFaq = "sable",
}: {
  config: ConfigIntervention;
  fondFaq?: "sable" | "ivoire";
}): ReactNode {
  const faq = c.faq.map((x) => ({ q: x.q, r: avecPrix(x.r) }));
  return (
    <>
      <Section fond={fondFaq} id="questions" etiquette="t-faq">
        <div className="ivx-faq">
          <Titre niveau={2} texte={{ avant: "Vos ", accent: "questions" }} large id="t-faq" />
          <div>
            <FaqPliee id={`faq-${c.slug}`} questions={faq} />
            <p className="iv-maj">
              Mis à jour le{" "}
              <time dateTime={DATE_MAJ_INTERVENTIONS_ISO}>{DATE_MAJ_INTERVENTIONS_LISIBLE}</time>
            </p>
          </div>
        </div>
      </Section>

      <Maillage2027
        titreLiens="Les autres interventions"
        liens={[
          ...VOISINES.filter((v) => v.slug !== c.slug),
          { href: "/fr/audit", nom: "Commencer par un audit IA" },
        ]}
        regions={getIndexableRegions()}
      />

      <BandeauNuit titre={FIN_INTERVENTION.titre} appui={FIN_INTERVENTION.appui}>
        <BoutonAppel depuis={`${c.depuis}-fin`} />
        <Link href="/fr/contact" prefetch={false}>
          Nous écrire
        </Link>
      </BandeauNuit>
      <JsonLd graphe={grapheIntervention2027(c)} />
    </>
  );
}
