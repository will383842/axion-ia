"use client";
// use-client: tiroir de relecture, case à cocher et retour du serveur.

// Les accords à appliquer. Le geste est celui de la fiche (« Enregistrer l'acceptation »), et le
// serveur refait tous les contrôles. Le composant reste monté quand la ligne appliquée disparaît :
// le message de réussite ne se perd pas.

import { useState, useTransition } from "react";
import { ArrowRight, Mail } from "lucide-react";

import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { Couples, Ligne, ListeLignes } from "@/components/admin/ui/console/Listes";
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
        <>
          <h2>Accepté, à appliquer ({accords.length})</h2>
          <ListeLignes>
            {accords.map((a) => (
              <Ligne
                key={a.id}
                debut={<Avatar nom={a.nom} />}
                titre={a.nom}
                sous={`Accepté le ${a.accepteLe} · ${a.versionDepart} → ${a.versionCible}`}
                {...(peutAgir
                  ? {
                      bout: (
                        <span className="font-semibold">
                          {a.aPdf ? "Appliquer" : "PDF manquant"}
                        </span>
                      ),
                    }
                  : {})}
                {...(peutAgir && a.aPdf
                  ? { onClick: () => ouvrir(a), nom: `Appliquer l’avenant de ${a.nom}` }
                  : { href: a.fiche, nom: `Ouvrir la fiche de ${a.nom}` })}
              />
            ))}
          </ListeLignes>
        </>
      )}
      <Tiroir titre={ouvert?.nom ?? ""} ouvert={ouvert !== null} fermer={() => setOuvert(null)}>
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
            <Couples
              couples={[
                ["Accepté le", ouvert.accepteLe],
                ["Prend effet", "Aujourd’hui"],
              ]}
            />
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
