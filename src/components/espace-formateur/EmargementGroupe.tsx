"use client";
// use-client: sélection d'un stagiaire + pavé de signature + Server Action.
/**
 * EmargementGroupe — le formateur fait signer son groupe, sur son propre poste.
 *
 * C'est le mode dominant pour l'intra en entreprise : sur site client, le Wi-Fi
 * invité est souvent restreint, les filtres de messagerie bloquent les liens
 * externes, et certains clients interdisent les téléphones personnels. Douze
 * liens individuels, c'est douze façons d'échouer.
 *
 * Le geste réel en salle est : « on est le 10 juin, fin de matinée, je fais
 * signer les douze présents ». L'écran suit donc ce grain — une demi-journée à
 * la fois, la liste du groupe dessous — et non « un stagiaire, toutes ses
 * dates ».
 *
 * ⚠️ Le QR reste le chemin préférable quand les téléphones sont disponibles :
 * douze personnes signent alors EN PARALLÈLE sur leur propre appareil, et
 * l'identification ne repose pas sur le formateur. Cet écran est le repli — mais
 * un repli qui doit marcher, sinon la salle sort sans feuille.
 */

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SignaturePad } from "@/components/portail/SignaturePad";
// 🔴 Les deux phrases d'attestation viennent du module VERSIONNÉ, plus du JSX :
//    ce que le signataire coche fait partie de ce qu'il atteste, donc du texte
//    que `mentionVersion` identifie.
import {
  CASE_ATTESTATION_CONTRESIGNATURE,
  caseAttestationStagiaire,
} from "@/server/qualiopi/emargement/mentions";

export interface LigneGroupeAffichee {
  creneauId: string;
  stagiaireNom: string;
  statut: string;
  etat: "signable" | "deja_signe" | "pas_encore_commence";
}

export interface DemiJourneeAffichee {
  cle: string;
  /** Jour civil `YYYY-MM-DD` — passé tel quel à la contresignature. */
  date: string;
  demiJournee: "matin" | "apres_midi" | "journee";
  jourLisible: string;
  demiJourneeLisible: string;
  horaires: string;
  formateurNom: string;
  commencee: boolean;
  /** Le formateur connecté a-t-il déjà contresigné cette demi-journée ? */
  contresigneeParMoi: boolean;
  /** Texte présenté au STAGIAIRE qui signe sur le poste du formateur. */
  mentions: string[];
  /** Version de `mentions`, transmise avec la signature du stagiaire. */
  mentionVersion: string;
  /**
   * Texte présenté au FORMATEUR qui contresigne.
   *
   * 🔴 2026-08-24 — ce champ n'existait pas : le dialogue de contresignature
   * affichait `mentions`, c'est-à-dire le texte du stagiaire. Le formateur
   * lisait « J'atteste avoir suivi … ». Un seul champ pour deux signataires.
   */
  mentionsContresignature: string[];
  /** Version de `mentionsContresignature`, transmise avec la contresignature. */
  mentionVersionContresignature: string;
  lignes: LigneGroupeAffichee[];
}

export interface EmargementGroupeProps {
  sessionId: string;
  demiJournees: DemiJourneeAffichee[];
  signerAction: (input: {
    sessionId: string;
    creneauId: string;
    // `papier_scanne` : repli de continuité (D11), disponible côté formateur
    // uniquement — le stagiaire, lui, n'a pas de feuille papier à photographier.
    methode: "canvas" | "confirmation_accessible" | "papier_scanne";
    imageDataUrl?: string;
    nomConfirme?: string;
    mentionVersionAffichee: string;
  }) => Promise<{ ok: true; signatureId: string } | { ok: false; raison: string; message: string }>;
  contresignerAction: (input: {
    sessionId: string;
    date: string;
    demiJournee: "matin" | "apres_midi" | "journee";
    methode: "canvas" | "confirmation_accessible" | "papier_scanne";
    imageDataUrl?: string;
    nomConfirme?: string;
    mentionVersionAffichee: string;
  }) => Promise<
    { ok: true; contresignatureId: string } | { ok: false; raison: string; message: string }
  >;
  /**
   * 🔴 ADR 0060 — renseigné quand le dossier de la session est CLOS : faire
   * signer un stagiaire par le formateur est alors une écriture VERROU. Le
   * message remplace le bouton « Faire signer » ; la CONTRESIGNATURE du
   * formateur, elle, reste ouverte (recueil entrant).
   */
  signaturePourStagiaireFermee?: string | null;
  /**
   * Vérification 1, V1-C-10 — `false` pour un formateur indépendant : la feuille
   * papier est reportée, la photo n'est pas proposée pour SA contresignature (le
   * serveur la refuse aussi). Absent : proposée, comme avant.
   */
  contresignaturePapierPossible?: boolean;
}

/**
 * Les horaires transmis sont ceux de la JOURNÉE entière, même pour une demi-journée :
 * on le dit, au format français (« horaires du jour : 9 h 00–17 h 00 »).
 */
function horairesLisibles(d: DemiJourneeAffichee): string {
  const heures = d.horaires.replace(
    /\b(\d{1,2}):(\d{2})\b/g,
    (_, h: string, m: string) => `${Number(h)}\u00a0h\u00a0${m}`,
  );
  return d.demiJournee === "journee" ? heures : `horaires du jour : ${heures}`;
}

export function EmargementGroupe({
  sessionId,
  demiJournees,
  signerAction,
  contresignerAction,
  signaturePourStagiaireFermee = null,
  contresignaturePapierPossible = true,
}: EmargementGroupeProps): React.ReactElement {
  const router = useRouter();
  // La première demi-journée commencée et incomplète : c'est celle sur laquelle
  // le formateur travaille, inutile de la lui faire chercher.
  const [ouverte, setOuverte] = useState<string | null>(
    () =>
      demiJournees.find((d) => d.commencee && d.lignes.some((l) => l.etat === "signable"))?.cle ??
      null,
  );
  const [signataire, setSignataire] = useState<LigneGroupeAffichee | null>(null);
  // La demi-journée dont relève le signataire courant : c'est elle qui porte les
  // mentions à afficher, jamais celles d'une autre.
  // Texte ET version ensemble : la version envoyée est celle du texte resté à l'écran.
  const [mention, setMention] = useState<{ textes: string[]; version: string } | null>(null);
  const [atteste, setAtteste] = useState(false);
  const [mode, setMode] = useState<"trace" | "accessible" | "papier">("trace");
  const [image, setImage] = useState<string | null>(null);
  const [nom, setNom] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const titreSignature = useRef<HTMLParagraphElement>(null);

  // Le cadre de signature s'ouvre sous toutes les demi-journées, donc hors de
  // l'écran sur un téléphone : on y mène la personne, lecteur d'écran compris.
  const creneauOuvert = signataire?.creneauId ?? null;
  useEffect(() => {
    if (creneauOuvert === null) return;
    titreSignature.current?.focus({ preventScroll: true });
    titreSignature.current?.scrollIntoView?.({ block: "start" });
  }, [creneauOuvert]);

  function fermer() {
    setSignataire(null);
    setMention(null);
    setAtteste(false);
    setMode("trace");
    setImage(null);
    setNom("");
    setErreur(null);
  }

  // L'attestation est exigée dans TOUTES les modalités : c'est elle qui donne
  // son sens à la signature, pas le tracé.
  const pret = atteste && (mode === "accessible" ? nom.trim() !== "" : image !== null);

  /**
   * Convertit la photo en data-URL.
   *
   * Le plafond côté serveur est de 2 Mio DÉCODÉS ; on refuse ici au-delà pour
   * éviter d'envoyer inutilement plusieurs mégaoctets depuis un réseau de
   * chantier, et pour dire pourquoi plutôt que de laisser échouer l'envoi.
   */
  async function chargerPhoto(fichier: File | null) {
    setErreur(null);
    setImage(null);
    if (fichier === null) return;
    if (fichier.size > 2 * 1024 * 1024) {
      setErreur("Photo trop lourde (2 Mo maximum). Réduisez la définition de l'appareil photo.");
      return;
    }
    const lecteur = new FileReader();
    lecteur.onload = () => setImage(typeof lecteur.result === "string" ? lecteur.result : null);
    lecteur.onerror = () => setErreur("Photo illisible. Réessayez.");
    lecteur.readAsDataURL(fichier);
  }

  function envoyer() {
    if (signataire === null || mention === null) return;
    setErreur(null);
    startTransition(async () => {
      const r = await signerAction({
        sessionId,
        creneauId: signataire.creneauId,
        methode:
          mode === "accessible"
            ? "confirmation_accessible"
            : mode === "papier"
              ? "papier_scanne"
              : "canvas",
        ...(mode === "accessible" ? { nomConfirme: nom } : { imageDataUrl: image ?? "" }),
        mentionVersionAffichee: mention.version,
      });
      if (!r.ok) {
        setErreur(r.message);
        return;
      }
      fermer();
      router.refresh();
    });
  }

  if (demiJournees.length === 0) {
    return (
      <p className="efb-t text-sm text-neutral-600">
        Aucune demi-journée à émarger. Les journées de cette session doivent d&apos;abord être
        déclarées, avec leurs horaires réels.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {signaturePourStagiaireFermee !== null && (
        <p
          role="status"
          className="efb-t rounded-md border border-neutral-300 bg-neutral-50 p-3 text-sm text-neutral-700"
        >
          {signaturePourStagiaireFermee}
        </p>
      )}
      {demiJournees.map((d) => {
        const restants = d.lignes.filter((l) => l.etat === "signable").length;
        const signes = d.lignes.filter((l) => l.etat === "deja_signe").length;
        const estOuverte = ouverte === d.cle;

        return (
          <section key={d.cle} className="efb-carte rounded-lg border border-neutral-300 bg-white">
            <button
              type="button"
              onClick={() => {
                setOuverte(estOuverte ? null : d.cle);
                fermer();
              }}
              aria-expanded={estOuverte}
              className="flex w-full flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-left"
            >
              <span>
                <span className="font-medium text-neutral-900">
                  {d.jourLisible}, {d.demiJourneeLisible}
                </span>
                <span className="efb-t ml-2 text-sm text-neutral-600">
                  {horairesLisibles(d)}
                  {d.formateurNom !== "" && ` · ${d.formateurNom}`}
                </span>
              </span>
              <span className="efb-t text-sm text-neutral-700">
                {signes}/{d.lignes.length} signé{signes > 1 ? "s" : ""}
                {!d.commencee && " · pas encore commencé"}
                {d.contresigneeParMoi && " · contresigné"}
              </span>
            </button>

            {estOuverte && (
              <ul className="border-t border-neutral-200">
                {d.lignes.map((l) => (
                  <li
                    key={l.creneauId}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 px-4 py-3 last:border-b-0"
                  >
                    <span className="text-neutral-900">
                      {l.stagiaireNom}
                      {l.statut === "abandon" && (
                        <span className="efb-t ml-2 text-sm text-neutral-500">(abandon)</span>
                      )}
                    </span>

                    {l.etat === "deja_signe" && (
                      <span className="efb-t text-sm font-medium text-green-700">Signé</span>
                    )}
                    {l.etat === "pas_encore_commence" && (
                      <span className="efb-t text-sm text-neutral-500">Pas encore commencé</span>
                    )}
                    {l.etat === "signable" && signaturePourStagiaireFermee !== null && (
                      <span className="efb-t text-sm text-neutral-500">Non signé</span>
                    )}
                    {l.etat === "signable" &&
                      signaturePourStagiaireFermee === null &&
                      (signataire?.creneauId === l.creneauId ? (
                        <span className="efb-t text-sm text-neutral-500">Signature en cours…</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            fermer();
                            setSignataire(l);
                            setMention({ textes: d.mentions, version: d.mentionVersion });
                          }}
                          className="efb-t rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white"
                        >
                          Faire signer
                        </button>
                      ))}
                  </li>
                ))}

                {restants === 0 && (
                  <li className="efb-t px-4 py-3 text-sm text-neutral-600">
                    Tout le groupe a signé cette demi-journée.
                  </li>
                )}

                {/* 🔴 Contresignature du formateur — exigée EN PLUS des signatures
                    stagiaires (CAA Nantes 20/04/2021). Sans elle, la feuille est
                    insuffisamment probante. Découplée de la paie (décision D10). */}
                <li className="border-t border-neutral-200 px-4 py-3">
                  <ContresignatureControl
                    sessionId={sessionId}
                    demiJournee={d}
                    contresignerAction={contresignerAction}
                    papierPossible={contresignaturePapierPossible}
                  />
                </li>
              </ul>
            )}
          </section>
        );
      })}

      {signataire !== null && signaturePourStagiaireFermee === null && (
        <div
          role="dialog"
          aria-label={`Signature de ${signataire.stagiaireNom}`}
          className="efb-carte rounded-lg border border-neutral-900 bg-white p-4"
        >
          <p
            ref={titreSignature}
            tabIndex={-1}
            className="mb-3 scroll-mt-40 font-medium text-neutral-900"
          >
            Passez l&apos;appareil à {signataire.stagiaireNom}
          </p>

          {/* 🔴 Les mentions étaient absentes de cet écran, alors que la base
              enregistre `mentionVersion` : elle affirmait un texte que personne
              n'avait jamais vu. L'information RGPD (art. 13) est due au moment
              où l'on collecte le tracé et les empreintes d'IP et de navigateur. */}
          <div className="efb-tp mb-4 flex flex-col gap-2 text-xs text-neutral-700">
            {mention?.textes.map((m) => (
              <p key={m.slice(0, 40)}>{m}</p>
            ))}
          </div>

          <label className="efb-t mb-3 flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={atteste}
              onChange={(e) => setAtteste(e.target.checked)}
              className="mt-1"
            />
            <span>{caseAttestationStagiaire(signataire.stagiaireNom)}</span>
          </label>

          {mode === "accessible" && (
            <label className="efb-t flex flex-col gap-1 text-sm">
              <span>{signataire.stagiaireNom} saisit ses prénom et nom</span>
              <input
                type="text"
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                autoComplete="off"
                className="efb-champ rounded-md border border-neutral-400 px-3 py-2"
              />
            </label>
          )}

          {mode === "papier" && (
            <div className="flex flex-col gap-2">
              <label className="efb-t flex flex-col gap-1 text-sm">
                <span>Photo de la feuille signée</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  capture="environment"
                  onChange={(e) => void chargerPhoto(e.target.files?.[0] ?? null)}
                  className="efb-champ efb-t text-sm"
                />
              </label>
              <p className="efb-tp text-xs text-neutral-600">
                Cadrez la signature de {signataire.stagiaireNom}. Seule l&apos;image est conservée ;
                elle est ré-encodée à l&apos;enregistrement, sans aucune métadonnée.
              </p>
              {image !== null && (
                <p role="status" className="efb-t text-sm text-green-700">
                  Photo prête à être enregistrée.
                </p>
              )}
            </div>
          )}

          {mode === "trace" && (
            <SignaturePad
              onChange={setImage}
              onBasculerAccessible={() => {
                setMode("accessible");
                setImage(null);
              }}
              disabled={isPending}
              label={`Signature de ${signataire.stagiaireNom}`}
            />
          )}

          {/* Repli de continuité (décision D11). ⚠️ Aucun texte n'impose ce
              repli : il se justifie comme continuité de service et de preuve,
              jamais comme une obligation juridique. Mais sur un site client sans
              réseau, c'est le seul mode qui marche — et une salle qui sort sans
              feuille est un problème bien réel. */}
          <div className="efb-t mt-3 flex flex-wrap gap-4 text-sm">
            {mode !== "trace" && (
              <button
                type="button"
                onClick={() => {
                  setMode("trace");
                  setImage(null);
                }}
                className="underline underline-offset-4"
              >
                Revenir au tracé
              </button>
            )}
            {mode !== "papier" && (
              <button
                type="button"
                onClick={() => {
                  setMode("papier");
                  setImage(null);
                  setNom("");
                }}
                className="underline underline-offset-4"
              >
                Photographier une feuille papier
              </button>
            )}
          </div>

          {erreur !== null && (
            <p role="alert" className="efb-t mt-3 text-sm text-red-700">
              {erreur}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={envoyer}
              disabled={!pret || isPending}
              className="efb-t rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {isPending ? "Enregistrement…" : "Valider la signature"}
            </button>
            <button
              type="button"
              onClick={fermer}
              disabled={isPending}
              className="efb-t text-sm underline underline-offset-4"
            >
              Annuler
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Contresignature d'UNE demi-journée par le formateur connecté.
 *
 * Autonome — son propre état de signature, pour ne pas se mêler du flux
 * stagiaire. Trois modalités comme côté stagiaire : tracé, saisie accessible
 * (O10, chemin clavier/lecteur d'écran) et photo d'une feuille papier (D11).
 */
function ContresignatureControl({
  sessionId,
  demiJournee,
  contresignerAction,
  papierPossible,
}: {
  sessionId: string;
  demiJournee: DemiJourneeAffichee;
  contresignerAction: EmargementGroupeProps["contresignerAction"];
  papierPossible: boolean;
}): React.ReactElement {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [atteste, setAtteste] = useState(false);
  const [mode, setMode] = useState<"trace" | "accessible" | "papier">("trace");
  const [image, setImage] = useState<string | null>(null);
  const [nom, setNom] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (demiJournee.contresigneeParMoi) {
    return (
      <p role="status" className="efb-t text-sm font-medium text-green-700">
        Vous avez contresigné cette demi-journée.
      </p>
    );
  }

  if (!demiJournee.commencee) {
    return (
      <p className="efb-t text-sm text-neutral-500">
        Vous pourrez contresigner cette demi-journée une fois qu&apos;elle aura commencé.
      </p>
    );
  }

  function reinit() {
    setOuvert(false);
    setAtteste(false);
    setMode("trace");
    setImage(null);
    setNom("");
    setErreur(null);
  }

  async function chargerPhoto(fichier: File | null) {
    setErreur(null);
    setImage(null);
    if (fichier === null) return;
    if (fichier.size > 2 * 1024 * 1024) {
      setErreur("Photo trop lourde (2 Mo maximum). Réduisez la définition de l'appareil photo.");
      return;
    }
    const lecteur = new FileReader();
    lecteur.onload = () => setImage(typeof lecteur.result === "string" ? lecteur.result : null);
    lecteur.onerror = () => setErreur("Photo illisible. Réessayez.");
    lecteur.readAsDataURL(fichier);
  }

  const pret = atteste && (mode === "accessible" ? nom.trim() !== "" : image !== null);

  function envoyer() {
    setErreur(null);
    startTransition(async () => {
      const r = await contresignerAction({
        sessionId,
        date: demiJournee.date,
        demiJournee: demiJournee.demiJournee,
        methode:
          mode === "accessible"
            ? "confirmation_accessible"
            : mode === "papier"
              ? "papier_scanne"
              : "canvas",
        ...(mode === "accessible" ? { nomConfirme: nom } : { imageDataUrl: image ?? "" }),
        mentionVersionAffichee: demiJournee.mentionVersionContresignature,
      });
      if (!r.ok) {
        setErreur(r.message);
        return;
      }
      reinit();
      router.refresh();
    });
  }

  if (!ouvert) {
    return (
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="efb-t rounded-md border border-neutral-900 px-3 py-1.5 text-sm font-medium text-neutral-900"
      >
        Contresigner cette demi-journée (formateur)
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-label={`Contresignature : ${demiJournee.jourLisible} ${demiJournee.demiJourneeLisible}`}
      className="efb-carte rounded-lg border border-neutral-900 bg-white p-4"
    >
      <p className="mb-3 font-medium text-neutral-900">
        Votre contresignature : {demiJournee.jourLisible}{" "}
        {demiJournee.demiJourneeLisible.toLowerCase()}
      </p>

      {/* 🔴 Le texte du FORMATEUR, celui dont le serveur enregistre la version (`cs-…`) :
          jamais `mentions`, qui est celui du stagiaire. */}
      <div className="efb-tp mb-4 flex flex-col gap-2 text-xs text-neutral-700">
        {demiJournee.mentionsContresignature.map((m) => (
          <p key={m.slice(0, 40)}>{m}</p>
        ))}
      </div>

      <label className="efb-t mb-3 flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={atteste}
          onChange={(e) => setAtteste(e.target.checked)}
          className="mt-1"
        />
        <span>{CASE_ATTESTATION_CONTRESIGNATURE}</span>
      </label>

      {mode === "accessible" && (
        <label className="efb-t flex flex-col gap-1 text-sm">
          <span>Saisissez vos prénom et nom</span>
          <input
            type="text"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            autoComplete="off"
            className="efb-champ rounded-md border border-neutral-400 px-3 py-2"
          />
        </label>
      )}

      {mode === "papier" && (
        <div className="flex flex-col gap-2">
          <label className="efb-t flex flex-col gap-1 text-sm">
            <span>Photo de la feuille signée</span>
            <input
              type="file"
              accept="image/png,image/jpeg"
              capture="environment"
              onChange={(e) => void chargerPhoto(e.target.files?.[0] ?? null)}
              className="efb-t text-sm"
            />
          </label>
          {image !== null && (
            <p role="status" className="efb-t text-sm text-green-700">
              Photo prête à être enregistrée.
            </p>
          )}
        </div>
      )}

      {mode === "trace" && (
        <SignaturePad
          onChange={setImage}
          onBasculerAccessible={() => {
            setMode("accessible");
            setImage(null);
          }}
          disabled={isPending}
          label="Votre signature de formateur"
        />
      )}

      <div className="efb-t mt-3 flex flex-wrap gap-4 text-sm">
        {mode !== "trace" && (
          <button
            type="button"
            onClick={() => {
              setMode("trace");
              setImage(null);
            }}
            className="underline underline-offset-4"
          >
            Revenir au tracé
          </button>
        )}
        {papierPossible && mode !== "papier" && (
          <button
            type="button"
            onClick={() => {
              setMode("papier");
              setImage(null);
              setNom("");
            }}
            className="underline underline-offset-4"
          >
            Photographier une feuille papier
          </button>
        )}
      </div>

      {erreur !== null && (
        <p role="alert" className="efb-t mt-3 text-sm text-red-700">
          {erreur}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={envoyer}
          disabled={!pret || isPending}
          className="efb-t rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {isPending ? "Enregistrement…" : "Valider ma contresignature"}
        </button>
        <button
          type="button"
          onClick={reinit}
          disabled={isPending}
          className="efb-t text-sm underline underline-offset-4"
        >
          Annuler
        </button>
      </div>
    </div>
  );
}
