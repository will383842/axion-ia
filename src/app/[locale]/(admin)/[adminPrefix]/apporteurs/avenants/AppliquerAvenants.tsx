"use client";
// use-client: tiroir de relecture, case à cocher et retour du serveur.

// Les accords à appliquer. Le geste est celui de la fiche (« Enregistrer l'acceptation »), et le
// serveur refait tous les contrôles. Le composant reste monté quand la ligne appliquée disparaît :
// le message de réussite ne se perd pas.

import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowRight, Mail } from "lucide-react";

import { Anciennete } from "@/components/admin/ui/console/Anciennete";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { Couples } from "@/components/admin/ui/console/Listes";
import { Tiroir } from "@/components/admin/ui/console/Tiroir";
import { appelSur } from "@/features/apporteurs-reseau/appel-sur";
import { enregistrerAcceptationAvenantAction } from "@/features/apporteurs-reseau/avenant/console-actions";

export interface AccordAAppliquer {
  id: string;
  apporteurId: string;
  nom: string;
  versionDepart: string;
  versionCible: string;
  accepteLe: string;
  /** Jours écoulés depuis l'accord ; `null` : date non notée. */
  jours: number | null;
  aPdf: boolean;
  fiche: string;
}

export function AppliquerAvenants({
  accords,
  peutAgir,
}: {
  accords: AccordAAppliquer[];
  peutAgir: boolean;
}) {
  const [ouvert, setOuvert] = useState<AccordAAppliquer | null>(null);
  const [relu, setRelu] = useState(false);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [enCours, demarrer] = useTransition();

  const ouvrir = (a: AccordAAppliquer) => {
    setRelu(false);
    setRetour(null);
    setOuvert(a);
  };
  const appliquer = (a: AccordAAppliquer) =>
    demarrer(async () => {
      const r = await appelSur(() =>
        enregistrerAcceptationAvenantAction({ apporteurId: a.apporteurId }),
      );
      setRetour(r);
      if (r.ok) setOuvert(null);
    });
  const message = retour ? (
    <p
      role={retour.ok ? "status" : "alert"}
      className={`admin-alert ${retour.ok ? "admin-alert-success" : "admin-alert-error"}`}
    >
      {retour.message}
    </p>
  ) : null;

  return (
    <section aria-label="Accords à appliquer" className="flex flex-col gap-3">
      {ouvert ? null : message}
      {accords.length === 0 ? null : (
        <div className="carte overflow-hidden">
          <h2 className="px-5 pt-4">Accepté</h2>
          <ul aria-label="Accepté, à appliquer" className="divide-y divide-[color:var(--cd-trait)]">
            {accords.map((a, i) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <Avatar nom={a.nom} />
                <span className="flex-1 [overflow-wrap:anywhere]">
                  <span className="block text-[16px] leading-tight font-semibold">{a.nom}</span>
                  <span className="block text-[15px] text-[color:var(--cd-doux)]">
                    {a.accepteLe}
                  </span>
                </span>
                {a.jours === null ? null : (
                  <span className="order-last basis-full pl-[52px] sm:order-none sm:basis-[220px] sm:pl-0">
                    <Anciennete jours={a.jours} />
                  </span>
                )}
                {peutAgir && a.aPdf ? (
                  <button
                    type="button"
                    className={i === 0 ? "admin-button" : "admin-button-secondary"}
                    aria-label={`Appliquer l’avenant de ${a.nom}`}
                    onClick={() => ouvrir(a)}
                  >
                    Appliquer
                  </button>
                ) : (
                  <Link
                    href={a.fiche}
                    className="admin-button-secondary"
                    aria-label={`Ouvrir la fiche de ${a.nom}`}
                  >
                    {a.aPdf ? "Ouvrir la fiche" : "PDF manquant"}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Tiroir
        titre={
          ouvert ? (
            <>
              <span aria-hidden="true">
                <Avatar nom={ouvert.nom} />
              </span>
              {ouvert.nom}
            </>
          ) : (
            ""
          )
        }
        ouvert={ouvert !== null}
        fermer={() => setOuvert(null)}
      >
        {ouvert ? (
          <div className="flex flex-col gap-4">
            {message}
            <p className="flex items-center justify-center gap-4 rounded-[var(--radius-admin-md)] bg-white p-5">
              <span className="grand text-[34px]">{ouvert.versionDepart}</span>
              <ArrowRight aria-label="devient" />
              <span className="grand text-[34px] text-[color:var(--cd-vert)]">
                {ouvert.versionCible}
              </span>
            </p>
            <div className="rounded-[var(--radius-admin-md)] border border-[color:var(--cd-trait)] bg-white px-4">
              <Couples
                couples={[
                  ["Accepté le", ouvert.accepteLe],
                  ["Prend effet", "Aujourd’hui"],
                ]}
              />
            </div>
            <Bandeau icone={Mail} titre="Un e-mail part">
              Avec son contrat à jour.
            </Bandeau>
            <label className="flex min-h-[44px] items-center gap-3 font-semibold">
              <input type="checkbox" checked={relu} onChange={(e) => setRelu(e.target.checked)} />
              J’ai relu son accord
            </label>
            <button
              type="button"
              className="admin-button"
              disabled={enCours || !relu}
              onClick={() => appliquer(ouvert)}
            >
              Appliquer l’avenant
            </button>
          </div>
        ) : null}
      </Tiroir>
    </section>
  );
}
