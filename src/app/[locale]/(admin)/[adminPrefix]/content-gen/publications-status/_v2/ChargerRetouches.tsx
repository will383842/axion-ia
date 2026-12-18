"use client"; // use-client: zone de saisie JSON, boutons Aperçu / Appliquer et état local

// Bloc repliable « Charger des retouches » (page Suivi des publications).
// Remplace le texte en attente de fiches approuvées non publiées. Rien n'est publié.

import { useState, useTransition } from "react";
import {
  apercevoirRetouches,
  appliquerRetouches,
} from "@/server/actions/content-gen/chargement-retouches";
import type { BilanChargement } from "@/server/content-gen/publication/chargement-retouches";

export function ChargerRetouches() {
  const [json, setJson] = useState("");
  const [bilan, setBilan] = useState<BilanChargement | null>(null);
  const [apercuFait, setApercuFait] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  function changer(v: string) {
    setJson(v);
    setApercuFait(false);
    setBilan(null);
    setMessage(null);
  }

  function lancer(mode: "apercu" | "appliquer") {
    demarrer(async () => {
      try {
        const res =
          mode === "apercu" ? await apercevoirRetouches(json) : await appliquerRetouches(json);
        if (!res.ok) {
          setApercuFait(false);
          setBilan(null);
          setMessage(res.erreur);
          return;
        }
        const r = res.bilan;
        setBilan(r);
        if (mode === "apercu") {
          setApercuFait(r.sansProbleme);
          setMessage(null);
        } else {
          setApercuFait(false);
          setMessage(`${r.ecrites} fiche(s) mise(s) à jour. Rien n'a été publié.`);
        }
      } catch (e) {
        setApercuFait(false);
        // Filet : une erreur réseau (les erreurs du serveur arrivent en `{ ok: false }`).
        setMessage("La connexion a échoué : réessayez dans un instant. Rien n'a été publié.");
      }
    });
  }

  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-sm font-medium">Charger des retouches</summary>
      <div className="mt-2 flex flex-col gap-2">
        <p className="text-sm">Cela remplace le texte en attente. Rien n&apos;est publié.</p>
        <textarea
          aria-label="JSON des retouches"
          className="min-h-40 w-full rounded border p-2 font-mono text-xs"
          value={json}
          onChange={(e) => changer(e.target.value)}
        />
        <div className="flex gap-2">
          <button
            type="button"
            className="admin-button-ghost"
            disabled={enCours || json.trim().length === 0}
            onClick={() => lancer("apercu")}
          >
            Aperçu
          </button>
          <button
            type="button"
            className="admin-button-ghost"
            disabled={enCours || !apercuFait}
            onClick={() => lancer("appliquer")}
          >
            Appliquer
          </button>
        </div>
        {message ? (
          <p role="status" className="text-sm">
            {message}
          </p>
        ) : null}
        {bilan ? (
          <ul className="text-sm">
            {bilan.lignes.map((l) => (
              <li key={l.id}>
                {l.id} — {l.action}
                {l.probleme ? ` : ${l.probleme}` : ""}
                {l.avertissements.length > 0 ? ` ⚠ ${l.avertissements.join(" ; ")}` : ""}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </details>
  );
}
