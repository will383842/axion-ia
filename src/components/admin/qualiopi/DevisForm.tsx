"use client";
// use-client: formulaire interactif avec état local (lignes dynamiques, selects, inputs numériques) + useTransition pour createDevisAction + router.push vers la page de détail.

/**
 * DevisForm — Création d&apos;un devis commercial formation.
 *
 * - Sélection du client (liste CRM).
 * - Lignes : designation / quantité / prixUnitaireHtCents / offre catalogue.
 * - Choisir une offre renseigne l'intitulé ET le PU HT depuis pricing.ts (SSOT),
 *   sauf quand aucun prix FERME n'est dérivable (offre « sur devis », fourchette,
 *   prix « à partir de », paliers d'effectif) : on ne pré-remplit RIEN, jamais 0.
 * - Mention TVA affichée en lecture seule, dérivée de `qualiopi.regime_tva`.
 * - Date de validité auto (+30 j) — affiché en informatif.
 * - Appelle `createDevisAction` puis redirige vers `/[basePath]/[id]`.
 */

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createDevisAction, lireBandeauAttributionAction } from "@/server/actions/qualiopi/devis";
import { creerDevisFormulesAction } from "@/server/actions/qualiopi/devis-formules";
import {
  construireOffre,
  saisieVide,
  type SaisieFormules,
  type TexteCopie,
} from "@/components/admin/qualiopi/devis-formules/saisie";
import { DevisFormulesPanel } from "./DevisFormulesPanel";
import { BandeauAttributionPartners } from "./BandeauAttributionPartners";
import type { LigneFormulaire } from "./devis-edition-lignes";
import {
  avecGarantieJourneeIa,
  CONDITIONS_PARTICULIERES_LIGNES_MAX,
  CONDITIONS_PARTICULIERES_MAX,
  MESSAGE_CONDITIONS_PARTICULIERES_LIGNES,
  motsSensiblesTrouves,
  nombreDeLignes,
  normaliserConditionsParticulieres,
} from "@/server/qualiopi/devis/conditions-particulieres";
import type { ActiviteFacturation } from "../../../../prisma/generated/client";

// ─────────────────────────────────────────────────────────────────────────────
// Types props
// ─────────────────────────────────────────────────────────────────────────────

export interface ClientOption {
  id: string;
  numero: string;
  raisonSociale: string;
}

export interface OffreOption {
  /** Vrai `tier_id` pricing.ts — `null` pour les offres du catalogue V2. */
  tierId: string | null;
  code: string;
  titreFr: string;
  prixLabelFr: string;
  /**
   * PU HT en centimes, pré-résolu par le serveur. `null` = aucun montant ferme :
   * on ne pré-remplit RIEN plutôt que d'écrire 0 — un 0 pré-rempli part en
   * signature sans que personne ne le voie.
   */
  prixHtCents: number | null;
  /** Rappel effectif + frais, dérivé de l'offre côté serveur — jamais en dur. */
  noteDevisFr: string;
}

export interface DevisFormProps {
  clients: ClientOption[];
  offres: OffreOption[];
  /** Chemin base admin pour la redirection : /fr/admin-xxx/qualiopi/devis */
  basePath: string;
  /**
   * Activités proposées, libellés compris — construites par la page serveur
   * depuis `ACTIVITE_LABELS`. Passées en props plutôt qu'importées : le module
   * `facture-libre-pur` (et le périmètre Qualiopi qu'il évalue au chargement)
   * n'entre pas dans le JavaScript client (cliquet du poids de la console).
   */
  activites: ReadonlyArray<{ value: ActiviteFacturation; label: string }>;
  /** Client pré-sélectionné (searchParam `clientId` — lien depuis /qualiopi/entrees). */
  defaultClientId?: string;
  /**
   * Chantier visio (PR 7) : devis ouvert depuis un PROJET. Seul le lien
   * `projet_devis` en découle ; aucun champ n'est pré-rempli (décision de Will
   * du 29/09) — l'aide « Ce que le client a dit » s'affiche À CÔTÉ, en lecture.
   */
  projetId?: string;
  /**
   * Mode « formules » : fourni par la page SEULEMENT quand l'interrupteur
   * `qualiopi.devis_formules.actif` est allumé. Absent = formulaire inchangé.
   */
  formules?: { textes: TexteCopie[]; tvaStandardPct: number };
  /**
   * Mode ÉDITION d'un brouillon classique (écran `/corriger`). Absent = écran de création,
   * inchangé. Présent : client verrouillé, mode formules masqué, l'enregistrement appelle
   * `modifierDevisClassiqueBrouillonAction` (jamais `createDevisAction`).
   */
  edition?: {
    devisId: string;
    /** `updatedAt` (ISO) lu au chargement : la version que l'on croit modifier. */
    attenduMajLe: string;
    lignes: LigneFormulaire[];
    activite: ActiviteFacturation | null;
    /** Référence client : non éditable ici, transmise à l'identique. */
    refClient: string | null;
    /** Conditions particulières enregistrées (pré-remplissage) ; `null` = aucune. */
    conditionsParticulieres: string | null;
    /** Colonne `Devis.journeeIa` : la case « Journée IA » (source de vérité). */
    journeeIa?: boolean;
    /** B1 : acompte enregistré (`null` = aucun). */
    acompte?: { pct: number; delaiJours: number } | null;
    /** B1 : offre partenaire enregistrée (prix en euros pour la saisie), `null` = aucune. */
    optionPartenaire?: {
      libelle: string;
      ligneIndex: number;
      prixRemiseHtEuros: number;
      engagements: string[];
      atouts: string[];
    } | null;
    /** B1 : atouts proposés à la création de l'offre, lus côté app (jamais retapés). */
    atoutsParDefaut?: string[];
  };
}

/** Engagements proposés par défaut pour une offre partenaire (modifiables avant enregistrement). */
export const ENGAGEMENTS_PAR_DEFAUT: readonly string[] = [
  "Trois entretiens rapides (questions-réponses, environ 15 minutes) avec des membres de votre équipe, réponses utilisables avec l'accord écrit de chaque personne",
  "Publication sur votre site d'un article invité rédigé par Axion-IA.com, avec un lien vers Axion-IA.com (rel=sponsored)",
];

/** Une entrée par ligne non vide. */
function lignesDeTexte(t: string): string[] {
  return t
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x !== "");
}

// ─────────────────────────────────────────────────────────────────────────────
// Types internes
// ─────────────────────────────────────────────────────────────────────────────

interface Ligne {
  designation: string;
  quantite: string;
  prixUnitaireHtCents: string;
  /**
   * Vrai `tier_id` pricing.ts, "" sinon.
   *
   * Avant ce correctif le <select> émettait `o.tierId ?? o.code` : les offres du
   * catalogue V2 (tier_id NULL, 21 des 26 offres actives) rangeaient donc un
   * CODE dans un champ nommé tierId, et la référence n'était jointe à rien. Les
   * devis déjà émis gardent cette forme — on ne réécrit pas une pièce émise.
   */
  offreTierId: string;
  /** Code AXI-OFF-NNN de l'offre catalogue, "" si aucune. */
  offreCode: string;
  /**
   * Vrai tant que la désignation affichée vient de l'offre, pas de l'admin.
   *
   * Sans ce drapeau les deux comportements possibles sont également faux :
   * écraser toujours efface une désignation tapée à la main ; n'écraser jamais
   * fige le titre de la PREMIÈRE offre choisie, et la pièce part au client avec
   * un libellé qui ne correspond plus à la référence portée sur la même ligne.
   */
  designationDepuisOffre: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function emptyLigne(): Ligne {
  return {
    designation: "",
    quantite: "1",
    prixUnitaireHtCents: "0",
    offreTierId: "",
    offreCode: "",
    designationDepuisOffre: false,
  };
}

/**
 * Rappel dérivé de l'offre sélectionnée — le texte vient du serveur.
 *
 * Aucune logique ici, volontairement : ce qu'il faut dire dépend de l'effectif
 * couvert (prix par groupe vs journée 1-to-1) et du régime de frais, deux
 * choses qui ne se lisent que dans pricing.ts.
 */
function NoteOffre({ offre }: { offre: OffreOption | undefined }): React.ReactElement | null {
  if (offre === undefined) return null;
  return (
    <p className="mt-[var(--space-admin-1)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
      {offre.noteDevisFr}
    </p>
  );
}

function formatEur(cents: number): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

function totalHtCents(lignes: Ligne[]): number {
  return lignes.reduce((acc, l) => {
    const q = parseFloat(l.quantite) || 0;
    const p = parseInt(l.prixUnitaireHtCents, 10) || 0;
    return acc + Math.round(q * p);
  }, 0);
}

// ─────────────────────────────────────────────────────────────────────────────
// Composant
// ─────────────────────────────────────────────────────────────────────────────

export function DevisForm({
  clients,
  offres,
  activites,
  basePath,
  defaultClientId,
  projetId,
  formules,
  edition,
}: DevisFormProps): React.ReactElement {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [clientId, setClientId] = useState<string>(defaultClientId ?? "");
  // INT-T07-A : le bandeau d'attribution d'Axion Partners du client choisi, décidé au serveur.
  // L'état garde le client auquel le texte se rapporte : un texte d'un autre client ne s'affiche pas.
  const [bandeau, setBandeau] = useState<{ clientId: string; texte: string | null } | null>(null);
  useEffect(() => {
    if (clientId === "") return;
    let actif = true;
    lireBandeauAttributionAction(clientId).then(
      (texte) => {
        if (actif) setBandeau({ clientId, texte });
      },
      () => {
        if (actif) setBandeau({ clientId, texte: null });
      },
    );
    return () => {
      actif = false;
    };
  }, [clientId]);
  const bandeauAffiche = bandeau !== null && bandeau.clientId === clientId ? bandeau.texte : null;
  const [lignes, setLignes] = useState<Ligne[]>(
    edition !== undefined ? edition.lignes : [emptyLigne()],
  );
  // 🔴 L'ACTIVITÉ n'était pas demandée, et son absence cassait TROIS choses :
  //   · `genererFactureDepuisDevisAction` REFUSE un devis sans activité — la
  //     chaîne devis → facture était rompue à son maillon central ;
  //   · `normaliserLignesPourActivite` ne s'appliquait pas, donc la règle
  //     d'exonération 261-4-4° (réservée à formation et 1-to-1) n'était pas
  //     opposée aux lignes d'un audit ou d'un site web ;
  //   · le PDF n'affichait pas `activiteLabel`.
  // L'action l'acceptait depuis toujours ; seul le formulaire ne la posait pas.
  const [activite, setActivite] = useState<ActiviteFacturation | "">(edition?.activite ?? "");
  // Conditions particulières (devis classique) : texte simple, imprimé tel quel sur le devis.
  // Journée IA : la colonne fait foi ; le paragraphe imprimé est retiré du champ libre (le
  // serveur le remet à l'enregistrement), pour qu'il ne s'affiche pas deux fois.
  const [journeeIa, setJourneeIa] = useState(edition?.journeeIa === true);
  const [conditionsParticulieres, setConditionsParticulieres] = useState(
    edition?.journeeIa === true
      ? (avecGarantieJourneeIa(edition.conditionsParticulieres, false) ?? "")
      : (edition?.conditionsParticulieres ?? ""),
  );
  const motsSensibles = motsSensiblesTrouves(conditionsParticulieres);

  // B1 — paiement (acompte à la signature) et offre partenaire : mode correction seulement.
  const [acompteActif, setAcompteActif] = useState(edition?.acompte != null);
  const [acomptePct, setAcomptePct] = useState(String(edition?.acompte?.pct ?? 40));
  const [acompteDelai, setAcompteDelai] = useState(String(edition?.acompte?.delaiJours ?? 8));
  const [optionActive, setOptionActive] = useState(edition?.optionPartenaire != null);
  const [optionLibelle, setOptionLibelle] = useState(edition?.optionPartenaire?.libelle ?? "");
  const [optionPrix, setOptionPrix] = useState(
    edition?.optionPartenaire ? String(edition.optionPartenaire.prixRemiseHtEuros) : "",
  );
  const [optionLigne, setOptionLigne] = useState(edition?.optionPartenaire?.ligneIndex ?? 0);
  const [optionEngagements, setOptionEngagements] = useState(
    (edition?.optionPartenaire?.engagements ?? ENGAGEMENTS_PAR_DEFAUT).join("\n"),
  );
  // Atouts : pré-remplis depuis le contenu de l'app, puis figés avec l'offre (jamais retapés).
  const [optionAtouts, setOptionAtouts] = useState(
    (edition?.optionPartenaire?.atouts ?? edition?.atoutsParDefaut ?? []).join("\n"),
  );

  // Mode formules (interrupteur allumé seulement) : activité implémentation ou site web.
  const [modeFormules, setModeFormules] = useState(false);
  const [saisieFormules, setSaisieFormules] = useState<SaisieFormules>(() =>
    saisieVide(formules?.tvaStandardPct),
  );

  const total = totalHtCents(lignes);

  // ── Lignes helpers ──

  function updateLigne<K extends keyof Ligne>(idx: number, key: K, value: Ligne[K]) {
    setLignes((prev) => prev.map((l, i) => (i === idx ? { ...l, [key]: value } : l)));
  }

  /**
   * Saisie manuelle de la désignation : elle prend la main sur l'offre.
   *
   * `updateLigne` ne peut pas servir ici — il est MONO-CHAMP par construction,
   * et c'est exactement ce qui empêchait le <select> d'écrire autre chose que
   * l'identifiant de l'offre.
   */
  function setDesignation(idx: number, value: string) {
    setLignes((prev) =>
      prev.map((l, i) =>
        i === idx ? { ...l, designation: value, designationDepuisOffre: false } : l,
      ),
    );
  }

  /**
   * Sélection d'une offre : écrit la référence, l'intitulé ET le prix d'un coup.
   *
   * Les deux gardes ci-dessous ne sont pas cosmétiques, ne pas les simplifier :
   *  - on ne recolle JAMAIS 0 par-dessus un chiffrage existant quand l'offre n'a
   *    pas de prix ferme (`prixHtCents === null`) ;
   *  - on ne remplace la désignation que si elle est vide OU si elle vient
   *    elle-même d'une offre (cf. `designationDepuisOffre`), sinon un admin qui
   *    choisit l'offre après avoir rédigé voit son travail effacé sans un mot.
   */
  function selectOffre(idx: number, code: string) {
    const offre = offres.find((o) => o.code === code);
    setLignes((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        if (offre === undefined) {
          // « — Aucune — » : on relâche la référence, jamais les montants déjà
          // affichés (l'admin peut vouloir garder un chiffrage hors catalogue).
          return { ...l, offreCode: "", offreTierId: "", designationDepuisOffre: false };
        }
        const reprendreLeTitre = l.designation.trim() === "" || l.designationDepuisOffre;
        return {
          ...l,
          offreCode: offre.code,
          offreTierId: offre.tierId ?? "",
          designation: reprendreLeTitre ? offre.titreFr : l.designation,
          designationDepuisOffre: reprendreLeTitre,
          prixUnitaireHtCents:
            offre.prixHtCents !== null ? String(offre.prixHtCents) : l.prixUnitaireHtCents,
        };
      }),
    );
  }

  function addLigne() {
    setLignes((prev) => [...prev, emptyLigne()]);
  }

  function removeLigne(idx: number) {
    setLignes((prev) => prev.filter((_, i) => i !== idx));
  }

  // ── Soumission ──

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!clientId) {
      setError("Veuillez sélectionner un client.");
      return;
    }

    if (modeFormules && formules !== undefined) {
      if (activite !== "implementation" && activite !== "site_web") {
        setError("Le devis à formules s'applique aux activités implémentation et site web.");
        return;
      }
      const offre = construireOffre(saisieFormules, formules.textes);
      if (!offre.ok) {
        setError(offre.erreurs.join(" · "));
        return;
      }
      const acteurActivite = activite;
      startTransition(async () => {
        const r = await creerDevisFormulesAction({
          clientId,
          offre: offre.offre,
          activite: acteurActivite,
          // Même garde que le devis classique : le lien n'est posé que si le client choisi
          // est celui du projet (l'action le revérifie côté serveur).
          ...(projetId !== undefined && clientId === defaultClientId ? { projetId } : {}),
        });
        if ("error" in r) setError(r.error);
        else router.push(`${basePath}/${r.data.id}`);
      });
      return;
    }

    const parsedLignes = lignes.map((l) => ({
      designation: l.designation.trim(),
      quantite: parseFloat(l.quantite) || 0,
      prixUnitaireHtCents: parseInt(l.prixUnitaireHtCents, 10) || 0,
      // Deux références distinctes, volontairement : `offreCode` identifie
      // TOUTES les offres, `offreTierId` n'est renseigné que pour les quelques
      // offres legacy qui ont un vrai tier pricing.ts. Aucun taux de TVA n'est
      // transmis ici — il se dérive du régime configuré, en aval.
      ...(l.offreTierId !== "" ? { offreTierId: l.offreTierId } : {}),
      ...(l.offreCode !== "" ? { offreCode: l.offreCode } : {}),
    }));

    if (parsedLignes.some((l) => !l.designation || l.quantite <= 0)) {
      setError("Chaque ligne doit avoir une désignation et une quantité positive.");
      return;
    }

    // Une ligne offerte à 0 € reste légitime ; un devis dont le TOTAL est nul,
    // non. Le cas arrive sans faute de frappe : les offres sans prix ferme
    // (« Sur demande », « Séminaire IA », toutes deux actives) ne pré-remplissent
    // aucun prix, et rien en aval ne s'en apercevait — le PDF partait, DocuSeal
    // ouvrait une signature, et le client recevait une offre ferme à zéro euro.
    if (total <= 0) {
      setError(
        // Le total calculé du devis en cours de saisie, pas un tarif.
        "Devis à 0,00 € HT : chiffrez au moins une ligne (une offre sans prix ferme ne pré-remplit aucun montant).", // price-exempt
      );
      return;
    }

    // Même contrôle que le serveur, sur le texte NORMALISÉ (le serveur le refuserait de toute façon).
    const texteNormalise = normaliserConditionsParticulieres(conditionsParticulieres);
    // Ce qui sera imprimé : le texte saisi PLUS le paragraphe de la garantie quand la case est cochée.
    const texteImprime = avecGarantieJourneeIa(texteNormalise, journeeIa);
    if (
      texteImprime !== null &&
      (texteImprime.length > CONDITIONS_PARTICULIERES_MAX ||
        nombreDeLignes(texteImprime) > CONDITIONS_PARTICULIERES_LIGNES_MAX)
    ) {
      setError(
        texteImprime.length > CONDITIONS_PARTICULIERES_MAX
          ? "Les conditions particulières sont trop longues pour y ajouter la garantie de remboursement de la Journée IA (4 000 caractères et 80 lignes au plus)."
          : MESSAGE_CONDITIONS_PARTICULIERES_LIGNES,
      );
      return;
    }

    if (edition !== undefined) {
      startTransition(async () => {
        // Import à l'appel : l'écran de création (sans `edition`) ne charge rien de plus.
        const { modifierDevisClassiqueBrouillonAction } =
          await import("@/server/actions/qualiopi/devis-classique-modifier");
        const result = await modifierDevisClassiqueBrouillonAction({
          id: edition.devisId,
          attenduMajLe: edition.attenduMajLe,
          input: {
            clientId,
            lignes: parsedLignes,
            ...(activite !== "" ? { activite } : {}),
            // Non éditable ici : transmis à l'identique (sinon l'action le remettrait à null).
            ...(edition.refClient !== null ? { refClient: edition.refClient } : {}),
            // En édition la clé est TOUJOURS envoyée : `null` efface le texte vidé. Le
            // financement n'est volontairement PAS envoyé : clé absente = champs intacts.
            conditionsParticulieres:
              conditionsParticulieres.trim() === "" ? null : conditionsParticulieres,
            journeeIa,
            // B1 : clés toujours envoyées en édition (`null` efface).
            acompte: acompteActif
              ? { pct: Number(acomptePct), delaiJours: Number(acompteDelai) }
              : null,
            optionPartenaire: optionActive
              ? {
                  libelle: optionLibelle.trim(),
                  ligneIndex: optionLigne,
                  prixRemiseHtEuros: Number(optionPrix.replace(",", ".")),
                  engagements: lignesDeTexte(optionEngagements),
                  atouts: lignesDeTexte(optionAtouts),
                }
              : null,
          },
        });
        if ("error" in result) {
          setError(result.error);
        } else {
          router.push(`${basePath}/${edition.devisId}`);
        }
      });
      return;
    }

    startTransition(async () => {
      const result = await createDevisAction({
        clientId,
        lignes: parsedLignes,
        // Lien au projet seulement si le client choisi est bien celui du projet
        // (même garde que VenteWizard ; l'action le revérifie côté serveur).
        ...(projetId !== undefined && clientId === defaultClientId ? { projetId } : {}),
        ...(activite !== "" ? { activite } : {}),
        ...(conditionsParticulieres.trim() !== "" ? { conditionsParticulieres } : {}),
        ...(journeeIa ? { journeeIa: true } : {}),
      });

      if ("error" in result) {
        setError(result.error);
      } else {
        router.push(`${basePath}/${result.data.id}`);
      }
    });
  }

  // ── CSS helpers ──

  const labelCls =
    "block text-[length:var(--text-admin-xs)] font-semibold uppercase tracking-wide text-[color:var(--color-admin-fg-muted)] mb-[var(--space-admin-1)]";
  const selectCls =
    "w-full rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)] focus:outline-none focus:ring-1 focus:ring-[color:var(--color-admin-accent)]";
  const inputCls =
    "w-full rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)] focus:outline-none focus:ring-1 focus:ring-[color:var(--color-admin-accent)]";
  const fieldCls = "flex flex-col gap-[var(--space-admin-1)]";

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-[var(--space-admin-6)]">
      {/* ── Client ── */}
      <section className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]">
        <h2 className="mb-[var(--space-admin-4)] text-[length:var(--text-admin-base)] font-semibold text-[color:var(--color-admin-fg)]">
          Client
        </h2>
        <div className={fieldCls}>
          <label className={labelCls} htmlFor="devis-client">
            Client <span className="text-[color:var(--color-admin-error)]">*</span>
          </label>
          {edition !== undefined ? (
            <p
              data-testid="client-verrouille"
              className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]"
            >
              {(() => {
                const c = clients.find((x) => x.id === clientId);
                return c !== undefined ? `${c.numero} — ${c.raisonSociale}` : clientId;
              })()}{" "}
              <span className="text-[color:var(--color-admin-fg-muted)]">
                (le client d&apos;un devis ne se change pas)
              </span>
            </p>
          ) : clients.length === 0 ? (
            <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-warning)]">
              Aucun client dans le CRM. Créez un client avant de créer un devis.
            </p>
          ) : (
            <select
              id="devis-client"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              disabled={isPending}
              required
              className={selectCls}
            >
              <option value="">— Sélectionner un client —</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero} — {c.raisonSociale}
                </option>
              ))}
            </select>
          )}
          <BandeauAttributionPartners texte={bandeauAffiche} />
        </div>
      </section>

      {formules !== undefined && edition === undefined ? (
        <section className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]">
          <label className="flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] font-semibold">
            <input
              type="checkbox"
              checked={modeFormules}
              disabled={isPending}
              onChange={(e) => {
                setModeFormules(e.target.checked);
                if (e.target.checked && activite !== "implementation" && activite !== "site_web") {
                  setActivite("implementation");
                }
              }}
            />
            Devis à formules (achat / mise en place + abonnement)
          </label>
          {modeFormules ? (
            <div className="mt-[var(--space-admin-3)] max-w-xs">
              <label className={labelCls} htmlFor="formules-activite">
                Activité
              </label>
              <select
                id="formules-activite"
                value={activite}
                disabled={isPending}
                onChange={(e) => setActivite(e.target.value as ActiviteFacturation)}
                className="w-full rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]"
              >
                <option value="implementation">Implémentation</option>
                <option value="site_web">Site web</option>
              </select>
            </div>
          ) : null}
        </section>
      ) : null}

      {modeFormules && formules !== undefined ? (
        <DevisFormulesPanel
          saisie={saisieFormules}
          onChange={setSaisieFormules}
          disabled={isPending}
        />
      ) : null}

      {/* ── Lignes ── */}
      {!modeFormules ? (
        <section className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]">
          <h2 className="mb-[var(--space-admin-4)] text-[length:var(--text-admin-base)] font-semibold text-[color:var(--color-admin-fg)]">
            Lignes du devis
          </h2>

          <div className="flex flex-col gap-[var(--space-admin-4)]">
            {lignes.map((ligne, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-[var(--space-admin-3)] rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-4)] sm:grid-cols-12"
              >
                {/* Désignation */}
                <div className="sm:col-span-5">
                  <label className={labelCls} htmlFor={`ligne-${idx}-designation`}>
                    Désignation <span className="text-[color:var(--color-admin-error)]">*</span>
                  </label>
                  <input
                    id={`ligne-${idx}-designation`}
                    type="text"
                    value={ligne.designation}
                    onChange={(e) => setDesignation(idx, e.target.value)}
                    disabled={isPending}
                    required
                    maxLength={500}
                    placeholder="Ex. Formation IA appliquée"
                    className={inputCls}
                  />
                </div>

                {/* Offre catalogue (optionnel) */}
                <div className="sm:col-span-3">
                  <label className={labelCls} htmlFor={`ligne-${idx}-offre`}>
                    Offre catalogue
                  </label>
                  <select
                    id={`ligne-${idx}-offre`}
                    value={ligne.offreCode}
                    onChange={(e) => selectOffre(idx, e.target.value)}
                    disabled={isPending}
                    className={selectCls}
                  >
                    <option value="">— Aucune —</option>
                    {offres.map((o) => (
                      <option key={o.code} value={o.code}>
                        {o.code} — {o.titreFr} · {o.prixLabelFr}
                      </option>
                    ))}
                  </select>
                  <NoteOffre offre={offres.find((o) => o.code === ligne.offreCode)} />
                </div>

                {/* Quantité */}
                <div className="sm:col-span-2">
                  <label className={labelCls} htmlFor={`ligne-${idx}-quantite`}>
                    Qté <span className="text-[color:var(--color-admin-error)]">*</span>
                  </label>
                  <input
                    id={`ligne-${idx}-quantite`}
                    type="number"
                    value={ligne.quantite}
                    onChange={(e) => updateLigne(idx, "quantite", e.target.value)}
                    disabled={isPending}
                    min="0.01"
                    // Édition : une quantité stockée à plus de deux décimales ne doit pas bloquer
                    // l'enregistrement côté navigateur. Création : strictement inchangé.
                    step={edition !== undefined ? "any" : "0.01"}
                    required
                    className={inputCls}
                  />
                </div>

                {/* Prix unitaire HT en centimes */}
                <div className="sm:col-span-2">
                  <label className={labelCls} htmlFor={`ligne-${idx}-prix`}>
                    PU HT (€) <span className="text-[color:var(--color-admin-error)]">*</span>
                  </label>
                  <input
                    id={`ligne-${idx}-prix`}
                    type="number"
                    value={
                      ligne.prixUnitaireHtCents !== ""
                        ? (parseInt(ligne.prixUnitaireHtCents, 10) / 100).toString()
                        : ""
                    }
                    onChange={(e) => {
                      const eurVal = parseFloat(e.target.value);
                      updateLigne(
                        idx,
                        "prixUnitaireHtCents",
                        isNaN(eurVal) ? "0" : Math.round(eurVal * 100).toString(),
                      );
                    }}
                    disabled={isPending}
                    min="0"
                    step="0.01"
                    required
                    className={inputCls}
                  />
                </div>

                {/* Supprimer ligne */}
                {lignes.length > 1 && (
                  <div className="flex items-end sm:col-span-12">
                    <button
                      type="button"
                      onClick={() => removeLigne(idx)}
                      disabled={isPending}
                      className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-error)] hover:underline"
                    >
                      Supprimer cette ligne
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="mt-[var(--space-admin-4)] flex items-center justify-between">
            <button
              type="button"
              onClick={addLigne}
              disabled={isPending}
              className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-accent)] hover:underline"
            >
              + Ajouter une ligne
            </button>
            <p className="text-[length:var(--text-admin-sm)] font-semibold text-[color:var(--color-admin-fg)]">
              Total HT : <span className="tabular-nums">{formatEur(total)}</span>
            </p>
          </div>
        </section>
      ) : null}

      {/* ── Activité ── */}
      {!modeFormules ? (
        <section className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]">
          <h2 className="mb-[var(--space-admin-4)] text-[length:var(--text-admin-base)] font-semibold text-[color:var(--color-admin-fg)]">
            Activité
          </h2>

          <div className="grid grid-cols-1 gap-[var(--space-admin-4)] sm:grid-cols-2">
            <div className={fieldCls}>
              <label className={labelCls} htmlFor="devis-activite">
                Activité *
              </label>
              <select
                id="devis-activite"
                value={activite}
                onChange={(e) => setActivite(e.target.value as ActiviteFacturation | "")}
                disabled={isPending}
                className={selectCls}
              >
                <option value="">— Sélectionner une activité —</option>
                {activites.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
              <p className="mt-[var(--space-admin-1)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                Détermine le régime de TVA applicable et conditionne le passage en facture. Sans
                elle, le devis ne pourra pas être facturé.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* ── Conditions particulières (devis classique, pas en mode formules) ── */}
      {!modeFormules ? (
        <section className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]">
          <div className={fieldCls}>
            <label className={labelCls} htmlFor="devis-conditions-particulieres">
              Conditions particulières (facultatif)
            </label>
            <textarea
              id="devis-conditions-particulieres"
              value={conditionsParticulieres}
              onChange={(e) => setConditionsParticulieres(e.target.value)}
              maxLength={CONDITIONS_PARTICULIERES_MAX}
              rows={6}
              disabled={isPending}
              className={inputCls}
            />
            <p className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
              Texte simple, imprimé tel quel sur le devis, au-dessus du renvoi aux conditions
              générales.
            </p>
            <p
              className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)] tabular-nums"
              aria-live="polite"
            >
              {`${(avecGarantieJourneeIa(conditionsParticulieres, journeeIa) ?? "").length} / ${CONDITIONS_PARTICULIERES_MAX}`}
            </p>
            <label className="flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]">
              <input
                type="checkbox"
                checked={journeeIa}
                onChange={(e) => setJourneeIa(e.target.checked)}
                disabled={isPending}
              />
              Journée IA : imprimer la garantie de remboursement (CGV art. 47.10)
            </label>
            {motsSensibles.map((mot) => (
              <p
                key={mot}
                className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-warning)]"
              >
                {`Ce texte contient « ${mot} » : ce mot ne doit pas figurer sur un devis pour le moment.`}
              </p>
            ))}
          </div>
        </section>
      ) : null}

      {/* ── B1 : paiement et offre partenaire (correction d'un brouillon classique seulement) ── */}
      {edition !== undefined ? (
        <>
          <section className="flex flex-col gap-[var(--space-admin-3)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]">
            <h2 className="text-[length:var(--text-admin-base)] font-semibold">Paiement</h2>
            <label className="flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
              <input
                type="checkbox"
                checked={acompteActif}
                onChange={(e) => setAcompteActif(e.target.checked)}
                disabled={isPending}
              />
              Acompte à la signature
            </label>
            {acompteActif ? (
              <div className="grid gap-[var(--space-admin-3)] sm:grid-cols-2">
                <div className={fieldCls}>
                  <label className={labelCls} htmlFor="devis-acompte-pct">
                    Pourcentage (1 à 90)
                  </label>
                  <input
                    id="devis-acompte-pct"
                    type="number"
                    min={1}
                    max={90}
                    step={1}
                    value={acomptePct}
                    onChange={(e) => setAcomptePct(e.target.value)}
                    disabled={isPending}
                    className={inputCls}
                  />
                </div>
                <div className={fieldCls}>
                  <label className={labelCls} htmlFor="devis-acompte-delai">
                    Délai de règlement, en jours (1 à 60)
                  </label>
                  <input
                    id="devis-acompte-delai"
                    type="number"
                    min={1}
                    max={60}
                    step={1}
                    value={acompteDelai}
                    onChange={(e) => setAcompteDelai(e.target.value)}
                    disabled={isPending}
                    className={inputCls}
                  />
                </div>
              </div>
            ) : null}
          </section>

          <section className="flex flex-col gap-[var(--space-admin-3)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]">
            <h2 className="text-[length:var(--text-admin-base)] font-semibold">Offre partenaire</h2>
            <label className="flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
              <input
                type="checkbox"
                checked={optionActive}
                onChange={(e) => setOptionActive(e.target.checked)}
                disabled={isPending}
              />
              Proposer un prix remisé en échange d&apos;engagements
            </label>
            {optionActive ? (
              <div className="flex flex-col gap-[var(--space-admin-3)]">
                <div className={fieldCls}>
                  <label className={labelCls} htmlFor="devis-option-libelle">
                    Libellé de l&apos;offre
                  </label>
                  <input
                    id="devis-option-libelle"
                    type="text"
                    maxLength={120}
                    value={optionLibelle}
                    onChange={(e) => setOptionLibelle(e.target.value)}
                    disabled={isPending}
                    className={inputCls}
                  />
                </div>
                <div className="grid gap-[var(--space-admin-3)] sm:grid-cols-2">
                  <div className={fieldCls}>
                    <label className={labelCls} htmlFor="devis-option-prix">
                      Prix remisé HT, en euros
                    </label>
                    <input
                      id="devis-option-prix"
                      type="text"
                      inputMode="decimal"
                      value={optionPrix}
                      onChange={(e) => setOptionPrix(e.target.value)}
                      disabled={isPending}
                      className={inputCls}
                    />
                  </div>
                  <div className={fieldCls}>
                    <label className={labelCls} htmlFor="devis-option-ligne">
                      Ligne visée
                    </label>
                    <select
                      id="devis-option-ligne"
                      value={optionLigne}
                      onChange={(e) => setOptionLigne(Number(e.target.value))}
                      disabled={isPending}
                      className={inputCls}
                    >
                      {lignes.map((l, i) => (
                        <option key={i} value={i}>
                          {`${i + 1}. ${l.designation || "(sans désignation)"}`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className={fieldCls}>
                  <label className={labelCls} htmlFor="devis-option-engagements">
                    Engagements (un par ligne, 1 à 6)
                  </label>
                  <textarea
                    id="devis-option-engagements"
                    rows={4}
                    value={optionEngagements}
                    onChange={(e) => setOptionEngagements(e.target.value)}
                    disabled={isPending}
                    className={inputCls}
                  />
                </div>
                <div className={fieldCls}>
                  <label className={labelCls} htmlFor="devis-option-atouts">
                    Atouts (un par ligne, 8 au plus, figés avec l&apos;offre)
                  </label>
                  <textarea
                    id="devis-option-atouts"
                    rows={4}
                    value={optionAtouts}
                    onChange={(e) => setOptionAtouts(e.target.value)}
                    disabled={isPending}
                    className={inputCls}
                  />
                </div>
              </div>
            ) : null}
          </section>
        </>
      ) : null}

      {/* ── Mention TVA ── */}
      <section className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)] p-[var(--space-admin-4)]">
        <p className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
          <span className="font-semibold tracking-wide uppercase">Mention TVA</span> — appliquée
          selon le régime configuré (Formations & prestations → Réglages formations → Régime de TVA
          (facturation)) ; le devis porte la mention correspondante. La date de validité sera fixée
          automatiquement à 30 jours à compter de la création du devis.
        </p>
      </section>

      {/* ── Erreur + Soumettre ── */}
      {error && (
        <p
          role="alert"
          className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-error)]"
        >
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-[var(--space-admin-3)]">
        <button type="submit" disabled={isPending || clients.length === 0} className="admin-button">
          {edition !== undefined
            ? isPending
              ? "Enregistrement…"
              : "Enregistrer le brouillon"
            : isPending
              ? "Création…"
              : "Créer le devis"}
        </button>
      </div>
    </form>
  );
}
