"use client";
// use-client: pavé de signature + bascule de modalité + Server Action.
/**
 * EmargementForm — signature d'une demi-journée par le stagiaire.
 *
 * Deux modalités, et la seconde n'est pas un lot de consolation :
 *
 * · **Tracé** — au doigt, à la souris ou au pavé tactile.
 * · **Confirmation accessible** — case à cocher + saisie du nom. C'est le SEUL
 *   chemin utilisable au clavier et au lecteur d'écran : un canvas n'en offre
 *   aucun. Elle sert aussi à qui n'a qu'un ordinateur sans écran tactile, et
 *   elle vaut preuve d'adaptation au titre de l'indicateur 26.
 *
 * Ni l'une ni l'autre n'est proposée pour une demi-journée qui n'a pas commencé :
 * le serveur refuserait, et l'écran doit dire pourquoi plutôt que de laisser
 * essayer.
 */

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SignaturePad } from "./SignaturePad";
// 🔴 2026-08-24 — la phrase d'attestation était codée en dur ici. Ce que le
//    stagiaire coche fait partie de ce qu'il atteste, donc du texte que
//    `mentionVersion` identifie : elle doit vivre dans le module versionné,
//    sinon on peut la réécrire sans que la version bouge.
import { CASE_ATTESTATION_STAGIAIRE_SOI } from "@/server/qualiopi/emargement/mentions";

export interface CreneauAffiche {
  id: string;
  jourLisible: string;
  demiJourneeLisible: string;
  horaires: string;
  formateurNom: string;
  /** `clos` : QNC L06, la demi-journée est terminée et le lien ne la signe plus. */
  etat: "signable" | "deja_signe" | "pas_encore_commence" | "clos";
  /** QNC L06 — horaires de la DEMI-JOURNÉE, quand le lien ne s'ouvre que pendant elle. */
  horairesDemiJournee?: string;
  /** Mentions propres À CE créneau — jamais celles d'un autre. */
  mentions: string[];
}

export interface EmargementFormProps {
  token: string;
  stagiaireNom: string;
  formationIntitule: string;
  organisme: string;
  creneaux: CreneauAffiche[];
  /**
   * QNC L06 — la signature « nom tapé » est-elle proposée ? Faux quand
   * l'émargement par demi-journée la réserve aux personnes qui ont une
   * adaptation. Absent = proposée, comme avant.
   */
  accessibleAutorise?: boolean;
  /**
   * Habillage 2027 : étiquettes d'état et demi-journée ouverte d'avance s'il n'en reste qu'une. AFFICHAGE seulement :
   * mentions, tracé et données envoyées sont les mêmes. Absent = la page actuelle, inchangée.
   */
  v2027?: boolean;
  signerAction: (input: {
    token: string;
    creneauId: string;
    methode: "canvas" | "confirmation_accessible";
    imageDataUrl?: string;
    nomConfirme?: string;
  }) => Promise<{ ok: true; signatureId: string } | { ok: false; raison: string; message: string }>;
}

/** Étiquettes d'état de la maquette 2027 ; l'état lui-même vient de la page. Icônes : sprite du châssis. */
const ETIQUETTES_2027: Record<
  CreneauAffiche["etat"],
  { ton: string; icone: string; libelle: string }
> = {
  deja_signe: { ton: "ok", icone: "ok", libelle: "Signée" },
  signable: { ton: "att", icone: "clock", libelle: "À signer" },
  clos: { ton: "att", icone: "lock", libelle: "Fermée" },
  pas_encore_commence: { ton: "neu", icone: "info", libelle: "Pas encore commencé" },
};

function Etiquette2027({ etat }: { etat: CreneauAffiche["etat"] }): React.ReactElement {
  const { ton, icone, libelle } = ETIQUETTES_2027[etat];
  return (
    <span className={`tag ${ton}`}>
      <svg className="i" aria-hidden="true" focusable="false">
        <use href={`#i-${icone}`} />
      </svg>
      {libelle}
    </span>
  );
}

export function EmargementForm({
  token,
  stagiaireNom,
  formationIntitule,
  organisme,
  creneaux,
  accessibleAutorise = true,
  v2027 = false,
  signerAction,
}: EmargementFormProps): React.ReactElement {
  const router = useRouter();
  // Ouverte d'avance seulement s'il n'y a pas de choix à faire : avec plusieurs demi-journées à signer, une personne
  // absente à la première signerait une présence fausse sans avoir choisi la ligne.
  const [ouvert, setOuvert] = useState<string | null>(() => {
    const aSigner = creneaux.filter((c) => c.etat === "signable");
    return v2027 && aSigner.length === 1 ? aSigner[0]!.id : null;
  });
  const [accessible, setAccessible] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [nom, setNom] = useState("");
  const [atteste, setAtteste] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function reinitialiser() {
    setImage(null);
    setNom("");
    setAtteste(false);
    setErreur(null);
  }

  function ouvrir(id: string) {
    reinitialiser();
    setAccessible(false);
    setOuvert(id);
  }

  const pretASigner = accessible ? atteste && nom.trim() !== "" : image !== null;

  function envoyer(creneauId: string) {
    setErreur(null);
    startTransition(async () => {
      const r = await signerAction({
        token,
        creneauId,
        methode: accessible ? "confirmation_accessible" : "canvas",
        ...(accessible ? { nomConfirme: nom } : { imageDataUrl: image ?? "" }),
      });
      if (!r.ok) {
        setErreur(r.message);
        return;
      }
      setOuvert(null);
      reinitialiser();
      router.refresh();
    });
  }

  const restants = creneaux.filter((c) => c.etat === "signable").length;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-gray-900">
          Feuille d&apos;<em className="not-italic">émargement</em>
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          {stagiaireNom} · {formationIntitule}
        </p>
        <p className="mt-1 text-sm text-gray-600">{organisme}</p>
      </header>

      <p className="mb-6 text-sm text-gray-700" role="status">
        {restants === 0
          ? "Aucune demi-journée à signer pour le moment."
          : `${restants} demi-journée${restants > 1 ? "s" : ""} à signer.`}
      </p>

      <ul className="flex flex-col gap-4">
        {creneaux.map((c) => (
          <li
            key={c.id}
            className="rounded-lg border border-gray-200 bg-white p-4"
            {...(v2027 && ouvert === c.id ? { "data-ouvert": "" } : {})}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="font-medium text-gray-900">
                  {c.jourLisible}, <span className="whitespace-nowrap">{c.demiJourneeLisible}</span>
                </p>
                {/*
                  « Journée » n'est pas un ornement : ces horaires sont ceux de
                  la journée entière, pas de la demi-journée nommée juste
                  au-dessus. Affichés nus, les deux demi-journées d'un même jour
                  portaient la même plage sans que rien ne l'explique.
                */}
                <p className="text-sm text-gray-600">
                  Journée : {c.horaires}
                  {c.formateurNom !== "" && ` · ${c.formateurNom}`}
                </p>
                {c.horairesDemiJournee !== undefined && (
                  <p className="text-sm text-gray-600">
                    Signature ouverte pendant la demi-journée : {c.horairesDemiJournee}
                  </p>
                )}
                {v2027 && c.etat === "clos" && (
                  <p className="text-sm text-gray-600">
                    Cette demi-journée est terminée. Écrivez-nous pour la régulariser.
                  </p>
                )}
              </div>

              {v2027 && <Etiquette2027 etat={c.etat} />}
              {!v2027 && c.etat === "deja_signe" && (
                <span className="text-sm font-medium text-green-700">Signé</span>
              )}
              {!v2027 && c.etat === "pas_encore_commence" && (
                <span className="text-sm text-gray-500">Pas encore commencé</span>
              )}
              {!v2027 && c.etat === "clos" && (
                <span className="text-sm text-gray-500">
                  Terminée, signature fermée. Prévenez votre organisme.
                </span>
              )}
              {c.etat === "signable" && ouvert !== c.id && (
                <button
                  type="button"
                  onClick={() => ouvrir(c.id)}
                  className="bg-terracotta hover:bg-terracotta-deep rounded-md px-4 py-2 text-sm font-medium text-white"
                >
                  Signer
                </button>
              )}
            </div>

            {ouvert === c.id && (
              <div className="mt-4 border-t border-gray-200 pt-4">
                <div className="mb-4 flex flex-col gap-2 text-xs text-gray-700">
                  {c.mentions.map((m) => (
                    <p key={m.slice(0, 40)}>{m}</p>
                  ))}
                </div>

                {accessible ? (
                  <div className="flex flex-col gap-3">
                    <label className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={atteste}
                        onChange={(e) => setAtteste(e.target.checked)}
                        className="mt-1"
                      />
                      <span>{CASE_ATTESTATION_STAGIAIRE_SOI}</span>
                    </label>

                    <label className="flex flex-col gap-1 text-sm">
                      <span>Saisissez vos prénom et nom</span>
                      <input
                        type="text"
                        value={nom}
                        onChange={(e) => setNom(e.target.value)}
                        autoComplete="name"
                        className="rounded-md border border-gray-400 px-3 py-2"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        setAccessible(false);
                        reinitialiser();
                      }}
                      className="self-start text-sm underline underline-offset-4"
                    >
                      Revenir au tracé
                    </button>
                  </div>
                ) : (
                  <SignaturePad
                    onChange={setImage}
                    onBasculerAccessible={
                      accessibleAutorise
                        ? () => {
                            setAccessible(true);
                            reinitialiser();
                          }
                        : undefined
                    }
                    disabled={isPending}
                    label={`Signature pour ${c.jourLisible}, ${c.demiJourneeLisible}`}
                  />
                )}

                {erreur !== null && (
                  <p role="alert" className="mt-3 text-sm text-red-700">
                    {erreur}
                  </p>
                )}

                {!pretASigner && (
                  <p id={`aide-valider-${c.id}`} className="text-fg-muted mt-3 text-sm">
                    {accessible
                      ? "Pour valider, cochez la case et saisissez vos prénom et nom."
                      : "Pour valider, tracez votre signature dans le cadre."}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => envoyer(c.id)}
                    disabled={!pretASigner || isPending}
                    aria-describedby={!pretASigner ? `aide-valider-${c.id}` : undefined}
                    className="bg-terracotta hover:bg-terracotta-deep rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    {isPending ? "Enregistrement…" : "Valider ma signature"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOuvert(null);
                      reinitialiser();
                    }}
                    disabled={isPending}
                    className="text-sm underline underline-offset-4"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
