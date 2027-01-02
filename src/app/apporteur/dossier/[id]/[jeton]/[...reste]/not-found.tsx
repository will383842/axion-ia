// Le 404 d'une adresse inconnue sous un lien personnel (I12).
import { PageInconnue } from "../_v10/acces/PageInconnue";

/** Marque le document d'erreur pour le message sans JavaScript (`MessageSansScript`). */
export const metadata = { other: { "axion-page-inconnue": "1" } };

export default function AdresseInconnueIntrouvable() {
  return <PageInconnue />;
}
