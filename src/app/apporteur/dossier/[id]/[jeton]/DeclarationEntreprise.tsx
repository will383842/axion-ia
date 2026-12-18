"use client";
// use-client: formulaire de déclaration d'entreprise (saisie, validation côté serveur,
// confirmation à l'écran sans quitter la page).

// Le formulaire de l'article 3.2 du contrat, rendu obligatoire champ par champ (décision de Will,
// 09/12/2026) : l'entreprise (nom, SIRET et ADRESSE de l'établissement), la personne rencontrée
// (prénom, nom, poste, e‑mail, ligne directe ou portable) et la date du contact. Le MÊME schéma
// (`declaration-champs.ts`) valide ici et sur le serveur, qui fait foi. Le nom et l'adresse sont
// préremplis depuis le registre par le SIRET ; si le registre ne répond pas, l'apporteur les écrit :
// la déclaration n'est jamais bloquée. Rien n'est envoyé à l'entreprise.

import { useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { validerDeclaration } from "@/features/apporteurs-reseau/declaration-champs";

import {
  declarerEntrepriseAction,
  rechercherEntrepriseDeclarationAction,
} from "./actions-declaration";

import { TEXTES } from "./textes";
import { TEXTES_DECLARATION as T } from "./textes-declaration";

const champ =
  "border-border-strong bg-paper focus:border-terracotta focus:outline-terracotta mt-1 block min-h-[52px] w-full rounded-xl border px-3.5 text-[18px] focus:outline-2 focus:outline-offset-1";
const etiquette = "text-fg-soft block text-[18px] font-semibold";
const bouton =
  "bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-6 text-[18px] font-bold text-white focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid disabled:bg-sand-deep disabled:text-fg-soft disabled:cursor-not-allowed";

function Champ({
  uid,
  nom,
  libelle,
  longueur,
  type = "text",
  mode,
  obligatoire = true,
  ...reste
}: {
  uid: string;
  nom: string;
  libelle: string;
  longueur: number;
  type?: string;
  mode?: "numeric" | "email" | "tel";
  obligatoire?: boolean;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name" | "type" | "maxLength">) {
  return (
    <div>
      <label htmlFor={`${uid}-${nom}`} className={etiquette}>
        {libelle}
      </label>
      <input
        id={`${uid}-${nom}`}
        name={nom}
        type={type}
        {...(mode ? { inputMode: mode } : {})}
        autoComplete="off"
        required={obligatoire}
        maxLength={longueur}
        className={champ}
        {...reste}
      />
    </div>
  );
}

/** Deux mots, sans chiffre ni ponctuation de liste : le découpage prénom / nom est alors évident. */
export function decouperNomEvident(nom: string): { prenom: string; nomFamille: string } | null {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  if (mots.length !== 2) return null;
  if (mots.some((m) => !/^[\p{L}][\p{L}'’-]*$/u.test(m))) return null;
  return { prenom: mots[0]!, nomFamille: mots[1]! };
}

/** [E9c] Ce qu'une demande venue de la page donne déjà ; la date du contact reste à saisir. */
export interface Prerempli {
  demandeId: string;
  siret: string;
  denomination: string;
  personneNom: string;
  personneEmail: string;
  personneTelephone: string;
}

export function DeclarationEntreprise({
  id,
  jeton,
  lignesComment,
  prerempli,
}: {
  id: string;
  jeton: string;
  /** Lignes de « Comment ça se passe », calculées par la page (jamais écrites ici). */
  lignesComment: readonly string[];
  prerempli?: Prerempli;
}) {
  const router = useRouter();
  const uid = useId();
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [recue, setRecue] = useState(false);
  const [caseManquante, setCaseManquante] = useState(false);
  // Lot 4 : le prénom de la personne, si l'e-mail automatique est programmé.
  const [prenomContact, setPrenomContact] = useState<string | null>(null);
  const [denomination, setDenomination] = useState(prerempli?.denomination ?? "");
  const [adresse, setAdresse] = useState({ rue: "", codePostal: "", ville: "" });
  // L'adresse reprise du registre, pour savoir si l'apporteur l'a retouchée (« modifiee »).
  const [duRegistre, setDuRegistre] = useState<typeof adresse | null>(null);
  // Le SIRET dont vient l'adresse du registre : s'il change, l'adresse n'est plus celle du registre.
  const [siretDuRegistre, setSiretDuRegistre] = useState<string | null>(null);
  const [registreMuet, setRegistreMuet] = useState(false);
  const origine = !duRegistre
    ? "saisie"
    : duRegistre.rue === adresse.rue &&
        duRegistre.codePostal === adresse.codePostal &&
        duRegistre.ville === adresse.ville
      ? "registre"
      : "modifiee";
  // « Aujourd'hui » en heure de Paris, comme le serveur (et non en UTC : entre 00 h et 02 h
  // la date UTC est celle d'hier et refuserait le jour même).
  const aujourdhui = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(
    new Date(),
  );

  async function completerNom(siret: string) {
    const s = siret.replace(/\s+/g, "");
    if (!/^\d{14}$/.test(s)) return;
    const r = await rechercherEntrepriseDeclarationAction(id, jeton, s);
    if (!r.ok) {
      setRegistreMuet(true);
      return;
    }
    if (r.denomination) setDenomination((d) => d || r.denomination || "");
    // Jamais d'écrasement d'une adresse déjà écrite par l'apporteur.
    if (r.adresse) {
      const a = r.adresse;
      setRegistreMuet(false);
      setAdresse((cur) => {
        if (cur.rue || cur.codePostal || cur.ville) return cur;
        setDuRegistre(a);
        setSiretDuRegistre(s);
        return a;
      });
    } else setRegistreMuet(true);
  }

  // Demande déjà remplie avec un SIRET : l'adresse est cherchée au registre dès l'ouverture.
  useEffect(() => {
    const siretDemande = prerempli?.siret;
    if (!siretDemande) return;
    let annule = false;
    // Appel différé (microtâche) : pas de setState synchrone dans l'effet.
    void Promise.resolve()
      .then(() => (annule ? undefined : completerNom(siretDemande)))
      .catch(() => setRegistreMuet(true));
    return () => {
      annule = true;
    };
    // Une seule fois, à l'ouverture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nomDecoupe = prerempli?.personneNom ? decouperNomEvident(prerempli.personneNom) : null;
  const indiceNom = prerempli?.personneNom && !nomDecoupe ? prerempli.personneNom.trim() : "";

  function envoyer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulaire = e.currentTarget;
    const fd = new FormData(formulaire);
    fd.set("id", id);
    fd.set("jeton", jeton);
    fd.set("adresseOrigine", origine);
    if (prerempli) fd.set("demandeId", prerempli.demandeId);
    // Même schéma que le serveur : la première faute est dite tout de suite, sans aller-retour.
    const controle = validerDeclaration(Object.fromEntries(fd.entries()), new Date());
    if (!controle.ok) {
      setErreur(controle.message);
      return;
    }
    if (fd.get("prevenue") !== "on") {
      // Case obligatoire : l'envoi est bloqué, la faute est dite à côté de la case et le focus y va.
      setErreur(null);
      setCaseManquante(true);
      formulaire.querySelector<HTMLInputElement>('input[name="prevenue"]')?.focus();
      return;
    }
    setCaseManquante(false);
    setErreur(null);
    demarrer(async () => {
      try {
        const r = await declarerEntrepriseAction(fd);
        if (r.ok) {
          setPrenomContact(
            r.contactAuto ? String(fd.get("personnePrenom") ?? "").trim() || null : null,
          );
          formulaire.reset();
          setDenomination("");
          setAdresse({ rue: "", codePostal: "", ville: "" });
          setDuRegistre(null);
          setRegistreMuet(false);
          setRecue(true);
          router.refresh();
        } else {
          setErreur(r.message);
        }
      } catch {
        // Connexion perdue : la saisie reste à l'écran (le formulaire n'est pas réinitialisé).
        setErreur(TEXTES.connexionPerdue);
      }
    });
  }

  if (recue) {
    return (
      <section className="bg-paper shadow-card mt-5 rounded-2xl p-4 sm:p-5" aria-live="polite">
        <p className="font-serif text-[22px] font-medium">{T.confirmationTitre}</p>
        <p className="text-fg-soft mt-1 text-[18px]">{T.confirmationLigne}</p>
        {prenomContact ? (
          <p className="text-fg-soft mt-1 text-[18px]">{T.contactAuto(prenomContact)}</p>
        ) : null}
        <button type="button" className={`${bouton} mt-4`} onClick={() => setRecue(false)}>
          {T.autre}
        </button>
      </section>
    );
  }

  return (
    <section className="bg-paper shadow-card mt-5 rounded-2xl p-4 sm:p-5" aria-busy={enCours}>
      <h2 className="font-serif text-[24px] leading-tight font-medium">{T.titre}</h2>
      <div className="bg-sand mt-3 rounded-xl p-3 text-[18px] leading-relaxed">
        <p className="font-bold">{T.commentTitre}</p>
        <ul className="mt-1 grid gap-1">
          {lignesComment.map((l) => (
            <li key={l}>• {l}</li>
          ))}
        </ul>
      </div>
      <p className="text-fg-soft mt-3 text-[18px]">{T.ligne}</p>
      <form noValidate onSubmit={envoyer} className="mt-4 grid gap-4">
        <fieldset className="grid gap-3">
          <legend className="text-[18px] font-bold">{T.entreprise}</legend>
          <Champ
            uid={uid}
            nom="siret"
            libelle={T.siret}
            longueur={20}
            mode="numeric"
            defaultValue={prerempli?.siret}
            onChange={(e) => {
              if (e.target.value.replace(/\s+/g, "") !== siretDuRegistre) setDuRegistre(null);
            }}
            onBlur={(e) => void completerNom(e.target.value)}
          />
          <Champ
            uid={uid}
            nom="denomination"
            libelle={T.denomination}
            longueur={250}
            value={denomination}
            onChange={(e) => setDenomination(e.target.value)}
          />
        </fieldset>
        <fieldset className="grid gap-3">
          <legend className="text-[18px] font-bold">{T.adresseTitre}</legend>
          <p className="text-fg-soft text-[18px]">
            {duRegistre && !registreMuet ? T.adresseAideRegistre : T.adresseAideSaisie}
          </p>
          <Champ
            uid={uid}
            nom="adresseRue"
            libelle={T.adresseRue}
            longueur={200}
            autoComplete="street-address"
            value={adresse.rue}
            onChange={(e) => setAdresse((a) => ({ ...a, rue: e.target.value }))}
          />
          <Champ
            uid={uid}
            nom="adresseCodePostal"
            libelle={T.adresseCodePostal}
            longueur={5}
            mode="numeric"
            pattern="[0-9]{5}"
            value={adresse.codePostal}
            onChange={(e) => setAdresse((a) => ({ ...a, codePostal: e.target.value }))}
          />
          <Champ
            uid={uid}
            nom="adresseVille"
            libelle={T.adresseVille}
            longueur={100}
            value={adresse.ville}
            onChange={(e) => setAdresse((a) => ({ ...a, ville: e.target.value }))}
          />
        </fieldset>
        <fieldset className="grid gap-3">
          <legend className="text-[18px] font-bold">{T.personne}</legend>
          {indiceNom ? <p className="text-fg-soft text-[18px]">{T.indiceNom(indiceNom)}</p> : null}
          <Champ
            uid={uid}
            nom="personnePrenom"
            libelle={T.prenom}
            longueur={75}
            defaultValue={nomDecoupe?.prenom}
          />
          <Champ
            uid={uid}
            nom="personneNomFamille"
            libelle={T.nomFamille}
            longueur={75}
            defaultValue={nomDecoupe?.nomFamille}
          />
          <Champ uid={uid} nom="personneFonction" libelle={T.fonction} longueur={150} />
          <Champ
            uid={uid}
            nom="personneEmail"
            libelle={T.email}
            longueur={254}
            type="email"
            mode="email"
            defaultValue={prerempli?.personneEmail}
          />
          <Champ
            uid={uid}
            nom="personneTelephone"
            libelle={T.telephone}
            longueur={30}
            type="tel"
            mode="tel"
            obligatoire={false}
            defaultValue={prerempli?.personneTelephone}
          />
          <Champ
            uid={uid}
            nom="dateContact"
            libelle={T.dateContact}
            longueur={10}
            type="date"
            max={aujourdhui}
          />
        </fieldset>
        <label className="flex items-start gap-3 text-[18px]">
          <input
            type="checkbox"
            name="prevenue"
            required
            aria-required="true"
            aria-invalid={caseManquante}
            aria-describedby={caseManquante ? `${uid}-prevenue-err` : undefined}
            onChange={(e) => {
              if (e.target.checked) setCaseManquante(false);
            }}
            className="mt-1 h-5 w-5 shrink-0"
          />
          <span>{T.prevenue}</span>
        </label>
        {caseManquante ? (
          <p
            id={`${uid}-prevenue-err`}
            role="alert"
            className="text-error text-[18px] font-semibold"
          >
            {T.prevenueObligatoire}
          </p>
        ) : null}
        {erreur ? (
          <p
            role="alert"
            className="bg-terracotta-soft text-error rounded-xl p-3 text-[18px] font-semibold"
          >
            {erreur}
          </p>
        ) : null}
        <button type="submit" className={bouton} disabled={enCours}>
          {enCours ? T.envoi : T.envoyer}
        </button>
      </form>
    </section>
  );
}
