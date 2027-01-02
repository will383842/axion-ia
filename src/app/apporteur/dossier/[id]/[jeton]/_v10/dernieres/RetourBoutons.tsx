// Les deux retours d'une page d'avenant : l'accueil et « Mes documents ». Des liens, aucun geste.
import { TEXTES } from "../../textes";
import { Icone } from "../icones";

export function RetourBoutons({ id, jeton }: { id: string; jeton: string }) {
  const base = `/apporteur/dossier/${id}/${jeton}`;
  return (
    <p className="sb-actions">
      <a href={base} className="sb-bouton" data-ton="brique">
        <Icone nom="accueil" taille={22} />
        Retour à l&apos;accueil
      </a>
      <a href={`${base}/documents`} className="sb-bouton" data-ton="clair">
        <Icone nom="fiche" taille={22} />
        {TEXTES.mesDocuments}
      </a>
    </p>
  );
}
