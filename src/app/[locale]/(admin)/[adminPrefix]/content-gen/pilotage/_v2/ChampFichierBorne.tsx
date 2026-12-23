"use client";
// use-client: contrôle la taille du fichier choisi avant tout envoi.
// Champ « fichier » qui refuse dans le navigateur un fichier trop lourd, AVANT l'envoi : au-delà de la
// limite de corps de Next, le serveur ne rendait qu'une page d'erreur 500. `setCustomValidity` bloque
// l'envoi natif du formulaire ; le serveur garde ses propres contrôles.
import { useId, useState, type InputHTMLAttributes } from "react";

const mo = (octets: number): string =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(octets / 1_000_000);

export function ChampFichierBorne({
  maxOctets,
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  readonly maxOctets: number;
  /** Obligatoire : relie le champ à son `<label htmlFor>`. */
  readonly id: string;
}) {
  const [refus, setRefus] = useState<string | null>(null);
  const idRefus = useId();
  return (
    <>
      <input
        {...props}
        id={id}
        type="file"
        aria-describedby={refus ? idRefus : undefined}
        aria-invalid={refus ? true : undefined}
        onChange={(e) => {
          const poids = e.currentTarget.files?.[0]?.size ?? 0;
          const texte =
            poids > maxOctets
              ? `Fichier trop gros (${mo(Math.ceil(poids / 100_000) * 100_000)} Mo, ${mo(maxOctets)} Mo au plus) : rien n'a été envoyé.`
              : null;
          e.currentTarget.setCustomValidity(texte ?? "");
          setRefus(texte);
        }}
      />
      {refus ? (
        <span
          id={idRefus}
          role="alert"
          className="block w-full text-sm text-[color:var(--color-admin-warning-fg)]"
        >
          {refus}
        </span>
      ) : null}
    </>
  );
}
