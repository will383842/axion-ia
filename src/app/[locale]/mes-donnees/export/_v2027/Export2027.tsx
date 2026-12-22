/** Export RGPD v2027 : la présentation entoure `GdprExportClient`, qui reste le seul à lire le lien et à appeler l'API. */
import {
  HeroDonnees2027,
  PageDonnees2027,
  VoirAussi2027,
} from "@/components/pages-2027/donnees/GabaritDonnees";

import { GdprExportClient } from "../GdprExportClient";

export function Export2027() {
  return (
    <PageDonnees2027 cle="mes-donnees">
      <HeroDonnees2027
        scene="exportDonnees"
        nomPage="Télécharger"
        chemin="/mes-donnees/export"
        chip="RGPD · Article 20"
        titre={{ avant: "Télécharger ", accent: "mes données" }}
        intro="Le lien que vous avez reçu par e-mail vous donne accès à un export complet de toutes les données qu’Axion-IA.com détient à votre sujet. Le téléchargement se fait au format JSON, structuré et lisible par une machine."
      />
      <section className="x-bloc" aria-label="Téléchargement">
        <div className="p27-in x-colonne">
          <GdprExportClient locale="fr" />
        </div>
      </section>
      <VoirAussi2027
        liens={[
          { href: "/mes-donnees", label: "Mes données" },
          { href: "/rgpd", label: "RGPD" },
          { href: "/politique-confidentialite", label: "Politique de confidentialité" },
        ]}
      />
    </PageDonnees2027>
  );
}
