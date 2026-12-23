/**
 * Validateur maison du JSON-LD (lot 17 du plan SEO/GEO équipe, 2026-12-04).
 *
 * Il ne remplace pas le test des résultats enrichis de Google : il attrape en CI, avant la
 * mise en ligne, les champs obligatoires qui manquent par type et les étoiles d'avis qu'une
 * organisation s'attribue à elle-même. Fonctions pures, sans lecture de base ni de réseau.
 */

export type Noeud = Record<string, unknown>;

/** Types « entreprise locale » : sous-types schema.org de LocalBusiness utilisés par le site. */
const TYPES_ENTREPRISE_LOCALE = new Set([
  "LocalBusiness",
  "ProfessionalService",
  "EducationalOrganization",
  "TrainingProvider",
]);
const TYPES_ORGANISATION = new Set(["Organization", "Corporation", ...TYPES_ENTREPRISE_LOCALE]);

export const typesDe = (n: Noeud): string[] => {
  const t = n["@type"];
  return Array.isArray(t) ? t.map(String) : typeof t === "string" ? [t] : [];
};

const estNoeud = (v: unknown): v is Noeud =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Tous les nœuds typés d'un document : racine, `@graph`, et objets imbriqués. */
export function aplatir(doc: unknown): Noeud[] {
  const sortie: Noeud[] = [];
  const visiter = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(visiter);
    if (!estNoeud(v)) return;
    if (typesDe(v).length > 0) sortie.push(v);
    Object.values(v).forEach(visiter);
  };
  visiter(doc);
  return sortie;
}

const rempli = (v: unknown): boolean =>
  typeof v === "string" ? v.trim().length > 0 : Array.isArray(v) ? v.length > 0 : v != null;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

/** Le JSON-LD doit survivre à un aller-retour JSON sans rien perdre (undefined, NaN, Date…). */
export function erreursJsonValide(doc: unknown): string[] {
  let texte: string;
  try {
    texte = JSON.stringify(doc);
  } catch (e) {
    return [`JSON non sérialisable : ${(e as Error).message}`];
  }
  if (texte === undefined) return ["JSON vide"];
  const erreurs: string[] = [];
  const retour = JSON.parse(texte) as unknown;
  const cherche = (v: unknown, chemin: string) => {
    if (typeof v === "number" && !Number.isFinite(v)) erreurs.push(`${chemin} : nombre non fini`);
    if (Array.isArray(v)) v.forEach((x, i) => cherche(x, `${chemin}[${i}]`));
    else if (estNoeud(v)) for (const [k, x] of Object.entries(v)) cherche(x, `${chemin}.${k}`);
  };
  cherche(doc, "$");
  if (JSON.stringify(retour) !== texte) erreurs.push("aller-retour JSON différent");
  // Une valeur `undefined` ou `NaN` disparaît (ou devient null) à la sérialisation.
  const brut = (v: unknown, chemin: string) => {
    if (v === undefined) erreurs.push(`${chemin} : undefined`);
    if (Array.isArray(v)) v.forEach((x, i) => brut(x, `${chemin}[${i}]`));
    else if (estNoeud(v)) for (const [k, x] of Object.entries(v)) brut(x, `${chemin}.${k}`);
  };
  brut(doc, "$");
  return erreurs;
}

const exige = (n: Noeud, champs: string[], type: string): string[] =>
  champs.filter((c) => !rempli(n[c])).map((c) => `${type} : champ « ${c} » manquant ou vide`);

function erreursNoeud(n: Noeud): string[] {
  const erreurs: string[] = [];
  const types = typesDe(n);

  if (types.includes("BreadcrumbList")) {
    const items = n.itemListElement;
    if (!Array.isArray(items) || items.length === 0) {
      erreurs.push("BreadcrumbList : itemListElement vide");
    } else {
      items.forEach((it, i) => {
        if (!estNoeud(it)) return erreurs.push(`BreadcrumbList : élément ${i + 1} invalide`);
        if (it.position !== i + 1)
          erreurs.push(`BreadcrumbList : position ${String(it.position)} au rang ${i + 1}`);
        if (!rempli(it.name)) erreurs.push(`BreadcrumbList : élément ${i + 1} sans name`);
        // Google tolère l'absence d'`item` sur le DERNIER élément seulement.
        if (!rempli(it.item) && i !== items.length - 1)
          erreurs.push(`BreadcrumbList : élément ${i + 1} sans item`);
      });
    }
  }

  if (types.includes("FAQPage")) {
    const q = n.mainEntity;
    if (!Array.isArray(q) || q.length === 0) erreurs.push("FAQPage : mainEntity vide");
    else
      q.forEach((x, i) => {
        const r = estNoeud(x) ? x : {};
        if (!rempli(r.name)) erreurs.push(`FAQPage : question ${i + 1} sans name`);
        const a = estNoeud(r.acceptedAnswer) ? r.acceptedAnswer : {};
        if (!rempli(a.text)) erreurs.push(`FAQPage : question ${i + 1} sans acceptedAnswer.text`);
      });
  }

  if (types.includes("Course"))
    erreurs.push(...exige(n, ["name", "description", "provider"], "Course"));

  if (types.includes("Event")) {
    erreurs.push(...exige(n, ["name", "startDate", "location"], "Event"));
    if (rempli(n.startDate) && !ISO_DATE.test(String(n.startDate)))
      erreurs.push("Event : startDate n'est pas une date ISO 8601");
  }

  if (types.includes("JobPosting")) {
    erreurs.push(
      ...exige(n, ["title", "description", "datePosted", "hiringOrganization"], "JobPosting"),
    );
    const teletravail =
      n.jobLocationType === "TELECOMMUTE" && rempli(n.applicantLocationRequirements);
    if (!rempli(n.jobLocation) && !teletravail)
      erreurs.push(
        "JobPosting : ni jobLocation, ni télétravail avec applicantLocationRequirements",
      );
    if (rempli(n.datePosted) && !ISO_DATE.test(String(n.datePosted)))
      erreurs.push("JobPosting : datePosted n'est pas une date ISO 8601");
  }

  if (types.includes("VideoObject")) {
    erreurs.push(...exige(n, ["name", "description", "thumbnailUrl", "uploadDate"], "VideoObject"));
    if (rempli(n.uploadDate) && !ISO_DATE.test(String(n.uploadDate)))
      erreurs.push("VideoObject : uploadDate n'est pas une date ISO 8601");
  }

  if (types.some((t) => TYPES_ORGANISATION.has(t))) {
    // Une référence `{ "@id": … }` seule n'est pas une entité à valider.
    const reference = Object.keys(n).every((k) => k === "@id" || k === "@type");
    const nom = types.find((t) => TYPES_ORGANISATION.has(t)) ?? "Organization";
    if (!reference) {
      if (types.includes("Organization")) erreurs.push(...exige(n, ["name"], nom));
      if (types.some((t) => TYPES_ENTREPRISE_LOCALE.has(t)))
        erreurs.push(...exige(n, ["name", "url"], nom));
    }
    // Étoiles sur soi-même : Google ne les admet pas (avis auto-référencés).
    for (const interdit of ["aggregateRating", "review"]) {
      if (n[interdit] != null)
        erreurs.push(`${nom} : « ${interdit} » portant sur l'organisation elle-même`);
    }
  }

  return erreurs;
}

/** Toutes les erreurs d'un document JSON-LD (vide = conforme). */
export function validerJsonLd(doc: unknown): string[] {
  const erreurs = erreursJsonValide(doc);
  // Un document non sérialisable (cycle) ne peut pas être parcouru : on s'arrête là.
  if (erreurs.some((e) => e.startsWith("JSON non sérialisable"))) return erreurs;
  const racines = Array.isArray(doc) ? doc : [doc];
  for (const r of racines) {
    if (estNoeud(r) && !("@graph" in r) && !rempli(r["@context"]))
      erreurs.push("racine sans @context");
  }
  for (const n of aplatir(doc)) erreurs.push(...erreursNoeud(n));
  return erreurs;
}
