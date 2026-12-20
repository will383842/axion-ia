// Six tuiles de réglages (lot L7). Chaque tuile ouvre l'écran EXISTANT de `content-gen`
// dans la console Axion-IA.com. Le préfixe vient de `adminPrefix`, jamais écrit ici.

import { lienConsoleAxion } from "../liens";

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
  readonly unite: string;
  readonly chemin: string;
}

/** Chemins sous le dossier `content-gen` de la console Axion-IA.com. */
const TUILES: readonly DefTuile[] = [
  { cle: "rythme", titre: "Rythme", unite: "par jour", chemin: "plan-365" },
  { cle: "motsCles", titre: "Mots-clés", unite: "suivis", chemin: "keyword-strategy" },
  { cle: "sources", titre: "Sources des actualités", unite: "sources", chemin: "rss" },
  { cle: "photos", titre: "Photos", unite: "images", chemin: "hero-images" },
  { cle: "connaissances", titre: "Connaissances", unite: "fiches", chemin: "kb-readonly" },
  {
    cle: "phrases",
    titre: "Phrases interdites",
    unite: "phrases",
    chemin: "settings/banned-phrases",
  },
];

export function lienTuile(adminPrefix: string, chemin: string): string {
  return `${lienConsoleAxion(adminPrefix)}/content-gen/${chemin}`;
}

export function Tuiles({
  adminPrefix,
  chiffres,
}: {
  adminPrefix: string;
  chiffres: ChiffresReglages;
}) {
  return (
    <section aria-labelledby="reg-tuiles-titre">
      <h2 id="reg-tuiles-titre">Ce qui règle la production</h2>
      <ul className="cc-reg-tuiles">
        {TUILES.map((t) => {
          const n = chiffres[t.cle];
          return (
            <li key={t.cle}>
              <a className="cc-carte cc-reg-tuile" href={lienTuile(adminPrefix, t.chemin)}>
                <span className="cc-l">{t.titre}</span>
                <span className="cc-reg-n">
                  {n === null ? (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="cc-reg-sr">Chiffre indisponible</span>
                    </>
                  ) : (
                    n.toLocaleString("fr-FR")
                  )}{" "}
                  <small>{t.unite}</small>
                </span>
                <span className="cc-a">Ouvrir →</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
