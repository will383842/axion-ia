// Toute adresse inconnue SOUS un lien personnel : le 404 de l'espace (I12), pas celui du site public.
// Rien n'est lu : la réponse est la même pour un lien bon ou faux.
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default function AdresseInconnue(): never {
  notFound();
}
