/**
 * Clics sortants et téléchargements : l'adresse envoyée ne porte ni e-mail, ni téléphone, ni
 * jeton, et un lien vers une page à lien personnel n'est jamais envoyé.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installerGardePlausible, surveillerClics } from "@/lib/analytics/mesure-plausible";

type Appel = [string, { u?: string; props?: Record<string, string> }?];
let envois: Appel[] = [];
let arreter = () => {};
const origine = () => window.location.origin;

function clic(html: string) {
  const bloc = document.createElement("div");
  bloc.innerHTML = html;
  bloc.addEventListener("click", (e) => e.preventDefault());
  document.body.appendChild(bloc);
  bloc.querySelector("a")!.click();
}

const lien = (href: string, attributs = "") => clic(`<a href="${href}" ${attributs}>x</a>`);
const recus = () => envois.map(([nom, o]) => [nom, o?.props?.["url"]]);

beforeEach(() => {
  window.history.replaceState(null, "", "/fr/formations");
  envois = [];
  (window as unknown as { plausible: unknown }).plausible = (...a: Appel) => envois.push(a);
  installerGardePlausible();
  arreter = surveillerClics();
});
afterEach(() => {
  arreter();
  document.body.innerHTML = "";
  delete (window as unknown as { plausible?: unknown }).plausible;
});

describe("liens qui ne sont pas des adresses web", () => {
  const HREFS = [
    "mailto:personne@exemple.org",
    "mailto:personne@exemple.zip",
    "tel:+33100000000",
    "sms:+33100000000",
    "blob:https://exemple.org/0000",
    "data:text/csv,a",
  ];

  it.each(HREFS)("%s : aucun envoi", (href) => {
    lien(href);
    lien(href, "download");
    expect(envois).toEqual([]);
  });

  it.each(HREFS)("%s marqué : l'événement part sans le contenu du lien", (href) => {
    lien(href, 'class="plausible-event-name=Contact"');
    expect(envois.map(([n, o]) => [n, o?.props])).toEqual([["Contact", {}]]);
  });
});

describe("adresse d'un lien sortant", () => {
  it.each([
    ["https://moi:secret@exemple.org/a", "https://exemple.org/a"],
    ["https://exemple.org/u/personne@exemple.fr", "https://exemple.org/u/_"],
    ["https://exemple.org/u/personne%40exemple.fr/x", "https://exemple.org/u/_/x"],
    ["https://exemple.org/appeler/+33100000000", "https://exemple.org/appeler/_"],
    ["https://exemple.org/r/550e8400-e29b-41d4-a716-446655440000", "https://exemple.org/r/_"],
    ["https://exemple.org/r/a1b2c3d4e5f6a7b8c9d0", "https://exemple.org/r/_"],
    ["https://exemple.org/r/aaaaBBBB.ccccDDDD.eeee1111FFFF2222gggg", "https://exemple.org/r/_"],
    ["https://exemple.org/r/Ab3-dE6_gH9-jK2_mN5-pQ8_sT1-vW4xY7", "https://exemple.org/r/_"],
    ["https://wa.me/33100000000", "https://wa.me/"],
    ["https://meet.google.com/abc-defg-hij", "https://meet.google.com/"],
    ["https://us02web.zoom.us/j/123", "https://us02web.zoom.us/"],
    // Ce qui reste lisible.
    ["https://www.youtube.com/@axion-ia", "https://www.youtube.com/@axion-ia"],
    ["https://exemple.org/2026-12-31/le-guide", "https://exemple.org/2026-12-31/le-guide"],
    ["https://exemple.org/eli/reg/2016/679/oj", "https://exemple.org/eli/reg/2016/679/oj"],
    [
      "https://exemple.org/intelligence-artificielle-generative-2026",
      "https://exemple.org/intelligence-artificielle-generative-2026",
    ],
  ])("%s", (href, attendu) => {
    lien(href);
    expect(recus()).toEqual([["Outbound Link: Click", attendu]]);
  });

  it("bouton du milieu : compté ; bouton droit : non", () => {
    document.body.innerHTML = '<a href="https://exemple.org/a">a</a>';
    const a = document.querySelector("a")!;
    a.dispatchEvent(new MouseEvent("auxclick", { bubbles: true, button: 2 }));
    a.dispatchEvent(new MouseEvent("auxclick", { bubbles: true, button: 1 }));
    expect(recus()).toEqual([["Outbound Link: Click", "https://exemple.org/a"]]);
  });
});

describe("pages à lien personnel de nos sites, y compris par un autre sous-domaine", () => {
  it.each([
    "/fr/portail/acces/secret",
    "//www.localhost/fr/portail/acces/secret",
    "https://www.localhost/fr/verifier-attestation/a.b",
    "//autre.localhost/fr/espace-client/acces/secret",
    "//www.localhost/fr/kx7-admin",
  ])("%s : jamais envoyé", (href) => {
    lien(href);
    expect(envois).toEqual([]);
  });
});

describe("téléchargements", () => {
  it.each(["pdf", "doc", "docx", "xls", "xlsx", "odt", "ods", "odp", "pptx", "zip"])(
    ".%s : compté",
    (ext) => {
      lien(`/docs/le-guide.${ext}?v=2#p`);
      expect(recus()).toEqual([["File Download", `${origine()}/docs/le-guide.${ext}`]]);
    },
  );

  it("lien `download` sans extension : compté ; lien interne ordinaire : non", () => {
    lien("/fr/contact");
    lien("/api/presse/dossier?f=1", "download");
    expect(recus()).toEqual([["File Download", `${origine()}/api/presse/dossier`]]);
  });

  it("nom de fichier à jeton : masqué, extension gardée", () => {
    lien("/docs/a1b2c3d4e5f6a7b8c9d0.pdf");
    expect(recus()).toEqual([["File Download", `${origine()}/docs/_.pdf`]]);
  });
});
