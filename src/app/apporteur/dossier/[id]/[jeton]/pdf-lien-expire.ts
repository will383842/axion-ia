// Les PDF du dossier (fiche des commissions, livret, guide) sont nommés dans l'e-mail de bienvenue :
// un lien PÉRIMÉ mène à l'accueil du dossier (« Ce lien ne fonctionne plus », avec le bouton pour en
// recevoir un neuf), pas au 404 brut. L'état « expiré » n'est rendu qu'après vérification du jeton :
// un lien faux ou révoqué garde le 404 neutre.

import { NextResponse } from "next/server";

import { etatLienDossier } from "@/features/apporteurs-reseau/donnees";

/** La redirection vers l'accueil du dossier si le lien est périmé, sinon `null`. Adresse RELATIVE. */
export async function versAccueilSiLienExpire(
  id: string,
  jeton: string,
  entetes: Record<string, string>,
): Promise<NextResponse | null> {
  const etat = await etatLienDossier(id, jeton);
  if (typeof etat !== "object" || !("expire" in etat)) return null;
  const Location = `/apporteur/dossier/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}`;
  return new NextResponse(null, { status: 307, headers: { ...entetes, Location } });
}
