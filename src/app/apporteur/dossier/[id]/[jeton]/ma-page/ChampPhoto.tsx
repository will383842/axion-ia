"use client";
// use-client: réduction de la photo dans le navigateur avant l'envoi

// Champ photo de « Ma page web » v2. Sans JavaScript, le fichier choisi part tel quel (le serveur le réduit et le
// contrôle). Avec JavaScript, la photo est réduite puis remplace le fichier de l'`input` (DataTransfer) : le
// formulaire reste natif. Aucun import hors React : le poids du paquet client de la route compte.

import { useEffect, useRef, useState } from "react";

import { RecadragePhoto } from "./RecadragePhoto";
import { reduireAvecDimensions, type Cadre } from "./reduire-photo";

export function ChampPhoto({
  choisir,
  changer,
  alt,
  preparation,
  tropLourde,
  cadrageRequis = "Cadrez votre photo, puis cliquez sur Valider ce cadrage",
  recadrageImpossible = "Cette photo ne peut pas être recadrée ici, essayez une autre photo",
  nom = "photo",
  capture,
}: {
  choisir: string;
  changer: string;
  alt: string;
  preparation: string;
  tropLourde: string;
  cadrageRequis?: string;
  recadrageImpossible?: string;
  /** Nom du champ envoyé (« photo_prise » pour l'appareil photo). */
  nom?: string;
  /** Ouvre l'appareil photo du téléphone au lieu de la galerie. */
  capture?: "user";
}) {
  const [apercu, setApercu] = useState<string | null>(null);
  const [prepare, setPrepare] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // Recadrage à la main : la photo d'origine et ses dimensions (sans JavaScript, rien de tout cela n'existe).
  const [source, setSource] = useState<{ f: File; url: string; l: number; h: number } | null>(null);
  const inputPhoto = useRef<HTMLInputElement | null>(null);
  useEffect(() => () => (source ? URL.revokeObjectURL(source.url) : undefined), [source]);
  // Tant que le cadrage n'est pas validé, le formulaire natif refuse de partir (message du navigateur).
  useEffect(() => {
    inputPhoto.current?.setCustomValidity(source ? cadrageRequis : "");
  }, [source, cadrageRequis]);
  useEffect(() => () => (apercu ? URL.revokeObjectURL(apercu) : undefined), [apercu]);

  async function auChangement(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const f = input.files?.[0];
    if (!f) return;
    setErreur(null);
    setSource(null);
    setPrepare(true);
    const { fichier: pret, l, h } = await reduireAvecDimensions(f);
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
    // La photo entière est en place ; le cadrage est exigé, sauf si elle est déjà en 4:5 (ou illisible ici).
    if (l > 0 && h > 0 && Math.abs((l * 5) / (h * 4) - 1) > 0.01)
      setSource({ f, url: URL.createObjectURL(f), l, h });
  }

  async function valider(cadre: Cadre) {
    const input = inputPhoto.current;
    if (!source || !input) return;
    setPrepare(true);
    const { fichier: pret } = await reduireAvecDimensions(source.f, cadre);
    setPrepare(false);
    if (!pret) return setErreur(recadrageImpossible);
    setErreur(null);
    try {
      const dt = new DataTransfer();
      dt.items.add(pret);
      input.files = dt.files;
    } catch {
      /* navigateur sans DataTransfer : la photo entière part telle quelle */
    }
    setApercu(URL.createObjectURL(pret));
    setSource(null);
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
          name={nom}
          accept="image/jpeg,image/png,image/webp"
          {...(capture ? { capture } : {})}
          className="sr-only"
          onChange={(e) => {
            inputPhoto.current = e.target;
            void auChangement(e);
          }}
          aria-label={choisir}
          onInvalid={() => setErreur(cadrageRequis)}
        />
        {prepare ? preparation : apercu ? changer : choisir}
      </label>
      {source ? (
        <RecadragePhoto
          src={source.url}
          largeur={source.l}
          hauteur={source.h}
          onValider={valider}
        />
      ) : null}
      {erreur ? (
        <p role="alert" className="text-error mt-2 text-[18px] font-semibold">
          {erreur}
        </p>
      ) : null}
    </div>
  );
}
