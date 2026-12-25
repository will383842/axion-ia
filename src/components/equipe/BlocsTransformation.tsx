import { Link } from "@/i18n/navigation";
import type { ContenuFiche } from "@/lib/equipe";
import { SectionFiche } from "./visuels/SectionFiche";
import { Fleche, Ill } from "./SectionPersonne";

/** En-tête en question, facultatif : sans lui, le titre de la donnée sert de H2. */
export interface EnteteProp {
  surTitre: string;
  question: string;
  reponse?: string;
}

type Props<K extends keyof ContenuFiche> = {
  donnees: NonNullable<ContenuFiche[K]>;
  entete?: EnteteProp;
  id?: string;
};

const ILLS_BLOC: ReadonlyArray<string> = [
  "ill-mesure",
  "ill-integrer",
  "ill-coach",
  "ill-former",
  "ill-agenda",
];

/**
 * Avant / après (maquette v4 : section sombre, cartes colorées « avant » puis « après »). Une liste
 * de couples (lue par Google et les IA), plus la phrase de conclusion en grand.
 */
export function AvantApres({ donnees, entete, id = "avant-apres" }: Props<"avantApres">) {
  return (
    <SectionFiche
      id={id}
      ton="noir"
      entete={entete ?? { surTitre: "Avant / après", question: donnees.titre }}
    >
      <ul role="list" className="av">
        {donnees.lignes.map((l) => (
          <li key={l.avant} className="rv">
            <p className="av-a inc">
              <span className="av-t">Avant</span>
              {l.avant}
            </p>
            <p className="av-b inc">
              <span className="av-t">Après</span>
              {l.apres}
            </p>
          </li>
        ))}
      </ul>
      <p className="av-phrase">{donnees.phrase}</p>
    </SectionFiche>
  );
}

/** Une transformation sans chamboulement (maquette v4 : cartes colorées en arche sur fond solaire). */
export function Rassurance({ donnees, entete, id = "rassurance" }: Props<"rassurance">) {
  return (
    <SectionFiche
      id={id}
      ton="solaire"
      entete={
        entete ?? {
          surTitre: "Sans chamboulement",
          question: donnees.titre,
          reponse: donnees.accroche,
        }
      }
    >
      <ul role="list" className="sg sg-n">
        {donnees.points.map((p, i) => (
          <li key={p.titre} className={`sc c${(i % 3) + 1} hv rv`}>
            <Ill id={ILLS_BLOC[i % ILLS_BLOC.length] ?? "ill-mesure"} />
            <h3>{p.titre}</h3>
            <p>{p.texte}</p>
          </li>
        ))}
      </ul>
    </SectionFiche>
  );
}

export interface ChiffreJournee {
  valeur: string;
  libelle: string;
}

/** La Journée IA : frise de la journée, chiffres réels et garantie injectée (jamais retapée). */
export function PorteEntree({
  donnees,
  entete,
  id = "journee-ia",
  moments,
  chiffres,
  contact,
  sansAction = false,
}: Props<"porteEntree"> & {
  /** Page d'un collaborateur : le bouton mène à son formulaire (jamais à `/appel`). */
  contact?: { href: string; libelle: string };
  /** Collaborateur sans page de contact : aucun bouton (jamais `/appel`). */
  sansAction?: boolean;
  moments?: ReadonlyArray<string>;
  chiffres?: ReadonlyArray<ChiffreJournee>;
}) {
  return (
    <SectionFiche
      id={id}
      ton="pq"
      entete={
        entete ?? {
          surTitre: "La Journée IA",
          question: donnees.titre,
          reponse: donnees.accroche,
        }
      }
    >
      <ol className="rg rg-n">
        {donnees.points.map((p, i) => (
          <li key={p.titre} className={`rs r${(i % 3) + 1} rv`}>
            <Ill id={ILLS_BLOC[i % ILLS_BLOC.length] ?? "ill-mesure"} taille={96} />
            {moments?.[i] ? <span className="qui">{moments[i]}</span> : null}
            <h3>{p.titre}</h3>
            <p>{p.texte}</p>
            {p.puces ? (
              <ul className="puces">
                {p.puces.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
      {chiffres && chiffres.length > 0 ? (
        <dl className="pe-chiffres">
          {chiffres.map((c) => (
            <div key={c.libelle}>
              <dt>{c.libelle}</dt>
              <dd>{c.valeur}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div className="actions pe-actions">
        {sansAction ? null : (
          <Link
            href={(contact?.href ?? "/appel") as never}
            prefetch={false}
            className="btn b1"
            data-cta={contact ? "equipe-journee-ia-contact" : "equipe-journee-ia-appel"}
          >
            {contact?.libelle ?? donnees.bouton}
            <Fleche />
          </Link>
        )}
        <Link href={donnees.lien.href as never} className="lt">
          {donnees.lien.libelle}
          <Fleche />
        </Link>
      </div>
    </SectionFiche>
  );
}
