// Page de démonstration (TEST seulement) : assemble les 7 composants sur des données d'essai.
// Sert aux captures à 360, 390 et 1280 px ; jamais importée par l'application.
import { AireMois } from "../AireMois";
import { Anneau } from "../Anneau";
import { BarresArrondies } from "../BarresArrondies";
import { Entonnoir } from "../Entonnoir";
import { Jalons } from "../Jalons";
import { Sparkline } from "../Sparkline";

const NOMS = ["juin", "juil.", "août", "sept.", "oct.", "nov."];
const mois = (vals: number[], fmt: (v: number) => string) =>
  NOMS.map((libelle, i) => ({
    cle: `m-${i}`,
    libelle,
    lettre: libelle.charAt(0).toUpperCase(),
    valeur: vals[i]!,
    texte: vals[i] ? fmt(vals[i]!) : "—",
  }));
const euros = (v: number) => `${v.toLocaleString("fr-FR")} €`;

export function DemoGraphiques(): React.JSX.Element {
  return (
    <main className="mx-auto max-w-3xl space-y-10 bg-[var(--color-bg)] px-4 py-8 text-lg">
      <h1 className="text-4xl font-[800]">Graphiques V10 (démonstration)</h1>
      <section className="space-y-3 rounded-2xl bg-[var(--color-paper)] p-4">
        <h2 className="text-2xl font-[800]">Commissions versées</h2>
        <AireMois
          id="demo-aire"
          titre="Commissions versées par mois"
          mois={mois([0, 500, 500, 1500, 0, 2000], euros)}
          precedent={[
            null,
            { valeur: 100, texte: "100 €" },
            { valeur: 300, texte: "300 €" },
            { valeur: 300, texte: "300 €" },
            { valeur: 800, texte: "800 €" },
            { valeur: 900, texte: "900 €" },
          ]}
          libelleAvant="Les mois d'avant"
          colonne="Montant versé"
        />
      </section>
      <section className="space-y-3 rounded-2xl bg-[var(--color-sand)] p-4">
        <h2 className="text-2xl font-[800]">Entreprises déclarées</h2>
        <BarresArrondies
          id="demo-barres"
          titre="Entreprises déclarées par mois"
          mois={mois([0, 2, 1, 4, 3, 5], (v) => `${v} déclarées`)}
          colonne="Déclarées"
        />
        <Sparkline id="demo-spark" valeurs={[0, 2, 1, 4, 3, 5]} />
      </section>
      <section className="space-y-3 rounded-2xl bg-[var(--color-paper)] p-4">
        <h2 className="text-2xl font-[800]">Répartition</h2>
        <Anneau
          id="demo-anneau"
          titre="Entreprises par état"
          centre="12"
          centreLibelle="entreprises"
          segments={[
            { libelle: "Signées", valeur: 5, texte: "5", couleur: 4 },
            { libelle: "En cours", valeur: 4, texte: "4", couleur: 3 },
            { libelle: "Déclarées", valeur: 3, texte: "3", couleur: 1 },
          ]}
        />
      </section>
      <section className="space-y-3 rounded-2xl bg-[var(--color-sand)] p-4">
        <h2 className="text-2xl font-[800]">Du contact à la Journée</h2>
        <Entonnoir
          id="demo-ent"
          titre="Du contact à la Journée"
          etapes={[
            { libelle: "Déclarées", valeur: 12, texte: "12" },
            { libelle: "Rendez-vous", valeur: 7, texte: "7" },
            { libelle: "Signées", valeur: 4, texte: "4" },
            { libelle: "Payées", valeur: 3, texte: "3" },
          ]}
        />
      </section>
      <section className="space-y-3 rounded-2xl bg-[var(--color-paper)] p-4">
        <h2 className="text-2xl font-[800]">Vos étapes</h2>
        <Jalons
          titre="Vos étapes"
          jalons={[
            { date: "12 novembre", libelle: "Première Journée IA payée" },
            { date: "3 novembre", libelle: "Première entreprise déclarée" },
            { date: "20 octobre", libelle: "Contrat signé" },
          ]}
        />
      </section>
    </main>
  );
}
