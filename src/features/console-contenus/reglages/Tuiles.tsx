// Six cartes de réglages (lot L7, refait F161). Chaque carte ouvre sa page dans la console
// contenus : icône dans un carré coloré, titre, UNE phrase,
// puis le lien chiffré en gras brique. Le préfixe vient de `adminPrefix`, jamais écrit ici.

import { lienReglage, type PageReglage } from "../liens";

export interface ChiffresReglages {
  readonly rythme: number | null;
  readonly motsCles: number | null;
  readonly sources: number | null;
  readonly photos: number | null;
  readonly connaissances: number | null;
  readonly phrases: number | null;
}

interface DefTuile {
  readonly cle: keyof ChiffresReglages;
  readonly titre: string;
  readonly phrase: string;
  readonly icone: string;
  readonly couleur: string;
  /** Texte après le nombre : « 2 par jour », « 340 mots-clés ». */
  readonly unite: string;
  readonly page: PageReglage;
}

const TUILES: readonly DefTuile[] = [
  {
    cle: "rythme",
    titre: "Rythme",
    phrase: "Combien d’articles par jour, et le budget du mois.",
    icone: "⏱",
    couleur: "var(--cc-safran)",
    unite: "par jour",
    page: "rythme",
  },
  {
    cle: "motsCles",
    titre: "Mots-clés",
    phrase: "Les recherches Google que nos articles visent.",
    icone: "🔑",
    couleur: "var(--cc-lime)",
    unite: "mots-clés",
    page: "mots-cles",
  },
  {
    cle: "sources",
    titre: "Sources des actualités",
    phrase: "Les sites officiels et médias qu’on surveille.",
    icone: "📰",
    couleur: "var(--cc-framb-doux)",
    unite: "sources",
    page: "sources",
  },
  {
    cle: "photos",
    titre: "Photos",
    phrase: "La banque de photos et leurs crédits.",
    icone: "🖼",
    couleur: "var(--cc-or-pale)",
    unite: "photos",
    page: "photos",
  },
  {
    cle: "connaissances",
    titre: "Connaissances",
    phrase: "Nos chiffres, exemples et situations concrètes.",
    icone: "📚",
    couleur: "var(--cc-prune-pale)",
    unite: "situations",
    page: "connaissances",
  },
  {
    cle: "phrases",
    titre: "Phrases interdites",
    phrase: "Les formules qu’aucun article ne doit écrire.",
    icone: "🚫",
    couleur: "var(--cc-peche-vive)",
    unite: "phrases",
    page: "phrases",
  },
];

export function Tuiles({
  adminPrefix,
  chiffres,
  budgetPourcent = null,
}: {
  adminPrefix: string;
  chiffres: ChiffresReglages;
  /** Part du plafond mensuel dépensée ; `null` : masquée (rôle, aucun plafond ou panne). */
  budgetPourcent?: number | null;
}) {
  return (
    <section aria-labelledby="reg-tuiles-titre">
      <h2 id="reg-tuiles-titre" className="cc-sr">
        Ce qui règle la production
      </h2>
      <div className="cc-reglages">
        {TUILES.map((t) => {
          const n = chiffres[t.cle];
          return (
            <a key={t.cle} className="cc-reglage" href={lienReglage(adminPrefix, t.page)}>
              <span className="cc-ico" style={{ background: t.couleur }} aria-hidden="true">
                {t.icone}
              </span>
              <h3>{t.titre}</h3>
              <p>{t.phrase}</p>
              <span className="cc-val">
                {n === null ? (
                  <>
                    <span aria-hidden="true">—</span>
                    <span className="cc-reg-sr">Chiffre indisponible</span>
                  </>
                ) : (
                  n.toLocaleString("fr-FR")
                )}{" "}
                {t.unite}
                {t.cle === "rythme" && budgetPourcent !== null
                  ? ` · ${budgetPourcent} % du budget`
                  : ""}{" "}
                →
              </span>
            </a>
          );
        })}
      </div>
    </section>
  );
}
