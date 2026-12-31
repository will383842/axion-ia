// Lien personnel coupé juste avant le jeton (messagerie, copier-coller) : « Retrouver mon espace »,
// au lieu du 404 général du site. Rien n'est lu : la même réponse pour tout identifiant.

import { redirect } from "next/navigation";

export default function LienCoupePage(): never {
  redirect("/apporteur/dossier/retrouver");
}
