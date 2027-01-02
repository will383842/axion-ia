"use client";
// use-client: le partage de fichier du téléphone (navigator.share) n'existe que dans le navigateur ; seul îlot de cet écran.

// « ENVOYER » : le FICHIER PDF part à une personne par le partage du téléphone. Le fichier est chargé dès
// l'ouverture, car le partage n'est accepté que juste après un toucher. Ni le message ni les données partagées
// ne portent une adresse de l'espace : `pdf` sert seulement à aller chercher le fichier.
//
// Les textes et l'icône viennent du serveur : rien d'autre n'entre dans le paquet envoyé au navigateur.

import { useEffect, useRef, useState } from "react";

export interface TextesEnvoyer {
  readonly bouton: string;
  readonly preparation: string;
  readonly echec: string;
  readonly consigne: string;
  readonly libelle: string;
  readonly message: string;
  readonly telecharger: string;
  readonly copier: string;
  readonly copie: string;
  readonly copieRefusee: string;
  /** Les deux étapes, quand l'appareil ne sait pas partager un fichier. */
  readonly sansPartage: string;
}

export function BoutonEnvoyer({
  pdf,
  nomFichier,
  textes: T,
  icone,
  classePlein,
  classeContour,
}: {
  pdf: string;
  nomFichier: string;
  textes: TextesEnvoyer;
  icone: React.ReactNode;
  classePlein: string;
  classeContour: string;
}): React.JSX.Element {
  const [fichier, setFichier] = useState<File | null>(null);
  const [echec, setEchec] = useState(false);
  /** Augmente à chaque « Réessayez » : le fichier est redemandé. */
  const [essai, setEssai] = useState(0);
  /** L'adresse locale du fichier : posée seulement quand le partage de fichier est impossible. */
  const [repli, setRepli] = useState<string | null>(null);
  /** L'appareil ne sait pas partager un fichier (un partage refusé au toucher ne compte pas). */
  const [sansPartage, setSansPartage] = useState(false);
  const [message, setMessage] = useState(T.message);
  const [retour, setRetour] = useState("");
  const zone = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const arret = new AbortController();
    void (async () => {
      try {
        const r = await fetch(pdf, { signal: arret.signal });
        if (!r.ok || !r.headers.get("content-type")?.startsWith("application/pdf")) {
          throw new Error("pdf");
        }
        const f = new File([await r.blob()], nomFichier, { type: "application/pdf" });
        if (arret.signal.aborted) return;
        if (typeof navigator.share !== "function" || !navigator.canShare?.({ files: [f] })) {
          setSansPartage(true);
          setRepli(URL.createObjectURL(f));
        }
        setFichier(f);
      } catch {
        if (!arret.signal.aborted) setEchec(true);
      }
    })();
    return () => arret.abort();
  }, [pdf, nomFichier, essai]);

  const reessayer = () => {
    setEchec(false);
    setEssai((n) => n + 1);
  };

  useEffect(
    () => () => {
      if (repli) URL.revokeObjectURL(repli);
    },
    [repli],
  );

  const envoyer = async (f: File) => {
    try {
      await navigator.share({ files: [f], text: message });
    } catch (e) {
      // Annulé, ou un partage déjà ouvert : rien à dire. Tout autre refus : le repli.
      const nom = (e as { name?: string }).name;
      if (nom !== "AbortError" && nom !== "InvalidStateError") setRepli(URL.createObjectURL(f));
    }
  };

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setRetour(T.copie);
    } catch {
      zone.current?.select();
      setRetour(T.copieRefusee);
    }
  };

  const inactif = "disabled:opacity-60";

  return (
    <div data-envoyer="">
      {sansPartage ? <p className="mb-2 text-[18px] font-bold">{T.sansPartage}</p> : null}
      {repli ? (
        <div className="flex flex-wrap gap-3">
          <a href={repli} download={nomFichier} data-geste="telecharger" className={classePlein}>
            {T.telecharger}
          </a>
          <button type="button" onClick={copier} data-geste="copier" className={classeContour}>
            {T.copier}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={fichier ? () => void envoyer(fichier) : echec ? reessayer : undefined}
          disabled={!fichier && !echec}
          data-geste="envoyer"
          className={`${classePlein} ${inactif} w-full sm:w-auto sm:min-w-[16rem]`}
        >
          {icone}
          {fichier || echec ? T.bouton : T.preparation}
        </button>
      )}
      {echec ? (
        <p role="alert" className="mt-2 text-[18px] font-bold">
          {T.echec}
        </p>
      ) : null}
      <p className="mt-2 text-[18px] leading-snug">{T.consigne}</p>
      <label className="mt-3 block max-w-xl text-[18px] font-bold">
        {T.libelle}
        <textarea
          ref={zone}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={3}
          className="border-border bg-paper text-fg mt-1 block w-full rounded-lg border p-3 text-[18px] leading-snug font-normal"
        />
      </label>
      <p role="status" className="text-[18px] font-bold">
        {retour}
      </p>
    </div>
  );
}
