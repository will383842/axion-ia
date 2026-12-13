// Pastille « adresse en erreur » — l'équipe voit, à côté de la personne et de son rendez-vous, que
// son adresse e-mail est revenue en erreur DÉFINITIVE (rebond dur) : plus aucun rappel ne lui part,
// il faut la joindre autrement ou corriger l'adresse.
//
// Deux pièces : le composant d'affichage (pur, utilisable partout, y compris dans les vues qui ne
// touchent pas la base) et `AdresseEnErreurServeur`, qui lit le journal pour UNE adresse.
import { AdminBadge } from "@/components/admin/ui";
import { adressesEnRebondDur } from "@/server/email/rebond-dur";

export function AdresseEnErreur({ actif }: { actif: boolean }): React.ReactElement | null {
  if (!actif) return null;
  return (
    <AdminBadge tone="destructive" compact>
      <span title="Cette adresse a été refusée définitivement par le serveur du destinataire : plus aucun e-mail ne lui part. À corriger, ou joindre la personne autrement.">
        adresse en erreur
      </span>
    </AdminBadge>
  );
}

/** Composant serveur : lit le journal pour cette adresse (repli : aucune pastille si la base est muette). */
export async function AdresseEnErreurServeur({
  adresse,
}: {
  adresse: string | null | undefined;
}): Promise<React.ReactElement | null> {
  if (!adresse) return null;
  const set = await adressesEnRebondDur([adresse]);
  return <AdresseEnErreur actif={set.has(adresse.trim().toLowerCase())} />;
}
