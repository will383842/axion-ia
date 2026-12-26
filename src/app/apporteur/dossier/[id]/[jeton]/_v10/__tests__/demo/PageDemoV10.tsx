import { BoutonPrincipal } from "../../blocs/BoutonPrincipal";
import { Carte } from "../../blocs/Carte";
import { EnTeteSection } from "../../blocs/EnTeteSection";
import { EtatErreur } from "../../blocs/EtatErreur";
import { EtatVide } from "../../blocs/EtatVide";
import { Feuille } from "../../../_communs/Feuille";
import { OngletsSoulignes } from "../../blocs/OngletsSoulignes";
import { PastilleInitiales } from "../../blocs/PastilleInitiales";
import { TuilesResume } from "../../blocs/TuilesResume";
import { ICONES, Icone, type NomIcone } from "../../icones";

/** Page de démonstration de test (pas une route) : assemble tous les blocs du socle V10. */
export function PageDemoV10() {
  return (
    <main className="bg-bg text-fg mx-auto flex max-w-[1100px] flex-col gap-8 px-4 py-8 text-[18px] md:px-8">
      <EnTeteSection
        titre="Mes entreprises"
        phrase="Les entreprises que vous avez déclarées."
        action={<BoutonPrincipal href="#declarer">Déclarer une entreprise</BoutonPrincipal>}
      />
      <OngletsSoulignes
        etiquette="Sections de démonstration"
        onglets={[
          { href: "#a", libelle: "Mes déclarations", actif: true },
          { href: "#b", libelle: "Demandes reçues" },
          { href: "#c", libelle: "Un onglet de plus" },
          { href: "#d", libelle: "Encore un onglet" },
        ]}
      />
      <TuilesResume
        tuiles={[
          { href: "?etat=suivre", icone: "horloge", nombre: 3, libelle: "À suivre en ce moment" },
          { href: "?etat=protegees", icone: "cadenas", nombre: 2, libelle: "Protégées" },
          { href: "?etat=terminees", icone: "coche", nombre: 5, libelle: "Terminées" },
        ]}
      />
      <Carte>
        <div className="flex items-center gap-4">
          <PastilleInitiales nom="Camille Durand" className="size-12 text-[18px]" />
          <p className="text-[20px] font-bold">Camille Durand</p>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Feuille titre="Déclarer une entreprise" ouverture="Ouvrir la feuille">
            <p>Contenu de la feuille.</p>
          </Feuille>
        </div>
      </Carte>
      <div className="flex flex-wrap gap-3">
        {[
          "Marie Lenoir",
          "Paul Martin",
          "Inès Bouvier",
          "Sacha Roy",
          "Léa Fabre",
          "Omar Diallo",
        ].map((n) => (
          <PastilleInitiales key={n} nom={n} />
        ))}
      </div>
      <EtatVide
        icone="entreprises"
        phrase="Déclarez votre première entreprise."
        action={{ href: "#declarer", libelle: "Déclarer une entreprise" }}
      />
      <EtatErreur href="?reessayer=1" />
      <Carte>
        <ul className="grid grid-cols-4 gap-4 sm:grid-cols-6 md:grid-cols-11">
          {(Object.keys(ICONES) as NomIcone[]).map((n) => (
            <li key={n} className="text-terracotta-deep flex flex-col items-center gap-1">
              <Icone nom={n} />
              <span className="text-fg-soft text-[18px]">{n}</span>
            </li>
          ))}
        </ul>
      </Carte>
    </main>
  );
}
