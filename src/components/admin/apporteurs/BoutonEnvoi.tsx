"use client";
// use-client: useFormStatus, pour fermer le bouton pendant l'envoi (recette console M2).

import { useFormStatus } from "react-dom";

/**
 * Le bouton d'envoi d'un formulaire serveur : inactif tant que l'envoi est en cours, pour qu'un
 * double clic réussi ne s'affiche pas comme un refus (« déjà décidée »). Au repos, il rend le même
 * balisage qu'un `<button type="submit">` : classes et attributs sont ceux de l'appelant.
 */
export function BoutonEnvoi({
  disabled,
  ...props
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type">) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      {...props}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
    />
  );
}
