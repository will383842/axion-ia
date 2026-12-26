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
  signerAction: (input: {
    token: string;
    creneauId: string;
    methode: "canvas" | "confirmation_accessible";
    imageDataUrl?: string;
    nomConfirme?: string;
  }) => Promise<{ ok: true; signatureId: string } | { ok: false; raison: string; message: string }>;
}

export function EmargementForm({
  token,
  stagiaireNom,
  formationIntitule,
  organisme,
  creneaux,
  accessibleAutorise = true,
  signerAction,
}: EmargementFormProps): React.ReactElement {
  const router = useRouter();
  const [ouvert, setOuvert] = useState<string | null>(null);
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
        <h1 className="text-fg text-xl font-semibold">
          Feuille <em className="not-italic">d&apos;émargement</em>
        </h1>
        <p className="text-fg-soft mt-1 text-sm">
          {stagiaireNom} · {formationIntitule}
        </p>
        <p className="text-fg-soft mt-1 text-sm">{organisme}</p>
      </header>

      <p className="text-fg-soft mb-6 text-sm" role="status">
        {restants === 0
          ? "Aucune demi-journée à signer pour le moment."
          : `${restants} demi-journée${restants > 1 ? "s" : ""} à signer.`}
      </p>

      <ul className="flex flex-col gap-4">
        {creneaux.map((c) => (
          <li key={c.id} className="border-border bg-paper rounded-lg border p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-fg font-medium">
                  {c.jourLisible} :{" "}
                  <span className="whitespace-nowrap">{c.demiJourneeLisible}</span>
                </p>
                {/*
                  « Journée » n'est pas un ornement : ces horaires sont ceux de
                  la journée entière, pas de la demi-journée nommée juste
                  au-dessus. Affichés nus, les deux demi-journées d'un même jour
                  portaient la même plage sans que rien ne l'explique.
                */}
                <p className="text-fg-soft text-sm">
                  Journée : {c.horaires}
                  {c.formateurNom !== "" && ` · ${c.formateurNom}`}
                </p>
                {c.horairesDemiJournee !== undefined && (
                  <p className="text-fg-soft text-sm">
                    Signature ouverte pendant la demi-journée : {c.horairesDemiJournee}
                  </p>
                )}
              </div>

              {c.etat === "deja_signe" && (
                <span className="text-sm font-medium text-green-700">Signé</span>
              )}
              {c.etat === "pas_encore_commence" && (
                <span className="text-fg-soft text-sm">Pas encore commencé</span>
              )}
              {c.etat === "clos" && (
                <span className="text-fg-soft text-sm">
                  Terminée, signature fermée. Prévenez votre organisme.
                </span>
              )}
              {c.etat === "signable" && ouvert !== c.id && (
                <button
                  type="button"
                  onClick={() => ouvrir(c.id)}
                  className="bg-terracotta rounded-md px-4 py-2 text-sm font-medium text-white"
                >
                  Signer
                </button>
              )}
            </div>

            {ouvert === c.id && (
              <div className="border-border mt-4 border-t pt-4">
                <div className="text-fg-soft mb-4 flex flex-col gap-2 text-xs">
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
                        className="border-border-field rounded-md border px-3 py-2"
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

                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => envoyer(c.id)}
                    disabled={!pretASigner || isPending}
                    className="bg-terracotta rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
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
