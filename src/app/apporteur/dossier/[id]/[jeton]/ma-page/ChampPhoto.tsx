"use client";
// use-client: réduction de la photo dans le navigateur avant l'envoi

// Champ photo de « Ma page web » v2. Sans JavaScript, le fichier choisi part tel quel (le serveur le réduit et le
// contrôle). Avec JavaScript, la photo est réduite puis remplace le fichier de l'`input` (DataTransfer) : le
// formulaire reste natif. Aucun import hors React : le poids du paquet client de la route compte.

import { useEffect, useState } from "react";

import { reduire } from "./reduire-photo";

export function ChampPhoto({
  choisir,
  changer,
  alt,
  preparation,
  tropLourde,
}: {
  choisir: string;
  changer: string;
  alt: string;
  preparation: string;
  tropLourde: string;
}) {
  const [apercu, setApercu] = useState<string | null>(null);
  const [prepare, setPrepare] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => () => (apercu ? URL.revokeObjectURL(apercu) : undefined), [apercu]);

  async function auChangement(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const f = input.files?.[0];
    if (!f) return;
    setErreur(null);
    setPrepare(true);
    const pret = await reduire(f);
    setPrepare(false);
    if (!pret) {
      input.value = "";
      setApercu(null);
      return setErreur(tropLourde);
    }
    try {
      const dt = new DataTransfer();
      dt.items.add(pret);
      input.files = dt.files;
    } catch {
      /* navigateur sans DataTransfer : l'original part tel quel */
    }
    setApercu(URL.createObjectURL(pret));
  }

  return (
    <div className="mt-4">
      {apercu ? (
        // eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:), pas d'optimisation possible
        <img
          src={apercu}
          alt={alt}
          className="border-border mb-4 h-40 w-40 rounded-2xl border object-cover"
        />
      ) : null}
      <label className="border-terracotta text-terracotta-deep hover:bg-terracotta-soft focus-within:outline-terracotta inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-xl border-2 border-dashed px-4 text-[18px] font-bold focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-solid">
        <input
          type="file"
          name="photo"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={auChangement}
          aria-label={choisir}
        />
        {prepare ? preparation : apercu ? changer : choisir}
      </label>
      {erreur ? (
        <p role="alert" className="text-error mt-2 text-[18px] font-semibold">
          {erreur}
        </p>
      ) : null}
    </div>
  );
}
