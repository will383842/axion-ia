"use client";
// use-client: un bouton qui envoie un POST et affiche le résultat sans quitter la page.
import { useState, useTransition } from "react";

import { messageCoupure } from "@/features/apporteurs-reseau/appel-sur";

import { TEXTES_COMPTE as T } from "../../../[id]/[jeton]/textes-compte";

/** Résultat d'un geste : `message` (facultatif) remplace le texte affiché après un clic réussi. */
type ResultatGeste = { ok: true; message?: string } | { ok: false; reessayer?: string };

const bouton =
  "bg-terracotta hover:bg-terracotta-deep inline-flex min-h-[56px] w-full items-center justify-center rounded-2xl px-6 text-[18px] font-bold text-white disabled:opacity-60";

export function FormulaireLien({
  action,
  demande,
  signature,
  libelle,
  fait,
  lienMort,
}: {
  action: (fd: FormData) => Promise<ResultatGeste>;
  demande: string;
  signature: string;
  libelle: string;
  /** Le texte affiché après le clic réussi. */
  fait: string;
  /** Le texte d'un lien qui ne fonctionne plus (défaut : celui du compte bancaire). */
  lienMort?: string;
}) {
  const [etat, setEtat] = useState<"attente" | "ok" | "mort">("attente");
  const [message, setMessage] = useState<string | null>(null);
  const [reessayer, setReessayer] = useState<string | null>(null);
  const [occupe, demarrer] = useTransition();
  if (etat === "ok") return <p className="text-[17px]">{message ?? fait}</p>;
  if (etat === "mort") return <p className="text-[17px]">{lienMort ?? T.lienMort}</p>;
  return (
    <form
      action={(fd) =>
        demarrer(async () => {
          // Une coupure n'est pas un refus : le lien reste valable, jamais « mort ».
          const r = await action(fd).catch((): ResultatGeste => ({
            ok: false,
            reessayer: messageCoupure(),
          }));
          if (r.ok && r.message) setMessage(r.message);
          // Panne technique : le lien reste valable, on invite à réessayer au lieu de le déclarer mort.
          if (!r.ok && r.reessayer) {
            setReessayer(r.reessayer);
            return;
          }
          setReessayer(null);
          setEtat(r.ok ? "ok" : "mort");
        })
      }
    >
      <input type="hidden" name="demande" value={demande} />
      <input type="hidden" name="signature" value={signature} />
      <button type="submit" className={bouton} disabled={occupe}>
        {libelle}
      </button>
      {reessayer ? (
        <p role="alert" className="mt-3 text-[17px]">
          {reessayer}
        </p>
      ) : null}
    </form>
  );
}
