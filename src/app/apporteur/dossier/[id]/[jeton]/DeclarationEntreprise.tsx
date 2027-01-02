"use client";
// use-client: formulaire de déclaration d'entreprise (saisie, validation côté serveur,
// confirmation à l'écran sans quitter la page).

// Le formulaire de l'article 3.2 du contrat, rendu obligatoire champ par champ (décision de Will,
// 09/12/2026) : l'entreprise (nom, SIRET et ADRESSE de l'établissement), la personne rencontrée
// (prénom, nom, poste, e‑mail, ligne directe ou portable) et la date du contact. Le MÊME schéma
// (`declaration-champs.ts`) valide ici et sur le serveur, qui fait foi. Le nom et l'adresse sont
// préremplis depuis le registre par le SIRET ; si le registre ne répond pas, l'apporteur les écrit :
// la déclaration n'est jamais bloquée. Rien n'est envoyé à l'entreprise.

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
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

const MARQUE = "Axion-IA.com";

/** « Axion-IA.com » d'un seul tenant : jamais coupé au trait d'union en fin de ligne. */
const marqueEntiere = (texte: string) =>
  texte.split(MARQUE).flatMap((morceau, i) =>
    i === 0
      ? [morceau]
      : [
          <span key={i} className="whitespace-nowrap">
            {MARQUE}
          </span>,
          morceau,
        ],
  );

/** Le champ refusé à la saisie et son message : dits SOUS le champ (recette A3). */
const Faute = createContext<{ champ: string; message: string } | null>(null);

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
  const faute = useContext(Faute);
  const faux = faute?.champ === nom;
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
        {...(faux ? { "aria-invalid": true, "aria-describedby": `${uid}-${nom}-faute` } : {})}
        {...reste}
      />
      {faux ? (
        <p
          id={`${uid}-${nom}-faute`}
          role="alert"
          className="text-error mt-1 text-[18px] font-semibold"
        >
          {faute.message}
        </p>
      ) : null}
    </div>
  );
}

/**
 * La dernière déclaration reçue, gardée hors du composant : si `router.refresh()` rend un AUTRE arbre (nouvel
 * espace éteint pendant la saisie), le nouveau formulaire se monte AVANT que l'ancien parte et la relit ; le
 * démontage l'efface.
 */
let derniereRecue: { id: string; prenomContact: string | null } | null = null;
const recueDe = (id: string) => (derniereRecue?.id === id ? derniereRecue : null);

/** [E9c] Ce qu'une demande venue de la page donne déjà ; la date du contact reste à saisir. */
export interface Prerempli {
  demandeId: string;
  siret: string;
  denomination: string;
  personneNom: string;
  personneEmail: string;
  personneTelephone: string;
}

/** Ce que la ligne du carnet donne déjà, quand « Déclarer » est pris depuis « Mon carnet ». */
export interface DepuisCarnet {
  siret: string;
  denomination: string;
  ville: string;
  personnes?: ReadonlyArray<{
    prenom: string | null;
    nom: string;
    fonction: string | null;
    email: string | null;
    telephone: string | null;
  }>;
}

export function DeclarationEntreprise({
  id,
  jeton,
  lignesComment,
  prerempli,
  depuisCarnet,
  replie = false,
  aideRepliee = false,
  confirmation,
  sansTitre = false,
}: {
  /** Nouvel espace (feuille) : la liste est cachée, la phrase de confirmation est la sienne. */
  confirmation?: string;
  /** Nouvel espace : la feuille qui porte le formulaire a déjà ce titre. */
  sansTitre?: boolean;
  /** Liste des déclarations au-dessus : « Comment ça se passe » passe sous le formulaire, repliée (<details>). */
  replie?: boolean;
  /** « Comment ça se passe » fermé par défaut, sans changer sa place : le premier champ remonte. */
  aideRepliee?: boolean;
  id: string;
  jeton: string;
  /** Lignes de « Comment ça se passe », calculées par la page (jamais écrites ici). */
  lignesComment: readonly string[];
  prerempli?: Prerempli;
  depuisCarnet?: DepuisCarnet;
}) {
  const router = useRouter();
  const uid = useId();
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [recue, setRecue] = useState(() => recueDe(id) !== null);
  const [faute, setFaute] = useState<{ champ: string; message: string } | null>(null);
  const confirmationRef = useRef<HTMLElement>(null);
  useEffect(() => {
    // Confirmation reprise dans un autre arbre : la page est revenue en haut, on y ramène la personne.
    confirmationRef.current?.focus();
    return () => {
      derniereRecue = null;
    };
  }, []);
  // Refus du serveur : le bouton désactivé pendant l'envoi a perdu le focus, le message le reprend (sinon
  // Tab part dans la page cachée derrière la feuille).
  const aFocaliser = useRef(false);
  // Avant l'hydratation, le bouton est déjà dans le HTML du serveur : un clic à ce moment ferait une navigation
  // native GET (saisie dans l'adresse, aucune déclaration). Il ne s'active qu'une fois ce formulaire prêt.
  // (Instantané serveur faux, instantané navigateur vrai : faux dans le HTML du serveur, vrai dès l'hydratation.)
  const pret = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [caseManquante, setCaseManquante] = useState(false);
  // Lot 4 : le prénom de la personne, si l'e-mail automatique est programmé.
  const [prenomContact, setPrenomContact] = useState(() => recueDe(id)?.prenomContact ?? null);
  // Nom et adresse sont NON contrôlés (`defaultValue`) : un champ contrôlé (`value={état}` à "") réécrit
  // à l'hydratation ce qui a été tapé avant elle, et l'envoi était refusé « Indiquez le nom de
  // l'entreprise » champ rempli. La valeur vit dans le DOM ; on la lit à l'envoi (FormData).
  const formRef = useRef<HTMLFormElement>(null);
  const lire = (nom: string) =>
    formRef.current?.querySelector<HTMLInputElement>(`input[name="${nom}"]`) ?? null;
  const ecrire = (nom: string, valeur: string) => {
    const el = lire(nom);
    if (el) el.value = valeur;
  };
  // L'adresse reprise du registre, pour savoir si l'apporteur l'a retouchée (« modifiee »).
  const [duRegistre, setDuRegistre] = useState<{
    rue: string;
    codePostal: string;
    ville: string;
  } | null>(null);
  // Le SIRET dont vient l'adresse du registre : s'il change, l'adresse n'est plus celle du registre.
  const [siretDuRegistre, setSiretDuRegistre] = useState<string | null>(null);
  const [registreMuet, setRegistreMuet] = useState(false);
  function origineDe(fd: FormData): "saisie" | "registre" | "modifiee" {
    if (!duRegistre) return "saisie";
    return duRegistre.rue === String(fd.get("adresseRue") ?? "") &&
      duRegistre.codePostal === String(fd.get("adresseCodePostal") ?? "") &&
      duRegistre.ville === String(fd.get("adresseVille") ?? "")
      ? "registre"
      : "modifiee";
  }
  // Les personnes notées au carnet : une seule, ses champs sont déjà là ; plusieurs, l'apporteur choisit.
  const personnes = depuisCarnet?.personnes ?? [];
  const seule = personnes.length === 1 ? personnes[0] : undefined;
  function reprendre(rang: string) {
    const p = rang === "" ? undefined : personnes[Number(rang)];
    if (!p) return;
    ecrire("personnePrenom", p.prenom ?? "");
    ecrire("personneNomFamille", p.nom);
    ecrire("personneFonction", p.fonction ?? "");
    ecrire("personneEmail", p.email ?? "");
    ecrire("personneTelephone", p.telephone ?? "");
  }

  // « Aujourd'hui » en heure de Paris, comme le serveur (et non en UTC : entre 00 h et 02 h
  // la date UTC est celle d'hier et refuserait le jour même).
  const aujourdhui = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(
    new Date(),
  );

  async function completerNom(siret: string) {
    const s = siret.replace(/\s+/g, "");
    if (!/^\d{14}$/.test(s)) return;
    const r = await rechercherEntrepriseDeclarationAction(id, jeton, s);
    // Le SIRET a changé pendant la recherche : la réponse n'est plus la sienne.
    if (lire("siret")?.value.replace(/\s+/g, "") !== s) return;
    if (!r.ok) {
      setRegistreMuet(true);
      return;
    }
    if (r.denomination && !lire("denomination")?.value) ecrire("denomination", r.denomination);
    // Jamais d'écrasement d'une adresse déjà écrite par l'apporteur.
    if (r.adresse) {
      const a = r.adresse;
      setRegistreMuet(false);
      // La ville reprise du carnet, restée telle quelle, n'est pas une saisie (EN-B6).
      const ville = lire("adresseVille")?.value;
      if (
        !lire("adresseRue")?.value &&
        !lire("adresseCodePostal")?.value &&
        (!ville || ville === depuisCarnet?.ville)
      ) {
        ecrire("adresseRue", a.rue);
        ecrire("adresseCodePostal", a.codePostal);
        ecrire("adresseVille", a.ville);
        setDuRegistre(a);
        setSiretDuRegistre(s);
      }
    } else setRegistreMuet(true);
  }

  // Un SIRET prérempli n'attend pas que l'on quitte le champ : la recherche part à l'ouverture.
  useEffect(() => {
    const siret = prerempli?.siret ?? depuisCarnet?.siret;
    if (!siret) return;
    const t = setTimeout(() => void completerNom(siret).catch(() => setRegistreMuet(true)), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- à l'ouverture seulement
  }, []);

  function envoyer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulaire = e.currentTarget;
    const fd = new FormData(formulaire);
    fd.set("id", id);
    fd.set("jeton", jeton);
    fd.set("adresseOrigine", origineDe(fd));
    if (prerempli) fd.set("demandeId", prerempli.demandeId);
    // Même schéma que le serveur : la première faute est dite tout de suite, sans aller-retour.
    const controle = validerDeclaration(Object.fromEntries(fd.entries()), new Date());
    setFaute(null);
    if (!controle.ok) {
      const fautif = controle.champ
        ? formulaire.querySelector<HTMLInputElement>(`input[name="${controle.champ}"]`)
        : null;
      if (controle.champ && fautif) {
        setErreur(null);
        setFaute({ champ: controle.champ, message: controle.message });
        fautif.focus();
        fautif.scrollIntoView?.({ block: "center" });
      } else setErreur(controle.message);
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
          const prenom = r.contactAuto
            ? String(fd.get("personnePrenom") ?? "").trim() || null
            : null;
          derniereRecue = { id, prenomContact: prenom };
          setPrenomContact(prenom);
          formulaire.reset();
          for (const nom of ["denomination", "adresseRue", "adresseCodePostal", "adresseVille"])
            ecrire(nom, "");
          setDuRegistre(null);
          setRegistreMuet(false);
          setRecue(true);
          router.refresh();
        } else {
          aFocaliser.current = true;
          setErreur(r.message);
        }
      } catch {
        // Connexion perdue : la saisie reste à l'écran (le formulaire n'est pas réinitialisé).
        aFocaliser.current = true;
        setErreur(TEXTES.connexionPerdue);
      }
    });
  }

  const aide =
    replie || aideRepliee ? (
      <details data-comment="" className="bg-sand mt-4 rounded-xl p-3 text-[18px] leading-relaxed">
        <summary className="focus-visible:outline-terracotta min-h-[44px] cursor-pointer font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid">
          {T.commentTitre}
        </summary>
        <ul className="mt-1 grid gap-1">
          {lignesComment.map((l) => (
            <li key={l}>• {l}</li>
          ))}
        </ul>
      </details>
    ) : (
      <div className="bg-sand mt-3 rounded-xl p-3 text-[18px] leading-relaxed">
        <p className="font-bold">{T.commentTitre}</p>
        <ul className="mt-1 grid gap-1">
          {lignesComment.map((l) => (
            <li key={l}>• {l}</li>
          ))}
        </ul>
      </div>
    );

  if (recue) {
    return (
      <section
        ref={confirmationRef}
        tabIndex={-1}
        className="bg-paper shadow-card mt-5 rounded-2xl p-4 sm:p-5"
        aria-live="polite"
      >
        <p className="font-serif text-[22px] font-medium">{T.confirmationTitre}</p>
        <p className="text-fg-soft mt-1 text-[18px]">
          {confirmation ?? (replie ? T.confirmationLigneListeDessus : T.confirmationLigne)}
        </p>
        {prenomContact ? (
          <p className="text-fg-soft mt-1 text-[18px]">{T.contactAuto(prenomContact)}</p>
        ) : null}
        <button
          type="button"
          className={`${bouton} mt-4`}
          onClick={() => {
            derniereRecue = null;
            setRecue(false);
          }}
        >
          {T.autre}
        </button>
        {/* Nouvel espace : la feuille cache la liste. Un lien plein : la page revient feuille fermée. */}
        {confirmation ? (
          <a
            href={`/apporteur/dossier/${id}/${jeton}/entreprises`}
            className="text-terracotta-deep focus-visible:outline-terracotta mt-2 inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
          >
            {T.voirEntreprises}
          </a>
        ) : null}
      </section>
    );
  }

  const page = (
    <section className="bg-paper shadow-card mt-5 rounded-2xl p-4 sm:p-5" aria-busy={enCours}>
      {sansTitre ? null : (
        <h2 className="font-serif text-[24px] leading-tight font-medium">{T.titre}</h2>
      )}
      <noscript>
        <p className="bg-terracotta-soft text-error mt-3 rounded-xl p-3 text-[18px] font-semibold">
          {T.sansScript}
        </p>
      </noscript>
      {replie ? null : aide}
      <p className="text-fg-soft mt-3 text-[18px]">{T.ligne}</p>
      <form ref={formRef} noValidate onSubmit={envoyer} className="mt-4 grid gap-4">
        <fieldset className="flex flex-col gap-3">
          <legend className="text-[18px] font-bold">{T.entreprise}</legend>
          <Champ
            uid={uid}
            nom="siret"
            libelle={T.siret}
            longueur={20}
            mode="numeric"
            defaultValue={prerempli?.siret ?? depuisCarnet?.siret}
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
            defaultValue={prerempli?.denomination ?? depuisCarnet?.denomination ?? ""}
          />
        </fieldset>
        <fieldset className="flex flex-col gap-3">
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
          />
          <Champ
            uid={uid}
            nom="adresseCodePostal"
            libelle={T.adresseCodePostal}
            longueur={5}
            mode="numeric"
            pattern="[0-9]{5}"
          />
          <Champ
            uid={uid}
            nom="adresseVille"
            libelle={T.adresseVille}
            longueur={100}
            defaultValue={depuisCarnet?.ville}
          />
        </fieldset>
        <fieldset className="flex flex-col gap-3">
          <legend className="text-[18px] font-bold">{T.personne}</legend>
          {personnes.length > 1 ? (
            // Sans `name` : le choix remplit les champs, il ne part pas avec le formulaire.
            <div>
              <label htmlFor={`${uid}-carnet`} className={etiquette}>
                {T.personneCarnet}
              </label>
              <select
                id={`${uid}-carnet`}
                className={champ}
                defaultValue=""
                onChange={(e) => reprendre(e.target.value)}
              >
                <option value="">{T.choisir}</option>
                {personnes.map((p, i) => (
                  <option key={i} value={i}>
                    {[p.prenom, p.nom].filter(Boolean).join(" ")}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <Champ
            uid={uid}
            nom="personnePrenom"
            libelle={T.prenom}
            longueur={75}
            defaultValue={seule?.prenom ?? undefined}
          />
          <Champ
            uid={uid}
            nom="personneNomFamille"
            libelle={T.nomFamille}
            longueur={75}
            defaultValue={seule?.nom}
          />
          <Champ
            uid={uid}
            nom="personneFonction"
            libelle={T.fonction}
            longueur={150}
            defaultValue={seule?.fonction ?? undefined}
          />
          <Champ
            uid={uid}
            nom="personneEmail"
            libelle={T.email}
            longueur={254}
            type="email"
            mode="email"
            defaultValue={prerempli?.personneEmail ?? seule?.email ?? undefined}
          />
          <Champ
            uid={uid}
            nom="personneTelephone"
            libelle={T.telephone}
            longueur={30}
            type="tel"
            mode="tel"
            obligatoire={false}
            defaultValue={prerempli?.personneTelephone ?? seule?.telephone ?? undefined}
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
        <label
          className="flex min-h-[44px] cursor-pointer items-start gap-3 py-2 text-[18px]"
          data-case-prevenue=""
        >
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
            className="mt-0.5 h-6 w-6 shrink-0"
          />
          <span>{marqueEntiere(T.prevenue)}</span>
        </label>
        {caseManquante ? (
          <p
            id={`${uid}-prevenue-err`}
            role="alert"
            className="text-error text-[18px] font-semibold"
          >
            {marqueEntiere(T.prevenueObligatoire)}
          </p>
        ) : null}
        {erreur ? (
          <p
            role="alert"
            tabIndex={-1}
            ref={(el) => {
              if (el && aFocaliser.current) {
                aFocaliser.current = false;
                el.focus();
              }
            }}
            className="bg-terracotta-soft text-error rounded-xl p-3 text-[18px] font-semibold"
          >
            {erreur}
          </p>
        ) : null}
        <button type="submit" className={bouton} disabled={enCours || !pret}>
          {enCours ? T.envoi : T.envoyer}
        </button>
      </form>
      {replie ? aide : null}
    </section>
  );
  return <Faute.Provider value={faute}>{page}</Faute.Provider>;
}
