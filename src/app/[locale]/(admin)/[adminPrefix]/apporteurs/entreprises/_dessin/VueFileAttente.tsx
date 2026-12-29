// Nouveau dessin (lot 6-H7) : la file d'attente (article 3.5). Lecture identique, gestes identiques.

import { Clock } from "lucide-react";

import {
  FournisseurConfirmation,
  ZoneConfirmation,
} from "@/components/admin/apporteurs/entreprises/ConfirmationReponse";
import { TiroirDeclencheur } from "@/components/admin/apporteurs/entreprises/dessin/TiroirDeclencheur";
import { PriseEnChargeSociete } from "@/components/admin/apporteurs/entreprises/PriseEnChargeSociete";
import { RendezVousPriseEnCharge } from "@/components/admin/apporteurs/entreprises/RendezVousPriseEnCharge";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Carte } from "@/components/admin/ui/console/Carte";
import { FeuilleDate } from "@/components/admin/ui/console/FeuilleDate";
import type { FileEntreprise } from "@/features/apporteurs-reseau/file-attente-console";
import type { lirePrisesEnChargeEnCours } from "@/features/apporteurs-reseau/prise-en-charge-societe";
import { heureConsole } from "@/features/apporteurs-reseau/statut-rendez-vous";

import { feuille } from "./commun";
import { EnTete } from "./EnTete";

type Prise = Awaited<ReturnType<typeof lirePrisesEnChargeEnCours>>[number];

export function VueFileAttenteDessin({
  files,
  prises,
  estAdmin,
  aujourdhuiLocal,
}: {
  files: ReadonlyArray<FileEntreprise>;
  prises: ReadonlyArray<Prise>;
  estAdmin: boolean;
  aujourdhuiLocal: string;
}) {
  return (
    <FournisseurConfirmation onglet="page" className="flex flex-col gap-5">
      <EnTete
        titre="File d'attente"
        geste={
          estAdmin ? (
            <TiroirDeclencheur
              declencheur={{ type: "bouton", libelle: "Prendre en charge…" }}
              titre="Prise en charge par Axion-IA.com"
            >
              <PriseEnChargeSociete ouvertDEmblee />
            </TiroirDeclencheur>
          ) : null
        }
      />
      <p className="doux">
        Article 3.5 : les déclarations conservées en attente, deux au plus par entreprise. Seul le
        premier rang reçoit un e-mail, puis dispose de quinze jours.
      </p>
      <ZoneConfirmation />

      {files.length === 0 ? (
        <Carte>
          <p>Aucune déclaration en attente.</p>
        </Carte>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {files.map((f) => (
            <Carte comme="li" key={f.cleFile} className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <Avatar nom={f.denomination} entreprise taille={52} />
                <div className="flex-1 [overflow-wrap:anywhere]">
                  <h2>{f.denomination}</h2>
                  <p className="doux">{f.cleFile}</p>
                </div>
              </div>
              <ol className="flex flex-col gap-2">
                {f.rangs.map((r) => (
                  <li
                    key={r.presentationId}
                    className={`flex items-center gap-3 rounded-[var(--radius-admin-md)] p-3 ${
                      r.statut === "informee"
                        ? "bg-[color:var(--cd-ambre-doux)]"
                        : "bg-[color:var(--cd-ivoire)]"
                    }`}
                  >
                    <span className="grand text-[26px]">{r.rang}</span>
                    <Avatar nom={r.apporteur} />
                    <span className="flex-1 [overflow-wrap:anywhere]">
                      <span className="block font-semibold">{r.apporteur}</span>
                      <span className="doux block">
                        {r.statut === "informee"
                          ? `Prévenue le ${r.informeeAt ? heureConsole(r.informeeAt) : "—"}, délai jusqu'au ${
                              r.fenetreFinAt ? heureConsole(r.fenetreFinAt) : "—"
                            }`
                          : "En attente"}
                        {" · "}déclarée le {heureConsole(r.recueAt)}
                      </span>
                    </span>
                    {r.statut === "informee" && r.fenetreFinAt ? (
                      <FeuilleDate {...feuille(r.fenetreFinAt)} />
                    ) : (
                      <Clock size={22} aria-hidden="true" className="shrink-0" />
                    )}
                  </li>
                ))}
              </ol>
            </Carte>
          ))}
        </ul>
      )}

      <Carte aria-label="Prises en charge par Axion-IA.com (en cours)">
        <h2 className="mb-3">Suivies par Axion-IA.com</h2>
        {prises.length === 0 ? (
          <p>Aucune prise en charge en cours.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-[color:var(--cd-trait)]">
            {prises.map((p) => {
              const borne = p.reposJusquAt ?? p.protegeeJusquAt ?? p.reserveeJusquAt;
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="flex-[1_1_12rem] [overflow-wrap:anywhere]">
                    <span className="block font-semibold">
                      {p.siret ?? "Toute l'entreprise"} ({p.siren})
                    </span>
                    <span className="doux block">
                      Prise en charge le {heureConsole(p.enregistreeAt)}
                      {p.reposJusquAt
                        ? `, échue : repos jusqu'au ${heureConsole(p.reposJusquAt)}`
                        : p.protegeeJusquAt
                          ? `, protégée jusqu'au ${heureConsole(p.protegeeJusquAt)}${p.prolongeeAt ? " (prolongée)" : ""}`
                          : p.rendezVousPrisAt
                            ? ", rendez-vous pris, à tenir"
                            : `, réservée jusqu'au ${heureConsole(p.reserveeJusquAt)}`}
                      {p.motif ? ` — ${p.motif}` : ""}
                    </span>
                  </span>
                  <FeuilleDate {...feuille(borne)} />
                  {estAdmin && !p.reposJusquAt && !p.protegeeJusquAt ? (
                    <TiroirDeclencheur
                      declencheur={{
                        type: "bouton",
                        libelle: "Rendez-vous…",
                        nom: `Rendez-vous de l'entreprise ${p.siren}`,
                      }}
                      titre="Rendez-vous"
                    >
                      <RendezVousPriseEnCharge
                        id={p.id}
                        pris={p.rendezVousPrisAt !== null}
                        aujourdhuiLocal={aujourdhuiLocal}
                      />
                    </TiroirDeclencheur>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Carte>
    </FournisseurConfirmation>
  );
}
