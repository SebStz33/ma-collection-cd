/* ==========================================================================
   Ma collection de CD — le comportement de la page
   Lit data/collection.json (écrit par scripts/sync.py), puis affiche la grille,
   applique la recherche, les filtres et le tri, ouvre les fiches et calcule les
   statistiques. Tout se passe dans le navigateur, sans rappeler Discogs, sauf
   pour modifier un disque sur un appareil où le jeton Discogs est enregistré.
   ========================================================================== */

"use strict";

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------

const FICHIER_COLLECTION = "data/collection.json";
const CHAMP_LOCALISATION = "Localisation";   // noms des champs personnalisés Discogs
const SANS_LOCALISATION = "Localisation non remplie";   // option du filtre : un exemplaire au moins sans Localisation
const CHAMP_NOTES_PERSO = "Notes personnelles";
const CHAMP_LIENS = "Liens externes";
const CHAMP_DESCRIPTION = "Description";
const CHAMP_FAVORIS = "Pistes favorites";    // numéros des plages favorites, tels que Discogs les écrit : « 1, 8 »
const CHAMP_STATUT = "Statut d’écoute";       // champ liste Discogs : « À écouter », « Favori »… ou « Aucun »
const STATUT_NEUTRE = "Aucun";                // option de « Statut » qui démarque (Discogs refuse de vider une liste)
const SANS_STATUT = "Sans statut";            // filtre et stats : « Aucun » ou champ vide
const STATUTS_CONNUS = ["À écouter", "Favori", "À chercher"];         // boutons proposés si la synchro n'a pas encore lu la liste
const REPERES_STATUT = { "a ecouter": "🎧", favori: "★", "a chercher": "🔍" }; // repère par statut (clé sans accents ni majuscules)
// « À chercher » : disque physique égaré (la Localisation dit où chercher), à distinguer de la localisation « Introuvable ».
const BLOCS_STATUT = { favori: "Favoris" };                // nom du bloc de l'index, s'il diffère du statut
const CHAMP_ANNEE_MANUELLE = "Année d’enregistrement (manuelle)";  // champ texte : « 1958 », « 1958-1961 », « 2003 & 2010 » ou « à trouver »
const A_TROUVER = "à trouver";
const CHAMP_PHOTO = "Photo principale";        // champ liste Discogs : « Automatique » (MusicBrainz d'abord) ou « Discogs »
const PHOTO_DISCOGS = "Discogs";
const PHOTO_AUTOMATIQUE = "Automatique";
const CHAMP_LIVE = "Live / Studio";           // champ liste Discogs : « Live », « Live et Studio », « Studio » ou vide
const LIVE = "Live";                           // option de « Live / Studio » donnée automatiquement
const NON_PRECISE = "Non renseigné";          // « Live / Studio » vide, ou option « Non renseigné » sur Discogs
const SANS_CATEGORIE = "Sans catégorie";      // exemplaires rangés dans aucun dossier Discogs
const CATEGORIE_A_VENDRE = "À Vendre";        // dossier Discogs rangé en dernier (casse et accents ignorés)
// Méta-catégories : chaque dossier Discogs (catégorie) est rangé dans une seule méta-catégorie.
// Rien n'est écrit sur Discogs : la table est ici. Un dossier absent de la table va dans META_PAR_DEFAUT.
// Les noms des dossiers sont comparés sans tenir compte des majuscules ni des accents.
const META_CATEGORIES = {
  Chanson: ["Chanson française", "Chanson internationale"],
  Classique: ["Classique divers", "Classique Orchestre", "Classique Voix", "Clavecin et Orgue", "Guitare classique",
              "Opéra - Lyrique", "Piano Classique", "Piano et Orchestre", "String quartet", "Violon"],
  Divers: ["Electronic", "Pop Rock Folk", "Soull Funk R&B GBM", "Soundtrack B.O.", SANS_CATEGORIE, CATEGORIE_A_VENDRE],
  Jazz: ["Blues", "Experimental Jazz", "Jazz", "Jazz Big Band", "Jazz Fusion", "Jazz Guitar", "Jazz piano trio", "Jazz vocal", "Latin Jazz", "Piano solo"],
  World: ["Brazil", "Flamenco", "India", "World"],
};
const META_PAR_DEFAUT = "Divers";             // méta-catégorie d'un nouveau dossier, tant qu'il n'est pas dans la table
const META_CLASSIQUE = "Classique";           // sert aussi à séparer compositeurs et œuvres « classiques / autres »
const PREFIXE_META = "méta:";                 // valeur du filtre Catégorie pour une méta-catégorie (« méta:Jazz »)
const VIGNETTES_VISIBLES = 14;                // vignettes par source de photos, avant « Voir les N photos restantes »
const ZOOM = 2.5;                             // grossissement de la visionneuse
const LIGNES_MIN_EDITION = 4;                 // hauteur minimale des zones de texte du formulaire
const LONGUEUR_MAX_CHAMP = 255;               // Discogs refuse un champ texte plus long (constaté le 31/10/2026)
const API_DISCOGS = "https://api.discogs.com";
const CLE_JETON = "jeton-discogs";            // noms des réglages rangés dans le navigateur
const CLE_MODIFICATIONS = "modifications-en-attente";

// Les catégories de personnes produites par le script, dans l'ordre d'affichage.
const CATEGORIES_PERSONNES = [
  { cle: "compositeurs", libelle: "Compositeurs" },
  { cle: "paroliers", libelle: "Paroliers" },
  { cle: "arrangeurs", libelle: "Arrangeurs" },
  { cle: "transcriptions", libelle: "Transcriptions" },
  { cle: "cadences", libelle: "Cadences" },
  { cle: "interpretes", libelle: "Interprètes" },
  { cle: "remix", libelle: "Remix" },
  { cle: "producteurs", libelle: "Producteurs" },
  { cle: "ingenieurs_son", libelle: "Ingénieurs du son" },
  { cle: "photographes", libelle: "Photographes" },
  { cle: "artwork", libelle: "Artwork" },
  { cle: "textes_livret", libelle: "Textes du livret" },
];

// Crédits toujours visibles dans la fiche ; les autres sont sous « Voir les autres crédits ».
const CREDITS_VISIBLES = ["compositeurs", "paroliers", "arrangeurs", "transcriptions", "cadences", "interpretes"];

// Regroupement des formats Discogs pour le filtre et les statistiques (choix du 29/10/2026) :
// pas de DVD seul dans la collection. Le JSON garde les formats exacts de Discogs.
// « Vinyl » et « Cassette » restent tels quels (02/11/2026) : ils signalent une fiche Discogs à corriger.
const REGROUPEMENT_FORMATS = {
  "DVD": "CD + DVD",
  "All Media": "CD + DVD",
};
const formatRegroupe = (nom) => REGROUPEMENT_FORMATS[nom] || nom;

// Coffret (« Box Set » sur Discogs) : affiché en français, avec le type de disques qu'il contient.
const FORMAT_COFFRET = "Box Set";
const NOMS_DISQUES = { Vinyl: ["Vinyle", "Vinyles"], LP: ["Vinyle", "Vinyles"] };   // CD, DVD… restent tels quels
const nomDeDisque = (nom, nombre) => (NOMS_DISQUES[nom] || [nom, nom])[nombre > 1 ? 1 : 0];

/** Formats d'une édition pour le filtre et les stats : « Coffret CD » plutôt que « Box Set » + « CD ». */
function formatsAffiches(formats) {
  formats = formats || [];
  if (!formats.some((f) => f.nom === FORMAT_COFFRET)) return formats.map((f) => formatRegroupe(f.nom));
  const contenu = formats.find((f) => !FORMATS_EMBALLAGE.includes(f.nom));
  return ["Coffret " + (contenu ? nomDeDisque(contenu.nom, 2) : "")].map((t) => t.trim());
}

// Formats Discogs qui sont des emballages et non des disques (pour le comptage).
const FORMATS_EMBALLAGE = ["Box Set", "All Media"];

// ---------------------------------------------------------------------------
// État de la page : les données et les choix de l'utilisateur
// ---------------------------------------------------------------------------

let editions = [];        // un élément par édition (release_id), exemplaires regroupés
let infosCollection = {}; // en-tête du fichier : utilisateur, date de génération…
let modifications = {};   // modifications faites ici, en attente de la synchro (par instance_id)

const etat = {
  vue: "hasard",            // page d'ouverture : « Au hasard »
  recherche: "",
  role: "partout",
  tri: "artiste",
  categorie: "",
  genre: "",
  style: "",
  format: "",
  label: "",
  anneeMin: null,
  anneeMax: null,
  enregMin: null,           // années d'enregistrement (MusicBrainz), « de… à… »
  enregMax: null,
  localisation: "",
  double: false,
  avecNotes: false,
  correspondanceMB: "",     // "", "exacte", "album" ou "aucune"
  avecOeuvres: false,
  oeuvresIncompletes: false,
  avecFavoris: false,
  avecEcoute: false,        // édition avec un lien d'écoute (Qobuz ou Apple Music)
  statut: "",               // "" (tous), "À écouter", "Favori"…, ou SANS_STATUT
  enregistrement: "",       // "" (tous), "Live", "Live et Studio", "Studio"…
  ajoutJours: null,         // 7 ou 30 : éditions ajoutées ces derniers jours (clic dans les statistiques)
  oeuvre: null,             // œuvre MusicBrainz choisie : { id, titre, compositeur }
  blocIndex: "compositeurs_classiques", // bloc affiché dans l'onglet Index
};

// Filtres remis à zéro (boutons « Effacer les filtres » et « Effacer ») : la recherche reste.
const FILTRES_SEULS_VIDES = {
  categorie: "", genre: "", style: "", format: "", label: "", anneeMin: null, anneeMax: null,
  enregMin: null, enregMax: null,
  localisation: "", double: false, avecNotes: false, correspondanceMB: "", avecOeuvres: false, oeuvresIncompletes: false,
  avecFavoris: false, avecEcoute: false,
  statut: "", enregistrement: "", ajoutJours: null, oeuvre: null,
};
// Recherche et filtres remis à zéro (clic dans l'index).
const FILTRES_VIDES = { ...FILTRES_SEULS_VIDES, recherche: "", role: "partout" };

/**
 * Ajoute une croix ✕ à droite, dans une case de recherche : visible quand la case
 * contient du texte ; un clic l'efface et relance la recherche (événements input et change).
 * Renvoie l'enveloppe (case + croix), à placer là où était la case.
 */
function ajouterCroix(champ) {
  const croix = creer("button", { type: "button", classe: "effacer-champ", texte: "✕",
    title: "Effacer", "aria-label": "Effacer" });
  const enveloppe = creer("span", { classe: "case-effacable" });
  if (champ.parentNode) champ.replaceWith(enveloppe);
  enveloppe.append(champ, croix);
  const montrer = () => { croix.hidden = !champ.value; };
  champ.addEventListener("input", montrer);
  croix.addEventListener("click", () => {
    champ.value = "";
    champ.dispatchEvent(new Event("input", { bubbles: true }));
    champ.dispatchEvent(new Event("change", { bubbles: true }));
    champ.dispatchEvent(new Event("efface"));   // pour relancer la recherche sans attendre la pause
    montrer();
    champ.focus();
  });
  montrer();
  enveloppe.montrer = montrer;   // à rappeler quand le code change la valeur
  return enveloppe;
}

// Raccourci pour trouver un élément de la page par son identifiant.
const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------------------
// Petits outils
// ---------------------------------------------------------------------------

/** Met en minuscules et retire les accents : « Dvořák » -> « dvorak ». */
function normaliser(texte) {
  return String(texte || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Méta-catégorie d'une catégorie (dossier Discogs), d'après la table META_CATEGORIES. */
function metaDeCategorie(categorie) {
  for (const [meta, categories] of Object.entries(META_CATEGORIES)) {
    if (categories.some((c) => normaliser(c) === normaliser(categorie))) return meta;
  }
  return META_PAR_DEFAUT;
}

/** Vrai si la catégorie est « Sans catégorie » ou « À Vendre » : elle ne dit rien du genre de musique. */
function categorieNeutre(categorie) {
  return categorie === SANS_CATEGORIE || normaliser(categorie) === normaliser(CATEGORIE_A_VENDRE);
}

/** Ordre des catégories : alphabétique, puis « Sans catégorie », puis « À Vendre » en dernier. */
function comparerCategories(a, b) {
  const rang = (c) => normaliser(c) === normaliser(CATEGORIE_A_VENDRE) ? 2 : c === SANS_CATEGORIE ? 1 : 0;
  return rang(a) - rang(b) || comparerTextes(a, b);
}

/** Compare deux textes dans l'ordre alphabétique français (accents et majuscules ignorés). */
function comparerTextes(a, b) {
  return String(a || "").localeCompare(String(b || ""), "fr", { sensitivity: "base" });
}

/**
 * Crée un élément HTML. Le texte passe toujours par textContent :
 * un titre contenant « < » ou « & » ne peut donc pas casser la page.
 */
function creer(balise, attributs = {}, ...enfants) {
  const element = document.createElement(balise);
  for (const [nom, valeur] of Object.entries(attributs)) {
    if (valeur === null || valeur === undefined || valeur === false) continue;
    if (nom === "classe") element.className = valeur;
    else if (nom === "texte") element.textContent = valeur;
    else if (nom === "surclic") element.addEventListener("click", valeur);
    else element.setAttribute(nom, valeur === true ? "" : valeur);
  }
  for (const enfant of enfants.flat(Infinity)) {
    if (enfant === null || enfant === undefined || enfant === false) continue;
    element.append(enfant instanceof Node ? enfant : document.createTextNode(String(enfant)));
  }
  return element;
}

function formaterDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

function pluriel(nombre, singulier, plurielTexte) {
  return nombre + " " + (nombre > 1 ? plurielTexte || singulier + "s" : singulier);
}

/**
 * Discogs transforme les adresses des champs personnalisés en liens HTML :
 * « <a href="https://…" rel="nofollow" target="_blank">https://…</a> ».
 * On lit ce texte avec DOMParser, qui le découpe sans jamais l'exécuter,
 * puis on reconstruit nous-mêmes du texte et des liens : aucune balise venue
 * de Discogs n'entre telle quelle dans la page.
 */
function lireHtmlDiscogs(texte) {
  return new DOMParser().parseFromString(String(texte || ""), "text/html").body;
}

/** Le texte d'un champ sans les balises : pour la recherche. */
function texteSansBalises(texte) {
  return lireHtmlDiscogs(texte).textContent;
}

/** Vrai pour une adresse web (http ou https) : on n'accepte pas d'autres liens. */
function estAdresseWeb(adresse) {
  return /^https?:\/\//i.test(adresse || "");
}

function creerLien(adresse, texte) {
  return creer("a", { href: adresse, target: "_blank", rel: "noopener", texte: texte || adresse });
}

// Plateformes d'écoute en ligne, dans l'ordre d'affichage (liens trouvés par la synchro : scripts/liens_ecoute.py).
const PLATEFORMES_ECOUTE = [["qobuz", "Qobuz"], ["apple", "Apple Music"]];

/** Liens d'écoute de l'édition : [[nom de la plateforme, adresse]…], vide s'il n'y en a pas. */
function liensEcoute(edition) {
  const liens = edition.liens_ecoute || {};
  return PLATEFORMES_ECOUTE.filter(([cle]) => /^https:\/\//.test(liens[cle] || "")).map(([cle, nom]) => [nom, liens[cle]]);
}

/**
 * Transforme un champ en texte et liens cliquables : les liens de Discogs,
 * et aussi les adresses restées en clair (« voir https://… »).
 */
function texteAvecLiens(texte) {
  const morceaux = [];
  for (const noeud of lireHtmlDiscogs(texte).childNodes) {
    const adresse = noeud.nodeName === "A" ? noeud.getAttribute("href") : null;
    if (estAdresseWeb(adresse)) {
      morceaux.push(creerLien(adresse, noeud.textContent));
      continue;
    }
    // Texte ordinaire : on découpe autour des adresses écrites en clair.
    for (const partie of noeud.textContent.split(/(https?:\/\/\S+)/)) {
      if (partie) morceaux.push(estAdresseWeb(partie) ? creerLien(partie) : partie);
    }
  }
  return morceaux;
}

/**
 * Lit le champ « Liens externes » : une adresse par ligne, avec un nom facultatif
 * devant (« Diapason | https://… »). Sans nom, on affiche le nom du site.
 */
function lireLiensExternes(texte) {
  return String(texte || "").split(/\r?\n/).map((ligne) => {
    const corps = lireHtmlDiscogs(ligne);
    const lien = corps.querySelector("a[href]");
    let adresse = lien ? lien.getAttribute("href") : null;
    let reste = corps.textContent;
    if (lien) reste = reste.replace(lien.textContent, "");
    if (!estAdresseWeb(adresse)) {
      adresse = (reste.match(/https?:\/\/\S+/) || [null])[0];
      if (adresse) reste = reste.replace(adresse, "");
    }
    if (!adresse) return null;
    const nom = reste.replace(/[|:–-]\s*$/, "").trim();
    return { adresse, nom: nom || nomDuSite(adresse) };
  }).filter(Boolean);
}

/** « https://www.pitchfork.com/reviews/… » -> « pitchfork.com ». */
function nomDuSite(adresse) {
  try {
    return new URL(adresse).hostname.replace(/^www\./, "");
  } catch (erreur) {
    return adresse;
  }
}

/** Vrai si l'édition a une Description ou des Notes personnelles (repère ✎ et filtre). */
function aDesTextes(edition) {
  return edition.descriptions.length > 0 || edition.notesPerso.length > 0;
}

/** Vrai si un exemplaire au moins de l'édition n'a pas de Localisation (oubli de saisie). */
function sansLocalisation(edition) {
  return edition.exemplaires.some((e) => !(e.champs[CHAMP_LOCALISATION] || "").trim());
}

/** Vrai si l'édition a été ajoutée à la collection Discogs dans les `jours` derniers jours (date d'ajout du 1er exemplaire). */
function ajouteeDepuis(edition, jours) {
  return Boolean(edition.date_ajout) && Date.now() - new Date(edition.date_ajout).getTime() < jours * 864e5;
}

/** Vrai si deux noms de champ sont les mêmes, sans tenir compte de la casse ni des accents (« A ecouter » = « À écouter »). */
function memeNom(a, b) {
  // L'apostrophe droite ' et l'apostrophe typographique ’ comptent pareil.
  const nettoyer = (texte) => normaliser(String(texte).trim().replace(/[’‘`´]/g, "'"));
  return nettoyer(a) === nettoyer(b);
}

/** Comme valeursDuChamp, mais le nom du champ est reconnu sans tenir compte de la casse ni des accents. */
function valeursDuChampSouple(edition, nomChamp) {
  return [...new Set(edition.exemplaires.flatMap((e) => Object.entries(e.champs)
    .filter(([nom]) => memeNom(nom, nomChamp))
    .map(([, valeur]) => String(valeur || "").trim())).filter(Boolean))];
}

/** Valeurs d'un champ pour tous les exemplaires d'une édition, sans répétition. */
function valeursDuChamp(edition, nomChamp) {
  return [...new Set(edition.exemplaires.map((e) => (e.champs[nomChamp] || "").trim()).filter(Boolean))];
}

/** « 1, 8 » -> ["1", "8"] : positions de plages écrites dans le champ « Pistes favorites ». */
function lirePositions(texte) {
  return String(texte || "").split(/[,;\n]/).map((p) => p.trim()).filter(Boolean);
}

/**
 * Toutes les plages réelles d'une tracklist, mouvements compris, dans l'ordre du disque.
 * Chaque plage est donnée avec son titre complet : « Symphony No. 7 – II. Allegretto » pour un mouvement.
 */
function toutesLesPlages(plages, parent = "") {
  return (plages || []).flatMap((plage) => {
    if (plage.type === "intertitre") return [];
    const titre = parent ? parent + " – " + plage.titre : plage.titre;
    return (plage.sous_plages || []).length ? toutesLesPlages(plage.sous_plages, titre) : [{ plage, titre }];
  });
}

/** Plages favorites d'une édition, dans l'ordre du disque : [{ plage, titre }]. */
function plagesFavorites(edition) {
  return toutesLesPlages(edition.plages).filter(({ plage }) => plage.position && edition.favoris.has(plage.position));
}

/** « ★★★★☆ » pour une note sur 5. */
function etoiles(note) {
  return "★".repeat(note) + "☆".repeat(5 - note);
}

/**
 * Ligne « Année d'enregistrement : 1958 », « Années d'enregistrement : 1958 – 1963 »
 * ou « Année d'enregistrement : à trouver » ; rien si on ne la connaît pas.
 * La provenance est dans le bloc « Sources » en fin de fiche.
 */
function anneesEnregistrement(edition) {
  if (edition.annees_enregistrement_source === "a_trouver") return [["Année d'enregistrement", A_TROUVER]];
  const annees = edition.annees_enregistrement;
  if (!annees || !annees.length) return [];
  return [[annees[0] === annees[1] ? "Année d'enregistrement" : "Années d'enregistrement", texteAnneesEnregistrement(edition)]];
}

/** Texte d'une période : « 1958 » ou « 1958 – 1963 ». */
function textePeriode(annees) {
  return annees[0] === annees[1] ? String(annees[0]) : annees[0] + " – " + annees[1];
}

/** Périodes d'enregistrement : la liste saisie à la main (« 2003 et 2010 »), sinon [première, dernière]. */
function periodesEnregistrement(edition) {
  if (edition.periodes_enregistrement) return edition.periodes_enregistrement;
  const annees = edition.annees_enregistrement;
  return annees && annees.length ? [annees] : [];
}

/** « 1958 », « 1958 – 1963 » ou « 1958, 1960 – 1961 et 1963 ». */
function texteAnneesEnregistrement(edition) {
  const textes = periodesEnregistrement(edition).map(textePeriode);
  return textes.length > 1 ? textes.slice(0, -1).join(", ") + " et " + textes[textes.length - 1] : textes[0] || "";
}

// Provenance des années d'enregistrement (clé écrite par la synchro, voir scripts/annees.py).
const SOURCES_ANNEES = {
  manuelle: "correction manuelle",
  a_trouver: "« à trouver » (saisie manuelle)",
  musicbrainz: "MB sur édition exacte",
  musicbrainz_album: "MB sur autre édition de l'album",
  notes_discogs: "notes Discogs",
  titre: "titre",
};

/**
 * Lit le champ manuel « Année d’enregistrement (manuelle) » : { annees: [a, b] }, { aTrouver: true },
 * ou null (vide ou illisible). Même règle que scripts/annees.py.
 */
function saisieAnneesManuelle(edition) {
  const valeur = valeursDuChampSouple(edition, CHAMP_ANNEE_MANUELLE)[0] || "";
  if (!valeur) return null;
  if (memeNom(valeur, A_TROUVER)) return { aTrouver: true };
  // Une ou plusieurs années ou périodes : « 1958 », « 1958-1961 », « 2003 & 2010 », « 1958, 1960-1961 et 1963 ».
  const periodes = [];
  for (const morceau of valeur.split(/\s*(?:,|;|&|\bet\b)\s*/)) {
    const periode = morceau.match(/^(\d{4})(?:\s*[-–/]\s*(\d{4}))?$/);
    if (!periode) return null;
    const debut = Number(periode[1]);
    const fin = Number(periode[2] || debut);
    if (debut > fin) return null;
    periodes.push([debut, fin]);
  }
  periodes.sort((a, b) => a[0] - b[0]);
  const annees = [periodes[0][0], Math.max(...periodes.map((p) => p[1]))];
  return { annees, periodes: periodes.length > 1 ? periodes : null };
}

/**
 * Années d'enregistrement de l'édition : la saisie manuelle si elle existe (y compris une modification
 * faite depuis la page, avant la synchro), sinon l'année trouvée automatiquement par la synchro.
 */
function appliquerAnneesManuelles(edition) {
  const [anneesAuto, sourceAuto] = edition.annees_enregistrement_auto
    || [edition.annees_enregistrement, edition.annees_enregistrement_source];
  const manuelle = saisieAnneesManuelle(edition);
  edition.periodes_enregistrement = null;
  if (manuelle && manuelle.annees) {
    edition.annees_enregistrement = manuelle.annees;
    edition.periodes_enregistrement = manuelle.periodes;
    edition.annees_enregistrement_source = "manuelle";
    return;
  } else if (manuelle && manuelle.aTrouver) {
    edition.annees_enregistrement = null;
    edition.annees_enregistrement_source = "a_trouver";
  } else {
    edition.annees_enregistrement = anneesAuto || null;
    edition.annees_enregistrement_source = anneesAuto ? sourceAuto : null;
  }
}

/** Plages de l'édition (mouvements compris) : { total, avecOeuvre }. */
function compterOeuvres(edition) {
  const plages = toutesLesPlages(edition.plages);
  return { total: plages.length, avecOeuvre: plages.filter(({ plage }) => plage.oeuvre).length };
}

/** Vrai si MusicBrainz n'a donné une œuvre qu'à une partie des plages. */
function oeuvresIncompletes(edition) {
  const { total, avecOeuvre } = compterOeuvres(edition);
  return avecOeuvre > 0 && avecOeuvre < total;
}

/** Décrit les formats : « 2 × CD (Album, Remastered) », ou pour un coffret « Coffret 5 CD (Compilation, Remastered) ». */
function decrireFormats(formats) {
  if ((formats || []).some((f) => f.nom === FORMAT_COFFRET)) {
    // Nombre de disques par type (CD, Vinyle…), puis les précisions de Discogs, sans répétition.
    const parType = new Map();
    for (const f of formats.filter((f) => !FORMATS_EMBALLAGE.includes(f.nom))) {
      parType.set(f.nom, (parType.get(f.nom) || 0) + (f.quantite || 1));
    }
    const contenu = [...parType].map(([nom, nombre]) => nombre + " " + nomDeDisque(nom, nombre)).join(" + ");
    const details = [...new Set(formats.flatMap((f) => f.descriptions || []))];
    return "Coffret " + contenu + (details.length ? " (" + details.join(", ") + ")" : "");
  }
  return (formats || []).map((f) => {
    const quantite = f.quantite > 1 ? f.quantite + " × " : "";
    const details = f.descriptions && f.descriptions.length ? " (" + f.descriptions.join(", ") + ")" : "";
    return quantite + f.nom + details;
  }).join(" + ");
}

/**
 * Format affiché dans la fiche : tel quel, sauf si un format a été regroupé.
 * Alors : « CD + DVD (Discogs : 2 × CD + DVD (Album)) ».
 */
function decrireFormatsFiche(formats) {
  const detail = decrireFormats(formats);
  if (!(formats || []).some((f) => f.nom in REGROUPEMENT_FORMATS)) return detail;
  const regroupes = new Set(formats.map((f) => formatRegroupe(f.nom)));
  if (regroupes.has("CD + DVD")) regroupes.delete("CD");   // « CD + DVD » dit déjà qu'il y a un CD
  return [...regroupes].join(" · ") + " (Discogs : " + detail + ")";
}

/** Nombre de disques physiques d'une édition (un coffret de 5 CD compte pour 5). */
function nombreDeDisques(edition) {
  const disques = (edition.formats || [])
    .filter((f) => !FORMATS_EMBALLAGE.includes(f.nom))
    .reduce((total, f) => total + (f.quantite || 1), 0);
  return disques || 1;
}

// ---------------------------------------------------------------------------
// Chargement et préparation des données
// ---------------------------------------------------------------------------

/**
 * Le fichier contient une fiche par exemplaire. On regroupe les exemplaires
 * d'une même édition (même release_id) : une seule vignette, badge « ×2 ».
 */
function regrouperParEdition(disques) {
  const parEdition = new Map();
  for (const disque of disques) {
    const modif = modifications[disque.instance_id];
    const exemplaire = {
      instance_id: disque.instance_id,
      champs: appliquerModification(disque.champs || {}, modif),
      categorie_perso: disque.categorie_perso || null,
      date_ajout: disque.date_ajout,
      note: modif && "note" in modif ? modif.note || null : disque.note,
      modifie_le: modif ? modif.quand : null,
    };
    if (parEdition.has(disque.release_id)) {
      parEdition.get(disque.release_id).exemplaires.push(exemplaire);
    } else {
      parEdition.set(disque.release_id, { ...disque, exemplaires: [exemplaire] });
    }
  }

  return [...parEdition.values()].map((edition) => {
    // Date d'ajout de l'édition = celle du premier exemplaire ajouté.
    edition.date_ajout = edition.exemplaires.map((e) => e.date_ajout).filter(Boolean).sort()[0] || null;
    edition.localisations = valeursDuChamp(edition, CHAMP_LOCALISATION);
    edition.notesPerso = valeursDuChamp(edition, CHAMP_NOTES_PERSO);
    edition.descriptions = valeursDuChamp(edition, CHAMP_DESCRIPTION);
    edition.favoris = new Set(valeursDuChamp(edition, CHAMP_FAVORIS).flatMap(lirePositions));
    edition.statut = valeursDuChampSouple(edition, CHAMP_STATUT).find((v) => !memeNom(v, STATUT_NEUTRE)) || "";
    // « Live / Studio » : le champ perso Discogs s'il est rempli, sinon « Live » si le titre ou les notes
    // Discogs le disent (live_auto_source, calculé par la synchro), sinon « Non renseigné ».
    const live = valeursDuChampSouple(edition, CHAMP_LIVE).find((v) => !memeNom(v, NON_PRECISE));
    edition.liveAuto = !live && Boolean(edition.live_auto_source);
    edition.enregistrement = live || (edition.liveAuto ? LIVE : NON_PRECISE);
    // « Photo principale » = « Discogs » : la grande photo de la fiche est celle de Discogs, pas celle de MusicBrainz.
    edition.photoDiscogs = valeursDuChampSouple(edition, CHAMP_PHOTO).some((v) => memeNom(v, PHOTO_DISCOGS));
    // Catégories (dossiers Discogs) des exemplaires : en général une seule.
    edition.categories = [...new Set(edition.exemplaires.map((e) => e.categorie_perso || SANS_CATEGORIE))];
    edition.metas = [...new Set(edition.categories.map(metaDeCategorie))];
    edition.oeuvres = oeuvresDeLEdition(edition.plages || []);
    appliquerAnneesManuelles(edition);
    // Clés de tri par nom de famille, comme dans l'index : « Glenn Gould » est rangé à Gould.
    edition.cleArtiste = (edition.artistes_principaux || []).length ? cleDeTri(edition.artistes_principaux[0], true) : "";
    // Compositeur principal : le plus présent sur les plages (Discogs ne cite pas toujours le principal en
    // premier, surtout dans un coffret). Il sert au tri par compositeur et à la valeur affichée au-dessus de la photo.
    edition.presence = presenceDesNoms(edition);
    edition.compositeurPrincipal = parPresence(edition, edition.compositeurs)[0] || "";
    edition.cleCompositeur = edition.compositeurPrincipal ? cleDeTri(edition.compositeurPrincipal, true) : "";
    edition.index = construireIndexRecherche(edition);
    return edition;
  });
}

/**
 * Nombre de plages où chaque nom est crédité : { compte: Map(nom normalisé -> plages), total }.
 * Un crédit posé sur un groupe de plages (une œuvre et ses mouvements) compte pour chacune ;
 * le compositeur de l'œuvre trouvé par MusicBrainz compte aussi.
 */
function presenceDesNoms(edition) {
  const compte = new Map();
  let total = 0;
  const parcourir = (plages, herites) => {
    for (const plage of plages || []) {
      if (plage.type === "intertitre") continue;
      const noms = new Set(herites);
      for (const nom of plage.artistes || []) noms.add(normaliser(nom));
      for (const credit of plage.credits || []) noms.add(normaliser(credit.nom));
      if ((plage.sous_plages || []).length) {
        parcourir(plage.sous_plages, noms);
        continue;
      }
      if (plage.oeuvre && plage.oeuvre.compositeur) {
        for (const nom of plage.oeuvre.compositeur.split(", ")) noms.add(normaliser(nom));
      }
      total += 1;
      for (const nom of noms) compte.set(nom, (compte.get(nom) || 0) + 1);
    }
  };
  parcourir(edition.plages, new Set());
  return { compte, total };
}

/**
 * Les noms rangés du plus présent sur les plages au moins présent (ordre de Discogs à égalité).
 * Un nom crédité seulement sur le disque entier, sans plage précise, vaut pour toutes les plages.
 */
function parPresence(edition, noms) {
  const { compte, total } = edition.presence || { compte: new Map(), total: 0 };
  const poids = (nom) => compte.get(normaliser(nom)) || total;
  return (noms || []).map((nom, rang) => [nom, poids(nom), rang])
    .sort((a, b) => b[1] - a[1] || a[2] - b[2])
    .map(([nom]) => nom);
}

/** Prépare, pour chaque édition, les textes dans lesquels la recherche cherchera. */
function construireIndexRecherche(edition) {
  const index = {
    titre: normaliser(edition.titre),
    artistes_principaux: normaliser((edition.artistes_principaux || []).join(" | ")),
    labels: normaliser((edition.labels || []).map((l) => l.nom + " " + (l.catno || "")).join(" | ")),
    plages: normaliser(textesDesPlages(edition.plages || []).join(" | ")),
    oeuvres: normaliser([...edition.oeuvres.values()].map((o) => o.titre).join(" | ")),
    categorie: normaliser(edition.categories.join(" | ")),
  };
  for (const { cle } of CATEGORIES_PERSONNES) {
    index[cle] = normaliser((edition[cle] || []).join(" | "));
  }
  const notes = edition.exemplaires.map((e) => Object.values(e.champs).map(texteSansBalises).join(" ")).join(" ");
  index.partout = Object.values(index).join(" | ") + " | " + normaliser(notes);
  return index;
}

/** Titres et artistes de toutes les plages, mouvements compris. */
function textesDesPlages(plages) {
  return plages.flatMap((plage) => [plage.titre, ...(plage.artistes || []), ...textesDesPlages(plage.sous_plages || [])]);
}

/**
 * Œuvres MusicBrainz d'une édition : Map id -> { id, titre, compositeur }.
 * Comme dans la fiche, on garde l'œuvre parente quand il y en a une : le concerto,
 * et non chacun de ses mouvements.
 */
function oeuvresDeLEdition(plages) {
  const oeuvres = new Map();
  for (const plage of plages) {
    if (plage.oeuvre) {
      const o = oeuvreDeReference(plage.oeuvre);
      if (!oeuvres.has(o.id)) oeuvres.set(o.id, o);
    }
    for (const [id, o] of oeuvresDeLEdition(plage.sous_plages || [])) {
      if (!oeuvres.has(id)) oeuvres.set(id, o);
    }
  }
  return oeuvres;
}

// MusicBrainz a parfois deux fiches pour la même œuvre (« Iberia, B. 47 » : Ciccolini d'un côté,
// un disque de guitare de l'autre). On les regroupe quand le titre et le compositeur sont identiques :
// id MusicBrainz -> id retenu (le premier rencontré).
let idsCanoniques = new Map();

/** Remplit idsCanoniques à partir des plages de tous les disques (à faire avant de regrouper les éditions). */
function regrouperOeuvresJumelles(disques) {
  const parCle = new Map();
  idsCanoniques = new Map();
  const parcourir = (plages) => {
    for (const plage of plages || []) {
      if (plage.oeuvre) {
        const reference = plage.oeuvre.parente || plage.oeuvre;
        const cle = normaliser(plage.oeuvre.compositeur) + "|" + normaliser(reference.titre).replace(/\s+/g, " ").trim();
        if (!parCle.has(cle)) parCle.set(cle, reference.id);
        else if (parCle.get(cle) !== reference.id) idsCanoniques.set(reference.id, parCle.get(cle));
      }
      parcourir(plage.sous_plages);
    }
  };
  for (const disque of disques) parcourir(disque.plages);
}

/** L'œuvre à afficher pour une plage : l'œuvre parente s'il y en a une (le concerto plutôt que le mouvement). */
function oeuvreDeReference(oeuvre) {
  const reference = oeuvre.parente || oeuvre;
  return { id: idsCanoniques.get(reference.id) || reference.id, titre: reference.titre, compositeur: oeuvre.compositeur };
}

/** « Le quattro stagioni (Antonio Vivaldi) » */
function nomOeuvre(oeuvre) {
  return oeuvre.titre + (oeuvre.compositeur ? " (" + oeuvre.compositeur + ")" : "");
}

async function chargerCollection() {
  afficherMessage("Chargement de la collection…");
  try {
    // « no-cache » : le navigateur vérifie toujours s'il existe une version plus récente.
    const commentairesLus = chargerCommentaires();   // en même temps que la collection
    const reponse = await fetch(FICHIER_COLLECTION, { cache: "no-cache" });
    if (!reponse.ok) throw new Error("code " + reponse.status);
    const donnees = await reponse.json();
    infosCollection = donnees;
    modifications = modificationsEnAttente(donnees.genere_le);
    regrouperOeuvresJumelles(donnees.disques || []);
    editions = regrouperParEdition(donnees.disques || []);
    await commentairesLus;
  } catch (erreur) {
    afficherMessage(
      "Impossible de lire " + FICHIER_COLLECTION + " (" + erreur.message + "). " +
      "Lance d'abord la synchro, puis ouvre la page via un serveur local (voir le README)."
    );
    return;
  }
  remplirFiltres();
  afficher();
}

// ---------------------------------------------------------------------------
// Filtres : listes de choix, lecture et application
// ---------------------------------------------------------------------------

/** Compte les valeurs d'une liste d'éditions : { "Jazz": 54, "Classical": 210, … }. */
function compter(liste, extraireValeurs) {
  const compte = new Map();
  for (const edition of liste) {
    for (const valeur of new Set(extraireValeurs(edition))) {
      if (valeur) compte.set(valeur, (compte.get(valeur) || 0) + 1);
    }
  }
  return compte;
}

const EXTRACTEURS = {
  categorie: (e) => e.categories,
  genre: (e) => e.genres || [],
  style: (e) => e.styles || [],
  format: (e) => formatsAffiches(e.formats),
  label: (e) => (e.labels || []).map((l) => l.nom),
  localisation: (e) => e.localisations,
  enregistrement: (e) => [e.enregistrement],
  statut: (e) => [e.statut || SANS_STATUT],
};

/** Ordre des statuts : dans l'ordre de la liste Discogs, « Sans statut » en dernier. */
function comparerStatuts(a, b) {
  const ordre = optionsStatut();
  const rang = (v) => (v === SANS_STATUT ? 1e6 : (ordre.findIndex((o) => memeNom(o, v)) + 1 || 1e5));
  return rang(a) - rang(b) || comparerTextes(a, b);
}

/** Choix de « Statut » proposés en boutons (sans l'option neutre) : ceux de la liste Discogs lue par la synchro. */
function optionsStatut() {
  const listes = infosCollection.options_listes || {};
  const nom = Object.keys(listes).find((n) => memeNom(n, CHAMP_STATUT));
  const options = nom ? listes[nom] : STATUTS_CONNUS;
  return options.filter((o) => !memeNom(o, STATUT_NEUTRE));
}

/** Repère d'un statut : 🎧, ★, ou, pour un statut ajouté plus tard sur Discogs, son nom. */
function repereStatut(statut) {
  return REPERES_STATUT[normaliser(statut)] || null;
}

/** Ordre des choix « Live / Studio » : alphabétique, « Non renseigné » (champ vide) en dernier. */
function comparerEnregistrements(a, b) {
  return (a === NON_PRECISE) - (b === NON_PRECISE) || comparerTextes(a, b);
}

function remplirListe(select, compte, libelleTous, comparer = comparerTextes) {
  const valeurs = [...compte.keys()].sort(comparer);
  select.replaceChildren(
    creer("option", { value: "", texte: libelleTous }),
    ...valeurs.map((v) => creer("option", { value: v, texte: v + " (" + compte.get(v) + ")" }))
  );
}

/**
 * Liste « Catégorie » : chaque méta-catégorie (« Jazz (115) », qui prend tous ses dossiers),
 * suivie de ses catégories en retrait. Les valeurs des méta-catégories commencent par PREFIXE_META,
 * pour ne pas confondre la méta « Jazz » et le dossier « Jazz ».
 */
function remplirFiltreCategorie() {
  const parMeta = compter(editions, (e) => e.metas);
  const parCategorie = compter(editions, EXTRACTEURS.categorie);
  const retrait = "\u00a0\u00a0\u00a0\u00a0";
  $("filtre-categorie").replaceChildren(
    creer("option", { value: "", texte: "Toutes" }),
    ...[...parMeta.keys()].sort(comparerTextes).flatMap((meta) => [
      creer("option", { value: PREFIXE_META + meta, classe: "option-meta", texte: meta + " (" + parMeta.get(meta) + ")" }),
      ...[...parCategorie.keys()].filter((c) => metaDeCategorie(c) === meta).sort(comparerCategories)
        .map((c) => creer("option", { value: c, texte: retrait + c + " (" + parCategorie.get(c) + ")" })),
    ])
  );
}

function remplirFiltres() {
  remplirFiltreCategorie();
  remplirListe($("filtre-genre"), compter(editions, EXTRACTEURS.genre), "Tous");
  remplirListe($("filtre-style"), compter(editions, EXTRACTEURS.style), "Tous");
  remplirListe($("filtre-format"), compter(editions, EXTRACTEURS.format), "Tous");
  remplirListe($("filtre-localisation"), compter(editions, EXTRACTEURS.localisation), "Toutes");
  // En bas de la liste : les oublis de saisie (un exemplaire au moins sans Localisation).
  const nbSansLocalisation = editions.filter(sansLocalisation).length;
  if (nbSansLocalisation) $("filtre-localisation").append(
    creer("option", { value: SANS_LOCALISATION, texte: SANS_LOCALISATION + " (" + nbSansLocalisation + ")" }));
  remplirListe($("filtre-enregistrement"), compter(editions, EXTRACTEURS.enregistrement), "Tous", comparerEnregistrements);
  remplirListe($("filtre-statut"), compter(editions, EXTRACTEURS.statut), "Tous", comparerStatuts);

  // Nombre d'éditions de toute la collection, à côté des choix fixes et des cases à cocher.
  const nombre = (test) => " (" + editions.filter(test).length + ")";
  for (const option of $("filtre-musicbrainz").options) {
    if (option.value) {
      option.textContent = option.dataset.libelle + nombre((e) => correspondanceMB(e) === option.value);
    }
  }
  const libelleCase = (id, texte, test) => { $(id).nextElementSibling.textContent = texte + nombre(test); };
  libelleCase("filtre-double", "En double ou plus", (e) => e.exemplaires.length >= 2);
  libelleCase("filtre-notes", "Description ou notes", aDesTextes);
  libelleCase("filtre-oeuvres", "Avec œuvres identifiées", (e) => e.oeuvres.size > 0);
  libelleCase("filtre-oeuvres-incompletes", "Œuvres incomplètes", oeuvresIncompletes);
  libelleCase("filtre-favoris", "Avec pistes favorites", (e) => e.favoris.size > 0);
  libelleCase("filtre-ecoute", "Avec lien d'écoute", (e) => liensEcoute(e).length > 0);

  // Les labels sont nombreux : liste de suggestions pour la saisie.
  const labels = [...compter(editions, EXTRACTEURS.label).keys()].sort(comparerTextes);
  $("liste-labels").replaceChildren(...labels.map((l) => creer("option", { value: l })));

  // Sélecteur « Chercher dans » : seulement les catégories présentes dans la collection.
  // « Partout » en premier, puis les autres par ordre alphabétique.
  const roles = [
    ["titre", "Titre"],
    ["artistes_principaux", "Artiste principal"],
    ...CATEGORIES_PERSONNES
      .filter(({ cle }) => editions.some((e) => (e[cle] || []).length))
      .map(({ cle, libelle }) => [cle, libelle]),
    ["labels", "Label"],
    ...(editions.some((e) => (e.plages || []).length) ? [["plages", "Titres des plages"]] : []),
    ...(editions.some((e) => e.oeuvres.size) ? [["oeuvres", "Œuvres"]] : []),
  ].sort((a, b) => comparerTextes(a[1], b[1]));
  roles.unshift(["partout", "Partout"]);
  $("role-recherche").replaceChildren(...roles.map(([v, t]) => creer("option", { value: v, texte: t })));
}

/** Lit les champs de la page et met à jour l'état. */
function lireControles() {
  etat.recherche = $("recherche").value.trim();
  etat.role = $("role-recherche").value;
  etat.tri = $("tri").value;
  etat.categorie = $("filtre-categorie").value;
  etat.genre = $("filtre-genre").value;
  etat.style = $("filtre-style").value;
  etat.format = $("filtre-format").value;
  etat.label = $("filtre-label").value.trim();
  etat.anneeMin = parseInt($("filtre-annee-min").value, 10) || null;
  etat.anneeMax = parseInt($("filtre-annee-max").value, 10) || null;
  etat.enregMin = parseInt($("filtre-enreg-min").value, 10) || null;
  etat.enregMax = parseInt($("filtre-enreg-max").value, 10) || null;
  etat.localisation = $("filtre-localisation").value;
  etat.double = $("filtre-double").checked;
  etat.avecNotes = $("filtre-notes").checked;
  etat.correspondanceMB = $("filtre-musicbrainz").value;
  etat.avecOeuvres = $("filtre-oeuvres").checked;
  etat.oeuvresIncompletes = $("filtre-oeuvres-incompletes").checked;
  etat.avecFavoris = $("filtre-favoris").checked;
  etat.avecEcoute = $("filtre-ecoute").checked;
  etat.statut = $("filtre-statut").value;
  etat.enregistrement = $("filtre-enregistrement").value;
}

/** Recopie l'état dans les champs (quand le code change un filtre, par un clic sur un nom par ex.). */
function ecrireControles() {
  $("recherche").value = etat.recherche;
  $("role-recherche").value = etat.role;
  $("tri").value = etat.tri;
  $("filtre-categorie").value = etat.categorie;
  $("filtre-genre").value = etat.genre;
  $("filtre-style").value = etat.style;
  $("filtre-format").value = etat.format;
  $("filtre-label").value = etat.label;
  $("filtre-annee-min").value = etat.anneeMin || "";
  $("filtre-annee-max").value = etat.anneeMax || "";
  $("filtre-enreg-min").value = etat.enregMin || "";
  $("filtre-enreg-max").value = etat.enregMax || "";
  $("filtre-localisation").value = etat.localisation;
  $("filtre-double").checked = etat.double;
  $("filtre-notes").checked = etat.avecNotes;
  $("filtre-musicbrainz").value = etat.correspondanceMB;
  $("filtre-oeuvres").checked = etat.avecOeuvres;
  $("filtre-oeuvres-incompletes").checked = etat.oeuvresIncompletes;
  $("filtre-favoris").checked = etat.avecFavoris;
  $("filtre-ecoute").checked = etat.avecEcoute;
  $("filtre-statut").value = etat.statut;
  $("filtre-enregistrement").value = etat.enregistrement;
  // Les croix ✕ suivent les valeurs écrites par le code.
  for (const enveloppe of document.querySelectorAll(".case-effacable")) if (enveloppe.montrer) enveloppe.montrer();
}

function nombreDeFiltresActifs() {
  return [etat.categorie, etat.genre, etat.style, etat.format, etat.label, etat.anneeMin, etat.anneeMax,
          etat.enregMin, etat.enregMax, etat.localisation, etat.double, etat.avecNotes, etat.correspondanceMB, etat.avecOeuvres, etat.oeuvresIncompletes,
          etat.avecFavoris, etat.avecEcoute, etat.statut, etat.enregistrement, etat.ajoutJours, etat.oeuvre].filter(Boolean).length;
}

/**
 * Correspondance MusicBrainz de l'édition, regroupée comme dans le filtre : "exacte"
 * (lien Discogs ou code-barre), "album", "aucune", ou "" si elle n'a pas encore été cherchée.
 */
function correspondanceMB(edition) {
  const methode = edition.musicbrainz_methode;
  if (methode === "edition" || methode === "code_barre" || methode === "manuel") return "exacte";
  return methode || "";
}

/** Vrai si l'édition passe la recherche et tous les filtres. */
// ---------------------------------------------------------------------------
// Recherche « intelligente » : un petit analyseur à descente récursive
// ---------------------------------------------------------------------------
// Syntaxe (convention de Google, opérateurs en MAJUSCULES seulement) :
//   bach gould            les deux mots, n'importe où (ET implicite)
//   "glenn gould"         l'expression entière (guillemets droits, “ ” ou « »)
//   bach OU haendel       l'un ou l'autre
//   chopin SAUF nocturnes exclure
//   (bach OU haendel) gould   parenthèses pour combiner
//   K. 386, BWV 1007, op. 27  un numéro de catalogue compte comme un tout
// Priorités, comme × avant + en calcul : SAUF, puis ET, puis OU.

const DELAI_RECHERCHE = 300;   // ms de pause dans la frappe avant de chercher (Entrée : tout de suite)
const TYPES_CATALOGUE = "bwv|buxwv|hwv|twv|rv|kv|k|hob|woo|op|d|s|l|sv|sz|bb|fp|cd|b|kk|z|wq|h|no|nr|n°";
// Un jeton : parenthèse, expression entre guillemets, numéro de catalogue, ou mot.
const RE_JETON = new RegExp(
  "[()]" +
  "|[\"“”«»„][^\"“”«»„]*[\"“”«»„]?" +
  "|(?:" + TYPES_CATALOGUE + ")\\.?\\s*\\d+[a-z]?(?![0-9])(?=[\\s()\"“”«»„,;]|$)" +
  "|[^\\s()\"“”«»„]+", "gi");
const OPERATEURS = { ET: "et", OU: "ou", SAUF: "sauf" };

const echapperRegex = (texte) => texte.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Feuille de l'arbre : une expression régulière sur le texte normalisé, dont le 2e groupe
 * est le passage trouvé (pour le surlignage).
 */
function feuille(jeton) {
  if (/^["“”«»„]/.test(jeton)) {
    const expression = normaliser(jeton.replace(/["“”«»„]/g, "")).trim();
    if (!expression) return null;
    return { feuille: new RegExp("()(" + echapperRegex(expression).replace(/\s+/g, "\\s+") + ")", "g") };
  }
  const numero = new RegExp("^(" + TYPES_CATALOGUE + ")\\.?\\s*(\\d+[a-z]?)$", "i").exec(normaliser(jeton));
  if (numero) {
    const type = numero[1].toLowerCase();
    const types = type === "k" || type === "kv" ? "kv?" : ["no", "nr", "n°"].includes(type) ? "(?:no|nr|n°)" : echapperRegex(type);
    return { feuille: new RegExp("(^|[^a-z0-9])(" + types + "\\.?\\s*" + echapperRegex(numero[2]) + ")(?![0-9])", "g") };
  }
  return { feuille: new RegExp("()(" + echapperRegex(normaliser(jeton)) + ")", "g") };
}

/** Arbre de la recherche : { et: [...] }, { ou: [...] }, { non: … } ou { feuille: RegExp } ; null si vide. */
function analyserRecherche(recherche) {
  const jetons = String(recherche || "").match(RE_JETON) || [];
  let i = 0;
  const regarder = () => jetons[i];
  const estOperateur = (j) => Object.prototype.hasOwnProperty.call(OPERATEURS, j);

  // ou := et ( OU et )*
  const lireOu = () => {
    const membres = [lireEt()];
    while (regarder() === "OU") { i++; membres.push(lireEt()); }
    const utiles = membres.filter(Boolean);
    return utiles.length > 1 ? { ou: utiles } : utiles[0] || null;
  };
  // et := sauf ( [ET] sauf )*   (le ET est implicite entre deux termes)
  const lireEt = () => {
    const membres = [];
    while (i < jetons.length && regarder() !== "OU" && regarder() !== ")") {
      if (regarder() === "ET") { i++; continue; }
      membres.push(lireSauf());
    }
    const utiles = membres.filter(Boolean);
    return utiles.length > 1 ? { et: utiles } : utiles[0] || null;
  };
  // sauf := SAUF sauf | primaire
  const lireSauf = () => {
    if (regarder() === "SAUF") {
      i++;
      const terme = i < jetons.length && !estOperateur(regarder()) && regarder() !== ")" ? lireSauf() : null;
      return terme ? { non: terme } : null;
    }
    return lirePrimaire();
  };
  // primaire := ( ou ) | feuille   (une parenthèse non fermée est fermée d'office)
  const lirePrimaire = () => {
    const jeton = jetons[i++];
    if (jeton === "(") {
      const dedans = lireOu();
      if (regarder() === ")") i++;
      return dedans;
    }
    return feuille(jeton);
  };

  const arbre = lireOu();
  while (i < jetons.length) {   // parenthèse fermante en trop : on l'ignore et on continue
    i++;
    const suite = lireOu();
    if (suite) return arbre ? { et: [arbre, suite] } : suite;
  }
  return arbre;
}

// La même recherche est évaluée pour chaque disque : on garde le dernier arbre construit.
let derniereRecherche = { texte: null, arbre: null };
function arbreDe(recherche) {
  // Un seul caractère ne trie rien d'utile (« b » est partout) : on attend le deuxième.
  if (String(recherche || "").trim().length < 2) return null;
  if (derniereRecherche.texte !== recherche) derniereRecherche = { texte: recherche, arbre: analyserRecherche(recherche) };
  return derniereRecherche.arbre;
}

/** Petit bouton « ? » à côté d'un champ de recherche : il ouvre l'aide sur la syntaxe. */
function boutonAide() {
  return creer("button", { type: "button", classe: "bouton-aide", "aria-label": "Syntaxe de la recherche", texte: "?",
    surclic: () => $("aide-recherche").showModal() });
}

function evaluer(arbre, texte) {
  if (!arbre) return true;
  if (arbre.feuille) { arbre.feuille.lastIndex = 0; return arbre.feuille.test(texte); }
  if (arbre.non) return !evaluer(arbre.non, texte);
  if (arbre.et) return arbre.et.every((a) => evaluer(a, texte));
  return arbre.ou.some((a) => evaluer(a, texte));
}

/** Vrai si `texte` (déjà normalisé) répond à la recherche. */
function rechercheTrouvee(texte, recherche) {
  return evaluer(arbreDe(recherche), texte);
}

/** Expressions à surligner : toutes les feuilles, sauf celles qu'on exclut (SAUF). */
function motifsDeRecherche(recherche) {
  const motifs = [];
  const parcourir = (arbre) => {
    if (!arbre || arbre.non) return;
    if (arbre.feuille) motifs.push(arbre.feuille);
    else (arbre.et || arbre.ou).forEach(parcourir);
  };
  parcourir(arbreDe(recherche));
  return motifs;
}

/**
 * N° Discogs reconnu dans la recherche : un nombre seul (« 20144050 »), le code affiché par Discogs
 * (« [r20144050] ») ou un lien collé (« https://www.discogs.com/fr/release/20144050-… »). Sinon null.
 */
function numeroDiscogsCherche(recherche) {
  const texte = String(recherche || "").trim();
  const lien = texte.match(/discogs\.com\/(?:[a-z-]+\/)*release\/(\d+)/i);
  if (lien) return Number(lien[1]);
  const seul = texte.match(/^\[?r?(\d+)\]?$/i);
  return seul ? Number(seul[1]) : null;
}

function correspond(edition) {
  if (etat.recherche) {
    // Un n° Discogs trouve son édition, en plus des résultats habituels (un n° de catalogue, par exemple).
    const numero = numeroDiscogsCherche(etat.recherche);
    const parNumero = numero !== null && edition.release_id === numero;
    if (!parNumero && /discogs\.com\//i.test(etat.recherche)) return false;
    if (!parNumero && !rechercheTrouvee(edition.index[etat.role] || "", etat.recherche)) return false;
  }
  if (etat.categorie && !(etat.categorie.startsWith(PREFIXE_META)
    ? edition.metas.includes(etat.categorie.slice(PREFIXE_META.length))
    : edition.categories.includes(etat.categorie))) return false;
  if (etat.genre && !(edition.genres || []).includes(etat.genre)) return false;
  if (etat.style && !(edition.styles || []).includes(etat.style)) return false;
  if (etat.format && !formatsAffiches(edition.formats).includes(etat.format)) return false;
  if (etat.label && !(edition.labels || []).some((l) => normaliser(l.nom).includes(normaliser(etat.label)))) return false;
  if ((etat.anneeMin || etat.anneeMax) && !edition.annee) return false;
  if (etat.anneeMin && edition.annee < etat.anneeMin) return false;
  if (etat.anneeMax && edition.annee > etat.anneeMax) return false;
  if (etat.enregMin || etat.enregMax) {
    // L'édition passe si une de ses périodes d'enregistrement touche les années choisies.
    const touche = ([debut, fin]) => !(etat.enregMin && fin < etat.enregMin) && !(etat.enregMax && debut > etat.enregMax);
    if (!periodesEnregistrement(edition).some(touche)) return false;
  }
  if (etat.localisation && !(etat.localisation === SANS_LOCALISATION ? sansLocalisation(edition)
    : edition.localisations.includes(etat.localisation))) return false;
  if (etat.ajoutJours && !ajouteeDepuis(edition, etat.ajoutJours)) return false;
  if (etat.double && edition.exemplaires.length < 2) return false;
  if (etat.avecNotes && !aDesTextes(edition)) return false;
  if (etat.correspondanceMB && correspondanceMB(edition) !== etat.correspondanceMB) return false;
  if (etat.avecOeuvres && !edition.oeuvres.size) return false;
  if (etat.oeuvresIncompletes && !oeuvresIncompletes(edition)) return false;
  if (etat.avecFavoris && !edition.favoris.size) return false;
  if (etat.avecEcoute && !liensEcoute(edition).length) return false;
  if (etat.statut && (edition.statut || SANS_STATUT) !== etat.statut) return false;
  if (etat.enregistrement && edition.enregistrement !== etat.enregistrement) return false;
  if (etat.oeuvre && !edition.oeuvres.has(etat.oeuvre.id)) return false;
  return true;
}

/**
 * Pour chaque tri : la valeur montrée au-dessus de la photo (rien pour Artiste principal et Titre,
 * déjà écrits sous la photo) et l'intertitre des éditions qui n'ont pas cette valeur (rangées à la fin).
 */
const INFOS_DE_TRI = {
  artiste: { sans: "Sans artiste principal", manque: (e) => !e.cleArtiste },
  compositeur: { sans: "Sans compositeur", manque: (e) => !e.cleCompositeur,
    valeur: (e) => e.compositeurPrincipal || "" },
  annee: { sans: "Sans année de parution", manque: (e) => !e.annee, valeur: (e) => (e.annee ? String(e.annee) : "") },
  enregistrement: { sans: "Sans année d'enregistrement", manque: (e) => !(e.annees_enregistrement || []).length,
    valeur: (e) => texteAnneesEnregistrement(e) },
  ajout: { sans: "Sans date d'ajout", manque: (e) => !e.date_ajout,
    valeur: (e) => (e.date_ajout ? new Date(e.date_ajout).toLocaleDateString("fr-FR") : "") },
};

/** Ordre d'affichage selon le tri choisi. Les valeurs manquantes vont à la fin. */
function trier(liste) {
  const avecVide = (a, b, comparer) => (!a && !b ? 0 : !a ? 1 : !b ? -1 : comparer(a, b));
  const parTitre = (a, b) => comparerTextes(a.titre, b.titre);

  const comparateurs = {
    artiste: (a, b) => avecVide(a.cleArtiste, b.cleArtiste, comparerTextes) || parTitre(a, b),
    compositeur: (a, b) => avecVide(a.cleCompositeur, b.cleCompositeur, comparerTextes) || parTitre(a, b),
    titre: parTitre,
    annee: (a, b) => avecVide(a.annee, b.annee, (x, y) => x - y) || parTitre(a, b),
    // Première année d'enregistrement, puis la dernière (1958 avant 1958 – 1963).
    enregistrement: (a, b) => avecVide(a.annees_enregistrement, b.annees_enregistrement,
      (x, y) => x[0] - y[0] || x[1] - y[1]) || parTitre(a, b),
    ajout: (a, b) => avecVide(b.date_ajout, a.date_ajout, comparerTextes),  // plus récents d'abord
  };
  return [...liste].sort(comparateurs[etat.tri] || comparateurs.artiste);
}

// ---------------------------------------------------------------------------
// Affichage
// ---------------------------------------------------------------------------

function afficherMessage(texte) {
  $("message").textContent = texte;
  $("message").hidden = !texte;
}

function afficher() {
  tourDAffichage++;
  const resultats = trier(editions.filter(correspond));

  // Compteur en haut : « 42 éditions sur 355 · 358 exemplaires »
  const nbExemplaires = editions.reduce((total, e) => total + e.exemplaires.length, 0);
  $("compteur").textContent = resultats.length === editions.length
    ? pluriel(editions.length, "édition") + " · " + pluriel(nbExemplaires, "exemplaire")
    : resultats.length + " sur " + pluriel(editions.length, "édition");

  const nbFiltres = nombreDeFiltresActifs();
  $("nb-filtres").textContent = nbFiltres;
  $("nb-filtres").hidden = nbFiltres === 0;
  // Bouton « Effacer les filtres » à droite du compteur : sans repasser par le panneau des filtres.
  $("effacer-filtres-entete").hidden = nbFiltres === 0 || etat.vue !== "collection";

  // Le tirage au hasard porte sur toute la collection : le message des filtres n'y a pas de sens.
  afficherMessage(resultats.length || etat.vue === "hasard" || etat.vue === "codebarre" ? "" : "Aucun disque ne correspond à ces critères.");
  afficherBandeau(resultats.length);

  $("vue-collection").hidden = etat.vue !== "collection";
  $("vue-statistiques").hidden = etat.vue !== "statistiques";
  $("vue-index").hidden = etat.vue !== "index";
  $("vue-hasard").hidden = etat.vue !== "hasard";
  $("vue-oeuvres").hidden = etat.vue !== "oeuvres";
  $("vue-codebarre").hidden = etat.vue !== "codebarre";
  if (etat.vue !== "codebarre") arreterCamera();   // la caméra s'éteint dès qu'on quitte l'onglet
  // La feuille de style masque ce qui n'agit pas sur la vue : tout l'outillage dans l'index
  // et dans « Au hasard », le tri dans les statistiques.
  document.body.dataset.vue = etat.vue;
  // L'onglet « Stats & Index » reste allumé dans l'index.
  const ongletAllume = etat.vue === "index" ? "statistiques" : etat.vue;
  document.querySelectorAll(".onglet").forEach((b) => b.classList.toggle("actif", b.dataset.vue === ongletAllume));

  if (etat.vue === "collection") (etat.oeuvre ? afficherPageOeuvre : afficherGrille)(resultats);
  else if (etat.vue === "statistiques") afficherStatistiques(resultats);
  else if (etat.vue === "index") afficherIndex();
  else if (etat.vue === "oeuvres") afficherOeuvres();
  else if (etat.vue === "codebarre") { if (!$("codebarre-resultat")) afficherCodeBarre(); }
  else afficherHasard();
}

// D'où l'on vient quand on clique sur une œuvre ou un nom (une fiche, les statistiques
// ou l'index), pour que le bouton « Revenir » y ramène :
// { etat, defilement, edition, libelle, apres }. `apres` : l'état juste après le clic ;
// dès que l'utilisateur change autre chose, le retour n'a plus de sens et disparaît.
let retour = null;

/** Bandeau au-dessus de la grille : l'œuvre choisie et/ou le bouton « Revenir ». */
function afficherBandeau(nombre) {
  if (retour && JSON.stringify(etat) !== retour.apres) retour = null;
  const visible = etat.vue === "collection" && Boolean(etat.oeuvre || retour);
  $("bandeau-oeuvre").hidden = !visible;
  if (!visible) return;
  const origine = retour && (retour.edition ? "à la fiche" : retour.etat.vue === "index" ? "à l'index"
    : retour.etat.vue === "oeuvres" ? "à la liste des œuvres" : retour.etat.vue === "hasard" ? "au tirage" : "aux statistiques");
  $("bandeau-oeuvre").replaceChildren(
    retour ? creer("button", { type: "button", classe: "bouton bouton-revenir", texte: "← Revenir " + origine, surclic: revenir }) : null,
    // Page Œuvre : son titre est dans la page ; sans « Revenir », un bouton pour retrouver la collection.
    ...(etat.oeuvre
      ? (retour ? [] : [creer("button", { type: "button", classe: "bouton bouton-revenir", texte: "← Toute la collection",
          surclic: () => { etat.oeuvre = null; ecrireControles(); afficher(); } })])
      : [creer("strong", { texte: retour.libelle }),
        creer("span", { classe: "discret", texte: " · " + pluriel(nombre, "édition") + " dans ma cédéthèque" })])
  );
}

/** Bouton « Revenir » : on retrouve la page d'avant (filtres, défilement, et la fiche ouverte). */
function revenir() {
  const precedent = retour;
  retour = null;
  Object.assign(etat, precedent.etat);
  ecrireControles();
  afficher();
  window.scrollTo({ top: precedent.defilement });
  if (precedent.edition) ouvrirFiche(precedent.edition);
}

/**
 * Affiche les disques correspondant à `changements` (une œuvre, une recherche…) en gardant
 * de quoi revenir. `edition` : la fiche d'où l'on vient ; `libelle` : texte du bandeau.
 */
function allerVers(changements, edition = null, libelle = "") {
  retour = { etat: { ...etat }, defilement: window.scrollY, edition, libelle };
  Object.assign(etat, changements, { vue: "collection" });
  retour.apres = JSON.stringify(etat);
  ecrireControles();
  if ($("fiche").open) $("fiche").close();
  afficher();
  window.scrollTo({ top: 0 });
}

/** Clic sur une œuvre : on affiche les disques qui la contiennent. `edition` : la fiche d'où l'on vient. */
function choisirOeuvre(oeuvre, edition = null) {
  allerVers({ oeuvre, recherche: "", role: "partout" }, edition);
}

// ---------------------------------------------------------------------------
// Page Œuvre : toutes mes versions d'une œuvre MusicBrainz
// ---------------------------------------------------------------------------

const INTERPRETES_VISIBLES = 3;                 // noms par version, avant « +N »
const ADRESSE_MB_OEUVRE = "https://musicbrainz.org/work/";
const API_MB = "https://musicbrainz.org/ws/2/work/";
const API_WIKIDATA = "https://www.wikidata.org/w/api.php";
const CLE_WIKIPEDIA = "wikipedia-oeuvres";      // réglage du navigateur : id d'œuvre -> { url, langue, date }
const JOURS_SANS_ARTICLE = 30;                  // « pas d'article » : on redemande à MusicBrainz au bout de 30 jours

/** Vrai si les deux noms désignent la même personne : même nom de famille (« Frédéric » / « Fryderyk » Chopin). */
function memePersonne(a, b) {
  const nomDeFamille = (nom) => normaliser(nom).split(/[\s,]+/).filter(Boolean).pop() || "";
  return normaliser(a) === normaliser(b) || (nomDeFamille(a).length > 2 && nomDeFamille(a) === nomDeFamille(b));
}

/**
 * Interprètes d'une version : les noms crédités sur ses plages (piano, direction, orchestre…),
 * sinon les artistes principaux de l'édition, sans les compositeurs.
 */
function interpretesDeLaVersion(edition, plages, oeuvre) {
  // Seulement les compositeurs de cette œuvre : une interprète qui compose d'autres plages du disque
  // (Eliane Elias) reste l'interprète de celle-ci.
  const compositeurs = [
    ...String(oeuvre.compositeur || "").split(/,\s*/),
    ...plages.flatMap(({ plage, groupes }) => [plage, ...groupes]
      .flatMap((p) => (p.credits || []).filter(estCreditDeCompositeur).map((c) => c.nom))),
  ].filter(Boolean);
  const pasCompositeur = (nom) => nom && !/^various$/i.test(nom) && !compositeurs.some((c) => memePersonne(c, nom));
  const surLesPlages = plages.flatMap(({ plage, groupes }) => [plage, ...groupes].flatMap((p) => [
    ...(p.artistes || []),
    ...(p.credits || []).filter((c) => !estCreditDeCompositeur(c)).map((c) => c.nom),
  ]));
  const noms = surLesPlages.filter(pasCompositeur);
  if (noms.length) return [...new Set(noms)];
  // Discogs ne dit rien sur les plages : artistes de l'enregistrement d'après MusicBrainz
  // (coffret « Various » : Academy of Ancient Music, Richard Egarr).
  const selonMusicBrainz = plages.flatMap(({ plage }) => (plage.oeuvre && plage.oeuvre.artistes) || []).filter(pasCompositeur);
  if (selonMusicBrainz.length) return [...new Set(selonMusicBrainz)];
  // Artistes principaux : on retire aussi les compositeurs des autres plages (John Field sur un disque
  // de nocturnes de Chopin et Field), sauf s'il ne reste personne (Eliane Elias, qui compose et joue).
  const principaux = (edition.artistes_principaux || []).filter(pasCompositeur);
  const sansAutresCompositeurs = principaux.filter((nom) => !(edition.compositeurs || []).some((c) => memePersonne(c, nom)));
  if (principaux.length) return [...new Set(sansAutresCompositeurs.length ? sansAutresCompositeurs : principaux)];
  // Toujours personne : l'artiste du disque compose ce qu'il joue (Amy Winehouse, John Coltrane).
  return [...new Set((edition.artistes_principaux || []).filter((nom) => nom && !/^various$/i.test(nom)))];
}

/**
 * Plages réelles avec les groupes qui les contiennent ({ plage, groupes }) : dans une compilation,
 * l'interprète est souvent crédité sur le titre de l'œuvre (le groupe), pas sur chaque mouvement.
 */
function plagesAvecHeritage(plages, groupes = []) {
  return (plages || []).flatMap((plage) => {
    if (plage.type === "intertitre") return [];
    return (plage.sous_plages || []).length
      ? plagesAvecHeritage(plage.sous_plages, [plage, ...groupes])
      : [{ plage, groupes }];
  });
}

/**
 * Clé d'une partie : son titre (sans celui de l'œuvre), et non son id MusicBrainz, pour que les
 * mouvements de deux fiches jumelles (voir regrouperOeuvresJumelles) tombent sur la même ligne.
 */
function idDeLaPartie(plage, oeuvre) {
  return plage.oeuvre.parente ? normaliser(titreDeLaPartie(plage.oeuvre.titre, oeuvre.titre)) : "entiere";
}

/** Titre d'une partie sans le titre de l'œuvre devant : « Selva morale e spirituale: Gloria » -> « Gloria ». */
function titreDeLaPartie(titre, titreOeuvre) {
  // « : » ou « : » à la française (espace avant) selon la langue du titre MusicBrainz.
  if (!titre.startsWith(titreOeuvre)) return titre;
  const reste = titre.slice(titreOeuvre.length).match(/^\s*:\s*(.+)$/);
  return reste ? reste[1] : titre;
}

/**
 * Mes versions de l'œuvre, parmi les éditions `liste` : une par édition, avec ses plages,
 * sa durée, ses interprètes et ses parties (mouvements ou pièces : id -> { titre, secondes }).
 */
function versionsDeLOeuvre(oeuvre, liste) {
  return liste.filter((e) => e.oeuvres.has(oeuvre.id)).flatMap((edition) => {
    const plages = plagesAvecHeritage(edition.plages).map((element, rang) => ({ ...element, rang }))
      .filter(({ plage }) => plage.oeuvre && oeuvreDeReference(plage.oeuvre).id === oeuvre.id);
    // Un coffret peut contenir plusieurs enregistrements de la même œuvre (Ciccolini : quatre Suite bergamasque).
    // Une partie déjà vue ouvre une nouvelle version quand l'œuvre recommence : après une coupure (autre
    // disque, autres plages entre deux), si la partie avait été entendue avant une coupure (Clair de lune
    // seul au CD 20, puis toute la suite au CD 21), ou si la plage suivante répète aussi une partie (Gould :
    // Contrapunctus I, II… à l'orgue, puis au piano). Sinon elle reste dans la version : un mouvement
    // en deux plages (Saint-Saëns, 3e symphonie), une reprise (Grande Ritournelle de La Belle Excentrique),
    // les deux états du Canon XIV (Emerson), ou une erreur de rattachement sur MusicBrainz.
    // La nouvelle version reprend les plages qui la précèdent sans interruption sur le même disque,
    // si elles suivent une coupure (Prélude et Menuet en tête du CD 21, après un Clair de lune seul au CD 20).
    const idDe = ({ plage }) => idDeLaPartie(plage, oeuvre);
    const disqueDe = ({ plage }) => disqueDeLaPosition(plage.position);
    const contigues = (avant, apres) => avant.rang === apres.rang - 1 && disqueDe(avant) === disqueDe(apres);
    const occurrences = [];
    plages.forEach((element, i) => {
      const courante = occurrences[occurrences.length - 1];
      const derniere = courante && courante[courante.length - 1];
      const suivante = plages[i + 1];
      const dejaVue = (e) => courante.some((x) => idDe(x) === idDe(e));
      // Œuvre entière découpée en plages sans mouvements MB (Le Mandarin merveilleux : 11 plages
      // reliées chacune à l'œuvre) : les plages qui se suivent sur le même disque forment une seule version.
      const suiteDeLOeuvre = derniere && idDe(element) === "entiere" && idDe(derniere) === "entiere"
        && derniere.rang === element.rang - 1
        && disqueDeLaPosition(derniere.plage.position) === disqueDeLaPosition(element.plage.position);
      // Début de la dernière suite sans coupure (autre disque, ou plage non contiguë) de la version en cours.
      let coupure = courante ? courante.length - 1 : 0;
      while (coupure > 0 && contigues(courante[coupure - 1], courante[coupure])) coupure--;
      // Même partie que la plage juste avant : un mouvement en plusieurs plages (Magnificat en 13 plages).
      const memePartie = derniere && idDe(element) !== "entiere" && idDe(derniere) === idDe(element)
        && contigues(derniere, element);
      const recommence = courante && !suiteDeLOeuvre && !memePartie && dejaVue(element)
        && (!contigues(derniere, element)
          || (suivante && contigues(element, suivante) && idDe(suivante) !== idDe(element) && dejaVue(suivante))
          || courante.slice(0, coupure).some((x) => idDe(x) === idDe(element)));
      if (!courante || recommence) {
        const reprises = [];
        // Plages reprenables : celles qui suivent la dernière coupure ; aucune s'il n'y en a pas.
        if (coupure === 0) coupure = courante ? courante.length : 0;
        while (courante && courante.length > coupure) {
          const derniere = courante[courante.length - 1];
          const suivante = reprises[0] || element;
          if (derniere.rang !== suivante.rang - 1
            || disqueDeLaPosition(derniere.plage.position) !== disqueDeLaPosition(element.plage.position)
            || reprises.some((e) => idDe(e) === idDe(derniere)) || idDe(derniere) === idDe(element)) break;
          reprises.unshift(courante.pop());
        }
        if (courante && !courante.length) occurrences.pop();
        occurrences.push(reprises);
      }
      occurrences[occurrences.length - 1].push(element);
    });
    return occurrences.map((plagesVersion) => {
      const parties = new Map();
      for (const { plage } of plagesVersion) {
        const id = idDeLaPartie(plage, oeuvre);
        const titre = plage.oeuvre.parente ? titreDeLaPartie(plage.oeuvre.titre, oeuvre.titre) : "Œuvre entière";
        if (!parties.has(id)) parties.set(id, { titre, secondes: 0, durees: [], ids: new Set() });
        parties.get(id).ids.add(plage.oeuvre.id);   // id MusicBrainz de la partie (partie favorite ♪)
        parties.get(id).secondes += secondesDe(plage.duree) || 0;
        parties.get(id).durees.push(secondesDe(plage.duree) || 0);   // 2 plages ou plus : rattachement à vérifier
        if (plage.position && edition.favoris.has(plage.position)) parties.get(id).favori = true;
      }
      return {
        edition, parties, plages: plagesVersion,
        // Plages de la version en favori (cœur sur la fiche du disque).
        favoris: plagesVersion.filter(({ plage }) => plage.position && edition.favoris.has(plage.position)).length,
        // Plusieurs versions dans la même édition : on dit sur quel disque est chacune (« CD 12 »).
        // Le premier disque sert de clé aux commentaires (cleVersion) : ne pas le changer.
        disque: occurrences.length > 1 ? disqueDeLaPosition(plagesVersion[0].plage.position) : null,
        // Ce qu'on affiche : « CD 40-41 » quand la version déborde sur le disque suivant (Ciccolini,
        // Harmonies poétiques et religieuses : parties 1 à 9 au CD 40, partie 10 au CD 41).
        disques: occurrences.length > 1 ? disquesDeLaVersion(plagesVersion) : null,
        duree: dureeTotale(plagesVersion.map(({ plage }) => plage)),
        interpretes: interpretesDeLaVersion(edition, plagesVersion, oeuvre),
        annees: edition.annees_enregistrement && edition.annees_enregistrement.length ? edition.annees_enregistrement : null,
      };
    });
  });
}

/** Disques d'une version : « CD 40 », ou « CD 40-41 » si ses plages s'étendent sur plusieurs disques. */
function disquesDeLaVersion(plagesVersion) {
  const premier = disqueDeLaPosition(plagesVersion[0].plage.position);
  const dernier = disqueDeLaPosition(plagesVersion[plagesVersion.length - 1].plage.position);
  if (!premier || !dernier || premier === dernier) return premier;
  // « CD 40 » et « CD 41 » -> « CD 40-41 » ; types différents (CD puis DVD) : les deux noms en entier.
  const [, type1, n1] = /^(\S+) (\d+)$/.exec(premier) || [];
  const [, type2, n2] = /^(\S+) (\d+)$/.exec(dernier) || [];
  return type1 && type1 === type2 ? type1 + " " + n1 + "-" + n2 : premier + "-" + dernier;
}

/** Ordre des versions : par année d'enregistrement, puis de parution ; sans année à la fin. */
function comparerVersions(a, b) {
  const annee = (v) => (v.annees ? v.annees[0] : v.edition.annee) || Infinity;
  return annee(a) - annee(b) || comparerTextes(a.edition.titre, b.edition.titre);
}

/** « 23 min » ou « 23 min 40 s » sous l'heure : la comparaison des versions a besoin des secondes. */
function texteDureeFine({ secondes, complete }) {
  if (!secondes) return "";
  if (secondes >= 3600) return texteDuree({ secondes, complete });
  const texte = Math.floor(secondes / 60) + " min " + String(secondes % 60).padStart(2, "0") + " s";
  return complete ? texte : "au moins " + texte;
}

/** « 4:05 » pour une case du tableau des parties. */
function texteMinutes(secondes) {
  return secondes ? Math.floor(secondes / 60) + ":" + String(secondes % 60).padStart(2, "0") : "";
}

/** Nom court d'une version (tête de colonne) : son premier interprète, ou le titre du disque. */
function nomCourtDeLaVersion(version) {
  return (version.interpretes[0] || version.edition.titre) + (version.disques ? " (" + version.disques + ")" : "");
}

function afficherPageOeuvre(liste) {
  const oeuvre = etat.oeuvre;
  // Rangées par catégorie (ordre habituel), puis par année d'enregistrement dans chaque catégorie.
  const versions = versionsDeLOeuvre(oeuvre, liste).map((v) => ({ ...v, categorie: categorieDeLaVersion(v) }))
    .sort((a, b) => comparerCategoriesParMeta(a.categorie, b.categorie) || comparerVersions(a, b));
  const parCategorie = new Map();
  for (const v of versions) {
    if (!parCategorie.has(v.categorie)) parCategorie.set(v.categorie, []);
    parCategorie.get(v.categorie).push(v);
  }
  const dureeMax = Math.max(...versions.map((v) => v.duree.secondes), 1);
  const liens = creer("p", { classe: "oeuvre-liens" },
    creerLien(ADRESSE_MB_OEUVRE + oeuvre.id, "MusicBrainz"));
  ajouterLienWikipedia(liens, oeuvre.id);
  // Repères (composition, première…) et liste des parties : MusicBrainz, puis Wikidata, à l'ouverture
  // de la page (gardés ensuite dans le navigateur). En attendant, ou hors connexion : les parties de mes disques.
  const reperes = creer("dl", { classe: "oeuvre-reperes", hidden: true });
  const parties = creer("section", { classe: "oeuvre-parties", hidden: true });
  remplirParties(parties, oeuvre, versions, null);
  infosDeLOeuvre(oeuvre.id).then((infos) => {
    remplirReperes(reperes, infos);
    if (infos.parties && infos.parties.length) remplirParties(parties, oeuvre, versions, infos.parties);
  }).catch(() => { /* hors connexion : la page reste sans repères */ });
  $("vue-collection").replaceChildren(creer("article", { classe: "page-oeuvre" },
    creer("p", { classe: "oeuvre-surtitre", texte: "Œuvre" }),
    creer("h2", { classe: "oeuvre-titre", texte: oeuvre.titre }),
    oeuvre.compositeur ? creer("p", { classe: "oeuvre-compositeur", texte: oeuvre.compositeur }) : null,
    ligneCategorieDeLOeuvre(oeuvre, versions),
    liens,
    blocCommentaire(() => commentaires.oeuvres[oeuvre.id], (texte) => enregistrerCommentaire("oeuvres", oeuvre.id, texte,
      oeuvre.titre), "Commenter cette œuvre", "commentaire-oeuvre", () => boutonOeuvreFavorite(oeuvre)),
    reperes,
    parties,
    creer("h3", { classe: "oeuvre-intertitre" }, pluriel(versions.length, "version"),
      versions.filter(versionEnFavori).length ? [" dont " + versions.filter(versionEnFavori).length,
        creer("span", { classe: "coeur-version", texte: " ♥" })] : null,
      " dans ma cédéthèque",
      creer("span", { classe: "discret", texte: " · par catégorie, puis par année d'enregistrement" })),
    [...parCategorie].map(([categorie, liste]) => [
      creer("p", { classe: "versions-categorie", texte: categorie }),
      creer("ol", { classe: "versions" }, liste.map((v) => ligneVersion(v, dureeMax, versions.indexOf(v) + 1, oeuvre))),
    ]),
    tableauDesParties(versions)
  ));
}

/**
 * Une partie dans la liste « Parties » de la page Œuvre : tout son nom est un bouton, avec un ♪ discret au bout ;
 * un clic la met en favori (le ♪ devient le rond ambre ; un nouveau clic la retire).
 * Sans jeton GitHub : le nom, suivi du rond si elle est favorite.
 */
function boutonPartieFavorite(ids, titre, oeuvre) {
  const oui = estPartieFavorite(ids);
  if (!ids.length || !jetonGithub()) return [titre, oui ? [" ", pictoFavori("Partie favorite")] : null];
  const bouton = creer("button", { type: "button", classe: "partie-favorite" + (oui ? " actif" : ""),
    title: oui ? "Cliquer pour la retirer de mes parties favorites" : "Mettre cette partie en favori", "aria-pressed": String(oui) },
    titre, " ", oui ? pictoFavori("Partie favorite") : creer("span", { classe: "note-a-cocher", texte: "♪\uFE0E" }));
  bouton.addEventListener("click", async () => {
    bouton.disabled = true;
    try {
      await enregistrerPartieFavorite(ids, !oui, titre, oeuvre);
      afficher();
    } catch (erreur) {
      bouton.disabled = false;
      window.alert("Partie favorite : " + erreur.message);
    }
  });
  return bouton;
}

/**
 * « ♪ Mettre en favori » / « ♪ Œuvre favorite » sur la page Œuvre, à côté de « Commenter cette œuvre ».
 * Avec le jeton GitHub : un bouton (un clic l'ajoute ou la retire) ; sans jeton : la mention seule, si elle est favorite.
 */
function boutonOeuvreFavorite(oeuvre) {
  const oui = estOeuvreFavorite(oeuvre);
  if (!jetonGithub()) return oui ? creer("span", { classe: "oeuvre-favorite actif" }, pictoFavori(), " Œuvre favorite") : null;
  const bouton = creer("button", { type: "button", classe: "bouton-texte oeuvre-favorite" + (oui ? " actif" : ""),
    title: oui ? "Cliquer pour la retirer de mes œuvres favorites" : "Ajouter à mes œuvres favorites", "aria-pressed": String(oui) },
    oui ? [pictoFavori(), " Œuvre favorite"] : "♪\uFE0E Mettre en favori");
  bouton.addEventListener("click", async () => {
    bouton.disabled = true;
    try {
      await enregistrerOeuvreFavorite(oeuvre, !oui);
      afficher();
    } catch (erreur) {
      bouton.disabled = false;
      window.alert("Œuvre favorite : " + erreur.message);
    }
  });
  return bouton;
}

/** L'entrée de l'onglet Œuvres pour cette œuvre (éditions, catégorie par le nom…), ou null. */
function entreeDeLOeuvre(oeuvre) {
  return oeuvresParCompositeur().flatMap((g) => g.oeuvres).find((o) => o.oeuvre.id === oeuvre.id) || null;
}

/** Catégorie choisie à la main (data/commentaires_oeuvres.json), sinon celle que donne le nom de l'œuvre, ou null. */
function categorieImposee(entree) {
  return commentaires.categories[entree.oeuvre.id] || entree.categorieParLeNom || null;
}

/**
 * Catégorie de rattachement de l'œuvre, celle qui la range dans l'onglet Œuvres (menu sur « Classique »
 * pour une œuvre classique, comme à l'ouverture de l'onglet).
 */
function categorieDeRattachement(oeuvre, versions) {
  const entree = entreeDeLOeuvre(oeuvre);
  if (!entree) return versions.length ? versions[0].categorie : SANS_CATEGORIE;
  return categorieDeLOeuvre(entree.editions, entree.classique ? PREFIXE_META + "Classique" : "", categorieImposee(entree));
}

/** « Catégorie : Classique Voix (mon choix) ✎ » ; ✎ ouvre un menu de mes catégories (avec le jeton GitHub). */
function ligneCategorieDeLOeuvre(oeuvre, versions) {
  const ligne = creer("p", { classe: "oeuvre-categorie" });
  const montrer = () => {
    const choisie = commentaires.categories[oeuvre.id];
    ligne.replaceChildren("Catégorie : ", creer("strong", { texte: categorieDeRattachement(oeuvre, versions) }),
      choisie ? creer("span", { classe: "discret", texte: " (mon choix)" }) : "",
      jetonGithub() ? creer("button", { type: "button", classe: "bouton-texte categorie-modifier", texte: " ✎",
        title: "Changer la catégorie de cette œuvre", "aria-label": "Changer la catégorie", surclic: choisir }) : "");
  };
  const choisir = () => {
    const toutes = [...new Set(editions.flatMap((e) => e.categories))].sort(comparerCategoriesParMeta);
    const metas = [...new Set(toutes.map(metaDeCategorie))];
    const menu = creer("select", { classe: "categorie-menu", "aria-label": "Catégorie de l'œuvre" },
      creer("option", { value: "", texte: "Automatique (d'après le nom et mes disques)", selected: !commentaires.categories[oeuvre.id] }),
      metas.map((meta) => creer("optgroup", { label: meta },
        toutes.filter((c) => metaDeCategorie(c) === meta).map((c) =>
          creer("option", { value: c, texte: c, selected: commentaires.categories[oeuvre.id] === c })))));
    const message = creer("span", { classe: "discret" });
    menu.addEventListener("change", async () => {
      menu.disabled = true;
      message.textContent = " Enregistrement sur GitHub…";
      try {
        await enregistrerCategorieOeuvre(oeuvre, menu.value || null);
        afficher();
      } catch (erreur) {
        menu.disabled = false;
        message.textContent = " " + erreur.message;
      }
    });
    ligne.replaceChildren("Catégorie : ", menu, " ",
      creer("button", { type: "button", classe: "bouton-texte", texte: "Annuler", surclic: montrer }), message);
    menu.focus();
  };
  montrer();
  return ligne;
}

// ---------------------------------------------------------------------------
// Repères et parties d'une œuvre : MusicBrainz (relations « composer » datées, « premiere », « parts »,
// tonalité), puis Wikidata en second recours (P571 date de composition, P1191 et P4647 première, P826 tonalité).
// Demandés à l'ouverture de la page Œuvre et gardés dans le navigateur (relus au bout de JOURS_INFOS jours).
// ---------------------------------------------------------------------------

const CLE_INFOS_OEUVRES = "infos-oeuvres";   // réglage du navigateur : id d'œuvre -> { composition, premiere, …, date }
const JOURS_INFOS = 30;
const VERSION_INFOS = 1;                     // à augmenter si l'on change ce qui est gardé : tout est redemandé
const fichesMusicBrainz = new Map();         // id -> promesse de la fiche MusicBrainz (une seule demande par visite)

/** La fiche MusicBrainz de l'œuvre avec ses relations (une seule demande, partagée avec le lien Wikipédia). */
function ficheMusicBrainz(id) {
  if (!fichesMusicBrainz.has(id)) {
    const promesse = fetch(API_MB + encodeURIComponent(id) + "?inc=url-rels+artist-rels+place-rels+area-rels+event-rels+work-rels&fmt=json",
      { headers: { Accept: "application/json" } })
      .then((reponse) => {
        if (!reponse.ok) throw new Error("MusicBrainz : code " + reponse.status);
        return reponse.json();
      });
    promesse.catch(() => fichesMusicBrainz.delete(id));   // on réessaiera à la prochaine ouverture
    fichesMusicBrainz.set(id, promesse);
  }
  return fichesMusicBrainz.get(id);
}

/** Repères et parties de l'œuvre : ceux gardés dans le navigateur s'ils sont récents, sinon demandés (et en cas d'échec, les gardés même anciens). */
async function infosDeLOeuvre(id) {
  const reserve = lireStockage(CLE_INFOS_OEUVRES, {});
  const gardees = reserve[id];
  if (gardees && gardees.version === VERSION_INFOS && Date.now() - gardees.date < JOURS_INFOS * 86400000) return gardees;
  let infos;
  try {
    infos = { ...(await chercherInfos(id)), version: VERSION_INFOS, date: Date.now() };
  } catch (erreur) {
    // Hors ligne ou MusicBrainz en panne : on montre ce qui était gardé, même trop ancien, plutôt que rien.
    if (gardees) return gardees;
    throw erreur;
  }
  ecrireStockage(CLE_INFOS_OEUVRES, { ...lireStockage(CLE_INFOS_OEUVRES, {}), [id]: infos });
  return infos;
}

async function chercherInfos(id) {
  const fiche = await ficheMusicBrainz(id);
  const relations = fiche.relations || [];
  const nomDe = (r) => (r.place || r.area || r.event || {}).name || null;
  const infos = {};
  // Dates de la relation « compositeur » : la période de composition.
  const composition = relations.find((r) => r.type === "composer" && (r.begin || r.end));
  if (composition) infos.composition = { debut: composition.begin || null, fin: composition.end || null };
  const ecrite = relations.find((r) => /^(composed|written) (in|at)$/.test(r.type) && nomDe(r));
  if (ecrite) infos.lieu = nomDe(ecrite);
  const premieres = relations.filter((r) => r.type === "premiere");
  if (premieres.length) {
    infos.premiere = { date: (premieres.find((r) => r.begin) || {}).begin || null, lieu: premieres.map(nomDe).filter(Boolean)[0] || null };
  }
  const tonalite = (fiche.attributes || []).find((a) => a.type === "Key");
  if (tonalite) infos.tonalite = tonaliteEnFrancais(tonalite.value);
  infos.parties = relations.filter((r) => r.type === "parts" && r.direction === "forward" && r.work)
    .sort((a, b) => (a["ordering-key"] || 0) - (b["ordering-key"] || 0))
    .map((r) => ({ id: r.work.id, titre: r.work.title }));
  // Wikidata pour ce qui manque.
  const wikidata = ((relations.find((r) => r.type === "wikidata" && r.url) || { url: {} }).url.resource || "").match(/Q\d+/);
  if (wikidata && (!infos.composition || !infos.premiere || !infos.tonalite)) {
    try {
      await completerParWikidata(infos, wikidata[0]);
    } catch (erreur) { /* Wikidata indisponible : on garde MusicBrainz seul */ }
  }
  return infos;
}

/** Complète `infos` avec Wikidata : date de composition (P571), première (P1191, P4647), tonalité (P826). */
async function completerParWikidata(infos, qid) {
  const demander = async (parametres) => {
    const reponse = await fetch(API_WIKIDATA + "?" + new URLSearchParams({ action: "wbgetentities", format: "json", origin: "*", ...parametres }));
    if (!reponse.ok) throw new Error("Wikidata : code " + reponse.status);
    return (await reponse.json()).entities || {};
  };
  const affirmations = ((await demander({ ids: qid, props: "claims" }))[qid] || {}).claims || {};
  const valeurs = (p) => (affirmations[p] || []).map((a) => a.mainsnak && a.mainsnak.datavalue && a.mainsnak.datavalue.value).filter(Boolean);
  const dateDe = (v) => dateWikidata(v.time, v.precision);
  const dates = valeurs("P571").map(dateDe).filter(Boolean).sort();
  if (!infos.composition && dates.length) infos.composition = { debut: dates[0], fin: dates[dates.length - 1] };
  const elements = (p) => valeurs(p).map((v) => v.id).filter(Boolean);
  const aNommer = [...(!infos.tonalite ? elements("P826").slice(0, 1) : []), ...(!infos.premiere ? elements("P4647").slice(0, 1) : [])];
  const noms = aNommer.length ? await demander({ ids: aNommer.join("|"), props: "labels", languages: "fr|en" }) : {};
  const nom = (q) => { const l = (noms[q] || {}).labels || {}; return (l.fr || l.en || {}).value || null; };
  if (!infos.tonalite && elements("P826").length) infos.tonalite = nom(elements("P826")[0]);
  if (!infos.premiere) {
    const date = valeurs("P1191").map(dateDe).filter(Boolean).sort()[0] || null;
    const lieu = elements("P4647").length ? nom(elements("P4647")[0]) : null;
    if (date || lieu) infos.premiere = { date, lieu };
  }
}

/** « +1845-06-12T00:00:00Z » (précision 9 = année, 10 = mois, 11 = jour) -> « 1845-06-12 », comme MusicBrainz. */
function dateWikidata(temps, precision) {
  const m = /^\+?(\d{3,4})-(\d\d)-(\d\d)/.exec(temps || "");
  if (!m) return null;
  const annee = m[1].padStart(4, "0");
  return precision >= 11 ? annee + "-" + m[2] + "-" + m[3] : precision === 10 ? annee + "-" + m[2] : annee;
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « 1845 », « 1845-06 », « 1845-06-12 » -> « 1845 », « juin 1845 », « 12 juin 1845 ». */
function texteDate(date) {
  const [annee, mois, jour] = String(date || "").split("-");
  if (!annee) return "";
  if (!mois) return String(Number(annee));
  return (jour ? Number(jour) + (Number(jour) === 1 ? "er" : "") + " " : "") + MOIS[Number(mois) - 1] + " " + Number(annee);
}

/** « C-sharp minor » -> « do dièse mineur » ; une tonalité déjà en français (Wikidata) est gardée. */
function tonaliteEnFrancais(texte) {
  const m = /^([A-G])(?:[- ](sharp|flat))?\s+(major|minor)$/i.exec((texte || "").trim());
  if (!m) return texte;
  const notes = { C: "do", D: "ré", E: "mi", F: "fa", G: "sol", A: "la", B: "si" };
  return [notes[m[1].toUpperCase()], m[2] ? (/sharp/i.test(m[2]) ? "dièse" : "bémol") : null,
    /major/i.test(m[3]) ? "majeur" : "mineur"].filter(Boolean).join(" ");
}

/** Lignes « Composition », « Lieu de composition », « Première », « Tonalité » (rien si rien n'est connu). */
function remplirReperes(bloc, infos) {
  const lignes = [];
  if (infos.composition) {
    const { debut, fin } = infos.composition;
    const [a, b] = [texteDate(debut), texteDate(fin)];
    lignes.push(["Composition", a && b && a !== b ? a + " – " + b : a || b]);
  }
  if (infos.lieu) lignes.push(["Lieu de composition", infos.lieu]);
  if (infos.premiere) lignes.push(["Première", [texteDate(infos.premiere.date), infos.premiere.lieu].filter(Boolean).join(", ")]);
  if (infos.tonalite) lignes.push(["Tonalité", infos.tonalite]);
  const utiles = lignes.filter(([, valeur]) => valeur);
  bloc.replaceChildren(...utiles.flatMap(([terme, valeur]) => [creer("dt", { texte: terme }), creer("dd", { texte: valeur })]));
  bloc.hidden = !utiles.length;
}

/**
 * Rubrique « Parties » : la liste de MusicBrainz (`partiesMB`), celles qui ne sont sur aucun de mes disques
 * en gris ; sans elle (en attendant, ou hors connexion), les parties présentes sur mes disques.
 * Rien pour une œuvre d'un seul tenant.
 */
function remplirParties(bloc, oeuvre, versions, partiesMB) {
  // Mes parties : par id MusicBrainz et par titre (fiches jumelles, voir idDeLaPartie).
  const mesIds = new Set(versions.flatMap((v) => v.plages.map(({ plage }) => plage.oeuvre.id)));
  const mesTitres = new Map();
  const idsParTitre = new Map();   // clé de la partie -> ses ids MusicBrainz sur mes disques (fiches jumelles comprises)
  for (const v of versions) {
    for (const [cle, partie] of v.parties) {
      if (cle === "entiere") continue;
      if (!mesTitres.has(cle)) mesTitres.set(cle, partie.titre);
      if (!idsParTitre.has(cle)) idsParTitre.set(cle, new Set());
      for (const id of partie.ids) idsParTitre.get(cle).add(id);
    }
  }
  const liste = partiesMB
    ? partiesMB.map(({ id, titre }) => {
      const court = titreDeLaPartie(titre, oeuvre.titre);
      const absente = !mesIds.has(id) && !mesTitres.has(normaliser(court));
      return { titre: court, absente, ids: absente ? [] : [...new Set([id, ...(idsParTitre.get(normaliser(court)) || [])])] };
    })
    : [...mesTitres].map(([cle, titre]) => ({ titre, absente: false, ids: [...idsParTitre.get(cle)] }));
  if (liste.length < 2) {
    bloc.hidden = true;
    return;
  }
  const absentes = liste.filter((p) => p.absente).length;
  bloc.replaceChildren(
    creer("h3", { classe: "oeuvre-intertitre" }, pluriel(liste.length, "partie"),
      absentes ? creer("span", { classe: "discret", texte: " · en gris, " + pluriel(absentes, "partie") + " sur aucun de mes disques" }) : null),
    creer("ol", { classe: "liste-parties" }, liste.map(({ titre, absente, ids }) =>
      creer("li", { classe: absente ? "absente" : null }, absente ? titre : boutonPartieFavorite(ids, titre, oeuvre)))));
  bloc.hidden = false;
}

/** Catégorie d'une version : celle de son disque (la première dans l'ordre habituel s'il y en a plusieurs). */
function categorieDeLaVersion(version) {
  return [...version.edition.categories].sort(comparerCategoriesParMeta)[0] || SANS_CATEGORIE;
}

/**
 * Une version : pochette, interprètes, disque, années, durée (avec une barre pour comparer).
 * `numero` (1, 2…) est repris en tête de sa colonne dans le tableau des parties.
 */
function ligneVersion(version, dureeMax, numero, oeuvre) {
  const { edition, interpretes, annees, duree, parties } = version;
  const image = edition.miniature || edition.pochette;
  const enPlus = interpretes.length - INTERPRETES_VISIBLES;
  const dates = [
    annees ? (edition.periodes_enregistrement ? "Enregistré en " + texteAnneesEnregistrement(edition)
      : (annees[0] === annees[1] ? "Enregistré en " : "Enregistré de ") + textePeriode(annees).replace(" – ", " à ")) : null,
    edition.annee ? "parution " + edition.annee : null,
    // Le label, puis où est le disque : « EMI Classics (Montpellier) », « (Paris, Montpellier) » s'il y en a deux.
    [(edition.labels || [])[0] ? edition.labels[0].nom : null,
      edition.localisations.length ? "(" + edition.localisations.join(", ") + ")" : null].filter(Boolean).join(" ") || null,
  ].filter(Boolean).join(" · ");
  const nbParties = [...parties.keys()].filter((id) => id !== "entiere").length;
  return creer("li", {},
    creer("button", { type: "button", classe: "version",
      // La fiche s'ouvre sur l'œuvre (dans son CD pour un coffret), surlignée un instant.
      surclic: () => ouvrirFiche(edition, { position: version.plages[0].plage.position }),
      title: "Ouvrir la fiche du disque, sur cette œuvre" },
      creer("span", { classe: "version-pochette" },
        image ? creer("img", { src: image, alt: "", loading: "lazy", decoding: "async" })
          : creer("span", { classe: "sans-image", texte: "♪" })),
      creer("span", { classe: "version-texte" },
        creer("span", { classe: "version-interpretes",
          texte: numero + ". " + (interpretes.slice(0, INTERPRETES_VISIBLES).join(", ") || "Interprètes non indiqués")
            + (enPlus > 0 ? " +" + enPlus : "") }),
        creer("span", { classe: "version-disque", texte: edition.titre + (version.disques ? " · " + version.disques : "") }),
        dates ? creer("span", { classe: "version-dates", texte: dates }) : null,
        creer("span", { classe: "version-duree" },
          creer("span", { classe: "version-barre", style: "width:" + Math.round(duree.secondes / dureeMax * 100) + "%" }),
          creer("span", {}, [texteDureeFine(duree) || "durée inconnue",
            nbParties ? pluriel(nbParties, "partie") : version.plages.length > 1 ? pluriel(version.plages.length, "plage") : null]
            .filter(Boolean).join(" · "), coeurVersion(version))))),
    // Commentaire sur cette version (sous sa case), à côté de celui de l'œuvre.
    oeuvre ? blocCommentaire(() => commentaires.versions[cleVersion(oeuvre.id, version)],
      (texte) => enregistrerCommentaire("versions", cleVersion(oeuvre.id, version), texte,
        oeuvre.titre + " · " + (interpretes[0] || edition.titre)), "Commenter cette version", "commentaire-version") : null);
}

/** ♥ (affichage seul) quand la version a des plages en favori sur la fiche du disque. */
function coeurVersion(version) {
  if (!version.favoris) return null;
  const toutes = version.favoris === version.plages.length;
  return creer("span", { classe: "coeur-version", texte: " ♥",
    title: toutes && version.plages.length > 1 ? "Œuvre entière en favori"
      : version.favoris > 1 ? version.favoris + " plages en favori" : toutes ? "En favori" : "1 plage en favori" });
}

/**
 * Tableau des parties (mouvements ou pièces) : une ligne par partie, une colonne par version,
 * avec la durée dans chaque case. Seulement pour une œuvre en plusieurs parties et au moins 2 versions.
 */
function tableauDesParties(versions) {
  const toutes = new Map();   // id -> titre, dans l'ordre de la version qui en a le plus
  const favorites = new Set();   // parties favorites (♪), d'après les ids MusicBrainz de leurs plages
  const parNombre = [...versions].sort((a, b) => b.parties.size - a.parties.size);
  for (const v of parNombre) {
    for (const [id, partie] of v.parties) {
      if (!toutes.has(id)) toutes.set(id, partie.titre);
      if (id !== "entiere" && estPartieFavorite(partie.ids)) favorites.add(id);
    }
  }
  // Dès 2 parties, même pour une seule version : durée de chaque mouvement et plages en double.
  if (!versions.length || [...toutes.keys()].filter((id) => id !== "entiere").length < 2) return null;
  const tableau = creer("table", { classe: "tableau-parties" + (versions.length === 1 ? " une-version" : "") },
    creer("thead", {}, creer("tr", {},
      creer("th", { texte: "Partie" }),
      versions.map((v) => creer("th", { title: v.interpretes.join(", ") + " · " + v.edition.titre },
        (versions.indexOf(v) + 1) + ". " + nomCourtDeLaVersion(v), creer("span", { classe: "colonne-categorie", texte: v.categorie }),
        creer("span", { classe: "colonne-duree", texte: texteMinutes(v.duree.secondes) }))))),
    creer("tbody", {}, [...toutes].map(([id, titre]) => creer("tr", {},
      creer("th", {}, favorites.has(id) ? [pictoFavori("Partie favorite"), " "] : null, titre),
      versions.map((v) => {
        const partie = v.parties.get(id);
        if (partie && partie.durees.length > 1) {
          // Plusieurs plages reliées à la même partie : souvent une erreur de rattachement sur MusicBrainz.
          return creer("td", { classe: "doublee", title: "Plusieurs plages reliées à cette partie sur MusicBrainz : à vérifier" },
            "⚠ " + partie.durees.length + " plages",
            creer("span", { classe: "durees-doublees", texte: partie.durees.map((d) => texteMinutes(d) || "?").join(" + ") }));
        }
        return creer("td", { classe: partie ? null : "absente", title: partie && partie.favori ? "En favori" : null },
          partie ? texteMinutes(partie.secondes) || "✓" : "–",
          partie && partie.favori ? creer("span", { classe: "coeur-version", texte: " ♥" }) : null);
      })))));
  return creer("section", { classe: "parties" },
    creer("h3", { classe: "oeuvre-intertitre" }, "Parties",
      versions.length > 1 ? creer("span", { classe: "discret", texte: " · « – » : absente de cette version" }) : null),
    creer("div", { classe: "tableau-defilant" }, tableau));
}

/**
 * Ajoute le lien Wikipédia de l'œuvre (article en français, sinon en anglais), trouvé par
 * MusicBrainz -> Wikidata au moment où l'on ouvre la page, puis gardé dans le navigateur.
 */
async function ajouterLienWikipedia(liens, id) {
  const reserve = lireStockage(CLE_WIKIPEDIA, {});
  let article = reserve[id];
  const perime = article && !article.url && Date.now() - article.date > JOURS_SANS_ARTICLE * 86400000;
  if (!article || perime) {
    const attente = creer("span", { classe: "discret", texte: "Wikipédia : recherche…" });
    liens.append(attente);
    try {
      article = { ...(await chercherArticle(id)), date: Date.now() };
      ecrireStockage(CLE_WIKIPEDIA, { ...lireStockage(CLE_WIKIPEDIA, {}), [id]: article });
    } catch (erreur) {
      article = null;   // hors connexion ou service indisponible : on réessaiera à la prochaine visite
    }
    attente.remove();
  }
  if (article && article.url) {
    liens.append(creerLien(article.url, "Wikipédia" + (article.langue === "fr" ? "" : " (" + article.langue + ")")));
  } else {
    liens.append(creer("span", { classe: "discret", texte: article ? "Pas d'article Wikipédia" : "Wikipédia indisponible" }));
  }
}

/** { url, langue } de l'article Wikipédia de l'œuvre MusicBrainz, ou { url: null }. */
async function chercherArticle(id) {
  const relations = (await ficheMusicBrainz(id)).relations || [];
  const adresse = (type) => (relations.find((r) => r.type === type && r.url) || { url: {} }).url.resource;
  const wikidata = (adresse("wikidata") || "").match(/Q\d+/);
  if (wikidata) {
    const parametres = new URLSearchParams({ action: "wbgetentities", ids: wikidata[0], props: "sitelinks/urls",
      sitefilter: "frwiki|enwiki", format: "json", origin: "*" });
    const reponseWd = await fetch(API_WIKIDATA + "?" + parametres);
    if (!reponseWd.ok) throw new Error("Wikidata : code " + reponseWd.status);
    const liensWd = (((await reponseWd.json()).entities || {})[wikidata[0]] || {}).sitelinks || {};
    for (const langue of ["fr", "en"]) {
      if (liensWd[langue + "wiki"]) return { url: liensWd[langue + "wiki"].url, langue };
    }
  }
  // Ancien type de lien : MusicBrainz pointe directement vers un article.
  const direct = adresse("wikipedia");
  if (direct) return { url: direct, langue: (direct.match(/^https?:\/\/(\w+)\./) || [, "?"])[1] };
  return { url: null };
}

// ---------------------------------------------------------------------------
// Onglet « Œuvres » : les œuvres MusicBrainz, par compositeur puis par catalogue
// ---------------------------------------------------------------------------

// Numéro de catalogue dans un titre MusicBrainz : « BWV 772 », « K. 475 », « op. 27 », « Hob. XVI:52 », « CD 82 »…
const RE_CATALOGUE = /\b(BuxWV|BWV|HWV|TWV|RV|KV|K|Hob|WoO|op|D|S|L|SV|Sz|BB|FP|CD|B|KK|Z|Wq|H)\.?\s*(?:[IVXL]+[a-z]?\s*:\s*)?(\d+)([a-z]?)/i;

// Réglages de l'onglet, gardés pendant la visite (retour depuis une page Œuvre).
// `categorie` : comme le filtre Catégorie de la Collection (« méta:Classique », un dossier, ou "" pour toutes).
const ongletOeuvres = { recherche: "", plusieurs: false, favorites: false, categorie: "méta:Classique", alphabetique: false, ouverts: new Set(),
  categoriesOuvertes: new Set(),   // « compositeur|catégorie » dépliés chez les compositeurs d'au moins SEUIL_CATEGORIES œuvres
  compositeur: null,               // nom du compositeur choisi dans les statistiques : lui seul est montré
  retourStats: 0 };                // défilement des statistiques, pour y revenir
const SEUIL_CATEGORIES = 12;   // à partir de ce nombre d'œuvres, un compositeur montre d'abord ses catégories, repliées

/** { type: "BWV", numero: 772, suffixe: "" } ou null. « KV » et « K » comptent comme un seul catalogue. */
// Nombre en tête d'un titre (« Trois Gnossiennes », « 12 petits chorals ») : le tri l'ignore.
// Pas « un, une, ein, uno, one » (souvent des articles) ni les ordinaux (« Dix-huitième ordre »).
const RE_NOMBRE_EN_TETE = new RegExp("^(?:\\d+|(?:" + [
  "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize",
  "vingt", "trente", "quarante", "cinquante", "soixante", "cent",
  "two", "three", "four", "five", "seven", "eight", "nine", "ten", "eleven", "twelve", "twenty", "thirty", "forty", "fifty",
  "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf", "zwanzig",
  "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci", "dodici",
  "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "doce",
].join("|") + ")(?:-(?:et-)?[a-zäöü]+)*)\\s+(?=\\S)", "iu");

function titreDeTri(titre) {
  return String(titre || "").replace(RE_NOMBRE_EN_TETE, "");
}

// Compositeurs dont les œuvres se rangent par genre (Ballades, Mazurkas, Nocturnes…), puis par catalogue.
const COMPOSITEURS_TRIES_PAR_GENRE = [/chopin/];
const GENRES = [
  ["Ballade", /\bballade/], ["Barcarolle", /\bbarcarol/], ["Berceuse", /\bberceuse/], ["Concerto", /\bconcert/],
  ["Écossaise", /\becossaise/], ["Étude", /\betude/], ["Fantaisie", /\bfantais|\bfantasi/], ["Impromptu", /\bimpromptu/],
  ["Marche", /\bmarche?\b|\bmarch\b/], ["Mazurka", /\bmazurk/], ["Nocturne", /\bnocturne/], ["Polonaise", /\bpolonaise/],
  ["Prélude", /\bprelud/], ["Rondo", /\brondo/], ["Scherzo", /\bscherz/], ["Sonate", /\bsonat/],
  ["Valse", /\bvalse|\bwaltz/], ["Variations", /\bvariation/],
];

/** Genre d'une œuvre : le premier mot de genre qui apparaît dans le titre, sinon le titre lui-même. */
function genreDe(titre) {
  const texte = normaliser(titre);
  let meilleur = null;
  for (const [genre, motif] of GENRES) {
    const m = motif.exec(texte);
    if (m && (!meilleur || m.index < meilleur.index)) meilleur = { genre, index: m.index };
  }
  return meilleur ? meilleur.genre : titreDeTri(titre);
}

// Catalogue préféré quand le titre en porte deux : chez Schubert, le D. (chronologique) passe avant l'opus (publication).
const CATALOGUE_PREFERE = [[/schubert/, /\bD\.?\s*(\d+)([a-z]?)/]];

function catalogueDe(titre, compositeur = "") {
  const prefere = CATALOGUE_PREFERE.find(([qui]) => qui.test(normaliser(compositeur)));
  const p = prefere && prefere[1].exec(titre);
  if (p) return { type: "D", numero: Number(p[1]), suffixe: p[2].toLowerCase(), dansLOpus: 0 };
  const m = RE_CATALOGUE.exec(titre);
  if (!m) return null;
  const type = m[1].toUpperCase() === "KV" ? "K" : m[1].toUpperCase();
  // Numéro dans l'opus : « op. 18 no. 4 », « op. 9, Nr. 2 », « op. 10 n° 3 » (0 s'il n'y en a pas).
  const dans = /^\s*,?\s*(?:no|nr|n°|nº|num)\.?\s*(\d+)/i.exec(titre.slice(m.index + m[0].length));
  return { type, numero: Number(m[2]), suffixe: m[3].toLowerCase(), dansLOpus: dans ? Number(dans[1]) : 0 };
}

/**
 * Les œuvres de la collection, groupées par compositeur : [{ compositeur, oeuvres: [{ oeuvre, versions }] }].
 * Dans un compositeur, ordre du catalogue le plus fréquent chez lui (BWV chez Bach, op. chez Chopin),
 * puis des autres catalogues, puis les œuvres sans numéro, par titre.
 */
// Calculé une fois par collection (le regroupement compte les versions de chaque œuvre : ~0,3 s).
let groupesEnReserve = { editions: null, groupes: null };

/** Toutes les œuvres ; avec `classiques` (vrai ou faux), seulement les classiques ou seulement les autres. */
function oeuvresParCompositeur(classiques) {
  if (groupesEnReserve.editions !== editions) {
    groupesEnReserve = { editions, groupes: calculerOeuvresParCompositeur() };
  }
  const groupes = groupesEnReserve.groupes;
  if (classiques === undefined) return groupes;
  return groupes.map(({ compositeur, oeuvres }) => ({ compositeur, oeuvres: oeuvres.filter((o) => o.classique === classiques) }))
    .filter(({ oeuvres }) => oeuvres.length);
}

/**
 * Œuvre regroupée sans catalogue (« Ballades », « Années de pèlerinage ») : le plus petit numéro de ses pièces,
 * pour la ranger à côté d'elles. null si les pièces n'en ont pas non plus.
 */
function catalogueDesParties(oeuvre, liste, compositeur) {
  let plusPetit = null;
  const parcourir = (plages) => {
    for (const plage of plages) {
      if (plage.oeuvre && plage.oeuvre.id !== oeuvre.id && oeuvreDeReference(plage.oeuvre).id === oeuvre.id) {
        const c = catalogueDe(plage.oeuvre.titre, compositeur);
        if (c && (!plusPetit || c.numero < plusPetit.numero)) plusPetit = c;
      }
      parcourir(plage.sous_plages || []);
    }
  };
  for (const edition of liste) parcourir(edition.plages || []);
  return plusPetit;
}

function calculerOeuvresParCompositeur() {
  const cotes = cotesClassiques().oeuvres;
  const parId = new Map();
  for (const edition of editions) {
    for (const oeuvre of edition.oeuvres.values()) {
      if (!parId.has(oeuvre.id)) parId.set(oeuvre.id, { oeuvre, editions: [] });
      parId.get(oeuvre.id).editions.push(edition);
    }
  }
  const parCompositeur = new Map();
  for (const { oeuvre, editions: liste } of parId.values()) {
    const nom = oeuvre.compositeur || "Compositeur inconnu";
    if (!parCompositeur.has(nom)) parCompositeur.set(nom, []);
    const versions = versionsDeLOeuvre(oeuvre, liste);
    // Texte où chercher : titre, compositeur et interprètes de toutes les versions (calculé une fois).
    const interpretes = [...new Set(versions.flatMap((v) => v.interpretes))];
    parCompositeur.get(nom).push({ oeuvre, editions: liste, versions: versions.length, listeVersions: versions, catalogue: catalogueDe(oeuvre.titre, nom) || catalogueDesParties(oeuvre, liste, nom),
      classique: cotes.get(oeuvre.id), categorieParLeNom: cotes.get(oeuvre.id) ? categorieParLeNom(oeuvre.titre) : null,
      texte: normaliser([oeuvre.titre, nom, ...interpretes].join(" ")) });
  }
  return [...parCompositeur].map(([compositeur, oeuvres]) => {
    const frequence = new Map();
    for (const { catalogue } of oeuvres) if (catalogue) frequence.set(catalogue.type, (frequence.get(catalogue.type) || 0) + 1);
    const rangs = [...frequence].sort((a, b) => b[1] - a[1]).map(([type]) => type);
    const rang = (c) => c ? rangs.indexOf(c.type) : rangs.length;
    const parGenre = COMPOSITEURS_TRIES_PAR_GENRE.some((motif) => motif.test(normaliser(compositeur)));
    oeuvres.sort((a, b) => (parGenre ? comparerTextes(genreDe(a.oeuvre.titre), genreDe(b.oeuvre.titre)) : 0)
      || rang(a.catalogue) - rang(b.catalogue)
      || (a.catalogue && b.catalogue ? a.catalogue.numero - b.catalogue.numero || a.catalogue.suffixe.localeCompare(b.catalogue.suffixe)
        || a.catalogue.dansLOpus - b.catalogue.dansLOpus : 0)
      || comparerTextes(titreDeTri(a.oeuvre.titre), titreDeTri(b.oeuvre.titre)));
    return { compositeur, oeuvres };
  }).sort((a, b) => comparerTextes(cleDeTri(a.compositeur.split(",")[0], true), cleDeTri(b.compositeur.split(",")[0], true)));
}

function afficherOeuvres() {
  const recherche = creer("input", { type: "search", classe: "oeuvres-recherche", autocomplete: "off", value: ongletOeuvres.recherche,
    placeholder: "Ex. titre, compositeur, interprète, n° de catalogue…", "aria-label": "Rechercher une œuvre" });
  // Pendant la frappe, seule la liste est redessinée (le champ garde le curseur), après une pause.
  let minuterie = null;
  const lancer = () => { clearTimeout(minuterie); ongletOeuvres.recherche = recherche.value; afficherListeOeuvres(); };
  recherche.addEventListener("input", () => { clearTimeout(minuterie); minuterie = setTimeout(lancer, DELAI_RECHERCHE); });
  recherche.addEventListener("keydown", (e) => { if (e.key === "Enter") lancer(); });
  recherche.addEventListener("efface", lancer);
  const genre = menuCategoriesOeuvres();
  genre.addEventListener("change", () => { ongletOeuvres.categorie = genre.value; afficherListeOeuvres(); });
  const plusieurs = creer("input", { type: "checkbox", checked: ongletOeuvres.plusieurs });
  plusieurs.addEventListener("change", () => { ongletOeuvres.plusieurs = plusieurs.checked; afficherListeOeuvres(); });
  const favorites = creer("input", { type: "checkbox", checked: ongletOeuvres.favorites });
  favorites.addEventListener("change", () => { ongletOeuvres.favorites = favorites.checked; afficherListeOeuvres(); });

  $("vue-oeuvres").replaceChildren(
    creer("div", { classe: "oeuvres-outils" },
      creer("span", { classe: "oeuvres-champ" }, ajouterCroix(recherche), boutonAide()), genre,
      creer("label", { classe: "case" }, plusieurs, " Au moins 2 versions"),
      creer("label", { classe: "case", title: "Œuvres favorites, et œuvres dont une partie est favorite" }, favorites,
        " Œuvres favorites", pictoFavori("Œuvres favorites")),
      pictoDePage("♫\uFE0E", "Œuvres")),
    // Arrivée depuis les statistiques (clic sur un compositeur) : seulement lui, et de quoi revenir.
    ongletOeuvres.compositeur ? creer("p", { classe: "boutons-retour" },
      creer("button", { type: "button", classe: "bouton bouton-revenir", texte: "← Revenir aux statistiques",
        surclic: () => { const y = ongletOeuvres.retourStats; ongletOeuvres.compositeur = null; etat.vue = "statistiques"; afficher();
          window.scrollTo({ top: y || 0 }); } }),
      creer("button", { type: "button", classe: "bouton", texte: "Tous les compositeurs",
        surclic: () => { ongletOeuvres.compositeur = null; afficher(); window.scrollTo({ top: 0 }); } })) : "",
    creer("div", { id: "oeuvres-resultats" })
  );
  afficherListeOeuvres();
}

/** Vrai si l'édition est dans la catégorie choisie (« méta:Jazz », un dossier, ou "" pour toutes). */
function editionDansCategorie(edition, categorie) {
  if (!categorie) return true;
  return categorie.startsWith(PREFIXE_META) ? edition.metas.includes(categorie.slice(PREFIXE_META.length))
    : edition.categories.includes(categorie);
}

/** Menu « Catégorie » de l'onglet Œuvres : méta-catégories, puis leurs dossiers en retrait, avec le nombre d'œuvres. */
function menuCategoriesOeuvres() {
  const toutes = oeuvresParCompositeur().flatMap((g) => g.oeuvres);
  const compte = new Map();
  for (const entree of toutes) {
    const liste = entree.editions;
    const parLeNom = categorieImposee(entree);
    const parLeNomCles = parLeNom ? [PREFIXE_META + metaDeCategorie(parLeNom), parLeNom] : [];
    for (const cle of new Set([...liste.flatMap((e) => [...e.metas.map((m) => PREFIXE_META + m), ...e.categories]), ...parLeNomCles])) {
      compte.set(cle, (compte.get(cle) || 0) + 1);
    }
  }
  const retrait = "\u00a0\u00a0\u00a0\u00a0";
  const option = (value, texte) => creer("option", { value, texte: texte + " (" + compte.get(value) + ")",
    selected: ongletOeuvres.categorie === value, classe: value.startsWith(PREFIXE_META) ? "option-meta" : null });
  const metas = [...compte.keys()].filter((c) => c.startsWith(PREFIXE_META)).map((c) => c.slice(PREFIXE_META.length));
  return creer("select", { "aria-label": "Catégorie" },
    creer("option", { value: "", selected: !ongletOeuvres.categorie, texte: "Toutes (" + toutes.length + ")" }),
    ...metas.sort(comparerTextes).flatMap((meta) => [
      option(PREFIXE_META + meta, meta),
      ...[...compte.keys()].filter((c) => !c.startsWith(PREFIXE_META) && metaDeCategorie(c) === meta).sort(comparerCategories)
        .map((c) => option(c, retrait + c)),
    ]));
}

// Règles simples sur le nom d'une œuvre classique, prioritaires sur la catégorie de ses disques : un concerto
// pour piano va dans « Piano et Orchestre » même si tous ses disques sont rangés dans « Piano Classique ».
// Volontairement étroites : « Sinfonia » (Bach, clavier), « piano » seul (sonate pour flûte et piano) ou
// « Lieder » (Lieder ohne Worte, pour piano) se tromperaient trop souvent. Titres sans accents, en minuscules.
// « sauf » : un motif qui écarte la règle (le violoncelle n'est pas le violon ; une fugue sur le Magnificat
// est pour orgue ; les Études symphoniques sont pour piano seul).
// La voix d'abord : un air pour soprano, piano et orchestre est une œuvre vocale. Pas « aria », « air » ni
// « chant » (Aria BWV 587 pour orgue, Airs à faire fuir de Satie, Chant de Linos pour flûte).
const REGLES_CATEGORIE_PAR_NOM = [
  { categorie: "Classique Voix", motifs: [/\b(soprano|mezzo|tenor|tenore|baritone?|bariton|voice|voices|voix|singstimme|recitati\w*)\b|airs chantes/] },
  { categorie: "Piano et Orchestre", motifs: [/\bconcert|\bconcierto/, /piano|klavier/] },
  { categorie: "Piano et Orchestre", motifs: [/piano (et|and|&) orchest|klavier und orchester/] },
  { categorie: "Violon", motifs: [/\bconcert|\bconcierto/, /violin|\bviolons?\b/] },
  { categorie: "Classique Orchestre", motifs: [/\bsymphon(y|ie|ies)\b|\bsinfonie\b/] },
  { categorie: "String quartet", motifs: [/string quartet|quatuor a cordes|streichquartett|quartetto per archi/] },
  { categorie: "Classique Voix", motifs: [/\bmass\b|\bmesse\b|\bmissa\b|requiem|\bcantat|\bkantate|magnificat|stabat mater|passion\b|oratori/],
    sauf: /\bfuga\b|meditations/ },
  { categorie: "Classique Voix", motifs: [/\bgesange?\b|schwanengesang|\blieder\b|\blied\b|liederkreis|\bsongs?\b|\bmelodies\b|dichterliebe|winterreise|frauenliebe/],
    sauf: /ohne worte|sans paroles|folk song/ },
  { categorie: "Piano Classique", motifs: [/(sonat\w* (for|pour) piano|piano sonat\w*|klaviersonate)(?! (and|et|und|e|&) )/] },
];

// « Classique divers » est le dossier fourre-tout (dont le coffret 111 DG) : il ne compte que si l'œuvre n'est sur aucun autre disque.
const CATEGORIE_FOURRE_TOUT = "Classique divers";

/** Catégorie d'une œuvre d'après son nom (voir REGLES_CATEGORIE_PAR_NOM), ou null. */
function categorieParLeNom(titre) {
  const texte = normaliser(titre);
  const regle = REGLES_CATEGORIE_PAR_NOM.find(({ motifs, sauf }) => motifs.every((motif) => motif.test(texte))
    && !(sauf && sauf.test(texte)));
  return regle ? regle.categorie : null;
}

/** Vrai si une catégorie (dossier) répond au choix du menu (« méta:Classique », un dossier, ou "" pour toutes). */
function categorieRepondAuChoix(c, categorie) {
  return editionDansCategorie({ metas: [metaDeCategorie(c)], categories: [c] }, categorie);
}

/**
 * Catégorie où ranger l'œuvre chez son compositeur : celle que donne son nom (voir REGLES_CATEGORIE_PAR_NOM),
 * sinon celle de la plupart de ses disques, parmi les catégories qui répondent au choix du menu
 * (à égalité : l'ordre habituel des catégories).
 */
function categorieDeLOeuvre(liste, categorie, parLeNom = null) {
  if (parLeNom && categorieRepondAuChoix(parLeNom, categorie)) return parLeNom;
  const compte = new Map();
  for (const edition of liste) {
    if (!editionDansCategorie(edition, categorie)) continue;
    for (const c of edition.categories) {
      if (categorie && !categorieRepondAuChoix(c, categorie)) continue;
      compte.set(c, (compte.get(c) || 0) + 1);
    }
  }
  if (compte.size > 1) compte.delete(CATEGORIE_FOURRE_TOUT);
  return [...compte].sort((a, b) => b[1] - a[1] || comparerCategories(a[0], b[0]))[0]?.[0] || SANS_CATEGORIE;
}

/** Vrai si une plage de la version est en favori sur la fiche de son disque (calculé à l'affichage : toujours à jour). */
function versionEnFavori(version) {
  return version.plages.some(({ plage }) => plage.position && version.edition.favoris.has(plage.position));
}

/**
 * Le picto des favoris d'œuvres : la croche ♪ en noir dans un rond ambre, de la hauteur des lettres.
 * Le seul endroit qui le fabrique (l'aspect est réglé dans style.css, classe « rond-favori ») :
 * onglet Œuvres, page Œuvre, fiche. Variante texte \uFE0E : pas d'emoji sur iPhone.
 */
function pictoFavori(titre = "Œuvre favorite") {
  return creer("span", { classe: "rond-favori", texte: "♪\uFE0E", title: titre });
}

/** Le picto d'une œuvre favorite (ou rien). */
function noteOeuvreFavorite(oeuvre) {
  return estOeuvreFavorite(oeuvre) ? pictoFavori() : null;
}

/**
 * Œuvres d'un compositeur, sous un intertitre par catégorie. À partir de SEUIL_CATEGORIES œuvres,
 * chaque catégorie est un bloc repliable (déplié pendant une recherche).
 */
function listeOeuvresDuCompositeur(oeuvres, compositeur, cherche) {
  const partiesFavorites = partiesFavoritesParOeuvre();
  // « Vêpres ♪ · 3 versions dont 1 ♥ » : ♪ = œuvre favorite, ♥ = versions dont une plage est en favori.
  const ligne = ({ oeuvre, versions, listeVersions }) => {
    const enCoeur = listeVersions.filter(versionEnFavori).length;
    return creer("li", {},
    creer("button", { type: "button", classe: "index-nom", surclic: () => allerVers({ ...FILTRES_VIDES, oeuvre }) },
      oeuvre.titre,
      noteOeuvreFavorite(oeuvre),
      // Œuvre non favorite dont des parties le sont : « · 2 parties ♪ ».
      !estOeuvreFavorite(oeuvre) && partiesFavorites.get(oeuvre.id)
        ? creer("span", { classe: "oeuvres-versions" }, " · " + pluriel(partiesFavorites.get(oeuvre.id).size, "partie"),
          pictoFavori("Parties favorites")) : null,
      versions > 1 ? creer("span", { classe: "oeuvres-versions", texte: " · " + versions + " versions" + (enCoeur ? " dont " + enCoeur : "") }) : null,
      enCoeur ? creer("span", { classe: "coeur-version", texte: " ♥",
        title: versions > 1 ? pluriel(enCoeur, "version") + " avec des plages en favori" : "Plages en favori" }) : null,
      commentairesDeLOeuvre(oeuvre.id).length ? creer("span", { classe: "marque-commentaire", texte: " 💬",
        title: commentairesDeLOeuvre(oeuvre.id).join("\n\n") }) : null));
  };
  const parCategorie = new Map();
  for (const o of oeuvres) {
    const c = categorieDeLOeuvre(o.editions, ongletOeuvres.categorie, categorieImposee(o));
    if (!parCategorie.has(c)) parCategorie.set(c, []);
    parCategorie.get(c).push(o);   // l'ordre du catalogue est gardé dans chaque catégorie
  }
  const categories = [...parCategorie].sort((a, b) => comparerCategoriesParMeta(a[0], b[0]));
  if (oeuvres.length < SEUIL_CATEGORIES) {
    return categories.flatMap(([c, liste]) => [
      creer("p", { classe: "oeuvres-categorie", texte: c }),
      creer("ul", { classe: "oeuvres-liste" }, liste.map(ligne)),
    ]);
  }
  return categories.map(([c, liste]) => {
    const cle = compositeur + "|" + c;
    const bloc = creer("details", { classe: "oeuvres-bloc-categorie", open: cherche || ongletOeuvres.categoriesOuvertes.has(cle) },
      creer("summary", { classe: "oeuvres-categorie" }, c, creer("span", { classe: "discret", texte: " (" + liste.length + ")" })),
      creer("ul", { classe: "oeuvres-liste" }, liste.map(ligne)));
    bloc.addEventListener("toggle", () => {
      if (cherche) return;
      if (bloc.open) ongletOeuvres.categoriesOuvertes.add(cle); else ongletOeuvres.categoriesOuvertes.delete(cle);
    });
    return bloc;
  });
}

/** Compte et compositeurs de l'onglet Œuvres, d'après la recherche et les réglages. */
function afficherListeOeuvres() {
  const groupes = oeuvresParCompositeur();
  const partiesFavorites = partiesFavoritesParOeuvre();
  const cherche = arbreDe(ongletOeuvres.recherche) !== null;
  const garde = (entree) => gardeOeuvre(entree, categorieImposee(entree), cherche);
  const gardeOeuvre = ({ oeuvre, versions, texte, editions: liste }, parLeNom, cherche) => (!ongletOeuvres.plusieurs || versions > 1)
    && (!ongletOeuvres.favorites || estOeuvreFavorite(oeuvre) || partiesFavorites.has(oeuvre.id))
    && (!ongletOeuvres.categorie || liste.some((e) => editionDansCategorie(e, ongletOeuvres.categorie))
      || (parLeNom && categorieRepondAuChoix(parLeNom, ongletOeuvres.categorie)))
    && (!cherche || rechercheTrouvee(texte, ongletOeuvres.recherche));
  const visibles = groupes.filter(({ compositeur }) => !ongletOeuvres.compositeur || compositeur === ongletOeuvres.compositeur)
    .map(({ compositeur, oeuvres }) => ({ compositeur, oeuvres: oeuvres.filter(garde) }))
    .filter(({ oeuvres }) => oeuvres.length);
  // Par défaut, les compositeurs les plus représentés d'abord (à égalité : ordre alphabétique, celui des groupes).
  if (!ongletOeuvres.alphabetique) visibles.sort((a, b) => b.oeuvres.length - a.oeuvres.length);
  const nbOeuvres = visibles.reduce((total, g) => total + g.oeuvres.length, 0);

  $("oeuvres-resultats").replaceChildren(
    creer("p", { classe: "oeuvres-compte discret", texte: pluriel(nbOeuvres, "œuvre") + " · " + pluriel(visibles.length, "compositeur")
 }),
    creer("p", { classe: "oeuvres-tri discret" }, "Compositeurs : ",
      ...[[false, "par nombre d'œuvres"], [true, "alphabétique"]].flatMap(([alpha, texte], i) => [i ? " · " : "",
        ongletOeuvres.alphabetique === alpha ? creer("span", { classe: "tri-actif", texte })
          : creer("button", { type: "button", classe: "bouton-texte", texte,
              surclic: () => { ongletOeuvres.alphabetique = alpha; afficherListeOeuvres(); } })])),
    creer("p", { classe: "oeuvres-explication discret",
      texte: "Une œuvre est placée dans la catégorie choisie sur sa page (✎), sinon dans celle de la majorité de ses disques, sauf quand son nom la désigne (voix, concerto pour piano ou pour violon, symphonie, quatuor à cordes, messe, cantate…). Sur sa page, chaque version porte la catégorie de son disque." }),
    ...(nbOeuvres ? [] : [creer("p", { classe: "discret", texte: "Aucune œuvre ne correspond." })]),
    ...visibles.map(({ compositeur, oeuvres }) => {
      // Ouvert si l'on cherche quelque chose, ou si on l'avait ouvert (retour depuis une page Œuvre).
      const bloc = creer("details", { classe: "oeuvres-compositeur",
        open: cherche || ongletOeuvres.compositeur === compositeur || ongletOeuvres.ouverts.has(compositeur) },
        creer("summary", {}, compositeur, creer("span", { classe: "discret", texte: " (" + oeuvres.length + ")" })),
        ...listeOeuvresDuCompositeur(oeuvres, compositeur, cherche));
      bloc.addEventListener("toggle", () => {
        if (cherche) return;
        if (bloc.open) ongletOeuvres.ouverts.add(compositeur); else ongletOeuvres.ouverts.delete(compositeur);
      });
      return bloc;
    })
  );
}

/** Catégories à afficher : on ne montre pas « Sans catégorie » sur les vignettes et la fiche. */
function categoriesChoisies(edition) {
  return edition.categories.filter((c) => c !== SANS_CATEGORIE);
}

/** Ordre des catégories dans la vue Collection : par méta-catégorie (alphabétique), puis comme comparerCategories. */
function comparerCategoriesParMeta(a, b) {
  return comparerTextes(metaDeCategorie(a), metaDeCategorie(b)) || comparerCategories(a, b);
}

/**
 * Boutons « Tout · Chanson · Classique… » en haut de la vue Collection. Ils règlent le filtre
 * Catégorie sur une méta-catégorie (comme la liste des filtres) ; un clic sur le bouton actif revient à « Tout ».
 */
function boutonsMetas() {
  const metas = [...new Set(editions.flatMap((e) => e.metas))].sort(comparerTextes);
  if (metas.length < 2) return null;
  const choisir = (valeur) => {
    etat.categorie = etat.categorie === valeur ? "" : valeur;
    ecrireControles();
    afficher();
    window.scrollTo({ top: 0 });
  };
  return creer("nav", { classe: "boutons-metas", "aria-label": "Méta-catégories" },
    creer("button", { type: "button", classe: "bouton-meta" + (etat.categorie ? "" : " actif"), texte: "Tout",
      surclic: () => choisir("") }),
    metas.map((meta) => creer("button", { type: "button",
      classe: "bouton-meta" + (etat.categorie === PREFIXE_META + meta ? " actif" : ""), texte: meta,
      surclic: () => choisir(PREFIXE_META + meta) })),
    pictoDePage("💿", "Collection"));
}

/**
 * Vignettes regroupées par catégorie (dossier Discogs), elles-mêmes rangées par méta-catégorie
 * (ordre alphabétique), avec le nom de la méta-catégorie au-dessus de ses catégories. Dans une
 * méta-catégorie, ordre de comparerCategories (« Sans catégorie » puis « À Vendre » à la fin).
 * Dans chaque groupe, les disques gardent l'ordre du tri choisi. Une édition dont les
 * exemplaires sont rangés dans deux dossiers apparaît dans les deux.
 */
function afficherGrille(liste) {
  const parCategorie = new Map();
  const parMeta = new Map();   // méta-catégorie -> éditions (sans doublon)
  for (const edition of liste) {
    for (const categorie of edition.categories) {
      if (!parCategorie.has(categorie)) parCategorie.set(categorie, []);
      parCategorie.get(categorie).push(edition);
      const meta = metaDeCategorie(categorie);
      if (!parMeta.has(meta)) parMeta.set(meta, new Set());
      parMeta.get(meta).add(edition);
    }
  }
  const categories = [...parCategorie.keys()].sort(comparerCategoriesParMeta);
  const metas = [...parMeta.keys()].sort(comparerTextes);
  const groupes = categories.map(() => creer("section", { classe: "groupe-categorie" }));
  const titresMetas = new Map(metas.map((meta) => [meta,
    creer("h2", { classe: "titre-meta" }, meta, creer("span", { classe: "discret", texte: " (" + parMeta.get(meta).size + ")" }))]));
  const allerA = (element) => element.scrollIntoView({ behavior: "smooth", block: "start" });
  const allerAuGroupe = (numero) => allerA(groupes[numero]);
  const nombre = (n) => creer("span", { classe: "discret", texte: " (" + n + ")" });

  // Sommaire à deux niveaux (s'il y a plusieurs catégories) : une ligne par méta-catégorie, puis ses catégories.
  // Un clic descend jusqu'à la méta-catégorie ou jusqu'à la catégorie.
  const sommaire = categories.length > 1 ? creer("nav", { classe: "sommaire-categories", "aria-label": "Catégories" },
    metas.map((meta) => {
      const siennes = categories.filter((c) => metaDeCategorie(c) === meta);
      return creer("p", { classe: "sommaire-meta" },
        creer("button", { type: "button", classe: "bouton-texte sommaire-nom-meta", surclic: () => allerA(titresMetas.get(meta)) },
          meta, nombre(parMeta.get(meta).size)),
        creer("span", { classe: "index-separateur", texte: " : " }),
        // Le point de séparation suit le nom, pour qu'une ligne ne commence jamais par « · ».
        siennes.map((categorie, rang) => [
          creer("span", { classe: "sommaire-element" },
            creer("button", { type: "button", classe: "bouton-texte", surclic: () => allerAuGroupe(categories.indexOf(categorie)) },
              categorie, nombre(parCategorie.get(categorie).length)),
            rang < siennes.length - 1 ? creer("span", { classe: "index-separateur", texte: " ·" }) : null),
          " ",
        ]));
    })) : null;

  groupes.forEach((groupe, numero) => groupe.append(
    // Titre qui reste en haut de l'écran pendant qu'on fait défiler les vignettes de la catégorie.
    creer("h3", { classe: "titre-categorie" },
      categories[numero],
      nombre(parCategorie.get(categories[numero]).length),
      // Rappel du tri choisi : le titre reste en haut de l'écran pendant le défilement.
      creer("span", { classe: "tri-categorie", texte: "· tri par " + libelleDuTri() }),
      categories.length > 1 ? creer("span", { classe: "navigation-categories" },
        creer("button", { type: "button", classe: "bouton-texte", texte: "↑ Haut", surclic: () => window.scrollTo({ top: 0, behavior: "smooth" }) }),
        numero < groupes.length - 1
          ? creer("button", { type: "button", classe: "bouton-texte", texte: "↓ Suivante", surclic: () => allerAuGroupe(numero + 1) })
          : null,
        numero > 0
          ? creer("button", { type: "button", classe: "bouton-texte", texte: "↑ Précédente", surclic: () => allerAuGroupe(numero - 1) })
          : null
      ) : null
    ),
    creer("div", { classe: "grille" }, cartesAvecIntertitre(parCategorie.get(categories[numero])))
  ));

  // Nom de la méta-catégorie juste avant sa première catégorie.
  const contenu = [];
  categories.forEach((categorie, numero) => {
    const meta = metaDeCategorie(categorie);
    if (numero === 0 || metaDeCategorie(categories[numero - 1]) !== meta) contenu.push(titresMetas.get(meta));
    contenu.push(groupes[numero]);
  });
  $("vue-collection").replaceChildren(boutonsMetas() || "", sommaire || "", ...contenu);
}

/** Libellé du tri choisi, en minuscule : « année d'enregistrement ». */
function libelleDuTri() {
  const option = $("tri").selectedOptions[0];
  const texte = option ? option.textContent : "";
  return texte.charAt(0).toLowerCase() + texte.slice(1);
}

/** Hauteur de l'en-tête collant, pour placer les titres de catégorie juste en dessous. */
function noterHauteurEntete() {
  document.documentElement.style.setProperty("--hauteur-entete", document.querySelector(".entete").offsetHeight + "px");
}

/**
 * Vignettes de la vue Collection : valeur du tri au-dessus de chaque photo, et intertitre
 * « Sans … (N) » sur toute la largeur avant les éditions qui n'ont pas cette valeur (rangées à la fin).
 */
function cartesAvecIntertitre(liste) {
  const infos = INFOS_DE_TRI[etat.tri] || {};
  const cartes = cartesDesEditions(liste, infos.valeur);
  const premierManquant = infos.manque ? liste.findIndex(infos.manque) : -1;
  if (premierManquant < 0) return cartes;
  const intertitre = creer("h3", { classe: "intertitre-tri",
    texte: infos.sans + " (" + (liste.length - premierManquant) + ")" });
  return [...cartes.slice(0, premierManquant), intertitre, ...cartes.slice(premierManquant)];
}

/** `valeurDeTri` (facultatif) : texte écrit au-dessus de la photo (rien si l'édition n'en a pas). */
// Vignettes déjà construites, réutilisées d'un affichage à l'autre : pendant la frappe d'une recherche,
// le navigateur n'a pas à recréer (et redécoder) des centaines d'images. Clé : ce qui change sur la vignette.
let cartesEnReserve = new WeakMap();   // édition -> Map(clé -> élément)
let tourDAffichage = 0;                 // une vignette déjà placée dans ce tour est recréée (édition dans deux catégories)

function cartesDesEditions(liste, valeurDeTri) {
  return liste.map((edition) => {
    const cle = [valeurDeTri ? valeurDeTri(edition) : "", edition.statut || "", edition.favoris.size, edition.localisations.join("|"), aDesTextes(edition),
      edition.exemplaires.length, categoriesChoisies(edition).join("|"), edition.pochette || edition.miniature || ""].join("\u0001");
    if (!cartesEnReserve.has(edition)) cartesEnReserve.set(edition, new Map());
    const reserve = cartesEnReserve.get(edition);
    const carte = reserve.get(cle);
    if (carte && carte.tour !== tourDAffichage) { carte.tour = tourDAffichage; return carte; }
    const nouvelle = carteDeLEdition(edition, valeurDeTri);
    nouvelle.tour = tourDAffichage;
    if (!carte) reserve.set(cle, nouvelle);
    return nouvelle;
  });
}

/** Positions des pistes favorites dans l'ordre du disque (puis celles que la tracklist ne connaît pas). */
function favoritesDansLOrdre(edition) {
  const dansLOrdre = toutesLesPlages(edition.plages || []).map(({ plage }) => plage.position)
    .filter((p) => p && edition.favoris.has(p));
  return [...new Set([...dansLOrdre, ...edition.favoris])];
}
/** Position de la première piste favorite dans l'ordre du disque. */
function premiereFavorite(edition) {
  return favoritesDansLOrdre(edition)[0];
}

/**
 * Fiche : « ♥ N » en ambre, à droite de la ligne du statut ; un clic descend à la première piste favorite.
 * Mis à jour quand on coche ou décoche un cœur dans la fiche (voir mettreAJourCoeursDeLaFiche).
 */
function coeursDeLaFiche(edition) {
  // Chaque clic descend à la piste favorite suivante (dans l'ordre du disque), puis revient à la première.
  let rang = -1;
  const bouton = creer("button", { type: "button", classe: "bouton-texte coeurs-fiche",
    surclic: () => {
      const positions = favoritesDansLOrdre(edition);
      if (!positions.length) return;
      rang = (rang + 1) % positions.length;
      montrerPlageDansLaFiche(positions[rang]);
      bouton.mettreAJour();
    } });
  bouton.mettreAJour = () => {
    const total = edition.favoris.size;
    if (rang >= total) rang = -1;
    bouton.textContent = "♥ " + (rang >= 0 && total > 1 ? (rang + 1) + "/" : "") + total;
    bouton.title = pluriel(total, "piste favorite", "pistes favorites") + " : chaque clic va à la suivante";
    bouton.hidden = !total;
  };
  bouton.mettreAJour();
  return bouton;
}
function mettreAJourCoeursDeLaFiche() {
  document.querySelectorAll("#fiche .coeurs-fiche").forEach((b) => b.mettreAJour());
}

/** Une vignette : pochette, repères, titre, artistes, catégories. */
function carteDeLEdition(edition, valeurDeTri) {
  const image = edition.pochette || edition.miniature;
  const nb = edition.exemplaires.length;
  const categories = categoriesChoisies(edition);
  return creer("button", { classe: "carte", type: "button", surclic: () => ouvrirFiche(edition) },
    // Pas de ligne pour une édition sans valeur : elles sont toutes sous l'intertitre « Sans … ».
    valeurDeTri && valeurDeTri(edition) ? creer("p", { classe: "carte-tri", texte: valeurDeTri(edition) }) : null,
    creer("div", { classe: "pochette" },
      image
        ? creer("img", { src: image, alt: "", loading: "lazy", decoding: "async" })
        : creer("span", { classe: "sans-image", texte: "♪" }),
      nb > 1 ? creer("span", { classe: "badge", texte: "×" + nb, title: nb + " exemplaires" }) : null,
      aDesTextes(edition) ? creer("span", { classe: "repere-notes", texte: "✎", title: "Description ou notes personnelles" }) : null,
      edition.statut ? creer("span", { classe: "repere-statut", texte: repereStatut(edition.statut) || edition.statut,
        title: edition.statut }) : null
    ),
    creer("p", { classe: "carte-titre", texte: edition.titre }),
    creer("p", { classe: "carte-artiste", texte: (edition.artistes_principaux || []).join(", ") }),
    // Sous l'artiste : la Localisation à gauche, les pistes favorites (cœurs de la fiche) à droite : « Paris      ♥ 3 ».
    // Un clic sur les cœurs ouvre la fiche directement sur la première piste favorite.
    edition.localisations.length || edition.favoris.size ? creer("p", { classe: "carte-localisation" },
      creer("span", { classe: "carte-lieu", texte: edition.localisations.join(", ") }),
      edition.favoris.size ? creer("span", { classe: "carte-coeurs", texte: "♥ " + edition.favoris.size,
        title: pluriel(edition.favoris.size, "piste favorite", "pistes favorites") + " : voir la première",
        surclic: (evenement) => { evenement.stopPropagation(); ouvrirFiche(edition, { position: premiereFavorite(edition) }); } }) : null) : null,
    categories.length ? creer("p", { classe: "carte-categorie", texte: categories.join(" · ") }) : null
  );
}

// ---------------------------------------------------------------------------
// Au hasard : quelques éditions tirées au sort
// ---------------------------------------------------------------------------

const NOMBRE_MINIMUM = 9;        // au moins 9 disques (carré 3 × 3 sur iPhone), en rangées complètes
const NOMBRE_PREPARE = 40;       // vignettes préparées (plus qu'une rangée sur le plus grand écran)
const LIEN_FISHER_YATES = "https://fr.wikipedia.org/wiki/M%C3%A9lange_de_Fisher-Yates";

let tirage = null;   // éditions mélangées ; null = à tirer de nouveau (à chaque clic sur l'onglet)
// Boutons du tirage : « Tout » (toute la collection) ou un lieu. Un lieu prend aussi ce qui s'écoute partout.
const LIEUX_HASARD = { Paris: ["Paris", "Numérique", "Streaming"], Montpellier: ["Montpellier", "Numérique", "Streaming"] };
let lieuHasard = "";   // "" = Tout (à l'ouverture de l'application), sinon "Paris" ou "Montpellier"

/** Vrai si l'édition entre dans le tirage du lieu choisi (Localisation de l'un de ses exemplaires). */
function dansLeLieu(edition) {
  return !lieuHasard || edition.localisations.some((l) => LIEUX_HASARD[lieuHasard].some((v) => memeNom(v, l)));
}

/**
 * Picto en bout de la première ligne d'une page, à droite : il illustre la page (on ne clique pas dessus).
 * `texte` : la note ♫ est un caractère de texte (\uFE0E), pour qu'elle prenne la couleur blanche du texte.
 */
function pictoDePage(picto, nom) {
  return creer("span", { classe: "picto-page", texte: picto, title: nom, "aria-hidden": "true" });
}

/** Picto dessiné (SVG, en blanc comme la note ♫) : pour remplacer un emoji à fond coloré (📊, 🔤). */
function pictoDessine(svg, nom) {
  const picto = creer("span", { classe: "picto-page", title: nom, "aria-hidden": "true" });
  picto.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor">' + svg + "</svg>";
  return picto;
}
// Statistiques : trois barres.
const pictoStatistiques = () => pictoDessine('<rect x="3" y="13" width="4.5" height="8" rx="1"/>'
  + '<rect x="9.75" y="4" width="4.5" height="17" rx="1"/><rect x="16.5" y="9" width="4.5" height="12" rx="1"/>', "Statistiques");
// Index : « A » en haut, « Z » en bas, et des lignes de noms à côté.
const pictoIndex = () => pictoDessine('<text x="5" y="10.5" text-anchor="middle" font-size="10" font-weight="700" font-family="system-ui, sans-serif">A</text>'
  + '<text x="5" y="22" text-anchor="middle" font-size="10" font-weight="700" font-family="system-ui, sans-serif">Z</text>'
  + '<rect x="11" y="3.5" width="11" height="2" rx="1"/><rect x="11" y="8" width="8" height="2" rx="1"/>'
  + '<rect x="11" y="13.5" width="11" height="2" rx="1"/><rect x="11" y="18" width="7" height="2" rx="1"/>', "Index");
let tirageOeuvres = null;   // { classiques, autres } : NOMBRE_OEUVRES œuvres de chaque sorte, tirées en même temps
const NOMBRE_OEUVRES = 10;

/**
 * Mélange de Fisher-Yates : renvoie une copie de la liste dans un ordre au hasard,
 * chaque ordre ayant exactement la même chance de sortir.
 * On part de la fin : pour chaque place i, on tire au sort une place j entre 0 et i
 * (i compris) et on échange les deux disques. La partie après i est déjà mélangée.
 */
function melanger(liste) {
  const copie = [...liste];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));   // entier au hasard de 0 à i
    [copie[i], copie[j]] = [copie[j], copie[i]];      // échange des deux disques
  }
  return copie;
}

/** Une édition est « à vendre » quand tous ses exemplaires sont dans le dossier « À Vendre ». */
function estAVendre(edition) {
  return edition.categories.every((c) => normaliser(c) === normaliser(CATEGORIE_A_VENDRE));
}

/**
 * Nombre de disques à montrer : des rangées complètes, et au moins NOMBRE_MINIMUM.
 * 3 par rangée (iPhone) → 9 ; 4 → 12 ; 5 → 10 ; 6 → 12 ; 7 → 14 ; 9 → 9 ; 12 → 12.
 */
function nombreAMontrer(colonnes) {
  return colonnes * Math.ceil(NOMBRE_MINIMUM / colonnes);
}

/** Montre juste assez de vignettes pour remplir les rangées de la grille (appelé aussi quand la fenêtre change de taille). */
function ajusterHasard() {
  const grille = document.querySelector("#vue-hasard .grille");
  if (!grille || $("vue-hasard").hidden) return;
  // La feuille de style décide du nombre de colonnes selon la largeur : on le relit.
  const colonnes = getComputedStyle(grille).gridTemplateColumns.split(" ").filter(Boolean).length || 1;
  const nombre = nombreAMontrer(colonnes);
  [...grille.children].forEach((carte, rang) => { carte.hidden = rang >= nombre; });
}

function afficherHasard() {
  if (!tirage) {
    const tirables = (e) => !estAVendre(e) && dansLeLieu(e);
    tirage = melanger(editions.filter(tirables)).slice(0, NOMBRE_PREPARE);
    // Œuvres présentes sur au moins un disque qui n'est pas à vendre (et qui est dans le lieu choisi).
    const tirer = (classiques) => melanger(oeuvresParCompositeur(classiques).flatMap((g) => g.oeuvres)
      .filter((o) => o.editions.some(tirables))).slice(0, NOMBRE_OEUVRES);
    tirageOeuvres = { classiques: tirer(true), autres: tirer(false) };
  }
  const listeOeuvres = (titre, oeuvres) => creer("section", { classe: "hasard-oeuvres-bloc" },
    creer("h3", { texte: titre }),
    creer("ul", { classe: "hasard-oeuvres-liste" }, oeuvres.map(({ oeuvre, versions }) => creer("li", {},
      creer("button", { type: "button", classe: "index-nom", surclic: () => allerVers({ ...FILTRES_VIDES, oeuvre }) },
        oeuvre.titre,
        creer("span", { classe: "discret", texte: " · " + (oeuvre.compositeur || "Compositeur inconnu") }),
        versions > 1 ? creer("span", { classe: "oeuvres-versions", texte: " · " + versions + " versions" }) : null)))));
  $("vue-hasard").replaceChildren(
    // Chaque bouton fait un nouveau tirage, dans son périmètre ; le bouton du tirage affiché est en ambre.
    creer("nav", { classe: "boutons-metas hasard-haut", "aria-label": "Tirage" },
      [["", "Tout"], ...Object.keys(LIEUX_HASARD).map((lieu) => [lieu, lieu])].map(([lieu, texte]) =>
        creer("button", { type: "button", classe: "bouton-meta" + (lieuHasard === lieu ? " actif" : ""), texte,
          title: lieu ? "Nouveau tirage : " + LIEUX_HASARD[lieu].join(", ") : "Nouveau tirage dans toute la collection",
          surclic: () => { lieuHasard = lieu; tirage = null; afficher(); } })),
      pictoDePage("🎲", "Au hasard")),
    creer("div", { classe: "grille" }, cartesDesEditions(tirage)),
    creer("div", { classe: "hasard-oeuvres" },
      listeOeuvres(NOMBRE_OEUVRES + " œuvres classiques", tirageOeuvres.classiques),
      listeOeuvres(NOMBRE_OEUVRES + " autres œuvres", tirageOeuvres.autres)),
    creer("hr", { classe: "hasard-trait" }),
    creer("p", { classe: "hasard-methode" },
      "Tirage réalisé par la méthode de ",
      creer("a", { href: LIEN_FISHER_YATES, target: "_blank", rel: "noopener", texte: "Fisher-Yates" }))
  );
  ajusterHasard();
}

// ---------------------------------------------------------------------------
// Scanner : lire le code-barre d'un disque pour le retrouver dans la collection
// ---------------------------------------------------------------------------
// Safari (iPhone, iPad, Mac) ne sait pas lire un code-barre tout seul : on utilise ZXing, une
// bibliothèque libre compilée en WebAssembly (bibliotheques/zxing/). Elle n'est chargée qu'au premier
// toucher sur « Scanner un disque » ; le Service Worker la garde ensuite sur l'appareil (hors ligne).

const DOSSIER_ZXING = "bibliotheques/zxing/";
// Les codes des disques : EAN-13 (Europe), UPC-A (États-Unis, 12 chiffres) et leurs versions courtes.
const FORMATS_DISQUES = ["EAN13", "EAN8", "UPCA", "UPCE"];
const LIEN_RECHERCHE_DISCOGS = "https://www.discogs.com/search/?type=release&q=";
const PAUSE_ENTRE_LECTURES = 120;   // millisecondes entre deux images analysées

let zxingPret = null;      // promesse du chargement de la bibliothèque (une seule fois)
let camera = null;         // { flux, video, actif } quand la caméra est allumée
let codeLu = null;         // { code, source: "camera" | "saisie" } : le dernier code cherché
let listeSansCodeOuverte = false;
const metasSansCodeOuvertes = new Set();   // méta-catégories dépliées dans la liste du bas

/**
 * Clé de comparaison d'un code : les chiffres seuls, sans les zéros du début.
 * Discogs écrit « 0 28947 7… » avec des espaces ; un UPC à 12 chiffres vaut l'EAN-13 précédé d'un 0.
 */
function cleDeCode(texte) {
  return String(texte || "").replace(/\D/g, "").replace(/^0+/, "");
}

/**
 * Éditions dont un code-barre correspond au code lu. Trois cas, du plus courant au plus rare :
 * - le même code (aux zéros du début près) ;
 * - Discogs a noté le code sans son dernier chiffre (le chiffre de contrôle) : « 07464420112 » ;
 * - Discogs a noté des chiffres en plus à la fin (petit code ajouté à côté) : « 02521863912597 ».
 */
function editionsDuCode(code) {
  const cle = cleDeCode(code);
  if (cle.length < 6) return [];
  const sansControle = cle.slice(0, -1);
  return editions.filter((edition) => (edition.codes_barres || []).some((texte) => {
    const sienne = cleDeCode(texte);
    return sienne && (sienne === cle || sienne === sansControle || (sienne.length > cle.length && sienne.startsWith(cle)));
  }));
}

/** Éditions dont un code-barre contient ces chiffres (saisie à la main d'un bout de code). */
function editionsQuiContiennent(chiffres) {
  if (chiffres.length < 5) return [];
  return editions.filter((edition) => (edition.codes_barres || [])
    .some((texte) => String(texte).replace(/\D/g, "").includes(chiffres)));
}

/** Charge ZXing (le script, puis le fichier WebAssembly, servi depuis notre propre dossier). */
function chargerZxing() {
  if (!zxingPret) {
    zxingPret = new Promise((resolu, echec) => {
      const script = creer("script", { src: DOSSIER_ZXING + "zxing-reader.js" });
      script.onload = () => {
        window.ZXingWASM.prepareZXingModule({
          overrides: { locateFile: (chemin, prefixe) => chemin.endsWith(".wasm") ? DOSSIER_ZXING + chemin : prefixe + chemin },
          fireImmediately: true,
        }).then(() => resolu(window.ZXingWASM), echec);
      };
      script.onerror = () => echec(new Error("bibliothèque introuvable"));
      document.head.append(script);
    }).catch((erreur) => { zxingPret = null; throw erreur; });   // on pourra réessayer
  }
  return zxingPret;
}

/** Éteint la caméra (en quittant l'onglet, après une lecture ou sur « Arrêter »). */
function arreterCamera() {
  if (camera) {
    camera.actif = false;
    camera.flux.getTracks().forEach((piste) => piste.stop());
    camera = null;
  }
  if ($("codebarre-camera")) {   // on remet le bouton « Scanner un disque » à la place de l'image
    $("codebarre-camera").hidden = true;
    $("codebarre-scanner").hidden = false;
  }
}

/** Message d'erreur de la caméra, en clair. */
function messageErreurCamera(erreur) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
    return "La caméra n'est pas disponible ici : elle demande une page sécurisée (https). Tape le code à la main.";
  if (erreur && erreur.name === "NotAllowedError")
    return "L'accès à la caméra est refusé. Sur iPhone : Réglages › Safari › Caméra › Autoriser (ou Demander), puis réessaie.";
  if (erreur && erreur.name === "NotFoundError") return "Aucune caméra trouvée sur cet appareil.";
  if (erreur && erreur.message === "bibliothèque introuvable")
    return "Le lecteur de code-barre n'a pas pu être chargé (pas de réseau ?). Tape le code à la main.";
  return "La caméra n'a pas pu démarrer (" + ((erreur && (erreur.name || erreur.message)) || "erreur inconnue") + ").";
}

/** Allume la caméra arrière et lit les images en boucle jusqu'à trouver un code. */
async function demarrerCamera() {
  const zone = $("codebarre-camera");
  const etatLecture = $("codebarre-etat");
  codeLu = null;
  afficherResultatCode();
  $("codebarre-saisie").value = "";   // l'ancien code tapé ne doit pas laisser croire qu'il est lu
  zone.hidden = false;
  etatLecture.textContent = "Ouverture de la caméra…";
  $("codebarre-scanner").hidden = true;
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("pas de caméra");
    // Les deux en même temps : la bibliothèque se charge pendant que l'iPhone demande l'autorisation.
    const [zxing, flux] = await Promise.all([chargerZxing(), navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } })]);
    if (etat.vue !== "codebarre") { flux.getTracks().forEach((p) => p.stop()); return; }   // onglet quitté entre-temps
    const video = $("codebarre-video");
    video.srcObject = flux;
    await video.play();
    camera = { flux, video, actif: true };
    etatLecture.textContent = "Place le code-barre dans le cadre.";
    lireEnBoucle(zxing, camera);
  } catch (erreur) {
    arreterCamera();
    $("codebarre-erreur").textContent = messageErreurCamera(erreur);
    $("codebarre-erreur").hidden = false;
  }
}

/**
 * Une image toutes les PAUSE_ENTRE_LECTURES ms : on n'analyse que la bande du milieu (le cadre),
 * plus vite lue et moins de risques de lire un autre code sur la pochette.
 */
async function lireEnBoucle(zxing, session) {
  const toile = document.createElement("canvas");
  const contexte = toile.getContext("2d", { willReadFrequently: true });
  while (session.actif) {
    const { video } = session;
    const largeur = video.videoWidth, hauteur = video.videoHeight;
    if (largeur && hauteur) {
      const bande = { x: Math.round(largeur * 0.05), y: Math.round(hauteur * 0.25), l: Math.round(largeur * 0.9), h: Math.round(hauteur * 0.5) };
      toile.width = bande.l;
      toile.height = bande.h;
      contexte.drawImage(video, bande.x, bande.y, bande.l, bande.h, 0, 0, bande.l, bande.h);
      try {
        const resultats = await zxing.readBarcodes(contexte.getImageData(0, 0, bande.l, bande.h),
          { formats: FORMATS_DISQUES, tryHarder: true, maxNumberOfSymbols: 1 });
        const bon = resultats.find((r) => r.isValid && r.text);
        if (bon && session.actif) {
          arreterCamera();
          codeLu = { code: bon.text, source: "camera" };
          afficherResultatCode();
          return;
        }
      } catch (erreur) { /* image illisible : on passe à la suivante */ }
    }
    await new Promise((suite) => setTimeout(suite, PAUSE_ENTRE_LECTURES));
  }
}

/** Le résultat sous le scanner : les vignettes trouvées, ou « Pas dans ta collection ». */
function afficherResultatCode() {
  const zone = $("codebarre-resultat");
  if (!zone) return;
  $("codebarre-erreur").hidden = true;
  if (!codeLu) { zone.replaceChildren(); return; }
  const chiffres = codeLu.code.replace(/\D/g, "");
  let trouvees = editionsDuCode(chiffres);
  let approche = false;
  if (!trouvees.length && codeLu.source === "saisie") { trouvees = editionsQuiContiennent(chiffres); approche = trouvees.length > 0; }
  trouvees = trier(trouvees);
  const lu = creer("p", { classe: "codebarre-lu" }, (codeLu.source === "camera" ? "Code lu : " : "Code cherché : "),
    creer("strong", { texte: chiffres }));
  const suivant = codeLu.source === "camera"
    ? creer("button", { type: "button", classe: "bouton codebarre-suivant", texte: "Scanner le suivant", surclic: demarrerCamera })
    : null;
  if (trouvees.length) {
    zone.replaceChildren(lu,
      creer("h3", { classe: "codebarre-verdict trouve", texte: approche
        ? pluriel(trouvees.length, "code contient", "codes contiennent") + " ces chiffres"
        : trouvees.length > 1 ? "Dans ta collection : " + trouvees.length + " éditions" : "Dans ta collection" }),
      creer("div", { classe: "grille codebarre-grille" }, cartesDesEditions(trouvees)),
      suivant || "");
  } else {
    zone.replaceChildren(lu,
      creer("h3", { classe: "codebarre-verdict absent", texte: "Pas dans ta collection" }),
      creer("p", { classe: "codebarre-discogs" },
        creerLien(LIEN_RECHERCHE_DISCOGS + encodeURIComponent(chiffres), "Chercher sur Discogs")),
      suivant || "");
  }
}

/** Picto de la page : des barres verticales d'épaisseurs différentes. */
const pictoCodeBarre = () => pictoDessine([[2, 2], [5, 1], [7.5, 2.5], [11, 1], [13.5, 1], [16, 2.5], [19.5, 1], [21, 1.5]]
  .map(([x, l]) => '<rect x="' + x + '" y="4" width="' + l + '" height="16"/>').join(""), "Scanner");

function afficherCodeBarre() {
  // Liste du bas : les disques sans code-barre sur Discogs (hors « À Vendre »), triés comme dans Collection.
  const sansCode = trier(editions.filter((e) => !(e.codes_barres || []).length && !estAVendre(e)));
  const champ = creer("input", { type: "text", id: "codebarre-saisie", inputmode: "numeric", autocomplete: "off",
    enterkeyhint: "search", placeholder: "ou Taper le code-barre", "aria-label": "Code-barre à taper" });
  const formulaire = creer("form", { classe: "codebarre-formulaire" }, champ,
    creer("button", { type: "submit", classe: "bouton", texte: "Chercher" }));
  formulaire.addEventListener("submit", (evenement) => {
    evenement.preventDefault();
    const chiffres = champ.value.replace(/\D/g, "");
    if (!chiffres) return;
    arreterCamera();
    codeLu = { code: chiffres, source: "saisie" };
    champ.blur();   // referme le clavier de l'iPhone
    afficherResultatCode();
  });
  const details = creer("details", { classe: "codebarre-sans-code" },
    creer("summary", { texte: pluriel(sansCode.length, "disque sans code-barre", "disques sans code-barre") }),
    // Rangés par méta-catégorie (Chanson, Classique…), puis comme dans Collection à l'intérieur de chacune.
    [...new Set(sansCode.flatMap((e) => e.metas))].sort(comparerTextes).map((meta) => {
      const disques = sansCode.filter((e) => e.metas.includes(meta));
      // Chaque méta-catégorie est repliée au départ ; on se souvient de celles ouvertes tant que l'app reste ouverte.
      const bloc = creer("details", { classe: "codebarre-meta" },
        creer("summary", { texte: meta + " (" + disques.length + ")" }),
        creer("ul", {}, disques.map((edition) => creer("li", {},
          creer("button", { type: "button", classe: "index-nom", surclic: () => ouvrirFiche(edition) },
            edition.titre,
            // Les interprètes après le titre, en gris clair et en italique pour les distinguer.
            (edition.artistes_principaux || []).length
              ? creer("span", { classe: "codebarre-interpretes", texte: " — " + edition.artistes_principaux.join(", ") }) : null,
            edition.localisations.length ? creer("span", { classe: "discret", texte: " · " + edition.localisations.join(", ") }) : null)))));
      if (metasSansCodeOuvertes.has(meta)) bloc.open = true;
      bloc.addEventListener("toggle", () => { metasSansCodeOuvertes[bloc.open ? "add" : "delete"](meta); });
      return bloc;
    }));
  if (listeSansCodeOuverte) details.open = true;
  details.addEventListener("toggle", () => { listeSansCodeOuverte = details.open; });

  $("vue-codebarre").replaceChildren(
    creer("div", { classe: "codebarre-haut" },
      creer("button", { type: "button", id: "codebarre-scanner", classe: "bouton bouton-scanner", texte: "Scanner un disque",
        surclic: demarrerCamera }),
      pictoCodeBarre()),
    creer("div", { id: "codebarre-camera", classe: "codebarre-camera", hidden: true },
      creer("div", { classe: "codebarre-cadre-video" },
        creer("video", { id: "codebarre-video", playsinline: true, muted: true, autoplay: true }),
        creer("div", { classe: "codebarre-cadre", "aria-hidden": "true" })),
      creer("p", { id: "codebarre-etat", classe: "discret" }),
      creer("button", { type: "button", classe: "bouton-texte", texte: "Arrêter",
        surclic: arreterCamera })),
    creer("p", { id: "codebarre-erreur", classe: "codebarre-erreur", hidden: true }),
    formulaire,
    creer("div", { id: "codebarre-resultat", classe: "codebarre-resultat" }),
    details);
  // iOS ne lance la vidéo en ligne (pas en plein écran) qu'avec ces propriétés posées sur l'élément.
  const video = $("codebarre-video");
  video.muted = true;
  video.playsInline = true;
  afficherResultatCode();
}

// ---------------------------------------------------------------------------
// Fiche détaillée
// ---------------------------------------------------------------------------

/** Fait défiler la fiche jusqu'à cet élément, en douceur. */
function defilerFicheVers(element) {
  if (element) element.scrollIntoView({ behavior: "smooth", block: "start" });
}

/**
 * Fiche ouverte depuis la page d'une œuvre : on descend jusqu'à cette plage (ou jusqu'à l'œuvre en mouvements
 * qui la contient) et on la surligne un instant.
 */
function montrerPlageDansLaFiche(position) {
  const plage = [...$("fiche").querySelectorAll("li[data-position]")].find((li) => li.dataset.position === position);
  if (!plage) return;
  const cible = plage.parentElement.closest("li.plage-oeuvre") || plage;
  cible.scrollIntoView({ block: "center" });
  cible.classList.add("plage-montree");
  setTimeout(() => cible.classList.remove("plage-montree"), 2500);
}

/** Clic sur un nom dans une fiche : on lance la recherche sur ce nom, dans ce rôle. */
function chercherNom(nom, role) {
  Object.assign(etat, { recherche: nom, role, vue: "collection" });
  ecrireControles();
  $("fiche").close();
  afficher();
  window.scrollTo({ top: 0 });
}

/**
 * Vignettes d'une source de photos : les VIGNETTES_VISIBLES premières, puis un lien
 * « Voir les N photos restantes » pour déplier les autres (les coffrets en ont parfois des centaines).
 * Les vignettes repliées sont seulement cachées : la visionneuse les parcourt toujours.
 */
// Jusqu'à 5 photos en tout (une ligne sur iPhone), MusicBrainz et Discogs sont côte à côte.
const PHOTOS_SUR_UNE_LIGNE = 5;

function vignettesRepliables(boutons) {
  const bloc = creer("div", { classe: "vignettes" }, boutons);
  let visibles = VIGNETTES_VISIBLES;
  let deroule = false;
  const texte = () => deroule ? "Replier" : "Voir les " + (boutons.length - visibles) + " photos restantes";
  const lien = creer("button", { type: "button", classe: "bouton-texte voir-plus",
    surclic: () => { deroule = !deroule; montrer(); } });
  const montrer = () => {
    boutons.forEach((b, numero) => { b.hidden = !deroule && numero >= visibles; });
    lien.hidden = boutons.length <= visibles;
    lien.textContent = texte();
  };
  // Sur téléphone, une seule rangée par source : autant de vignettes que la largeur en laisse passer.
  // Appelé une fois la fiche affichée (il faut connaître la largeur).
  bloc.ajuster = () => {
    if (!window.matchMedia("(max-width: 700px)").matches || !boutons.length) return;
    const largeurVignette = boutons[0].getBoundingClientRect().width + 6;   // vignette + écart (6 px)
    visibles = Math.max(1, Math.floor((bloc.clientWidth + 6) / largeurVignette));
    montrer();
  };
  montrer();
  return [bloc, lien];
}

/**
 * Bloc des photos de la fiche : la grande photo, puis les miniatures par source.
 * MusicBrainz d'abord (souvent en meilleure définition), sauf si « Photo principale » vaut « Discogs ».
 */
function blocPhotos(edition) {
  // Images : celles de la fiche complète, sinon la pochette seule.
  const toutes = (edition.images && edition.images.length)
    ? edition.images
    : [{ url: edition.pochette, miniature: edition.miniature }].filter((i) => i.url);
  const deMusicBrainz = toutes.filter((image) => image.type === "musicbrainz");
  const deDiscogs = toutes.filter((image) => image.type !== "musicbrainz");
  const images = edition.photoDiscogs && deDiscogs.length ? [...deDiscogs, ...deMusicBrainz] : [...deMusicBrainz, ...deDiscogs];

  // Un clic sur la grande image l'ouvre en plein écran, sur l'image affichée.
  let numeroAffiche = 0;
  const grande = images.length ? creer("img", {
    classe: "grande", src: images[0].url, alt: "Pochette", title: "Agrandir",
    surclic: () => ouvrirVisionneuse(images, numeroAffiche),
  }) : null;
  const vignette = (image, numero) => creer("button", {
    type: "button", classe: numero === 0 ? "actif" : null, "aria-label": "Image " + (numero + 1),
    surclic: (evenement) => {
      grande.src = image.url;
      numeroAffiche = numero;
      evenement.currentTarget.closest(".fiche-images").querySelectorAll(".vignettes button").forEach((b) => b.classList.remove("actif"));
      evenement.currentTarget.classList.add("actif");
    },
  }, creer("img", { src: image.miniature || image.url, alt: "", loading: "lazy" }));

  // Les images par source, chacune avec sa légende, dans l'ordre de la grande photo.
  // Une seule image en tout : pas de miniatures, juste la légende sous la grande image.
  const sources = [
    ["MusicBrainz", images.map((image, numero) => [image, numero]).filter(([image]) => image.type === "musicbrainz")],
    ["Discogs", images.map((image, numero) => [image, numero]).filter(([image]) => image.type !== "musicbrainz")],
  ].filter(([, liste]) => liste.length);
  if (images.length && images[0].type !== "musicbrainz") sources.reverse();
  // Peu de photos (PHOTOS_SUR_UNE_LIGNE au plus, toutes sources) : les deux groupes côte à côte, sur une ligne,
  // avec une légende courte (« MusicBrainz », « Discogs ») qui ne force pas la largeur du groupe.
  const surUneLigne = sources.length > 1 && images.length <= PHOTOS_SUR_UNE_LIGNE;
  const groupesImages = sources.map(([source, liste]) => creer("div", { classe: "groupe-photos" },
    creer("p", { classe: "legende-photos", texte: (surUneLigne ? "" : "photos ") + source }),
    images.length > 1 ? vignettesRepliables(liste.map(([image, numero]) => vignette(image, numero))) : null,
  ));
  return creer("div", { classe: "fiche-images" }, grande,
    creer("div", { classe: surUneLigne ? "groupes-photos sur-une-ligne" : "groupes-photos" }, groupesImages));
}

/**
 * Une valeur suivie d'un petit bouton « Copier » (code-barre, n° Discogs).
 * Le bouton affiche « Copié ✓ » pendant 2 secondes pour confirmer.
 */
function valeurACopier(texte) {
  const bouton = creer("button", { type: "button", classe: "bouton-copier", texte: "Copier", title: "Copier " + texte });
  bouton.addEventListener("click", async () => {
    const reussi = await copierTexte(texte);
    bouton.textContent = reussi ? "Copié ✓" : "Échec";
    clearTimeout(bouton.minuteur);
    bouton.minuteur = setTimeout(() => { bouton.textContent = "Copier"; }, 2000);
  });
  return creer("span", { classe: "valeur-a-copier" }, creer("span", { texte: texte }), " ", bouton);
}

/** Met un texte dans le presse-papiers. Renvoie vrai si c'est fait. */
async function copierTexte(texte) {
  try {
    await navigator.clipboard.writeText(texte);
    return true;
  } catch (erreur) {
    // Repli (navigateur ancien, page hors https) : on sélectionne le texte dans une zone cachée.
    const zone = creer("textarea", { readonly: true, style: "position:fixed;opacity:0;font-size:16px" });
    zone.value = texte;
    document.body.append(zone);
    zone.select();
    let reussi = false;
    try { reussi = document.execCommand("copy"); } catch (e) { reussi = false; }
    zone.remove();
    return reussi;
  }
}

/** Vrai si l'édition a des photos des deux sources : le choix de la grande photo a alors un sens. */
function aDeuxSourcesDePhotos(edition) {
  const images = edition.images || [];
  return images.some((i) => i.type === "musicbrainz") && images.some((i) => i.type !== "musicbrainz");
}

function ouvrirFiche(edition, { position = null } = {}) {

  const informations = [
    ["Catégorie", categoriesChoisies(edition).join(" · ")],
    ...anneesEnregistrement(edition),
    ["Live / Studio", edition.enregistrement === NON_PRECISE ? "" : edition.enregistrement],
    ["Label", (edition.labels || []).map((l) => l.nom + (l.catno ? " – " + l.catno : "")).join(" ; ")],
    ["Année de parution", edition.annee || "inconnue"],
    ["Format", decrireFormatsFiche(edition.formats)],
    ["Durée", texteDuree(dureeTotale(edition.plages || []))],
    ["Genres", (edition.genres || []).join(", ")],
    ["Styles", (edition.styles || []).join(", ")],
    // Code-barre et n° Discogs : chacun avec un bouton « Copier » (n° à coller dans « Éditions à relire » de la synchro).
    [(edition.codes_barres || []).length > 1 ? "Codes-barres" : "Code-barre",
      (edition.codes_barres || []).length ? edition.codes_barres.map((code) => valeurACopier(code)) : null],
    ["N° Discogs", edition.release_id ? valeurACopier(String(edition.release_id)) : null],
  ].filter(([, valeur]) => valeur);

  // Les noms les plus présents sur les plages d'abord ; une seule ligne affichée, « Voir les N » pour le reste.
  const sectionPersonnes = ({ cle, libelle }) => [
      creer("h3", { texte: libelle }),
      nomsSurUneLigne(parPresence(edition, edition[cle]).map((nom) => creer("button", {
          type: "button", classe: "nom", texte: nom, title: "Chercher " + nom + " (" + libelle.toLowerCase() + ")",
          surclic: () => chercherNom(nom, cle),
        }))
      ),
    ];
  const presentes = CATEGORIES_PERSONNES.filter(({ cle }) => (edition[cle] || []).length);
  const sectionsPersonnes = presentes.filter(({ cle }) => CREDITS_VISIBLES.includes(cle)).map(sectionPersonnes);
  // Les autres crédits (producteurs, ingénieurs du son…) sont repliés sous un lien.
  const autresCategories = presentes.filter(({ cle }) => !CREDITS_VISIBLES.includes(cle));
  const autresCredits = autresCategories.length
    ? repliable("Voir les autres crédits (" + autresCategories.reduce((n, { cle }) => n + edition[cle].length, 0) + ")",
      autresCategories.map(sectionPersonnes),
      // Déjà ouvert si l'on arrive en cherchant dans un de ces rôles.
      Boolean(etat.recherche) && autresCategories.some(({ cle }) => cle === etat.role))
    : null;

  // Texte « Notes » de la fiche Discogs (souvent un vrai livret : lieux, dates, musiciens), replié.
  const notesDiscogs = edition.notes_discogs
    ? repliable("Voir les notes Discogs", creer("div", { classe: "notes-perso cadre notes-discogs" },
      texteAvecLiens(nettoyerNotesDiscogs(edition.notes_discogs))), false, "Replier les notes Discogs")
    : null;

  // Ma note (la première donnée, si j'ai plusieurs exemplaires) et celle des membres de Discogs.
  const maNote = edition.exemplaires.map((e) => e.note).find(Boolean);
  const communaute = edition.note_communaute;
  const notes = [
    maNote ? "Ma note " + etoiles(maNote) : null,
    communaute ? "Communauté Discogs " + communaute.moyenne.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + "/5 ("
      + pluriel(communaute.votes, "vote") + ")" : null,
  ].filter(Boolean);

  const liens = valeursDuChamp(edition, CHAMP_LIENS).flatMap(lireLiensExternes);

  // Les champs qui ont leur propre place dans la fiche ne sont pas répétés dans « Mon exemplaire ».
  const champsAPart = [CHAMP_LOCALISATION, CHAMP_DESCRIPTION, CHAMP_NOTES_PERSO, CHAMP_LIENS, CHAMP_FAVORIS,
    CHAMP_STATUT, CHAMP_LIVE, CHAMP_ANNEE_MANUELLE, CHAMP_PHOTO];
  const exemplaires = edition.exemplaires.map((exemplaire, numero) => {
    const autresChamps = Object.entries(exemplaire.champs).filter(([nom]) => !champsAPart.some((c) => memeNom(c, nom)));
    return creer("li", {},
      creer("strong", { texte: exemplaire.champs[CHAMP_LOCALISATION] || "Localisation non renseignée" }),
      edition.exemplaires.length > 1 ? creer("span", { classe: "discret", texte: "  (exemplaire " + (numero + 1) + ")" }) : null,
      autresChamps.map(([nom, valeur]) => creer("div", {}, creer("span", { classe: "discret", texte: nom + " : " }), texteAvecLiens(valeur))),
      exemplaire.date_ajout ? creer("div", { classe: "discret", texte: "Ajouté le " + formaterDate(exemplaire.date_ajout) }) : null,
      exemplaire.modifie_le ? creer("div", { classe: "discret", texte: "Modifié ici le " + formaterDate(exemplaire.modifie_le)
        + " : visible sur les autres appareils après la synchro de la nuit" }) : null
    );
  });

  // Plages, avec un intertitre et un lien par disque pour un coffret.
  const tracklist = listePlagesParDisque(edition.plages || [], { precedente: null, edition });
  // Disque simple (pas d'en-tête de CD) : « ↑ Début » à droite du titre, pour remonter en haut de la fiche.
  const titrePlages = tracklist.disques.length ? creer("h3", { classe: "titre-liste-disques", texte: "Plages" })
    : creer("div", { classe: "titre-plages" }, creer("h3", { texte: "Plages" }),
      creer("button", { type: "button", classe: "bouton-texte lien-fiche", texte: "↑ Début", title: "Haut de la fiche",
        surclic: () => $("fiche").scrollTo({ top: 0, behavior: "smooth" }) }));

  // Recherche dans la fiche : pré-remplie avec la recherche de la collection.
  const champRecherche = creer("input", { type: "search", classe: "recherche-fiche", placeholder: "Chercher (ET, OU, SAUF…)",
    "aria-label": "Chercher dans la fiche", value: etat.recherche, autocomplete: "off" });
  const caseRecherche = ajouterCroix(champRecherche);
  const resultats = creer("span", { classe: "discret resultats-fiche" });
  // « ↑ ↓ » à côté du nombre de résultats : occurrence précédente / suivante (comme Entrée dans la case).
  const flechesResultats = creer("span", { classe: "fleches-resultats", hidden: true },
    creer("button", { type: "button", classe: "bouton-texte", texte: "↑", title: "Résultat précédent", "aria-label": "Résultat précédent",
      surclic: () => changerDeResultat(-1) }),
    creer("button", { type: "button", classe: "bouton-texte", texte: "↓", title: "Résultat suivant", "aria-label": "Résultat suivant",
      surclic: () => changerDeResultat(1) }));

  const texteFiche = creer("div", {},
    creer("h2", { id: "fiche-titre", texte: edition.titre }),
    creer("p", { classe: "sous-titre" },
      (edition.artistes_principaux || []).map((nom, i) => [
        i ? ", " : "",
        creer("button", { type: "button", classe: "bouton-texte", texte: nom, surclic: () => chercherNom(nom, "artistes_principaux") }),
      ])
    ),
    creer("p", { classe: "ligne-recherche-fiche" }, caseRecherche, boutonAide(), resultats, flechesResultats,
      (edition.plages || []).length ? creer("button", { type: "button", classe: "bouton-texte lien-fiche lien-plages",
        texte: "↓ Plages", surclic: () => defilerFicheVers(titrePlages) }) : null,
      creer("button", { type: "button", classe: "bouton-texte lien-fiche", texte: "↓ Fin",
        surclic: () => $("fiche").scrollTo({ top: $("fiche").scrollHeight, behavior: "smooth" }) })),
    notes.length ? creer("p", { classe: "notes-album", texte: notes.join("  ·  ") }) : null,
    // Boutons visibles seulement sur un appareil où le jeton Discogs est enregistré.
    // À droite de la ligne du statut : « ♥ N » (pistes favorites), un clic descend à la première.
    jeton() ? creer("p", { classe: "boutons-fiche" }, boutonsStatut(edition),
      creer("button", { type: "button", classe: "bouton-texte lien-fiche lien-modifier", texte: "✎ Modifier mes Custom Fields Discogs",
        surclic: () => ouvrirEdition(edition) }), coeursDeLaFiche(edition))
      : edition.statut || edition.favoris.size ? creer("p", { classe: "boutons-fiche" },
        edition.statut ? creer("span", { classe: "etiquette-statut", texte: libelleStatut(edition.statut) }) : null,
        coeursDeLaFiche(edition)) : null,
    // « Écouter » : un bouton par plateforme (sur iPhone, le lien ouvre l'appli Qobuz ou Musique).
    liensEcoute(edition).length ? creer("p", { classe: "liens-ecoute" }, creer("span", { classe: "discret", texte: "Écouter" }),
      liensEcoute(edition).map(([nom, adresse]) => creer("a", { classe: "bouton-ecoute", href: adresse, target: "_blank",
        rel: "noopener", texte: nom + " ↗" }))) : null,
    creer("dl", {}, informations.map(([terme, valeur]) => [creer("dt", { texte: terme }), creer("dd", {}, valeur)])),
    edition.descriptions.length ? [
      creer("h3", { texte: "Description" }),
      edition.descriptions.map((texte) => creer("div", { classe: "notes-perso cadre" }, texteAvecLiens(texte))),
    ] : null,
    edition.notesPerso.length ? [
      creer("h3", { texte: "Notes personnelles" }),
      edition.notesPerso.map((texte) => creer("div", { classe: "notes-perso cadre" }, texteAvecLiens(texte))),
    ] : null,
    liens.length ? [
      creer("h3", { texte: "Liens externes" }),
      creer("ul", { classe: "liens-externes" }, liens.map((l) => creer("li", {}, creerLien(l.adresse, l.nom + " ↗")))),
    ] : null,
    sectionsPersonnes,
    autresCredits ? autresCredits.element : null,
    creer("h3", { texte: edition.exemplaires.length > 1 ? "Mes exemplaires" : "Mon exemplaire" }),
    creer("ul", { classe: "exemplaires" }, exemplaires),
    (edition.plages || []).length ? [
      titrePlages,
      tracklist.disques.length ? creer("p", { classe: "liens-disques" }, tracklist.disques.map((disque, numero) => [
        numero ? creer("span", { classe: "discret", texte: " · " }) : null,
        creer("button", { type: "button", classe: "bouton-texte lien-fiche",
          texte: disque + (tracklist.noms && tracklist.noms.get(disque) ? " " + tracklist.noms.get(disque) : ""),
          // CD à plusieurs compositeurs (« Monteverdi… ») : la liste complète au survol, comme dans son en-tête.
          title: tracklist.noms && tracklist.noms.detail && tracklist.noms.detail.get(disque)
            ? tracklist.noms.detail.get(disque).titre : null,
          surclic: () => defilerFicheVers(tracklist.liste.querySelector('[data-disque="' + disque + '"]')) }),
      ])) : null,
      tracklist.liste,
    ] : null,
    notesDiscogs ? notesDiscogs.element : null,
    creer("p", { classe: "liens-bases" },
      creer("a", { classe: "lien-discogs", href: edition.url_discogs, target: "_blank", rel: "noopener", texte: "Voir sur Discogs ↗" }),
      edition.musicbrainz ? creer("a", { classe: "lien-discogs", href: edition.musicbrainz, target: "_blank", rel: "noopener",
        texte: "Voir sur MusicBrainz ↗" }) : null,
      // Coffret rattaché à la main : un lien par disque MusicBrainz.
      disquesMB(edition).some(([, d]) => d.release) ? creer("span", { classe: "lien-discogs" }, "MusicBrainz : ",
        disquesMB(edition).filter(([, d]) => d.release).map(([cd, d], i) => [i ? " · " : "",
          creer("a", { href: "https://musicbrainz.org/release/" + d.release, target: "_blank", rel: "noopener", texte: "CD " + cd + " ↗" })])) : null
    ),
    blocRattachement(edition),
    blocSources(edition),
    jeton() && aDeuxSourcesDePhotos(edition) ? creer("p", { classe: "boutons-fiche" }, interrupteurPhoto(edition)) : null,
    creer("p", { classe: "fin-fiche" },
      creer("button", { type: "button", classe: "bouton-texte lien-fiche", texte: "↑ Début",
        surclic: () => $("fiche").scrollTo({ top: 0, behavior: "smooth" }) }))
  );

  const pochetteSuivie = blocPochetteSuivie(edition, tracklist);
  $("fiche-contenu").replaceChildren(
    creer("div", { classe: "fiche-corps" },
      // Colonne de gauche : les photos, puis (coffret rattaché à la main) la pochette du CD en cours de lecture.
      creer("div", { classe: "fiche-gauche" }, blocPhotos(edition), pochetteSuivie ? pochetteSuivie.element : null),
      texteFiche
    )
  );
  $("fiche").showModal();
  $("fiche").scrollTop = 0;
  suivrePochetteDuDisque(pochetteSuivie);
  if (position) montrerPlageDansLaFiche(position);
  document.querySelectorAll("#fiche .vignettes").forEach((bloc) => bloc.ajuster && bloc.ajuster());
  ajusterNoms($("fiche"));
  // Autres crédits dépliés : leurs rubriques se mesurent à ce moment-là.
  if (autresCredits) autresCredits.element.firstChild.addEventListener("click", () => ajusterNoms(autresCredits.contenu));

  let minuterie = null;
  let numeroResultat = 0;
  let nombreResultats = 0;
  const afficherNumero = () => {
    resultats.textContent = !champRecherche.value.trim() ? ""
      : !nombreResultats ? "Aucun résultat"
      : nombreResultats === 1 ? "1 résultat" : (numeroResultat + 1) + "/" + nombreResultats + " résultats";
    flechesResultats.hidden = nombreResultats < 2;
  };
  // Pas de -1 ou +1, en boucle : après le dernier, le premier ; avant le premier, le dernier.
  const changerDeResultat = (pas) => {
    if (!nombreResultats) return;
    numeroResultat = allerAuResultat(texteFiche, (numeroResultat + pas + nombreResultats) % nombreResultats);
    afficherNumero();
  };
  const chercher = () => {
    const nombre = surligner(texteFiche, champRecherche.value);
    // Un nom trouvé dans les crédits repliés : on les ouvre pour le montrer.
    if (autresCredits && autresCredits.contenu.querySelector("mark.trouve")) {
      autresCredits.ouvrir();
      ajusterNoms(autresCredits.contenu);
    }
    // Un nom trouvé dans une rubrique limitée à une ligne : on la déplie.
    texteFiche.querySelectorAll(".noms-ligne").forEach((bloc) => {
      if (bloc.querySelector("mark.trouve") && bloc.ouvrir) bloc.ouvrir();
    });
    if (notesDiscogs && notesDiscogs.contenu.querySelector("mark.trouve")) notesDiscogs.ouvrir();
    numeroResultat = 0;
    nombreResultats = nombre;
    afficherNumero();
    resultats.classList.toggle("avec-resultats", nombre > 0);
    allerAuResultat(texteFiche, 0);
  };
  champRecherche.addEventListener("input", () => { clearTimeout(minuterie); minuterie = setTimeout(chercher, DELAI_RECHERCHE); });
  // Entrée : résultat suivant (et retour au premier après le dernier).
  champRecherche.addEventListener("keydown", (evenement) => {
    if (evenement.key !== "Enter") return;
    evenement.preventDefault();
    changerDeResultat(1);
  });
  if (champRecherche.value) chercher();
}

/**
 * Notes Discogs sans leurs balises : « [a=Glenn Gould] » -> « Glenn Gould », « [url=https://…]texte[/url] » -> « texte »,
 * « [b]…[/b] » -> « … ». Les identifiants seuls (« [r123456] », « [l789] ») sont retirés.
 */
function nettoyerNotesDiscogs(texte) {
  return String(texte)
    .replace(/\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi, "$2 ($1)")
    .replace(/\[[almr]=([^\]]+)\]/gi, "$1")
    .replace(/\[[almr]\d+\]/gi, "")
    .replace(/\[\/?[biu]\]/gi, "")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

/**
 * Bloc « Sources » en fin de fiche : d'où viennent les informations (MusicBrainz, Discogs, saisie).
 * En petit et en gris, pour rester discret.
 */
function blocSources(edition) {
  const methodes = {
    edition: "édition exacte (lien Discogs sur MusicBrainz)",
    code_barre: "édition exacte (code-barre)",
    album: "par le master Discogs de l'album",
    manuel: "disque par disque (rattachement manuel)",
    aucune: "aucune",
  };
  const { total, avecOeuvre } = compterOeuvres(edition);
  const oeuvres = !total ? null
    : avecOeuvre === total ? "toutes les plages (" + total + ")"
    : avecOeuvre ? avecOeuvre + " plages sur " + total
    : "aucune";
  const anneesSource = SOURCES_ANNEES[edition.annees_enregistrement_source];
  const parution = !edition.annee ? null
    : edition.annee_source === "musicbrainz" ? "MusicBrainz (absente de Discogs)" : "Discogs";
  const images = edition.images || [];
  const nbMB = images.filter((i) => i.type === "musicbrainz").length;
  const photos = images.length
    ? [nbMB ? nbMB + " MusicBrainz (HD)" : null, images.length - nbMB ? (images.length - nbMB) + " Discogs" : null]
      .filter(Boolean).join(" + ")
    : null;
  const lignes = [
    ["Correspondance MusicBrainz", methodes[edition.musicbrainz_methode] || "pas encore cherchée"],
    ...lignesDisquesMB(edition),
    ["Plages", edition.plages_source === "musicbrainz" ? "MusicBrainz (la tracklist Discogs n'a qu'une plage par disque)" : null],
    ["Œuvres identifiées (MusicBrainz)", edition.musicbrainz_methode && edition.musicbrainz_methode !== "aucune" ? oeuvres : null],
    ["Année d'enregistrement", anneesSource],
    ["Live / Studio", edition.liveAuto ? SOURCES_ANNEES[edition.live_auto_source] : null],
    ["Année de parution", parution],
    ["Durées", (() => {
      const reelles = (edition.plages || []).flatMap(plagesReelles);
      const mb = reelles.filter((p) => p.duree_source === "musicbrainz").length;
      return mb ? (mb === reelles.length ? "MusicBrainz" : "Discogs, et MusicBrainz pour " + mb + " plage" + (mb > 1 ? "s" : "")) : null;
    })()],
    ["Photos", photos],
    ["Mise à jour", edition.details_maj ? "fiche Discogs relue le " + formaterDate(edition.details_maj) : null],
  ].filter(([, valeur]) => valeur);
  return creer("div", { classe: "sources-fiche" },
    creer("h3", { texte: "Sources" }),
    creer("dl", {}, lignes.map(([terme, valeur]) => [creer("dt", { texte: terme }), creer("dd", {}, valeur)])));
}

/** Disques MusicBrainz d'un coffret rattaché à la main, triés par numéro de CD : [[« 1 », détail], …]. */
/**
 * Coffret rattaché à la main, sur Mac et iPad : sous les photos du coffret, la pochette (en grand) du CD
 * dont l'en-tête est passé en haut de l'écran ; elle reste visible pendant le défilement (position: sticky)
 * et change de CD en même temps que la lecture. Sur iPhone (une seule colonne), on garde la vignette de l'en-tête.
 * Renvoie { element, mettreAJour } ou null s'il n'y a aucune pochette de CD.
 */
/** Demande une image au navigateur sans l'afficher : elle sera dans son cache (et dans la réserve de l'outil). */
function prechargerImage(adresse) {
  const image = new Image();
  image.decoding = "async";
  image.src = adresse;
  return image;
}

/**
 * Affiche d'abord la miniature (vite là), puis la grande pochette dès qu'elle est arrivée,
 * si `toujoursVoulue()` est encore vrai (on n'a pas changé de CD entre-temps).
 */
function afficherMiniaturePuisGrande(img, pochette, toujoursVoulue) {
  const grande = pochette.url || pochette.miniature;
  if (!pochette.miniature || pochette.miniature === grande) {
    img.src = grande;
    return;
  }
  img.src = pochette.miniature;
  const chargee = prechargerImage(grande);
  const remplacer = () => { if (toujoursVoulue()) img.src = grande; };
  if (chargee.complete && chargee.naturalWidth) remplacer();
  else chargee.addEventListener("load", remplacer, { once: true });
}

function blocPochetteSuivie(edition, tracklist) {
  const pochettes = disquesMB(edition).filter(([, d]) => d.image).map(([cd, d]) => ({ ...d.image, disque: "CD " + cd }));
  if (!pochettes.length || !tracklist.disques.length) return null;
  let affichee = null;
  const image = creer("img", { alt: "", decoding: "async" });
  const legende = creer("p", { classe: "legende-photos" });
  const bouton = creer("button", { type: "button", classe: "pochette-suivie-image", title: "Agrandir",
    surclic: () => affichee && ouvrirVisionneuse(pochettes, pochettes.indexOf(affichee)) }, image);
  const element = creer("div", { classe: "pochette-suivie", hidden: true }, bouton, legende);
  // Les pochettes viennent de la Cover Art Archive (serveurs d'archive.org, lents) : on charge tout de suite
  // les miniatures de tous les CD (légères, environ 25 Ko chacune), et les grandes au fil de la lecture.
  pochettes.forEach((p) => p.miniature && prechargerImage(p.miniature));
  const mettreAJour = () => {
    // Sur iPhone, ce bloc est masqué (la vignette est dans l'en-tête du CD) : rien à charger en grand.
    if (window.matchMedia("(max-width: 700px)").matches) return;
    const fiche = $("fiche");
    const haut = fiche.getBoundingClientRect().top + fiche.clientHeight / 3;
    // Le dernier en-tête de CD passé au-dessus du premier tiers de l'écran ; avant le premier, le premier CD.
    const entetes = [...tracklist.liste.querySelectorAll(".plage-disque[data-disque]")];
    const passes = entetes.filter((li) => li.getBoundingClientRect().top <= haut);
    const disque = (passes.length ? passes[passes.length - 1] : entetes[0] || {}).dataset?.disque;
    const pochette = pochettes.find((p) => p.disque === disque) || null;
    if (pochette === affichee) return;
    affichee = pochette;
    element.hidden = !pochette;
    if (!pochette) return;
    afficherMiniaturePuisGrande(image, pochette, () => affichee === pochette);
    legende.textContent = disque + " · pochette du disque séparé (MusicBrainz)";
    // Les grandes pochettes des 2 CD suivants, pour qu'elles soient prêtes quand on y arrive.
    const rang = pochettes.indexOf(pochette);
    pochettes.slice(rang + 1, rang + 3).forEach((p) => p.url && prechargerImage(p.url));
  };
  return { element, mettreAJour };
}

/** Branche la pochette suivie sur le défilement de la fiche (et débranche celle de la fiche précédente). */
let pochetteSuivieActive = null;
function suivrePochetteDuDisque(pochetteSuivie) {
  if (pochetteSuivieActive) $("fiche").removeEventListener("scroll", pochetteSuivieActive);
  pochetteSuivieActive = null;
  if (!pochetteSuivie) return;
  let attente = false;
  pochetteSuivieActive = () => {
    if (attente) return;
    attente = true;
    requestAnimationFrame(() => { attente = false; pochetteSuivie.mettreAJour(); });
  };
  $("fiche").addEventListener("scroll", pochetteSuivieActive, { passive: true });
  pochetteSuivie.mettreAJour();
}

function disquesMB(edition) {
  return Object.entries(edition.musicbrainz_disques || {}).sort((a, b) => Number(a[0]) - Number(b[0]));
}

/**
 * Bloc Sources d'un coffret rattaché à la main : une ligne par CD, « CD 1 → Bartók: … ↗ (14 plages reliées) »,
 * ou pourquoi il ne l'est pas (introuvable, nombres de plages différents).
 */
function lignesDisquesMB(edition) {
  return disquesMB(edition).map(([cd, d]) => ["CD " + cd, !d.release
    ? "introuvable sur MusicBrainz (" + d.reference + ")"
    : [creerLien("https://musicbrainz.org/release/" + d.release, (d.titre || "parution MusicBrainz") + " ↗"),
      d.reliees ? " (" + d.reliees + " plage" + (d.reliees > 1 ? "s" : "") + " reliée" + (d.reliees > 1 ? "s" : "") + ")"
        : " : non relié (" + d.plages_discogs + " plages sur Discogs, " + d.plages_mb + " sur MusicBrainz)"]]);
}

/**
 * Noms d'une rubrique de crédits sur une seule ligne, avec « Voir les N » / « Replier » s'il en reste
 * de cachés. La hauteur d'une ligne se mesure une fois la fiche affichée : appeler ajusterNoms(fiche).
 */
function nomsSurUneLigne(boutons) {
  const noms = creer("div", { classe: "noms noms-replies" }, boutons);
  const lien = creer("button", { type: "button", classe: "bouton-texte voir-plus voir-noms" });
  lien.hidden = true;
  let ouvert = false;
  const montrer = () => {
    noms.classList.toggle("noms-replies", !ouvert);
    lien.textContent = ouvert ? "Replier" : "Voir les " + boutons.length;
  };
  lien.addEventListener("click", () => { ouvert = !ouvert; montrer(); });
  const bloc = creer("div", { classe: "noms-ligne" }, noms, lien);
  bloc.ajuster = () => {
    if (!noms.offsetParent) return;            // rubrique repliée : mesurée quand elle s'ouvre
    const ligne = boutons.length ? boutons[0].offsetHeight : 0;
    noms.style.setProperty("--hauteur-ligne", ligne + "px");
    const deborde = boutons.some((b) => b.offsetTop - boutons[0].offsetTop > ligne / 2);
    lien.hidden = !deborde;
    if (!deborde) ouvert = false;
    montrer();
  };
  bloc.ouvrir = () => { ouvert = true; montrer(); };
  return bloc;
}

/** Mesure les rubriques de noms affichées (voir nomsSurUneLigne). */
function ajusterNoms(racine) {
  racine.querySelectorAll(".noms-ligne").forEach((bloc) => bloc.ajuster && bloc.ajuster());
}

/**
 * Bloc replié sous un lien (« Voir les autres crédits (12) » / « Replier »).
 * Renvoie { element, contenu, ouvrir } : `ouvrir()` le déplie (recherche dans la fiche).
 */
function repliable(texteFerme, enfants, ouvert = false, texteOuvert = "Replier les autres crédits") {
  const contenu = creer("div", { classe: "repliable" }, enfants);
  const lien = creer("button", { type: "button", classe: "bouton-texte voir-plus" });
  const montrer = (oui) => {
    contenu.hidden = !oui;
    lien.textContent = oui ? texteOuvert : texteFerme;
  };
  lien.addEventListener("click", () => montrer(contenu.hidden));
  montrer(ouvert);
  return { element: creer("div", {}, lien, contenu), contenu, ouvrir: () => montrer(true) };
}

/**
 * Surligne dans `bloc` tous les passages qui correspondent à un des mots de `recherche`,
 * sans tenir compte des majuscules ni des accents. Renvoie le nombre de passages.
 */
function surligner(bloc, recherche) {
  // On enlève d'abord le surlignage précédent.
  for (const marque of bloc.querySelectorAll("mark.trouve")) marque.replaceWith(marque.textContent);
  bloc.normalize();
  const motifs = motifsDeRecherche(recherche);
  if (!motifs.length) return 0;

  const noeuds = [];
  const parcours = document.createTreeWalker(bloc, NodeFilter.SHOW_TEXT);
  while (parcours.nextNode()) noeuds.push(parcours.currentNode);

  let nombre = 0;
  for (const noeud of noeuds) {
    // Texte simplifié lettre par lettre, en gardant la position de chaque lettre dans le texte d'origine.
    const original = noeud.textContent;
    let simple = "";
    const position = [];
    for (let i = 0; i < original.length; i++) {
      const lettre = normaliser(original[i]);
      simple += lettre;
      for (let j = 0; j < lettre.length; j++) position.push(i);
    }
    // Passages trouvés, dans l'ordre et sans chevauchement : [début, fin] dans le texte d'origine.
    const passages = [];
    for (const motif of motifs) {
      for (const trouve of simple.matchAll(motif)) {
        const debut = trouve.index + trouve[1].length;
        passages.push([position[debut], position[debut + trouve[2].length - 1] + 1]);
      }
    }
    passages.sort((a, b) => a[0] - b[0]);
    const retenus = passages.filter((p, i) => i === 0 || p[0] >= passages[i - 1][1]);
    if (!retenus.length) continue;
    const morceaux = [];
    let curseur = 0;
    for (const [debut, fin] of retenus) {
      morceaux.push(original.slice(curseur, debut), creer("mark", { classe: "trouve", texte: original.slice(debut, fin) }));
      curseur = fin;
    }
    morceaux.push(original.slice(curseur));
    noeud.replaceWith(...morceaux.filter((m) => m !== ""));
    nombre += retenus.length;
  }
  return nombre;
}

/** Fait défiler la fiche jusqu'au résultat `numero` (le premier après le dernier). Renvoie le numéro affiché. */
function allerAuResultat(bloc, numero) {
  const marques = [...bloc.querySelectorAll("mark.trouve")];
  marques.forEach((m) => m.classList.remove("actuel"));
  if (!marques.length) return 0;
  const n = numero % marques.length;
  marques[n].classList.add("actuel");
  marques[n].scrollIntoView({ block: "center", behavior: "smooth" });
  return n;
}

/**
 * Tracklist : intertitres, plages, et mouvements d'une œuvre en retrait.
 * `suivi.precedente` : identifiant de la dernière œuvre MusicBrainz affichée, pour ne
 * l'écrire qu'une fois sur une suite de mouvements de la même œuvre ; `suivi.edition` : la fiche.
 */
/** « 4:20 » ou « 1:02:05 » -> secondes ; null si la durée est absente ou illisible. */
function secondesDe(duree) {
  const parties = String(duree || "").trim().split(":");
  if (parties.length < 2 || parties.some((p) => !/^\d+$/.test(p))) return null;
  return parties.reduce((total, partie) => total * 60 + Number(partie), 0);
}

/** Durée totale de plages : { secondes, complete } (complete faux si une plage n'a pas de durée). */
function dureeTotale(plages) {
  const durees = plages.flatMap(plagesReelles).map((p) => secondesDe(p.duree));
  return { secondes: durees.reduce((t, d) => t + (d || 0), 0), complete: durees.every((d) => d !== null) };
}

/** « 47 min », « 1 h 12 min », « au moins 1 h 10 min » ; "" si aucune durée connue. */
function texteDuree({ secondes, complete }) {
  if (!secondes) return "";
  const minutes = Math.round(secondes / 60);
  const heures = Math.floor(minutes / 60);
  const texte = heures ? heures + " h " + String(minutes % 60).padStart(2, "0") + " min" : Math.max(minutes, 1) + " min";
  return complete ? texte : "au moins " + texte;
}

function listePlages(plages, suivi) {
  reperesIntertitres(plages, suivi);
  return creer("ol", { classe: "plages" }, plages.map((plage) => lignePlage(plage, suivi)));
}

/**
 * Disque d'un coffret d'après la position Discogs : « 2-5 » ou « CD2-5 » -> « CD 2 »,
 * « DVD1-3 » -> « DVD 1 », « DVD-3 » -> « DVD ». Null pour une position sans numéro de disque (« 5 », « A2 »).
 */
function disqueDeLaPosition(position) {
  const m = /^(?:(CD|DVD|SACD|BD)(\d*)|(\d+))-\d/i.exec((position || "").trim());
  if (!m) return null;
  if (m[3]) return "CD " + Number(m[3]);
  return m[1].toUpperCase() + (m[2] ? " " + Number(m[2]) : "");   // « DVD-2 » : le seul DVD du coffret
}

/** Disque d'une plage (pour une œuvre en mouvements : celui de son premier mouvement). */
function disqueDeLaPlage(plage) {
  const premiere = plagesReelles(plage)[0];
  return premiere ? disqueDeLaPosition(premiere.position) : null;
}

/**
 * Tracklist d'un coffret : un intertitre « CD 2 » au début de chaque disque, avec un ancre
 * pour les liens « CD 1 · CD 2… ». Renvoie { liste, disques } ; disques est vide pour un seul disque.
 */
function listePlagesParDisque(plages, suivi) {
  const disques = [...new Set(plages.map(disqueDeLaPlage).filter(Boolean))];
  const edition = suivi.edition;
  // Interprètes affichés en plus de Discogs : seulement dans un coffret ou une compilation (« Various »),
  // où ils changent d'un disque ou d'une œuvre à l'autre.
  const compilation = (edition.artistes_principaux || []).some((nom) => /^various$/i.test(nom));
  const avecInterpretes = disques.length > 1 || compilation;
  const ligne = (plage, dejaDits) => lignePlage(plage, suivi,
    avecInterpretes ? ligneInterpretesDeLOeuvre(plage, edition, dejaDits) : null);
  // Avant le cas « un seul CD » : la ligne « Œuvre » va aussi sous l'intertitre d'un disque simple
  // (Les Voix de l'Âme : Vêpres de Rachmaninov sous « Les Vêpres, Op 37 », et non sous la plage 1).
  reperesIntertitres(plages, suivi);
  if (disques.length < 2) return { liste: creer("ol", { classe: "plages" }, plages.map((plage) => ligne(plage, []))), disques: [] };
  const vus = new Set();
  const enTete = new Map(disques.map((disque) => [disque,
    interpretesCommuns(plages.filter((p) => disqueDeLaPlage(p) === disque), edition)]));
  const noms = compositeursDesDisques(plages, disques, edition);
  // Coffret rattaché à la main : pochette du disque séparé sur MusicBrainz, dans l'en-tête de chaque CD.
  const pochettes = disquesMB(edition).filter(([, d]) => d.image).map(([cd, d]) => ({ ...d.image, disque: "CD " + cd }));
  // Un intertitre sans position (« Pétrouchka – Scènes burlesques… ») va avec le CD de la plage qui le suit,
  // pour s'afficher sous l'en-tête « CD 8 » et non au-dessus.
  const disquesAffiches = plages.map(disqueDeLaPlage);
  for (let i = disquesAffiches.length - 2; i >= 0; i--) {
    if (!disquesAffiches[i]) disquesAffiches[i] = disquesAffiches[i + 1];
  }
  const lignes = plages.flatMap((plage, rang) => {
    const disque = disquesAffiches[rang];
    const debut = disque && !vus.has(disque);
    if (debut) vus.add(disque);
    return [
      debut ? intertitreDisque(disques, disque, texteDuree(dureeTotale(plages.filter((p) => disqueDeLaPlage(p) === disque))),
        enTete.get(disque), (noms.detail && noms.detail.get(disque)) || noms.get(disque), pochettes) : null,
      ligne(plage, (enTete.get(disque) || []).map((i) => i.nom)),
    ];
  });
  return { liste: creer("ol", { classe: "plages" }, lignes), disques, noms };
}

/**
 * Coffret classique : nom court du compositeur des CD consacrés à un seul compositeur (« CD 1 Chopin »),
 * « Field… » (le plus présent) pour un CD à plusieurs compositeurs. Si un compositeur occupe plus de la moitié des CD, on ne l'écrit pas (Symphonies de Mozart : rien, sauf
 * sur un CD d'un autre compositeur). Renvoie Map disque -> nom (« Chopin »).
 */
const PART_COMPOSITEUR = 0.26;   // part de la durée d'un CD au-delà de laquelle un compositeur est nommé

function compositeursDesDisques(plages, disques, edition) {
  const noms = new Map();
  if (!estClassique(edition)) return noms;
  // Plages réelles de chaque CD, avec leurs compositeurs (MusicBrainz, à défaut Discogs) et leur poids (durée).
  const parDisque = new Map(disques.map((disque) => [disque,
    compositeursDesPlages(plages.filter((p) => disqueDeLaPlage(p) === disque))]));
  const melanges = new Map();   // CD à plusieurs compositeurs (ou en partie inconnus) : ses plages
  for (const [disque, reelles] of parDisque) {
    const compositeurs = new Set(reelles.map((r) => r.compositeurs.join(", ")));
    const [seul] = compositeurs;
    if (compositeurs.size === 1 && seul && !seul.includes(", ")) noms.set(disque, seul);
    else if (compositeurs.size > 1) melanges.set(disque, reelles);
  }
  const compte = new Map();
  for (const nom of noms.values()) compte.set(nom, (compte.get(nom) || 0) + 1);
  for (const [nom, n] of compte) {
    if (n * 2 > disques.length) for (const [disque, autre] of noms) if (autre === nom) noms.delete(disque);
  }
  const court = nomCourtCompositeur;
  for (const [disque, nom] of noms) noms.set(disque, court(nom));
  // Comme l'en-tête du CD : chaque compositeur d'une œuvre écrite à plusieurs reçoit la durée de la plage.
  const poidsDe = (reelles, cle) => {
    const poids = new Map();
    for (const r of reelles) for (const nom of r.compositeurs) poids.set(cle(nom), (poids.get(cle(nom)) || 0) + r.poids);
    return [...poids].sort((a, b) => b[1] - a[1] || comparerTextes(a[0], b[0]));
  };
  // CD à plusieurs compositeurs, seulement si d'autres CD portent un nom : chaque compositeur qui dépasse
  // PART_COMPOSITEUR (26 %) de la durée totale du CD (plages inconnues comprises ; donc 3 noms au plus),
  // du plus présent au moins présent, et « … » s'il reste autre chose. Si aucun ne dépasse 26 % : le plus
  // présent suivi de « … » (à égalité, les deux premiers par ordre alphabétique), et seulement si au moins
  // la moitié du CD a un compositeur connu.
  if (noms.size) {
    for (const [disque, reelles] of melanges) {
      const tries = poidsDe(reelles, court);
      if (!tries.length) continue;
      const total = reelles.reduce((n, r) => n + r.poids, 0);
      const connu = reelles.filter((r) => r.compositeurs.length).reduce((n, r) => n + r.poids, 0);
      const forts = tries.filter(([, n]) => n > total * PART_COMPOSITEUR);
      if (forts.length) {
        const reste = forts.length < tries.length || connu < total;
        noms.set(disque, forts.map(([nom]) => nom).join(", ") + (reste ? "…" : ""));
      } else if (connu * 2 >= total) {
        const premiers = tries.filter(([, n]) => n === tries[0][1]).slice(0, 2).map(([nom]) => nom);
        noms.set(disque, premiers.join(", ") + "…");
      }
    }
  }
  // En-tête de chaque CD à plusieurs compositeurs : tous, du plus présent au moins présent (en durée),
  // les 5 premiers puis « et N autres » ; tous les noms complets au survol (en-tête et sommaire).
  noms.detail = new Map();
  for (const [disque, reelles] of parDisque) {
    const tries = poidsDe(reelles, (nom) => nom).map(([nom]) => nom);
    if (tries.length < 2) continue;
    // Deux compositeurs au même nom de famille (Bach père et fils, Leopold et Wolfgang Mozart) :
    // leurs initiales devant (« J. S. Bach », « C. P. E. Bach »).
    const initiales = (nom) => nom.trim().split(/\s+/).slice(0, -1).map((m) => m[0] + ".").join(" ");
    const courts = tries.map((nom) => tries.filter((autre) => court(autre) === court(nom)).length > 1
      ? (initiales(nom) + " " + court(nom)).trim() : court(nom));
    noms.detail.set(disque, {
      texte: courts.slice(0, MAX_COMPOSITEURS_DISQUE).join(", ")
        + (courts.length > MAX_COMPOSITEURS_DISQUE ? " et " + (courts.length - MAX_COMPOSITEURS_DISQUE) + " autres" : ""),
      titre: "Compositeurs de ce disque : " + tries.join(", "),
    });
  }
  return noms;
}

/**
 * Les plages réelles (sans intertitres) d'une liste de plages, chacune avec { compositeurs, poids }.
 * Compositeurs : ceux de l'œuvre MusicBrainz ; à défaut, ceux que Discogs crédite (« Composed By ») sur la plage,
 * ou sinon sur l'œuvre qui la regroupe (« Inventions à 2 voix » chez Ciccolini, sans œuvre MusicBrainz).
 * Un même nom écrit de deux façons (« Manuel De Falla » sur Discogs, « Manuel de Falla » sur MusicBrainz)
 * prend une seule forme, celle de MusicBrainz de préférence. Poids : la durée en secondes, à défaut 1.
 */
function compositeursDesPlages(plages) {
  const reelles = [];
  const parcourir = (plage, parents) => {
    if (plage.type === "intertitre") return;
    const sousPlages = plage.sous_plages || [];
    if (sousPlages.length) { sousPlages.forEach((sous) => parcourir(sous, [plage, ...parents])); return; }
    const mb = plage.oeuvre && plage.oeuvre.compositeur;
    let compositeurs = mb ? mb.split(", ").filter(Boolean) : [];
    if (!compositeurs.length) {
      for (const source of [plage, ...parents]) {
        compositeurs = [...new Set((source.credits || []).filter(estCreditDeCompositeur)
          .map((c) => String(c.nom || "").replace(/\s*\(\d+\)$/, "").trim()).filter(Boolean))];
        if (compositeurs.length) break;
      }
    }
    reelles.push({ compositeurs, mb: Boolean(mb), poids: secondesDe(plage.duree) || 1 });
  };
  plages.forEach((plage) => parcourir(plage, []));
  const cle = (nom) => nom.normalize("NFKC").replace(/[\u2010\u2011\u2012\u2013]/g, "-").toLowerCase();
  const formes = new Map();
  for (const r of [...reelles.filter((x) => x.mb), ...reelles.filter((x) => !x.mb)]) {
    for (const nom of r.compositeurs) if (!formes.has(cle(nom))) formes.set(cle(nom), nom);
  }
  return reelles.map((r) => ({ compositeurs: [...new Set(r.compositeurs.map((nom) => formes.get(cle(nom))))], poids: r.poids }));
}

const MAX_COMPOSITEURS_DISQUE = 5;

/**
 * Nom court d'un compositeur : son dernier mot (« Chopin »), avec la particule romane qui le précède
 * (« Philippe de Monte » -> « de Monte », « Tomás Luis de Victoria » -> « de Victoria ») ; pas « van » ni « von »
 * (« Ludwig van Beethoven » -> « Beethoven »).
 */
function nomCourtCompositeur(nom) {
  const mots = nom.trim().split(/\s+/);
  let court = mots.pop() || "";
  if (mots.length && /^(de|di|da|del|della|des|du)$/i.test(mots[mots.length - 1])) court = mots.pop() + " " + court;
  return court;
}   // en-tête d'un CD de coffret : au-delà, « et N autres »

// Rôles d'interprètes (MusicBrainz et Discogs, en anglais) -> français. Un rôle absent garde son nom anglais.
const ROLES_EN_FRANCAIS = {
  piano: "piano", harpsichord: "clavecin", organ: "orgue", "pipe organ": "orgue", fortepiano: "pianoforte",
  violin: "violon", "baroque violin": "violon", viola: "alto", cello: "violoncelle", violoncello: "violoncelle",
  "baroque cello": "violoncelle", "double bass": "contrebasse", contrabass: "contrebasse", "viola da gamba": "viole de gambe",
  "bass viol": "viole de gambe", flute: "flûte", "transverse flute": "flûte", "baroque flute": "flûte", traverso: "flûte",
  recorder: "flûte à bec", oboe: "hautbois", "oboe d'amore": "hautbois d'amour", clarinet: "clarinette",
  bassoon: "basson", horn: "cor", "french horn": "cor", "natural horn": "cor naturel", trumpet: "trompette",
  "natural trumpet": "trompette naturelle", trombone: "trombone", tuba: "tuba", guitar: "guitare",
  "acoustic guitar": "guitare acoustique", "electric guitar": "guitare électrique", "bass guitar": "basse",
  "electric bass guitar": "basse", lute: "luth", theorbo: "théorbe", harp: "harpe", mandolin: "mandoline",
  percussion: "percussions", timpani: "timbales", drums: "batterie", "drums (drum set)": "batterie",
  vibraphone: "vibraphone", accordion: "accordéon", bandoneon: "bandonéon", keyboard: "claviers", keyboards: "claviers",
  saxophone: "saxophone", "alto saxophone": "saxophone alto", "tenor saxophone": "saxophone ténor",
  "soprano saxophone": "saxophone soprano", "baritone saxophone": "saxophone baryton", "basso continuo": "continuo",
  continuo: "continuo", vocals: "voix", vocal: "voix", voice: "voix", "lead vocals": "chant", "spoken vocals": "récitant",
  narrator: "récitant", soprano: "soprano", "soprano vocals": "soprano", "mezzo-soprano": "mezzo-soprano",
  "mezzo-soprano vocals": "mezzo-soprano", alto: "alto", "alto vocals": "alto", contralto: "contralto",
  "contralto vocals": "contralto", countertenor: "contre-ténor", "countertenor vocals": "contre-ténor",
  tenor: "ténor", "tenor vocals": "ténor", baritone: "baryton", "baritone vocals": "baryton", bass: "basse",
  "bass vocals": "basse", "bass-baritone": "baryton-basse", "bass-baritone vocals": "baryton-basse",
  conductor: "direction", "chorus master": "chef de chœur", "choir vocals": "chœur", "background vocals": "chœurs",
  archlute: "archiluth", reeds: "anches", "string quartet": "quatuor à cordes", "piano trio": "trio avec piano",
};
// Rôles qui ne disent rien de plus que le nom (un orchestre, un ensemble) : on ne les affiche pas.
const ROLES_SANS_PRECISION = ["orchestra", "ensemble", "choir", "chorus", "performer", "soloist", "featuring", "band", "performing orchestra"];

/** « Soprano Vocals, Piano [Steinway] » -> « soprano, piano » ; null si rien d'utile. */
function roleEnFrancais(role) {
  const roles = String(role || "").split(/,\s*/).map((r) => r.replace(/\s*\[.*?\]/g, "").trim().toLowerCase())
    .filter((r) => r && !ROLES_SANS_PRECISION.includes(r)).map((r) => ROLES_EN_FRANCAIS[r] || r);
  return [...new Set(roles)].join(", ") || null;
}

/**
 * Interprètes d'une plage réelle : [{ nom, role, source }]. D'abord Discogs (artistes de la plage et crédits
 * d'interprètes, sur elle ou sur son œuvre), sinon MusicBrainz (artistes de l'enregistrement, avec leur rôle).
 * Jamais le compositeur de l'œuvre.
 */
function interpretesDeLaPlage({ plage, groupes }, edition) {
  const oeuvre = plage.oeuvre || {};
  const compositeurs = [...String(oeuvre.compositeur || "").split(/,\s*/),
    ...[plage, ...groupes].flatMap((p) => (p.credits || []).filter(estCreditDeCompositeur).map((c) => c.nom))].filter(Boolean);
  const retenu = (nom) => nom && !/^various$/i.test(nom) && !compositeurs.some((c) => memePersonne(c, nom));
  const interpretesConnus = edition.interpretes || [];
  const selonDiscogs = [plage, ...groupes].flatMap((p) => [
    ...(p.artistes || []).map((nom) => ({ nom, role: null, source: "discogs" })),
    ...(p.credits || []).filter((c) => !estCreditDeCompositeur(c) && interpretesConnus.includes(c.nom))
      .map((c) => ({ nom: c.nom, role: roleEnFrancais(c.role), source: "discogs" })),
  ]).filter((i) => retenu(i.nom));
  const liste = selonDiscogs.length ? selonDiscogs
    : (oeuvre.artistes || []).filter(retenu).map((nom) => ({ nom, role: roleEnFrancais((oeuvre.roles || {})[nom]), source: "musicbrainz" }));
  const parNom = new Map();
  for (const i of liste) if (!parNom.has(i.nom) || (!parNom.get(i.nom).role && i.role)) parNom.set(i.nom, i);
  return [...parNom.values()];
}

/** Interprètes présents sur toutes les plages de ces lignes (en-tête d'un disque), sauf l'artiste du disque. */
function interpretesCommuns(plages, edition) {
  const listes = plagesAvecHeritage(plages).map((p) => interpretesDeLaPlage(p, edition));
  if (!listes.length) return [];
  const principaux = edition.artistes_principaux || [];
  return listes[0].filter((i) => listes.every((l) => l.some((x) => x.nom === i.nom))
    && !principaux.some((nom) => memePersonne(nom, i.nom)))
    .map((i) => listes.map((l) => l.find((x) => x.nom === i.nom)).find((x) => x.role) || i);
}

// Au-delà, une liste d'interprètes est coupée (« … et 6 autres ») : la liste entière est dans l'infobulle.
const INTERPRETES_AFFICHES = 5;

/** « Alain Planès, piano · Freiburger Barockorchester » */
function texteInterpretes(interpretes, tous = false) {
  const textes = interpretes.map((i) => i.nom + (i.role ? ", " + i.role : ""));
  if (tous || textes.length <= INTERPRETES_AFFICHES + 1) return textes.join(" · ");
  return textes.slice(0, INTERPRETES_AFFICHES).join(" · ") + " … et " + (textes.length - INTERPRETES_AFFICHES) + " autres";
}

/**
 * Ligne grise sous une œuvre (ou une plage) d'un coffret ou d'une compilation : ses interprètes selon
 * MusicBrainz (ceux de Discogs sont déjà dans ses crédits), sauf ceux déjà dans l'en-tête du disque
 * et l'artiste du disque.
 */
function ligneInterpretesDeLOeuvre(plage, edition, dejaDits) {
  if (plage.type === "intertitre") return null;
  const principaux = edition.artistes_principaux || [];
  const parNom = new Map();
  for (const reelle of plagesAvecHeritage([plage])) {
    for (const i of interpretesDeLaPlage(reelle, edition)) {
      if (i.source !== "musicbrainz" || dejaDits.includes(i.nom) || principaux.some((nom) => memePersonne(nom, i.nom))) continue;
      if (!parNom.has(i.nom) || (!parNom.get(i.nom).role && i.role)) parNom.set(i.nom, i);
    }
  }
  const liste = [...parNom.values()];
  return liste.length ? creer("div", { classe: "plage-interpretes", title: "Selon MusicBrainz : " + texteInterpretes(liste, true),
    texte: texteInterpretes(liste) }) : null;
}

/**
 * Intertitre « CD 2 » d'un coffret, avec à droite « ↑↑ » (titre « Plages » et liste des CD), « ↑ Préc. »
 * et « ↓ Suiv. ↓↓ » (sauf à la fin), pour passer d'un disque à l'autre, revenir à la liste ou aller au dernier.
 */
function intertitreDisque(disques, disque, duree = "", interpretes = [], compositeur = null, pochettes = []) {
  const pochette = pochettes.find((p) => p.disque === disque);
  const numero = disques.indexOf(disque);
  const aller = (cible) => (evenement) => {
    const liste = evenement.currentTarget.closest(".plages");
    defilerFicheVers(liste.querySelector('[data-disque="' + cible + '"]'));
  };
  const lien = (texte, cible, titre, classe = "") => creer("button", { type: "button", classe: ("bouton-texte lien-fiche " + classe).trim(),
    texte, title: titre + " : " + cible, surclic: aller(cible) });
  return creer("li", { classe: "plage-intertitre plage-disque", "data-disque": disque },
    pochette ? creer("button", { type: "button", classe: "pochette-disque",
      title: "Pochette du disque séparé (MusicBrainz) : agrandir",
      surclic: () => ouvrirVisionneuse(pochettes, pochettes.indexOf(pochette)) },
      creer("img", { src: pochette.miniature, alt: "", loading: "lazy", decoding: "async" })) : null,
    creer("span", { texte: disque }),
    // Un nom (« Chopin ») ou, pour un CD à plusieurs compositeurs, { texte, titre } (« Dobrzyński, Field, Chopin »).
    !compositeur ? null : typeof compositeur === "string" ? creer("span", { classe: "compositeur-disque", texte: compositeur })
      : creer("span", { classe: "compositeur-disque compositeurs-disque", texte: compositeur.texte, title: compositeur.titre }),
    duree ? creer("span", { classe: "duree-disque", texte: duree }) : null,
    interpretes && interpretes.length ? creer("span", { classe: "interpretes-disque", texte: texteInterpretes(interpretes),
      title: "Sur tout le disque : " + texteInterpretes(interpretes, true) }) : null,
    // ↑↑ : la liste des CD, sur chaque CD ; ↓↓ (dernier disque) seulement s'il mène ailleurs que « Suiv. ».
    creer("span", { classe: "navigation-disques" },
      creer("button", { type: "button", classe: "bouton-texte lien-fiche fleche-double", texte: "↑↑", title: "Liste des CD",
        surclic: () => defilerFicheVers($("fiche").querySelector(".titre-liste-disques")) }),
      numero > 0 ? lien("↑ Préc.", disques[numero - 1], "Disque précédent")
        : creer("button", { type: "button", classe: "bouton-texte lien-fiche", texte: "↑ Début", title: "Haut de la fiche",
          surclic: () => $("fiche").scrollTo({ top: 0, behavior: "smooth" }) }),
      numero < disques.length - 1 ? lien("↓ Suiv.", disques[numero + 1], "Disque suivant") : null,
      numero < disques.length - 2 ? lien("↓↓", disques[disques.length - 1], "Dernier disque", "fleche-double") : null));
}

/** Les plages réelles du disque sous une plage : elle-même, ou ses mouvements. */
function plagesReelles(plage) {
  if (plage.type === "intertitre") return [];
  const sousPlages = plage.sous_plages || [];
  return sousPlages.length ? sousPlages.flatMap(plagesReelles) : [plage];
}

/**
 * L'œuvre MusicBrainz d'une plage. Pour un groupe de mouvements (« Symphony No. 7 »),
 * l'œuvre commune à tous ses mouvements, ou null s'ils ne mènent pas tous à la même.
 */
function oeuvreDeLaPlage(plage) {
  const reelles = plagesReelles(plage);
  if (!reelles.length || !reelles.every((p) => p.oeuvre)) return null;
  const oeuvres = reelles.map((p) => oeuvreDeReference(p.oeuvre));
  return oeuvres.every((o) => o.id === oeuvres[0].id) ? oeuvres[0] : null;
}

// Rôles Discogs d'un compositeur (les mêmes que dans scripts/sync.py).
const ROLES_COMPOSITEUR = ["composed by", "written-by", "written by", "music by", "composer", "songwriter"];

/** Vrai si le crédit Discogs ne dit que « compositeur » (« Composed By », « Written-By »…). */
function estCreditDeCompositeur(credit) {
  const roles = credit.role.replace(/\[[^\]]*\]/g, "").split(",").map((r) => r.trim().toLowerCase()).filter(Boolean);
  return roles.length > 0 && roles.every((r) => ROLES_COMPOSITEUR.includes(r));
}

/**
 * Intertitre Discogs suivi d'une suite de plages de la même œuvre (« The Art Of Fugue BWV 1080 »,
 * puis Contrapunctus I, II…) : la ligne « Œuvre : … » va sous l'intertitre plutôt que sous la première plage.
 * Il faut que la suite, prise juste après l'intertitre, compte au moins 2 lignes (une œuvre Discogs groupée
 * a déjà sa propre ligne « Œuvre »), et qu'aucune autre œuvre
 * en plusieurs plages ne suive avant l'intertitre suivant (« Schumann 4 / Haydn 88 » : rien ne change ;
 * L'Art de la fugue suivie d'un choral d'une plage : oui).
 * Remplit suivi.intertitres : Map intertitre -> œuvre.
 */
function reperesIntertitres(plages, suivi) {
  suivi.intertitres = suivi.intertitres || new Map();
  plages.forEach((plage, rang) => {
    if (plage.type !== "intertitre") return;
    let fin = rang + 1;
    while (fin < plages.length && plages[fin].type !== "intertitre") fin++;
    const section = plages.slice(rang + 1, fin);
    const premiere = section.length ? oeuvreDeLaPlage(section[0]) : null;
    if (!premiere) return;
    let suite = 0;
    while (suite < section.length && (oeuvreDeLaPlage(section[suite]) || {}).id === premiere.id) suite++;
    // Le reste de la section ne doit pas contenir une autre œuvre en plusieurs plages (« Quartette Op. 59
    // Nr. 1, Op. 131 » : deux œuvres sous un même intertitre, on n'en met aucune dessous).
    const compte = new Map();
    for (const p of section.slice(suite).flatMap(plagesReelles)) {
      const o = p.oeuvre && oeuvreDeReference(p.oeuvre);
      if (o) compte.set(o.id, (compte.get(o.id) || 0) + 1);
    }
    const autreOeuvre = [...compte.values()].some((n) => n > 1);
    if (suite >= 2 && !autreOeuvre) suivi.intertitres.set(plage, premiere);
  });
}

/** Ligne « Œuvre : … » sous une plage, ou rien si c'est la même œuvre qu'à la plage précédente. */
function ligneOeuvre(plage, suivi) {
  if (plage.type === "intertitre") return null;
  const oeuvre = oeuvreDeLaPlage(plage);
  if (!oeuvre) {
    suivi.precedente = null;
    return null;
  }
  if (oeuvre.id === suivi.precedente) return null;
  suivi.precedente = oeuvre.id;
  return ligneReference(oeuvre, suivi);
}

/** La ligne « Œuvre : … · N éditions dans ma cédéthèque ». */
function ligneReference(oeuvre, suivi) {
  const versions = editions.filter((e) => e.oeuvres.has(oeuvre.id)).length;
  return creer("div", { classe: "plage-reference" },
    "Œuvre : ",
    creer("button", { type: "button", classe: "bouton-texte", texte: nomOeuvre(oeuvre),
      title: versions > 1 ? "Mes " + versions + " éditions avec cette œuvre" : "Seule édition de ma cédéthèque avec cette œuvre",
      surclic: () => choisirOeuvre(oeuvre, suivi.edition) }),
    noteOeuvreFavorite(oeuvre),
    versions > 1 ? creer("span", { classe: "discret", texte: " · " + versions + " éditions dans ma cédéthèque" }) : null,
    // Un commentaire (sur l'œuvre ou sur sa version de ce disque) : 💬, qui mène à la page Œuvre où on le lit.
    commentairesDeLOeuvre(oeuvre.id, suivi.edition).length ? creer("button", { type: "button", classe: "bouton-texte marque-commentaire",
      texte: " 💬", title: commentairesDeLOeuvre(oeuvre.id, suivi.edition).join("\n\n"),
      "aria-label": "Lire le commentaire", surclic: () => choisirOeuvre(oeuvre, suivi.edition) }) : null
  );
}

/**
 * Crédits d'une plage regroupés par rôle, dans l'ordre de Discogs :
 * « Written-By – A, B · Piano – C » plutôt que « Written-By – A · Written-By – B · Piano – C ».
 */
function creditsParRole(credits) {
  const parRole = new Map();
  for (const { role, nom } of credits) {
    if (!parRole.has(role)) parRole.set(role, []);
    if (!parRole.get(role).includes(nom)) parRole.get(role).push(nom);
  }
  return [...parRole].map(([role, noms]) => role + " – " + noms.join(", ")).join(" · ");
}

function lignePlage(plage, suivi, interpretes = null) {
  if (plage.type === "intertitre") {
    const oeuvre = suivi.intertitres && suivi.intertitres.get(plage);
    if (!oeuvre) return creer("li", { classe: "plage-intertitre", texte: plage.titre });
    suivi.precedente = oeuvre.id;   // la première plage de la suite ne la répète pas
    return creer("li", { classe: "plage-intertitre" }, creer("div", { texte: plage.titre }), ligneReference(oeuvre, suivi));
  }
  const artistes = plage.artistes || [];
  // Le compositeur est déjà dans la ligne de l'œuvre MusicBrainz : on ne le répète pas dans les crédits.
  const oeuvre = oeuvreDeLaPlage(plage);
  const credits = (plage.credits || []).filter((c) => !(oeuvre && oeuvre.compositeur && estCreditDeCompositeur(c)));
  return creer("li", { classe: plage.type === "oeuvre" ? "plage plage-oeuvre" : "plage", "data-position": plage.position || null },
    creer("span", { classe: "plage-position", texte: plage.position }),
    creer("div", {},
      creer("div", { classe: "plage-titre" },
        plage.oeuvre && plage.oeuvre.parente && estPartieFavorite([plage.oeuvre.id]) ? [pictoFavori("Partie favorite"), " "] : null,
        plage.titre),
      artistes.length ? creer("div", { classe: "plage-artistes", texte: artistes.join(", ") }) : null,
      // Crédits au format Discogs : « Piano – Glenn Gould · Conductor – Herbert von Karajan »
      credits.length ? creer("div", { classe: "plage-credits", texte: creditsParRole(credits) }) : null,
      interpretes,
      ligneOeuvre(plage, suivi)
    ),
    // Une œuvre en plusieurs mouvements : la durée totale de ses mouvements.
    (plage.sous_plages || []).length && !plage.duree
      ? creer("span", { classe: "plage-duree duree-oeuvre", texte: texteDuree(dureeTotale(plage.sous_plages)) })
      : creer("span", { classe: "plage-duree", texte: plage.duree,
        title: plage.duree_source === "musicbrainz" ? "Durée MusicBrainz (absente de Discogs)" : null }),
    // Un cœur par plage ; sur une œuvre à mouvements, un cœur qui coche ou décoche tous ses mouvements.
    !suivi.edition ? creer("span")
      : (plage.sous_plages || []).length ? boutonFavoriGroupe(plage, suivi.edition)
      : plage.position ? boutonFavori(plage, suivi.edition) : creer("span"),
    (plage.sous_plages || []).length ? listePlages(plage.sous_plages, suivi) : null
  );
}

// ---------------------------------------------------------------------------
// Visionneuse : une image en plein écran. Un clic (ou un toucher) zoome à cet
// endroit ; on se promène ensuite dans l'image en bougeant la souris ou le doigt.
// Sur iPhone et iPad, le pincement à deux doigts marche aussi.
// ---------------------------------------------------------------------------

const visionneuse = { images: [], numero: 0, zoom: false, geste: null, doigts: 0 };

function ouvrirVisionneuse(images, numero) {
  visionneuse.images = images;
  montrerImage(numero);
  $("visionneuse").showModal();
}

function montrerImage(numero) {
  const total = visionneuse.images.length;
  visionneuse.numero = (numero + total) % total;   // après la dernière, on revient à la première
  zoomer(false);
  // Images MusicBrainz : la pleine taille, pour un zoom net.
  const image = visionneuse.images[visionneuse.numero];
  $("visionneuse-image").src = image.original || image.url;
  $("visionneuse-compteur").textContent = total > 1 ? (visionneuse.numero + 1) + " / " + total : "";
  $("visionneuse-precedente").hidden = total < 2;
  $("visionneuse-suivante").hidden = total < 2;
}

function zoomer(actif, x, y) {
  visionneuse.zoom = actif;
  const image = $("visionneuse-image");
  image.style.transform = actif ? "scale(" + ZOOM + ")" : "";
  image.classList.toggle("zoomee", actif);
  if (actif) placerZoom(x, y);
}

/** Le point (x, y) de l'écran sert de centre au grossissement. */
function placerZoom(x, y) {
  const image = $("visionneuse-image");
  // offsetLeft/offsetWidth : position de l'image avant grossissement.
  const px = Math.min(Math.max((x - image.offsetLeft) / image.offsetWidth, 0), 1);
  const py = Math.min(Math.max((y - image.offsetTop) / image.offsetHeight, 0), 1);
  image.style.transformOrigin = (px * 100).toFixed(1) + "% " + (py * 100).toFixed(1) + "%";
}

function brancherVisionneuse() {
  const boite = $("visionneuse");
  const image = $("visionneuse-image");

  $("visionneuse-fermer").addEventListener("click", () => boite.close());
  $("visionneuse-precedente").addEventListener("click", () => montrerImage(visionneuse.numero - 1));
  $("visionneuse-suivante").addEventListener("click", () => montrerImage(visionneuse.numero + 1));
  boite.addEventListener("click", (evenement) => { if (evenement.target === boite) boite.close(); });
  boite.addEventListener("close", () => zoomer(false));
  boite.addEventListener("keydown", (evenement) => {
    if (evenement.key === "ArrowLeft") montrerImage(visionneuse.numero - 1);
    if (evenement.key === "ArrowRight") montrerImage(visionneuse.numero + 1);
  });

  // Gestes sur l'image : clic ou toucher = zoom ; glisser = image suivante (sans zoom)
  // ou promenade dans l'image (avec zoom). À deux doigts, on laisse faire le navigateur.
  image.addEventListener("pointerdown", (evenement) => {
    // L'image reçoit la fin du geste, même si le doigt ou la souris sort de l'image.
    try { image.setPointerCapture(evenement.pointerId); } catch (erreur) { /* pointeur déjà relâché */ }
    visionneuse.doigts++;
    visionneuse.geste = visionneuse.doigts === 1
      ? { x: evenement.clientX, y: evenement.clientY, bouge: false }
      : null;
  });
  image.addEventListener("pointermove", (evenement) => {
    const geste = visionneuse.geste;
    if (geste && Math.hypot(evenement.clientX - geste.x, evenement.clientY - geste.y) > 10) geste.bouge = true;
    // Souris : le zoom suit le pointeur. Doigt : seulement pendant qu'il touche l'écran.
    if (visionneuse.zoom && (evenement.pointerType === "mouse" || geste)) placerZoom(evenement.clientX, evenement.clientY);
  });
  const finDuGeste = (evenement) => {
    visionneuse.doigts = Math.max(visionneuse.doigts - 1, 0);
    const geste = visionneuse.geste;
    visionneuse.geste = null;
    if (!geste || evenement.type === "pointercancel") return;
    const dx = evenement.clientX - geste.x;
    const dy = evenement.clientY - geste.y;
    if (!geste.bouge) zoomer(!visionneuse.zoom, evenement.clientX, evenement.clientY);
    else if (!visionneuse.zoom && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      montrerImage(visionneuse.numero + (dx < 0 ? 1 : -1));
    }
  };
  image.addEventListener("pointerup", finDuGeste);
  image.addEventListener("pointercancel", finDuGeste);
}

// ---------------------------------------------------------------------------
// Index : toute la collection par ordre alphabétique, un bloc à la fois
// (compositeurs, interprètes, œuvres, labels…). Indépendant des filtres.
// ---------------------------------------------------------------------------

// Mots qui signalent un ensemble et non une personne : classé à son premier mot.
const MOTS_ENSEMBLE = /\band\b|\bcoro\b|orchest|orkest|ensemble|quartet|quatuor|quartett|trio\b|quintet|choir|chœur|choeur|chorus|\bchor\b|\bkor\b|koren|band\b|philharm|symphon|sinfon|consort|players|soloists|camerata|academy|akademie|singers|kammer|musici|group|brothers|sisters|opera|ballet|baroque|collegium|capella|cappella|voices|\bduo\b/i;
// Articles ignorés au début d'un titre ou d'un nom d'ensemble.
const ARTICLES = ["the", "le", "la", "les", "l", "i", "il", "lo", "gli", "die", "der", "das", "el", "los", "las", "a", "an"];
// Suffixes ignorés à la fin d'un nom de personne : « Johann Strauss Jr. » est rangé à Strauss.
const SUFFIXES = /^(jr|sr|ii|iii|iv)\.?$/;

/**
 * Clé de tri d'un nom : « Antonín Dvořák » -> « dvorak antonin » (nom de famille d'abord),
 * « The English Concert » -> « english concert » (premier mot, sans l'article).
 */
function cleDeTri(nom, personne) {
  // L'apostrophe est collée pour une personne (« Ed O'Brien » -> obrien), séparée sinon (« L'Arpeggiata » -> l arpeggiata).
  const texte = normaliser(nom).replace(/['’]/g, personne ? "" : " ");
  const mots = texte.replace(/[,."«»“”()\[\]]/g, " ").split(/\s+/).filter(Boolean);
  // Une personne : plusieurs mots, aucun mot d'ensemble, et pas d'article au début (« Les Demoiselles… »).
  if (personne && mots.length > 1 && !MOTS_ENSEMBLE.test(nom) && !ARTICLES.includes(mots[0])) {
    while (mots.length > 2 && SUFFIXES.test(mots[mots.length - 1])) mots.pop();
    return [mots[mots.length - 1], ...mots.slice(0, -1)].join(" ");
  }
  while (mots.length > 1 && ARTICLES.includes(mots[0])) mots.shift();
  return mots.join(" ");
}

/** Les blocs de l'index présents dans la collection : [clé, libellé]. */
function blocsIndex() {
  // Compositeurs et œuvres en deux blocs : classiques, puis autres (rangés juste après).
  const enDeux = (cle, libelle, classiques, autres) => [
    [cle + "_classiques", classiques, libelle + " 1"],
    [cle + "_autres", autres, libelle + " 2"],
  ];
  const blocs = [
    ["titre", "Titres"],
    ["artistes_principaux", "Artistes principaux"],
    ...CATEGORIES_PERSONNES.filter(({ cle }) => editions.some((e) => (e[cle] || []).length)).flatMap(({ cle, libelle }) =>
      cle === "compositeurs" ? enDeux(cle, libelle, "Compositeurs classiques", "Autres compositeurs") : [[cle, libelle]]),
    ...(editions.some((e) => e.oeuvres.size) ? enDeux("oeuvres", "Œuvres", "Œuvres classiques", "Autres œuvres") : []),
    ["labels", "Labels"],
    ["categories", "Catégories"],
    ...(editions.some((e) => e.favoris.size) ? [["pistes_favorites", "Pistes favorites"]] : []),
    // Un bloc par statut présent (« Favoris », « À écouter »…) : les albums, par titre.
    ...[...new Set(editions.map((e) => e.statut).filter(Boolean))].map((statut) =>
      ["statut:" + statut, BLOCS_STATUT[normaliser(statut)] || statut]),
  ];
  return blocs
    .filter(([cle]) => !/_(classiques|autres)$/.test(cle) || entreesIndex(cle).length)  // moitié vide : pas de bloc
    .sort((a, b) => comparerTextes(a[2] || a[1], b[2] || b[1]))
    .map(([cle, libelle]) => [cle, libelle]);
}

/**
 * Vrai si l'édition est classique : rangée dans un dossier de la méta-catégorie « Classique ».
 * Seulement « Sans catégorie » ou « À Vendre » : on se fie au genre « Classical » de Discogs.
 */
function estClassique(edition) {
  const rangees = edition.categories.filter((c) => !categorieNeutre(c));
  if (!rangees.length) return (edition.genres || []).includes("Classical");
  return rangees.some((c) => metaDeCategorie(c) === META_CLASSIQUE);
}

/**
 * Pour un bloc coupé en deux (« compositeurs_classiques »…) : vrai si l'entrée va dans ce bloc.
 * Chaque nom va dans un seul bloc, celui de la majorité de ses éditions (classique en cas d'égalité).
 */
function dansLaMoitie(bloc, editionsDuNom) {
  const classique = majoritairementClassique(editionsDuNom);
  return bloc.endsWith("_classiques") ? classique : !classique;
}

/** Vrai si au moins la moitié de ces éditions sont classiques (voir estClassique). */
function majoritairementClassique(editionsDuNom) {
  return editionsDuNom.filter(estClassique).length * 2 >= editionsDuNom.length;
}

/**
 * Côté de chaque compositeur et de chaque œuvre (id), d'après toute la collection,
 * pour que le classement ne change pas avec les filtres : Map -> vrai si classique.
 */
function cotesClassiques() {
  const parCompositeur = new Map();
  const parOeuvre = new Map();
  const ajouter = (carte, cle, edition) => {
    if (!carte.has(cle)) carte.set(cle, []);
    carte.get(cle).push(edition);
  };
  for (const edition of editions) {
    for (const nom of new Set(edition.compositeurs || [])) ajouter(parCompositeur, nom, edition);
    for (const id of edition.oeuvres.keys()) ajouter(parOeuvre, id, edition);
  }
  const cotes = (carte) => new Map([...carte].map(([cle, liste]) => [cle, majoritairementClassique(liste)]));
  return { compositeurs: cotes(parCompositeur), oeuvres: cotes(parOeuvre) };
}

/** Entrées d'un bloc : [{ libelle, nombre, cle, clic }]. */
function entreesIndex(bloc) {
  if (bloc === "categories") {
    // Rangées par méta-catégorie (champ `groupe`), pas par lettre ; un clic montre la catégorie dans la Collection.
    const compte = compter(editions, EXTRACTEURS.categorie);
    return [...compte].map(([categorie, nombre]) => ({
      libelle: categorie, nombre, cle: categorie, groupe: metaDeCategorie(categorie),
      clic: () => allerVers({ ...FILTRES_VIDES, categorie }, null, "Catégorie : " + categorie),
    }));
  }
  if (bloc === "titre" || bloc.startsWith("statut:")) {
    const statut = bloc.slice("statut:".length);
    return editions.filter((e) => bloc === "titre" || e.statut === statut).map((edition) => ({
      libelle: edition.titre, nombre: null, cle: cleDeTri(edition.titre, false),
      detail: (edition.artistes_principaux || []).join(", "), clic: () => ouvrirFiche(edition),
    }));
  }
  if (bloc === "pistes_favorites") {
    // Une entrée par plage favorite : son titre, puis le disque.
    return editions.flatMap((edition) => plagesFavorites(edition).map(({ titre }) => ({
      libelle: titre, nombre: null, cle: cleDeTri(titre, false),
      detail: edition.titre + ((edition.artistes_principaux || []).length ? " (" + edition.artistes_principaux.join(", ") + ")" : ""),
      clic: () => ouvrirFiche(edition),
    })));
  }
  if (bloc.startsWith("oeuvres_")) {
    const parId = new Map();
    for (const edition of editions) {
      for (const oeuvre of edition.oeuvres.values()) {
        if (!parId.has(oeuvre.id)) parId.set(oeuvre.id, { oeuvre, liste: [] });
        parId.get(oeuvre.id).liste.push(edition);
      }
    }
    return [...parId.values()].filter(({ liste }) => dansLaMoitie(bloc, liste)).map(({ oeuvre, liste }) => ({
      libelle: nomOeuvre(oeuvre), nombre: liste.length, cle: cleDeTri(oeuvre.titre, false),
      clic: () => allerVers({ ...FILTRES_VIDES, oeuvre }),
    }));
  }
  if (bloc.startsWith("compositeurs_")) {
    const parNom = new Map();
    for (const edition of editions) {
      for (const nom of new Set(edition.compositeurs || [])) {
        if (!parNom.has(nom)) parNom.set(nom, []);
        parNom.get(nom).push(edition);
      }
    }
    return [...parNom].filter(([, liste]) => dansLaMoitie(bloc, liste)).map(([nom, liste]) => ({
      libelle: nom, nombre: liste.length, cle: cleDeTri(nom, true),
      clic: () => allerVers({ ...FILTRES_VIDES, recherche: nom, role: "compositeurs" }, null, "Compositeurs : " + nom),
    }));
  }
  if (bloc === "labels") {
    return [...compter(editions, EXTRACTEURS.label)].map(([nom, nombre]) => ({
      libelle: nom, nombre, cle: cleDeTri(nom, false),
      clic: () => allerVers({ ...FILTRES_VIDES, recherche: nom, role: "labels" }, null, "Label : " + nom),
    }));
  }
  const libelleBloc = (blocsIndex().find(([cle]) => cle === bloc) || [, ""])[1];
  return [...compter(editions, (e) => e[bloc] || [])].map(([nom, nombre]) => ({
    libelle: nom, nombre, cle: cleDeTri(nom, true),
    clic: () => allerVers({ ...FILTRES_VIDES, recherche: nom, role: bloc }, null, libelleBloc + " : " + nom),
  }));
}

/** Première lettre de la clé de tri, ou « # » pour un chiffre ou un signe. */
function lettreIndex(cle) {
  const lettre = (cle || "").charAt(0).toUpperCase();
  return /[A-Z]/.test(lettre) ? lettre : "#";
}

function afficherIndex() {
  const blocs = blocsIndex();
  if (!blocs.some(([cle]) => cle === etat.blocIndex)) etat.blocIndex = blocs[0][0];
  const parMeta = etat.blocIndex === "categories";
  const entrees = entreesIndex(etat.blocIndex).sort(parMeta ? (a, b) => comparerCategories(a.cle, b.cle)
    : (a, b) => comparerTextes(a.cle, b.cle) || comparerTextes(a.libelle, b.libelle));

  // Regroupement par lettre, dans l'ordre : « # » d'abord, puis A à Z.
  // Bloc « Catégories » : regroupement par méta-catégorie (ordre alphabétique) à la place des lettres.
  const parLettre = new Map();
  for (const entree of entrees) {
    const lettre = entree.groupe || lettreIndex(entree.cle);
    if (!parLettre.has(lettre)) parLettre.set(lettre, []);
    parLettre.get(lettre).push(entree);
  }
  const lettres = [...parLettre.keys()].sort(parMeta ? comparerTextes
    : (a, b) => (a === "#" ? -1 : b === "#" ? 1 : a.localeCompare(b)));
  // Titre d'une méta-catégorie : cliquable, il montre toute la méta-catégorie dans la Collection.
  const nbParMeta = parMeta ? compter(editions, (e) => e.metas) : null;
  const titreGroupe = (lettre) => parMeta
    ? creer("h3", { id: "lettre-" + lettre },
        creer("button", { type: "button", classe: "index-nom index-meta",
          surclic: () => allerVers({ ...FILTRES_VIDES, categorie: PREFIXE_META + lettre }, null, "Méta-catégorie : " + lettre) },
          lettre, creer("span", { classe: "discret", texte: " (" + nbParMeta.get(lettre) + ")" })))
    : creer("h3", { id: "lettre-" + lettre, texte: lettre });

  const choix = creer("select", { id: "bloc-index", "aria-label": "Bloc de l'index" },
    blocs.map(([cle, libelle]) => creer("option", { value: cle, selected: cle === etat.blocIndex,
      texte: libelle + " (" + entreesIndex(cle).length.toLocaleString("fr-FR") + ")" })));
  choix.addEventListener("change", () => { etat.blocIndex = choix.value; afficher(); window.scrollTo({ top: 0 }); });

  // La ligne du sélecteur et des lettres reste sous l'en-tête : la lettre choisie arrive juste en dessous.
  const enteteIndex = creer("div", { classe: "index-entete" },
    choix,
    creer("nav", { classe: "index-lettres", "aria-label": "Lettres" }, lettres.map((lettre) =>
      creer("button", { type: "button", classe: "bouton-texte", texte: lettre,
        surclic: () => window.scrollTo({ behavior: "smooth",
          top: $("lettre-" + lettre).getBoundingClientRect().top + window.scrollY - enteteIndex.getBoundingClientRect().bottom - 4 }) })))
  );

  $("vue-index").replaceChildren(
    // Première ligne : retour aux statistiques (même onglet « Stats & Index »), et le picto de la page.
    creer("p", { classe: "ligne-page" },
      creer("button", { type: "button", classe: "bouton-texte lien-page", texte: "← Statistiques",
        surclic: () => { etat.vue = "statistiques"; afficher(); window.scrollTo({ top: 0 }); } }),
      pictoIndex()),
    enteteIndex,
    ...lettres.map((lettre) => creer("section", { classe: "index-lettre" },
      titreGroupe(lettre),
      // Le point de séparation suit le nom, pour qu'une ligne ne commence jamais par « · ».
      creer("p", { classe: "index-noms" }, parLettre.get(lettre).map((entree, numero, liste) => [
        creer("span", { classe: "index-element" },
          creer("button", { type: "button", classe: "index-nom", surclic: entree.clic,
            title: entree.detail || null },
            entree.libelle,
            entree.nombre > 1 || (parMeta && entree.nombre) ? creer("span", { classe: "discret", texte: " (" + entree.nombre + ")" }) : null,
            entree.detail ? creer("span", { classe: "discret", texte: " – " + entree.detail }) : null),
          numero < liste.length - 1 ? creer("span", { classe: "index-separateur", texte: " ·" }) : null),
        " ",
      ]))
    ))
  );
}

// ---------------------------------------------------------------------------
// Statistiques (calculées sur les disques affichés : filtres et recherche compris)
// ---------------------------------------------------------------------------

/**
 * Carte de barres horizontales. Un clic sur une barre applique le filtre correspondant.
 * `voirPlus(n)` (facultatif) : texte d'un bouton qui déroule toutes les valeurs présentes
 * sur au moins 2 éditions, quand il y en a plus que `limite`.
 */
function carteBarres(titre, note, compte, limite, auClic, voirPlus = null) {
  const toutes = [...compte.entries()].sort((a, b) => b[1] - a[1] || comparerTextes(a[0], b[0]));
  const maximum = toutes.length ? toutes[0][1] : 1;
  const barre = ([libelle, nombre]) =>
    creer("button", { type: "button", classe: "barre", title: libelle + " : " + nombre, surclic: () => auClic(libelle) },
      creer("span", { classe: "barre-libelle", texte: libelle }),
      creer("span", { classe: "barre-piste" },
        creer("span", { classe: "barre-remplie", style: "width:" + (100 * nombre / maximum).toFixed(1) + "%" }),
        creer("span", { classe: "barre-valeur", texte: nombre })
      )
    );

  const barres = creer("div", { classe: "barres" }, toutes.slice(0, limite).map(barre));
  const auMoinsDeux = toutes.filter(([, nombre]) => nombre >= 2);
  let bouton = null;
  if (voirPlus && auMoinsDeux.length > limite) {
    let deroule = false;
    bouton = creer("button", { type: "button", classe: "bouton-texte voir-plus", texte: voirPlus(auMoinsDeux.length),
      surclic: () => {
        deroule = !deroule;
        barres.replaceChildren(...(deroule ? auMoinsDeux : toutes.slice(0, limite)).map(barre));
        bouton.textContent = deroule ? "Replier" : voirPlus(auMoinsDeux.length);
      } });
  }

  return creer("section", { classe: "carte-stat" },
    creer("h2", { texte: titre }),
    // Sous-titre vide gardé (espace insécable) : les barres de toutes les cartes commencent à la même hauteur.
    creer("p", { classe: "note-stat", texte: note || "\u00a0" }),
    toutes.length ? [barres, bouton] : creer("p", { classe: "note-stat", texte: "Aucune donnée." })
  );
}

/** Histogramme des années de parution (année de ton édition), une colonne par année. */
function carteAnnees(liste) {
  return carteHistogramme(liste, {
    titre: "Années de parution",
    explication: "Année de ton édition, pas de l'œuvre. ",
    anneesDe: (e) => (e.annee ? [e.annee] : []),
    filtrer: (annee) => ({ anneeMin: annee, anneeMax: annee }),
  });
}

/**
 * Histogramme des années d'enregistrement (MusicBrainz). Une édition enregistrée de 1956 à 1958
 * compte dans chacune de ces trois années, comme le filtre « de… à… » qui la retrouve pour 1957.
 */
function carteAnneesEnregistrement(liste) {
  return carteHistogramme(liste, {
    titre: "Années d'enregistrement",
    explication: "D'après MusicBrainz, les notes Discogs, le titre ou ta saisie. Un enregistrement sur plusieurs années compte dans chacune. ",
    anneesDe: (e) => {
      const liste = [];
      for (const [debut, fin] of periodesEnregistrement(e)) for (let annee = debut; annee <= fin; annee++) liste.push(annee);
      return liste;
    },
    filtrer: (annee) => ({ enregMin: annee, enregMax: annee }),
  });
}

/**
 * Axe sous l'histogramme : une case par année, alignée sur sa colonne. Repères : la première et la
 * dernière année, puis chaque décennie (1960, 1970…) sur ordinateur ; sur téléphone, seulement la
 * décennie du milieu (classe repere-milieu, voir style.css). Une décennie trop près d'un bout est omise.
 */
function axeDesAnnees(debut, fin) {
  const milieu = (debut + fin) / 2;
  const decennies = [];
  for (let annee = Math.ceil((debut + 4) / 10) * 10; annee <= fin - 4; annee += 10) decennies.push(annee);
  const centrale = decennies.reduce((proche, annee) =>
    proche === null || Math.abs(annee - milieu) < Math.abs(proche - milieu) ? annee : proche, null);
  const cases = [];
  for (let annee = debut; annee <= fin; annee++) {
    const classe = annee === debut ? "repere repere-debut" : annee === fin ? "repere repere-fin"
      : annee === centrale ? "repere repere-decennie repere-milieu"
      : decennies.includes(annee) ? "repere repere-decennie" : null;
    cases.push(creer("span", { classe: "case-annee" }, classe ? creer("span", { classe, texte: annee }) : null));
  }
  return creer("div", { classe: "axe-annees" }, cases);
}

/** Histogramme d'années, une colonne par année ; un clic sur une colonne filtre la collection. */
function carteHistogramme(liste, { titre, explication, anneesDe, filtrer }) {
  const compte = compter(liste, anneesDe);
  const sansAnnee = liste.filter((e) => !anneesDe(e).length).length;
  const annees = [...compte.keys()];
  const carte = creer("section", { classe: "carte-stat large" },
    creer("h2", { texte: titre }),
    creer("p", { classe: "note-stat", texte: explication +
      (sansAnnee ? pluriel(sansAnnee, "édition") + " sans année. " : "") + "Clic sur une colonne pour filtrer." })
  );
  if (!annees.length) return carte;

  const debut = Math.min(...annees);
  const fin = Math.max(...annees);
  const maximum = Math.max(...compte.values());
  const colonnes = [];
  for (let annee = debut; annee <= fin; annee++) {
    const nombre = compte.get(annee) || 0;
    colonnes.push(creer("button", {
      type: "button", classe: "colonne", "aria-label": annee + " : " + nombre,
      "data-infobulle": annee + " · " + pluriel(nombre, "édition"),
      disabled: nombre === 0,
      surclic: () => { Object.assign(etat, filtrer(annee), { vue: "collection" }); ecrireControles(); afficher(); },
    }, creer("span", { classe: "colonne-remplie", style: "height:" + (100 * nombre / maximum).toFixed(1) + "%" })));
  }
  const infobulle = creer("div", { classe: "infobulle", hidden: true });
  const zone = creer("div", { classe: "histogramme" }, creer("div", { classe: "colonnes" }, colonnes), infobulle,
    axeDesAnnees(debut, fin));

  // Infobulle au survol d'une colonne
  zone.addEventListener("pointerover", (evenement) => {
    const colonne = evenement.target.closest(".colonne");
    if (!colonne) return;
    const cadreZone = zone.getBoundingClientRect();
    const cadre = colonne.getBoundingClientRect();
    infobulle.textContent = colonne.dataset.infobulle;
    infobulle.style.left = (cadre.left + cadre.width / 2 - cadreZone.left) + "px";
    infobulle.style.top = "-6px";
    infobulle.hidden = false;
  });
  zone.addEventListener("pointerleave", () => { infobulle.hidden = true; });
  carte.append(zone);
  return carte;
}

function afficherStatistiques(liste) {
  const nbExemplaires = liste.reduce((total, e) => total + e.exemplaires.length, 0);
  const nbDisques = liste.reduce((total, e) => total + nombreDeDisques(e) * e.exemplaires.length, 0);
  const compositeurs = compter(liste, (e) => e.compositeurs || []);
  const interpretes = compter(liste, (e) => e.interpretes || []);

  // Œuvres présentes sur au moins deux éditions. Les barres sont nommées « titre (compositeur) ».
  const oeuvresParNom = new Map();
  const comptesOeuvres = compter(liste, (e) => [...e.oeuvres.values()].map((o) => {
    const nom = nomOeuvre(o);
    if (!oeuvresParNom.has(nom)) oeuvresParNom.set(nom, o);
    return nom;
  }));
  const oeuvresEnPlusieursVersions = new Map([...comptesOeuvres].filter(([, nombre]) => nombre > 1));

  // Compositeurs et œuvres, chacun en deux cartes : classiques et autres (même classement que l'index).
  const cotes = cotesClassiques();
  const partager = (compte, estClassiqueNom) => [true, false].map((classique) =>
    new Map([...compte].filter(([nom]) => estClassiqueNom(nom) === classique)));
  const [compositeursClassiques, autresCompositeurs] = partager(compositeurs, (nom) => cotes.compositeurs.get(nom));
  const [oeuvresClassiques, autresOeuvres] = partager(oeuvresEnPlusieursVersions,
    (nom) => cotes.oeuvres.get(oeuvresParNom.get(nom).id));
  // Nombre d'œuvres différentes (toutes, pas seulement celles en plusieurs versions), de chaque côté.
  const idsOeuvres = new Set(liste.flatMap((e) => [...e.oeuvres.keys()]));
  const nbOeuvresClassiques = [...idsOeuvres].filter((id) => cotes.oeuvres.get(id)).length;
  // Compositeurs classiques : un clic ouvre l'onglet Œuvres sur ce compositeur ; les autres : la Collection.
  const carteCompositeurs = (titre, compte, classiques) => compte.size ? carteBarres(titre, "Les 15 premiers", compte, 15,
    (nom) => (classiques ? ouvrirCompositeurDansOeuvres(nom) : chercherNomSansFiche(nom, "compositeurs")),
    (n) => "Voir les " + n + " compositeurs présents sur au moins 2 éditions") : "";
  const carteOeuvres = (titre, compte) => compte.size ? carteBarres(titre, "Les 15 premières, d'après MusicBrainz", compte, 15,
    (nom) => choisirOeuvre(oeuvresParNom.get(nom)),
    (n) => "Voir les " + n + " œuvres présentes sur au moins 2 éditions") : "";

  // Un chiffre est cliquable quand il a une suite : son graphique plus bas (`cible`), ou une action (`auClic`).
  const chiffre = (valeur, libelle, { cible = null, auClic = null } = {}) => {
    const action = auClic || (cible && (() => {
      const carte = document.querySelector('#vue-statistiques [data-carte="' + cible + '"]');
      if (carte) window.scrollTo({ behavior: "smooth", top: carte.getBoundingClientRect().top + window.scrollY - document.querySelector(".entete").offsetHeight - 8 });
    }));
    const contenu = [creer("div", { classe: "valeur", texte: valeur.toLocaleString("fr-FR") }),
      creer("div", { classe: "libelle", texte: libelle })];
    return action && valeur ? creer("button", { type: "button", classe: "chiffre chiffre-lien", surclic: action }, contenu)
      : creer("div", { classe: "chiffre" }, contenu);
  };
  // Nouveaux disques : éditions ajoutées à la collection Discogs ces 7 et 30 derniers jours (glissants).
  const ajouts = (jours) => chiffre(liste.filter((e) => ajouteeDepuis(e, jours)).length, "ajouts · derniers " + jours + " jours",
    { auClic: () => allerVers({ ...FILTRES_VIDES, ajoutJours: jours, tri: "ajout" }, null, "Ajoutées ces " + jours + " derniers jours") });
  // Marque une carte pour que son chiffre du haut y mène.
  const marquer = (carte, nom) => { if (carte) carte.dataset.carte = nom; return carte; };

  const appliquer = (cle) => (valeur) => {
    Object.assign(etat, { [cle]: valeur, vue: "collection" });
    ecrireControles();
    afficher();
  };

  const synchro = infosCollection.genere_le ? "Synchronisé avec Discogs le " + formaterDate(infosCollection.genere_le) + "." : "";

  $("vue-statistiques").replaceChildren(
    // Première ligne : le lien vers l'index (même onglet), et le picto de la page.
    creer("p", { classe: "ligne-page large" },
      creer("button", { type: "button", classe: "bouton-texte lien-page", texte: "Index →",
        surclic: () => { etat.vue = "index"; afficher(); window.scrollTo({ top: 0 }); } }),
      pictoStatistiques()),
    creer("section", { classe: "carte-stat large" },
      creer("div", { classe: "chiffres" },
        chiffre(liste.length, "éditions"),
        chiffre(nbExemplaires, "exemplaires"),
        chiffre(nbDisques, "disques physiques"),
        ajouts(7),
        ajouts(30),
        chiffre(compositeursClassiques.size, "compositeurs classiques", { cible: "compositeurs-classiques" }),
        chiffre(nbOeuvresClassiques, "œuvres classiques", { cible: "oeuvres-classiques" }),
        chiffre(autresCompositeurs.size, "autres compositeurs", { cible: "autres-compositeurs" }),
        chiffre(idsOeuvres.size - nbOeuvresClassiques, "autres œuvres", { cible: "autres-oeuvres" }),
        chiffre(interpretes.size, "interprètes", { cible: "interpretes" })
      ),
      creer("p", { classe: "note-stat note-synchro", texte: synchro + " Les statistiques portent sur les disques affichés (filtres et recherche compris)." })
    ),
    carteAnnees(liste),
    carteAnneesEnregistrement(liste),
    carteBarres("Méta-catégories", "Regroupement des dossiers Discogs", compter(liste, (e) => e.metas), 10,
      (meta) => appliquer("categorie")(PREFIXE_META + meta)),
    carteBarres("Catégories", "Dossier Discogs (Custom Field)", compter(liste, EXTRACTEURS.categorie), 20, appliquer("categorie")),
    carteBarres("Genres", "Genres Discogs", compter(liste, EXTRACTEURS.genre), 15, appliquer("genre")),
    carteBarres("Localisation", "", compter(liste, EXTRACTEURS.localisation), 15, appliquer("localisation")),
    carteBarres("Formats", "", compter(liste, EXTRACTEURS.format), 10, appliquer("format")),
    carteBarres("Statut d’écoute", "Custom Field Discogs « " + CHAMP_STATUT + " »", compter(liste, EXTRACTEURS.statut), 10, appliquer("statut")),
    carteBarres("Live / Studio", "Custom Field Discogs « " + CHAMP_LIVE + " », sinon « Live » d’après le titre ou les notes Discogs", compter(liste, EXTRACTEURS.enregistrement), 10,
      appliquer("enregistrement")),
    marquer(carteCompositeurs("Compositeurs classiques les plus présents", compositeursClassiques, true), "compositeurs-classiques"),
    marquer(carteCompositeurs("Autres compositeurs les plus présents", autresCompositeurs, false), "autres-compositeurs"),
    marquer(carteBarres("Interprètes les plus présents", "Les 15 premiers", interpretes, 15, (nom) => chercherNomSansFiche(nom, "interpretes"),
      (n) => "Voir les " + n + " interprètes présents sur au moins 2 éditions"), "interpretes"),
    marquer(carteOeuvres("Œuvres classiques en plusieurs versions", oeuvresClassiques), "oeuvres-classiques"),
    marquer(carteOeuvres("Autres œuvres en plusieurs versions", autresOeuvres), "autres-oeuvres"),
    carteBarres("Labels", "Les 15 premiers", compter(liste, EXTRACTEURS.label), 15, appliquer("label"),
      (n) => "Voir les " + n + " labels ayant au moins 2 éditions"),
    blocVerificationsMusicBrainz()
  );
}

// ---------------------------------------------------------------------------
// À vérifier sur MusicBrainz : rattachements plage -> œuvre qui semblent faux.
// Calculé sur toute la collection ; une ligne disparaît à la synchro qui suit sa correction sur MusicBrainz.
// ---------------------------------------------------------------------------

const VALEURS_ROMAINES = { i: 1, v: 5, x: 10, l: 50, c: 100 };

/** Valeur d'un chiffre romain en minuscules (« xiv » -> 14). */
function valeurRomaine(texte) {
  let total = 0;
  for (let k = 0; k < texte.length; k++) {
    const valeur = VALEURS_ROMAINES[texte[k]], suivante = VALEURS_ROMAINES[texte[k + 1]] || 0;
    total += valeur < suivante ? -valeur : valeur;
  }
  return total;
}

/** Numéros d'un titre, arabes ou romains : « 3. Menuetto » et « III. Minuetto » donnent tous deux 3. */
function numerosDuTitre(titre) {
  return new Set((normaliser(titre).match(/\b(\d+|[ivxlc]{2,}|i|v|x)\b/g) || [])
    .map((m) => (/\d/.test(m) ? Number(m) : valeurRomaine(m))));
}

/** Mots de 4 lettres ou plus d'un titre (sans les chiffres romains). */
function motsDuTitre(titre) {
  return normaliser(titre).split(/[^a-z]+/).filter((m) => m.length >= 4 && !/^[ivxlc]+$/.test(m));
}

/** Deux mots « se ressemblent » : mêmes 3 premières lettres, ou mêmes consonnes (Menuetto / Minuetto, Rondo / Rondeau). */
function motsSemblables(a, b) {
  const consonnes = (m) => m.replace(/[aeiouy]/g, "").replace(/(.)\1+/g, "$1").slice(0, 4);
  return a.slice(0, 3) === b.slice(0, 3) || consonnes(a) === consonnes(b);
}

let verificationsEnReserve = { editions: null, types: null };

/** { trous, doubles, titres } : listes de { edition, plage, texte }. */
function rattachementsSuspects() {
  if (verificationsEnReserve.editions === editions) return verificationsEnReserve.types;
  const types = { trous: [], doubles: [], titres: [] };
  const nomDePlage = (plage) => "plage " + plage.position + " · « " + plage.titre + " »";

  // 1. Plage sans œuvre entre deux plages de la même œuvre.
  for (const edition of editions) {
    const plages = plagesAvecHeritage(edition.plages).map(({ plage }) => plage);
    plages.forEach((plage, i) => {
      const avant = plages[i - 1], apres = plages[i + 1];
      if (plage.oeuvre || !avant || !apres || !avant.oeuvre || !apres.oeuvre) return;
      const oeuvre = oeuvreDeReference(avant.oeuvre);
      if (oeuvre.id !== oeuvreDeReference(apres.oeuvre).id) return;
      types.trous.push({ edition, plage, texte: nomDePlage(plage) + " : reliée à rien, entre deux plages de « " + oeuvre.titre + " »" });
    });
  }

  for (const { oeuvres } of oeuvresParCompositeur()) {
    for (const { oeuvre, editions: liste } of oeuvres) {
      for (const version of versionsDeLOeuvre(oeuvre, liste)) {
        // 2. Partie reliée deux fois dans la même version (pas à la suite : un mouvement en deux plages est normal).
        const ids = version.plages.map(({ plage }) => idDeLaPartie(plage, oeuvre));
        version.plages.forEach(({ plage }, i) => {
          if (ids[i] === "entiere" || ids[i - 1] === ids[i] || ids.indexOf(ids[i]) === i) return;
          types.doubles.push({ edition: version.edition, plage,
            texte: nomDePlage(plage) + " → « " + titreDeLaPartie(plage.oeuvre.titre, oeuvre.titre) + " », déjà reliée à la plage "
              + version.plages[ids.indexOf(ids[i])].plage.position });
        });

        // 3. Titre MusicBrainz sans rapport avec le titre Discogs : ni mot semblable ni numéro commun.
        // Seulement dans une version où la plupart des titres se ressemblent (même langue, mêmes conventions).
        const lignes = version.plages.filter(({ plage }) => plage.oeuvre.parente).map(({ plage }) => {
          const partie = titreDeLaPartie(plage.oeuvre.titre, oeuvre.titre);
          const a = motsDuTitre(plage.titre), b = motsDuTitre(partie);
          const numeros = numerosDuTitre(partie);
          const proche = a.some((m) => b.some((n) => motsSemblables(m, n))) || [...numerosDuTitre(plage.titre)].some((n) => numeros.has(n));
          return { plage, partie, proche, comparable: a.length && b.length };
        });
        if (lignes.length < 3 || lignes.filter((l) => l.proche).length < 0.6 * lignes.length) continue;
        for (const { plage, partie, proche, comparable } of lignes) {
          if (!proche && comparable) types.titres.push({ edition: version.edition, plage, texte: nomDePlage(plage) + " → « " + partie + " »" });
        }
      }
    }
  }
  verificationsEnReserve = { editions, types };
  return types;
}

/** Bloc replié en bas des statistiques : un sous-bloc replié par type de problème, les plages groupées par disque. */
function blocVerificationsMusicBrainz() {
  const types = rattachementsSuspects();
  const sections = [
    ["trous", "Plage sans œuvre entre deux plages de la même œuvre"],
    ["doubles", "Partie reliée deux fois dans la même version"],
    ["titres", "Titre MusicBrainz très différent du titre Discogs (peut être une fausse alerte)"],
  ];
  const total = sections.reduce((n, [cle]) => n + types[cle].length, 0);
  if (!total) return null;
  return creer("details", { classe: "carte-stat large verifications-mb" },
    creer("summary", {}, creer("h2", { texte: "⚠ À vérifier sur MusicBrainz (" + total + ")" })),
    creer("p", { classe: "note-stat", texte: "Rattachements plage → œuvre qui semblent faux. Une ligne disparaît à la synchro qui suit sa correction sur MusicBrainz." }),
    ...sections.filter(([cle]) => types[cle].length).map(([cle, titre]) => {
      const parEdition = new Map();
      for (const ligne of types[cle]) {
        if (!parEdition.has(ligne.edition)) parEdition.set(ligne.edition, []);
        parEdition.get(ligne.edition).push(ligne);
      }
      return creer("details", { classe: "verifications-type" },
        creer("summary", {}, titre, creer("span", { classe: "discret", texte: " (" + types[cle].length + ")" })),
        ...[...parEdition].map(([edition, lignes]) => creer("div", { classe: "verifications-disque" },
          creer("p", {},
            creer("button", { type: "button", classe: "bouton-texte", texte: edition.titre, surclic: () => ouvrirFiche(edition) }),
            edition.musicbrainz ? creer("a", { href: edition.musicbrainz, target: "_blank", rel: "noopener", texte: " MusicBrainz ↗" }) : null),
          creer("ul", {}, lignes.map(({ texte }) => creer("li", { texte }))))));
    })
  );
}

/**
 * Clic sur un compositeur classique dans les statistiques : l'onglet Œuvres, avec ce seul compositeur, déplié.
 * Le nom des statistiques (crédit Discogs) est cherché parmi les compositeurs des œuvres (MusicBrainz),
 * sans tenir compte des accents ni des majuscules ; s'il n'y est pas, on montre ses disques dans la Collection.
 */
function ouvrirCompositeurDansOeuvres(nom) {
  const groupe = oeuvresParCompositeur().find(({ compositeur }) => memeNom(compositeur, nom));
  if (!groupe) { chercherNomSansFiche(nom, "compositeurs"); return; }
  Object.assign(ongletOeuvres, { compositeur: groupe.compositeur, retourStats: window.scrollY, recherche: "", plusieurs: false });
  etat.vue = "oeuvres";
  afficher();
  window.scrollTo({ top: 0 });
}

function chercherNomSansFiche(nom, role) {
  Object.assign(etat, { recherche: nom, role, vue: "collection" });
  ecrireControles();
  afficher();
  window.scrollTo({ top: 0 });
}

// ---------------------------------------------------------------------------
// Commentaires sur les œuvres : data/commentaires_oeuvres.json, dans le dépôt GitHub (public)
//   { "oeuvres":  { "<id MusicBrainz de l'œuvre>": "texte" },
//     "versions": { "<id de l'œuvre>|<n° Discogs du disque>[|CD n]": "texte" },
//     "favorites": [ "<id MusicBrainz de l'œuvre>", … ],   (œuvres favorites, signe ♪)
//     "categories": { "<id MusicBrainz de l'œuvre>": "<catégorie>" } }   (catégorie choisie à la main)
// Lu au démarrage : sur GitHub directement s'il y a un jeton GitHub (toujours à jour),
// sinon sur le site publié. Écrit sur GitHub depuis la page Œuvre, avec le jeton GitHub de l'appareil :
// chaque enregistrement est un commit sur main, visible sur le site publié une minute plus tard.
// ---------------------------------------------------------------------------

const FICHIER_COMMENTAIRES = "data/commentaires_oeuvres.json";
const DEPOT_GITHUB = "SebStz33/ma-collection-cd";
const CLE_JETON_GITHUB = "jeton-github";
let commentaires = { oeuvres: {}, versions: {}, favorites: [], categories: {} };
const jetonGithub = () => lireStockage(CLE_JETON_GITHUB, null);

/** Clé d'une version : l'œuvre, le disque Discogs, et le CD si le disque a plusieurs versions de l'œuvre. */
function cleVersion(oeuvreId, version) {
  return oeuvreId + "|" + version.edition.release_id + (version.disque ? "|" + version.disque : "");
}

/** Les commentaires d'une œuvre : le sien, puis ceux de ses versions (de cette édition seulement, si on la donne). */
function commentairesDeLOeuvre(oeuvreId, edition = null) {
  const debut = oeuvreId + "|" + (edition ? edition.release_id + "|" : "");
  const exact = edition ? oeuvreId + "|" + edition.release_id : null;
  return [
    commentaires.oeuvres[oeuvreId],
    ...Object.entries(commentaires.versions)
      .filter(([cle]) => cle.startsWith(debut) || cle === exact).map(([, texte]) => texte),
  ].filter(Boolean);
}

function normaliserCommentaires(donnees) {
  return { oeuvres: { ...((donnees && donnees.oeuvres) || {}) }, versions: { ...((donnees && donnees.versions) || {}) },
    favorites: [...((donnees && donnees.favorites) || [])], categories: { ...((donnees && donnees.categories) || {}) } };
}

/** Texte (avec accents) <-> base64, le format des fichiers dans l'API GitHub. */
function texteEnBase64(texte) {
  let binaire = "";
  for (const octet of new TextEncoder().encode(texte)) binaire += String.fromCharCode(octet);
  return btoa(binaire);
}
function base64EnTexte(base64) {
  const binaire = atob(base64.replace(/\s/g, ""));
  return new TextDecoder().decode(Uint8Array.from(binaire, (c) => c.charCodeAt(0)));
}

async function appelerGithub(chemin, options = {}, jetonAEssayer = jetonGithub()) {
  const entetes = { Authorization: "Bearer " + jetonAEssayer, Accept: "application/vnd.github+json" };
  if (options.body) entetes["Content-Type"] = "application/json";
  let reponse;
  try {
    reponse = await fetch("https://api.github.com" + chemin, { ...options, headers: entetes, cache: "no-store" });
  } catch (erreur) {
    throw new Error("GitHub ne répond pas (pas de connexion ?).");
  }
  if (reponse.status === 401) throw new Error("GitHub refuse le jeton (code 401) : il a peut-être expiré.");
  if (reponse.status === 403) throw new Error("GitHub refuse (code 403) : le jeton n'a pas le droit de modifier le dépôt "
    + DEPOT_GITHUB + " (droit « Contents : Read and write »).");
  return reponse;
}

/** Le fichier des commentaires tel qu'il est sur GitHub : { donnees, sha } (sha null s'il n'existe pas encore). */
async function lireCommentairesSurGithub() {
  const reponse = await appelerGithub("/repos/" + DEPOT_GITHUB + "/contents/" + FICHIER_COMMENTAIRES + "?ref=main");
  if (reponse.status === 404) return { donnees: normaliserCommentaires(null), sha: null };
  if (!reponse.ok) throw new Error("GitHub n'a pas donné les commentaires (code " + reponse.status + ").");
  const corps = await reponse.json();
  return { donnees: normaliserCommentaires(JSON.parse(base64EnTexte(corps.content))), sha: corps.sha };
}

/** Au démarrage. Sans fichier (aucun commentaire encore) ou sans connexion : aucun commentaire, sans erreur. */
async function chargerCommentaires() {
  if (jetonGithub()) {
    try {
      commentaires = (await lireCommentairesSurGithub()).donnees;
      return;
    } catch (erreur) { /* on se rabat sur le fichier du site */ }
  }
  try {
    const reponse = await fetch(FICHIER_COMMENTAIRES, { cache: "no-cache" });
    if (reponse.ok) commentaires = normaliserCommentaires(await reponse.json());
  } catch (erreur) { /* pas de commentaires */ }
}

/**
 * Enregistre (texte vide : retire) un commentaire sur GitHub. Le fichier est relu juste avant d'écrire,
 * pour ne pas écraser un commentaire écrit entre-temps sur un autre appareil ; si GitHub signale
 * qu'il a changé pendant l'écriture, on recommence une fois.
 */
async function enregistrerCommentaire(sorte, cle, texte, description) {
  await modifierCommentaires((donnees) => {
    if (texte) donnees[sorte][cle] = texte;
    else delete donnees[sorte][cle];
  }, (texte ? "Commentaire : " : "Commentaire retiré : ") + description);
}

/** Œuvre favorite (♪) : ajoutée ou retirée de la liste « favorites » du fichier des commentaires. */
async function enregistrerOeuvreFavorite(oeuvre, oui) {
  await modifierCommentaires((donnees) => {
    donnees.favorites = donnees.favorites.filter((id) => id !== oeuvre.id);
    if (oui) donnees.favorites.push(oeuvre.id);
  }, (oui ? "Œuvre favorite : " : "Œuvre retirée des favorites : ") + oeuvre.titre);
}

/** Catégorie choisie à la main pour l'œuvre (null : automatique). */
async function enregistrerCategorieOeuvre(oeuvre, categorie) {
  await modifierCommentaires((donnees) => {
    if (categorie) donnees.categories[oeuvre.id] = categorie;
    else delete donnees.categories[oeuvre.id];
  }, (categorie ? "Catégorie « " + categorie + " » : " : "Catégorie automatique : ") + oeuvre.titre);
}

/** Vrai si l'œuvre (son id canonique) est dans mes œuvres favorites. */
function estOeuvreFavorite(oeuvre) {
  return commentaires.favorites.includes(oeuvre.id);
}

/**
 * Parties favorites : chaque partie (mouvement, pièce) est une œuvre MusicBrainz à part entière, avec son id.
 * Elles vont dans la même liste « favorites » que les œuvres. Une partie peut avoir plusieurs ids
 * (fiches jumelles, voir regrouperOeuvresJumelles) : elle est favorite si l'un d'eux est dans la liste.
 */
function estPartieFavorite(ids) {
  for (const id of ids) if (commentaires.favorites.includes(id)) return true;
  return false;
}

/** Partie ajoutée ou retirée des favorites (tous ses ids à la fois). */
async function enregistrerPartieFavorite(ids, oui, titre, oeuvre) {
  await modifierCommentaires((donnees) => {
    donnees.favorites = donnees.favorites.filter((id) => !ids.includes(id));
    if (oui) donnees.favorites.push(...ids);
  }, (oui ? "Partie favorite : " : "Partie retirée des favorites : ") + titre + " (" + oeuvre.titre + ")");
}

/** Id de l'œuvre -> titres (normalisés) de ses parties favorites présentes sur mes disques. */
function partiesFavoritesParOeuvre() {
  const resultat = new Map();
  if (!commentaires.favorites.length) return resultat;
  const parcourir = (plages) => {
    for (const plage of plages) {
      if (plage.oeuvre && plage.oeuvre.parente && commentaires.favorites.includes(plage.oeuvre.id)) {
        const reference = oeuvreDeReference(plage.oeuvre);
        if (!resultat.has(reference.id)) resultat.set(reference.id, new Set());
        resultat.get(reference.id).add(normaliser(titreDeLaPartie(plage.oeuvre.titre, plage.oeuvre.parente.titre)));
      }
      parcourir(plage.sous_plages || []);
    }
  };
  for (const edition of editions) parcourir(edition.plages || []);
  return resultat;
}

/** Relit le fichier sur GitHub, le modifie (`modifier(donnees)`) et l'écrit, avec un nouvel essai en cas de conflit. */
async function modifierCommentaires(modifier, message) {
  for (let essai = 1; essai <= 2; essai++) {
    const { donnees, sha } = await lireCommentairesSurGithub();
    modifier(donnees);
    // Clés triées : le fichier reste lisible et chaque modification ne change que sa ligne.
    const trie = (objet) => Object.fromEntries(Object.entries(objet).sort(([a], [b]) => a.localeCompare(b)));
    const contenu = JSON.stringify({ oeuvres: trie(donnees.oeuvres), versions: trie(donnees.versions),
      favorites: [...new Set(donnees.favorites)].sort(), categories: trie(donnees.categories) }, null, 2) + "\n";
    const reponse = await appelerGithub("/repos/" + DEPOT_GITHUB + "/contents/" + FICHIER_COMMENTAIRES, {
      method: "PUT",
      body: JSON.stringify({
        message,
        content: texteEnBase64(contenu), branch: "main", ...(sha ? { sha } : {}),
      }),
    });
    if (reponse.ok) {
      commentaires = donnees;
      return;
    }
    if (!(reponse.status === 409 || reponse.status === 422) || essai === 2) {
      throw new Error("GitHub a refusé l'enregistrement (code " + reponse.status + ").");
    }
  }
}

// ---------------------------------------------------------------------------
// Rattachement manuel à MusicBrainz depuis la fiche : data/musicbrainz_manuel.json, écrit sur GitHub
// comme les commentaires (jeton GitHub de l'appareil). La synchro suivante lit ces parutions MusicBrainz.
//   { "<n° Discogs>": { "<n° du CD>": "<lien de parution MusicBrainz>[#n] ou ID de disque" } }
// ---------------------------------------------------------------------------

const FICHIER_MANUEL = "data/musicbrainz_manuel.json";
// Lien ou identifiant de parution MusicBrainz (suivi de « #2 » pour son 2e CD), ou ID de disque (28 caractères).
const RE_REFERENCE_MB = /^(?:(?:https?:\/\/)?(?:[a-z]+\.)?musicbrainz\.org\/release\/)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:[/?][^#\s]*)?(?:\s*#\s*\d+)?$|^[A-Za-z0-9._-]{27}-$/i;

async function lireManuelSurGithub() {
  const reponse = await appelerGithub("/repos/" + DEPOT_GITHUB + "/contents/" + FICHIER_MANUEL + "?ref=main");
  if (reponse.status === 404) return { donnees: {}, sha: null };
  if (!reponse.ok) throw new Error("GitHub n'a pas donné les rattachements (code " + reponse.status + ").");
  const corps = await reponse.json();
  return { donnees: JSON.parse(base64EnTexte(corps.content)), sha: corps.sha };
}

/** Écrit les rattachements d'une édition ({ "1": lien… } ; vide : retirés). Relu juste avant, un nouvel essai si conflit. */
async function enregistrerRattachement(edition, choix) {
  for (let essai = 1; essai <= 2; essai++) {
    const { donnees, sha } = await lireManuelSurGithub();
    const cle = String(edition.release_id);
    if (Object.keys(choix).length) donnees[cle] = choix;
    else delete donnees[cle];
    // Un objet JavaScript range toujours les clés numériques en premier : on écrit le texte à la main
    // pour garder « _explication » en tête, puis les éditions.
    const cles = [...Object.keys(donnees).filter((c) => !/^\d+$/.test(c)), ...Object.keys(donnees).filter((c) => /^\d+$/.test(c))];
    const contenu = "{\n" + cles.map((c) => "  " + JSON.stringify(c) + ": "
      + JSON.stringify(donnees[c], null, 2).replace(/\n/g, "\n  ")).join(",\n") + "\n}\n";
    const reponse = await appelerGithub("/repos/" + DEPOT_GITHUB + "/contents/" + FICHIER_MANUEL, {
      method: "PUT",
      body: JSON.stringify({
        message: (Object.keys(choix).length ? "Rattachement MusicBrainz : " : "Rattachement MusicBrainz retiré : ") + edition.titre,
        content: texteEnBase64(contenu), branch: "main", ...(sha ? { sha } : {}),
      }),
    });
    if (reponse.ok) return;
    if (!(reponse.status === 409 || reponse.status === 422) || essai === 2) {
      throw new Error("GitHub a refusé l'enregistrement (code " + reponse.status + ").");
    }
  }
}

/**
 * Bas de la fiche, avec un jeton GitHub : « 🔗 Rattacher à MusicBrainz ». Une case par CD (un seul pour un disque simple),
 * pré-remplie avec le rattachement déjà enregistré ; une case vide retire le rattachement de ce CD.
 */
function blocRattachement(edition) {
  if (!jetonGithub()) return null;
  const bloc = creer("div", { classe: "rattachement" });
  const montrer = (confirmation = "") => {
    // replaceChildren écrirait « null » en toutes lettres : on ne lui passe que de vrais éléments.
    bloc.replaceChildren(...[
      creer("button", { type: "button", classe: "bouton-texte lien-fiche", texte: "🔗 Rattacher à MusicBrainz", surclic: saisir }),
      confirmation ? creer("p", { classe: "message-edition", texte: confirmation }) : null].filter(Boolean));
  };
  const saisir = async () => {
    bloc.replaceChildren(creer("p", { classe: "message-edition", texte: "Lecture des rattachements sur GitHub…" }));
    let actuels;
    try {
      actuels = (await lireManuelSurGithub()).donnees[String(edition.release_id)] || {};
    } catch (erreur) {
      montrer(erreur.message);
      return;
    }
    const nombre = Math.max(nombreDeDisques(edition), ...Object.keys(actuels).map(Number).filter(Boolean));
    const cases = Array.from({ length: nombre }, (_, i) => {
      const champ = creer("input", { type: "text", autocomplete: "off", value: actuels[String(i + 1)] || "",
        placeholder: "Lien de la parution MusicBrainz (vide : aucun)", "aria-label": "CD " + (i + 1) });
      return [String(i + 1), champ];
    });
    const message = creer("p", { classe: "message-edition", "aria-live": "polite" });
    const valider = creer("button", { type: "submit", classe: "bouton bouton-principal", texte: "Enregistrer" });
    const formulaire = creer("form", { classe: "rattachement-saisie" },
      creer("p", { classe: "discret", texte: "Collez le lien de la version MusicBrainz voulue (si elle compte plusieurs CD, ajoutez « #2 » pour son 2e CD…). "
        + "Pour le rattachement des œuvres, les disques sur Discogs et MusicBrainz doivent avoir les mêmes plages, dans le même ordre." }),
      cases.map(([cd, champ]) => creer("label", { classe: "rattachement-cd" },
        nombre > 1 ? creer("span", { texte: "CD " + cd }) : null, champ)),
      creer("div", { classe: "boutons" },
        creer("button", { type: "button", classe: "bouton", texte: "Annuler", surclic: () => montrer() }), valider),
      message);
    formulaire.addEventListener("submit", async (evenement) => {
      evenement.preventDefault();
      const choix = {};
      for (const [cd, champ] of cases) {
        const valeur = champ.value.trim();
        if (!valeur) continue;
        if (!RE_REFERENCE_MB.test(valeur)) {
          message.textContent = (nombre > 1 ? "CD " + cd + " : " : "") + "ce n'est pas un lien de parution MusicBrainz.";
          champ.focus();
          return;
        }
        choix[cd] = valeur;
      }
      valider.disabled = true;
      message.textContent = "Enregistrement sur GitHub…";
      try {
        await enregistrerRattachement(edition, choix);
      } catch (erreur) {
        message.textContent = erreur.message;
        valider.disabled = false;
        return;
      }
      montrer((Object.keys(choix).length ? "Rattachement enregistré" : "Rattachement retiré")
        + " : pris en compte à la prochaine synchro (dimanche). Pour l'avoir tout de suite : Run workflow, avec "
        + edition.release_id + " dans « Éditions à relire ».");
    });
    bloc.replaceChildren(formulaire);
    cases[0][1].focus();
  };
  montrer();
  return bloc;
}

/**
 * Bloc d'un commentaire : son texte, et avec un jeton GitHub, « ✎ Commenter » ou « ✎ Modifier »
 * qui ouvre une zone de saisie (vider la zone retire le commentaire). Rien du tout sans texte ni jeton.
 */
function blocCommentaire(lire, enregistrer, libelle, classe, aCote = null) {
  const bloc = creer("div", { classe: "commentaire " + classe });
  const montrer = (confirmation = "") => {
    const texte = lire();
    const aCoteDuBouton = aCote ? aCote() : null;   // page Œuvre : « ♪ Mettre en favori »
    bloc.replaceChildren(...[
      texte ? creer("p", { classe: "commentaire-texte", texte }) : null,
      jetonGithub() ? creer("button", { type: "button", classe: "bouton-texte commentaire-modifier",
        texte: texte ? "✎ Modifier" : "✎ " + libelle, surclic: saisir }) : null,
      aCoteDuBouton ? creer("span", { classe: "commentaire-a-cote" }, aCoteDuBouton) : null,
      confirmation ? creer("span", { classe: "commentaire-confirmation", texte: confirmation }) : null,
    ].filter(Boolean));
    bloc.hidden = !bloc.childNodes.length;
  };
  const saisir = () => {
    const zone = creer("textarea", { rows: 4, "aria-label": libelle, placeholder: "Mon commentaire (vide : le retirer)" });
    zone.value = lire() || "";
    const message = creer("p", { classe: "message-edition", "aria-live": "polite" });
    const valider = creer("button", { type: "submit", classe: "bouton bouton-principal", texte: "Enregistrer" });
    const formulaire = creer("form", { classe: "commentaire-saisie" }, zone,
      creer("div", { classe: "boutons" },
        creer("button", { type: "button", classe: "bouton", texte: "Annuler", surclic: () => montrer() }), valider),
      message);
    formulaire.addEventListener("submit", async (evenement) => {
      evenement.preventDefault();
      valider.disabled = true;
      message.textContent = "Enregistrement sur GitHub…";
      try {
        await enregistrer(zone.value.trim());
        montrer("Enregistré · sur le site publié dans une minute environ");
      } catch (erreur) {
        message.textContent = erreur.message;
        valider.disabled = false;
      }
    });
    bloc.replaceChildren(formulaire);
    bloc.hidden = false;
    zone.focus();
  };
  montrer();
  return bloc;
}

/** Réglage du jeton GitHub (même boîte que le jeton Discogs) : vérifié auprès de GitHub avant d'être gardé. */
/**
 * Boîte des jetons : avec un jeton enregistré, ni case de saisie ni « Enregistrer », seulement « Retirer de cet appareil » ;
 * sans jeton, la case et « Enregistrer », sans « Retirer ». Pour changer de jeton : le retirer, puis coller le nouveau.
 */
function montrerSaisieJeton(formulaire, enregistre) {
  formulaire.querySelector('input[type="password"]').hidden = enregistre;
  formulaire.querySelector('button[type="submit"]').hidden = enregistre;
  formulaire.querySelector('[id$="effacer"]').hidden = !enregistre;
}

function brancherReglageJetonGithub() {
  const saisie = $("jeton-github-saisie");
  const etatJeton = $("jeton-github-etat");
  const decrire = () => {
    etatJeton.textContent = jetonGithub()
      ? "Un jeton GitHub est enregistré sur cet appareil : « ✎ Commenter » apparaît sur les pages Œuvre."
      : "Aucun jeton GitHub sur cet appareil : les commentaires sont en lecture seule.";
    montrerSaisieJeton($("formulaire-jeton-github"), Boolean(jetonGithub()));
  };
  $("ouvrir-jeton").addEventListener("click", () => { saisie.value = ""; decrire(); });
  $("jeton-github-effacer").addEventListener("click", () => {
    ecrireStockage(CLE_JETON_GITHUB, null);
    decrire();
  });
  $("formulaire-jeton-github").addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    const essai = saisie.value.trim();
    if (!essai) return;
    etatJeton.textContent = "Vérification auprès de GitHub…";
    try {
      const reponse = await appelerGithub("/user", {}, essai);
      if (!reponse.ok) throw new Error("GitHub a refusé (code " + reponse.status + ").");
      const proprietaire = DEPOT_GITHUB.split("/")[0];
      const identite = await reponse.json();
      if (String(identite.login).toLowerCase() !== proprietaire.toLowerCase()) {
        etatJeton.textContent = "Ce jeton est celui de « " + identite.login + " », pas de " + proprietaire + ".";
        return;
      }
    } catch (erreur) {
      etatJeton.textContent = erreur.message;
      return;
    }
    if (!ecrireStockage(CLE_JETON_GITHUB, essai)) {
      etatJeton.textContent = "Ce navigateur refuse de garder le jeton (navigation privée ?).";
      return;
    }
    saisie.value = "";
    decrire();
    await chargerCommentaires();   // relus sur GitHub : à jour tout de suite
  });
}

// ---------------------------------------------------------------------------
// Modification sur Discogs
// La page écrit directement chez Discogs avec le jeton Discogs, rangé dans le
// navigateur de chaque appareil : jamais dans le dépôt ni sur le site publié.
// Sans jeton (un ami à qui je montre la page), tout reste en lecture seule.
// ---------------------------------------------------------------------------

/** Lit un réglage du navigateur. Le stockage peut être bloqué (navigation privée) : on ne plante pas. */
function lireStockage(cle, parDefaut) {
  try {
    const valeur = localStorage.getItem(cle);
    return valeur === null ? parDefaut : JSON.parse(valeur);
  } catch (erreur) {
    return parDefaut;
  }
}

/** Range un réglage dans le navigateur (null l'efface). Renvoie faux si c'est impossible. */
function ecrireStockage(cle, valeur) {
  try {
    if (valeur === null) localStorage.removeItem(cle);
    else localStorage.setItem(cle, JSON.stringify(valeur));
    return true;
  } catch (erreur) {
    return false;
  }
}

const jeton = () => lireStockage(CLE_JETON, null);
const cheminCollection = () => "/users/" + encodeURIComponent(infosCollection.utilisateur) + "/collection";

/** Appelle l'API Discogs avec le jeton. Renvoie la réponse lue, ou lève une erreur en clair. */
async function appelerDiscogs(chemin, options = {}, jetonAEssayer = jeton()) {
  const entetes = { Authorization: "Discogs token=" + jetonAEssayer };
  if (options.body) entetes["Content-Type"] = "application/json";
  let reponse;
  try {
    reponse = await fetch(API_DISCOGS + chemin, { ...options, headers: entetes, cache: "no-store" });
  } catch (erreur) {
    throw new Error("Discogs ne répond pas (pas de connexion ?).");
  }
  if (reponse.status === 401 || reponse.status === 403) throw new Error("Discogs refuse le jeton (code " + reponse.status + ").");
  if (reponse.status === 429) throw new Error("Trop de demandes envoyées à Discogs : réessaie dans une minute.");
  if (!reponse.ok) {
    // Discogs joint en général son explication : { "message": "…" }, parfois avec des détails.
    let explication = "";
    try {
      const corps = await reponse.json();
      explication = [corps.message, typeof corps.detail === "string" ? corps.detail : corps.detail && JSON.stringify(corps.detail)]
        .filter(Boolean).join(" ").replace(/\.\s*$/, "");
    } catch (erreur) { /* réponse sans explication */ }
    throw new Error("Discogs a refusé (code " + reponse.status + ")" + (explication ? " : « " + explication + " »" : "") + ".");
  }
  return reponse.status === 204 ? null : reponse.json();
}

/**
 * Valeur d'un champ telle qu'on l'a tapée : Discogs renvoie les adresses
 * entourées de balises <a>, qu'il ne faut pas réécrire à l'enregistrement.
 */
function texteBrut(texte) {
  const corps = lireHtmlDiscogs(texte);
  corps.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
  return corps.textContent;
}

/**
 * Modifications faites sur cet appareil. Celles d'avant la dernière synchro
 * sont déjà dans data/collection.json : on les oublie.
 */
function modificationsEnAttente(dateSynchro) {
  const toutes = lireStockage(CLE_MODIFICATIONS, {});
  const restantes = {};
  for (const [instance, modif] of Object.entries(toutes)) {
    if (!dateSynchro || new Date(modif.quand) > new Date(dateSynchro)) restantes[instance] = modif;
  }
  ecrireStockage(CLE_MODIFICATIONS, restantes);
  return restantes;
}

/** Champs d'un exemplaire, modifications en attente comprises (un champ vidé disparaît). */
function appliquerModification(champs, modif) {
  if (!modif) return champs;
  const resultat = { ...champs, ...modif.champs };
  for (const [nom, valeur] of Object.entries(resultat)) {
    if (!String(valeur).trim()) delete resultat[nom];
  }
  return resultat;
}

/** Recalcule la page après une modification, en gardant les filtres choisis. */
function reconstruire() {
  editions = regrouperParEdition(infosCollection.disques || []);
  remplirFiltres();
  ecrireControles();
  afficher();
}

/** Liste de choix (Localisation, ma note). La valeur actuelle est gardée même si elle n'est plus proposée. */
function creerListe(choix, valeurActuelle) {
  const valeurs = [...choix];
  if (!valeurs.some(([valeur]) => valeur === valeurActuelle)) valeurs.push([valeurActuelle, valeurActuelle]);
  const liste = creer("select", {}, valeurs.map(([valeur, texte]) => creer("option", { value: valeur, texte })));
  liste.value = valeurActuelle;
  return liste;
}

/** Nombre de caractères tel que Discogs le compte (un emoji compte pour un). */
function longueurTexte(texte) {
  return [...texte].length;
}

/**
 * La zone de texte grandit avec son contenu : sur iPhone, on ne peut pas
 * l'agrandir à la main comme sur le Mac.
 */
function ajusterHauteur(zoneTexte) {
  zoneTexte.style.height = "auto";   // on la laisse d'abord revenir à sa hauteur minimale
  zoneTexte.style.height = (zoneTexte.scrollHeight + 2) + "px";
}

/** Texte grisé du champ manuel : « auto : 1958 (notes Discogs) — ou 1958, 1958-1961, à trouver ». */
function indicationAnneeAuto(edition) {
  const [annees, source] = edition.annees_enregistrement_auto || [];
  const formats = "1958, 1958-1961, 2003 & 2010 ou « à trouver »";
  return annees ? "auto : " + textePeriode(annees) + " (" + SOURCES_ANNEES[source] + ") — sinon " + formats
    : "aucune année trouvée automatiquement — " + formats;
}

/** Remplace la fiche par le formulaire de modification, rempli avec les valeurs lues sur Discogs. */
async function ouvrirEdition(edition) {
  const message = creer("p", { classe: "message-edition", texte: "Lecture des valeurs actuelles sur Discogs…" });
  const zone = creer("form", { classe: "edition" },
    creer("h2", { id: "fiche-titre", texte: edition.titre }),
    creer("p", { classe: "sous-titre", texte: (edition.artistes_principaux || []).join(", ") }),
    message
  );
  $("fiche-contenu").replaceChildren(zone);
  $("fiche").scrollTop = 0;

  // On relit Discogs plutôt que le JSON : les valeurs sont celles du moment,
  // y compris celles changées sur Discogs depuis la dernière synchro.
  let definitions, exemplaires;
  try {
    [definitions, exemplaires] = await Promise.all([
      appelerDiscogs(cheminCollection() + "/fields"),
      appelerDiscogs(cheminCollection() + "/releases/" + edition.release_id),
    ]);
  } catch (erreur) {
    message.textContent = erreur.message;
    zone.append(creer("button", { type: "button", classe: "bouton", texte: "Retour", surclic: () => ouvrirFiche(edition) }));
    return;
  }

  const champs = (definitions.fields || []).slice().sort((a, b) => a.position - b.position);
  const choixNotes = [["0", "Pas de note"], ...[1, 2, 3, 4, 5].map((n) => [String(n), etoiles(n)])];
  const saisies = [];   // { instance, champ, controle, avant } : un par champ de chaque exemplaire
  const blocs = (exemplaires.releases || []).map((instance, numero, liste) => {
    const valeurs = {};
    for (const note of instance.notes || []) valeurs[note.field_id] = texteBrut(note.value);

    const lignes = champs.map((champ) => {
      const avant = valeurs[champ.id] || "";
      const controle = champ.type === "dropdown"
        // Discogs refuse de vider une liste par l'API (« not a valid option », 422, constaté le 3/11/2026) :
        // « — » n'est proposé que tant que la liste est vide.
        ? creerListe([...(avant ? [] : [["", "—"]]), ...(champ.options || []).map((o) => [o, o])], avant)
        : creer("textarea", { rows: Math.max(champ.lines || 0, LIGNES_MIN_EDITION) });
      // Champ « Année d’enregistrement (manuelle) » : l'année trouvée automatiquement, en grisé.
      if (memeNom(champ.name, CHAMP_ANNEE_MANUELLE)) controle.placeholder = indicationAnneeAuto(edition);
      // Compteur sous les zones de texte : « 212 / 255 », en rouge au-delà de la limite de Discogs.
      const compteur = champ.type === "dropdown" ? null : creer("span", { classe: "compteur-caracteres" });
      if (compteur) {
        controle.value = avant;
        const compter = () => {
          const longueur = longueurTexte(controle.value);
          compteur.textContent = longueur + " / " + LONGUEUR_MAX_CHAMP;
          compteur.classList.toggle("trop-long", longueur > LONGUEUR_MAX_CHAMP);
        };
        controle.addEventListener("input", () => { ajusterHauteur(controle); compter(); });
        compter();
      }
      saisies.push({ instance, champ: { id: champ.id, nom: champ.name.trim() }, controle, avant });
      return creer("label", { classe: "champ-edition" }, creer("span", { texte: champ.name.trim() }), controle, compteur);
    });

    const avantNote = String(instance.rating || 0);
    const note = creerListe(choixNotes, avantNote);
    saisies.push({ instance, champ: null, controle: note, avant: avantNote });

    return creer("fieldset", {},
      liste.length > 1 ? creer("legend", { texte: "Exemplaire " + (numero + 1) }) : null,
      creer("label", { classe: "champ-edition" }, creer("span", { texte: "Ma note" }), note),
      lignes
    );
  });

  const enregistrer = creer("button", { type: "submit", classe: "bouton bouton-principal", texte: "Enregistrer sur Discogs" });
  message.textContent = "Liens externes : une adresse par ligne, avec un nom facultatif devant (« Diapason | https://… »).";
  zone.append(...blocs, message, creer("div", { classe: "boutons" },
    creer("button", { type: "button", classe: "bouton", texte: "Annuler", surclic: () => ouvrirFiche(edition) }),
    enregistrer
  ));
  zone.querySelectorAll("textarea").forEach(ajusterHauteur);   // un texte déjà long est affiché en entier

  zone.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    // Un texte trop long serait refusé par Discogs : on prévient avant d'envoyer quoi que ce soit.
    const tropLongs = saisies.filter((s) => s.champ && longueurTexte(s.controle.value) > LONGUEUR_MAX_CHAMP);
    if (tropLongs.length) {
      message.textContent = "Trop long pour Discogs (" + LONGUEUR_MAX_CHAMP + " caractères au plus) : "
        + [...new Set(tropLongs.map((s) => s.champ.nom))].join(", ") + ". Rien n'a été envoyé.";
      return;
    }
    enregistrer.disabled = true;
    message.textContent = "Enregistrement sur Discogs…";
    const toutes = lireStockage(CLE_MODIFICATIONS, {});
    let erreurEnvoi = null;
    let nbEnvoyes = 0;

    // Seuls les champs changés sont envoyés, un par un (c'est ainsi que Discogs les reçoit).
    for (const saisie of saisies) {
      const valeur = saisie.controle.value;
      if (valeur === saisie.avant) continue;
      const { instance } = saisie;
      const cheminExemplaire = cheminCollection() + "/folders/" + instance.folder_id + "/releases/"
        + edition.release_id + "/instances/" + instance.instance_id;
      try {
        if (saisie.champ) {
          await appelerDiscogs(cheminExemplaire + "/fields/" + saisie.champ.id,
            { method: "POST", body: JSON.stringify({ value: valeur }) });
        } else {
          await appelerDiscogs(cheminExemplaire, { method: "POST", body: JSON.stringify({ rating: Number(valeur) }) });
        }
      } catch (erreur) {
        erreurEnvoi = new Error((saisie.champ ? saisie.champ.nom : "Ma note") + " : " + erreur.message);
        break;
      }
      // On garde la modification sur cet appareil jusqu'à la prochaine synchro.
      const modif = toutes[instance.instance_id] || { champs: {} };
      modif.quand = new Date().toISOString();
      if (saisie.champ) modif.champs[saisie.champ.nom] = valeur;
      else modif.note = Number(valeur);
      toutes[instance.instance_id] = modif;
      saisie.avant = valeur;
      nbEnvoyes++;
    }

    ecrireStockage(CLE_MODIFICATIONS, toutes);
    modifications = toutes;
    if (nbEnvoyes) reconstruire();
    if (erreurEnvoi) {
      message.textContent = erreurEnvoi.message + (nbEnvoyes ? " Les " + nbEnvoyes + " premiers changements sont enregistrés." : "");
      enregistrer.disabled = false;
      return;
    }
    ouvrirFiche(editions.find((e) => e.release_id === edition.release_id) || edition);
  });
}

// ---------------------------------------------------------------------------
// Pistes favorites : un cœur par plage, enregistré dans le champ Discogs « Pistes favorites »
// du premier exemplaire (numéros de plages séparés par des virgules : « 1, 8 »).
// ---------------------------------------------------------------------------

/** ♡ / ♥ d'une plage. Cliquable seulement sur un appareil où le jeton Discogs est enregistré. */
function boutonFavori(plage, edition) {
  return coeur(edition, [plage.position], "Piste favorite");
}

/**
 * ♡ / ♥ d'une œuvre à mouvements (un concerto, une sonate) : plein quand tous ses mouvements sont
 * favoris ; un clic les ajoute tous (ou les retire tous). Seuls les mouvements sont enregistrés.
 */
function boutonFavoriGroupe(groupe, edition) {
  const positions = groupesDeLaMemeVersion(groupe, edition)
    .flatMap((g) => toutesLesPlages(g.sous_plages).map(({ plage }) => plage.position)).filter(Boolean);
  return positions.length ? coeur(edition, positions, "Tous les mouvements en favoris") : creer("span");
}

/**
 * Le groupe Discogs, avec ceux qui le prolongent sur le disque voisin : Discogs coupe parfois une œuvre
 * en deux groupes, un par CD (Ciccolini, Harmonies poétiques et religieuses : parties 1 à 9 au CD 40,
 * « (Suite) » avec la partie 10 au CD 41). Ils partagent alors un même cœur. Conditions : groupes qui se
 * suivent dans la tracklist, sur deux disques différents, avec le même titre Discogs (« (Suite) » mis à part :
 * pas Gloria + Credo de la Messe en si, ni deux numéros de La Flûte enchantée), toutes leurs plages reliées
 * à la même œuvre MusicBrainz, et aucune partie répétée (sinon ce sont deux enregistrements différents).
 */
/** « Deuxième Année : L'Italie (Suite) » -> « deuxiemeanneelitalie » : pour comparer deux titres de groupes. */
function titreSansSuite(titre) {
  return normaliser(titre).replace(/\((suite|cont(inued|\.)?|fin)\)/g, "").replace(/[^a-z0-9]/g, "");
}

function groupesDeLaMemeVersion(groupe, edition) {
  const liste = (edition.plages || []).filter((p) => p.type !== "intertitre");
  const rang = liste.indexOf(groupe);
  const plagesDu = (g) => toutesLesPlages(g && g.sous_plages).map(({ plage }) => plage);
  // L'œuvre MusicBrainz commune à toutes les plages du groupe, ou null.
  const oeuvreDu = (g) => {
    const ids = new Set(plagesDu(g).map((p) => (p.oeuvre ? oeuvreDeReference(p.oeuvre).id : null)));
    return ids.size === 1 && !ids.has(null) ? [...ids][0] : null;
  };
  const oeuvre = oeuvreDu(groupe);
  if (rang < 0 || !oeuvre) return [groupe];
  const disqueDu = (g, dernier) => {
    const plages = plagesDu(g);
    return disqueDeLaPosition(plages[dernier ? plages.length - 1 : 0].position);
  };
  const vues = new Set(plagesDu(groupe).map((p) => p.oeuvre.id));
  const prolonge = (avant, apres) => {
    if (!avant || !apres || !plagesDu(apres).length || !plagesDu(avant).length || oeuvreDu(apres) !== oeuvre
      || oeuvreDu(avant) !== oeuvre) return false;
    if (titreSansSuite(avant.titre) !== titreSansSuite(apres.titre)) return false;
    const premierDisque = disqueDu(avant, true), secondDisque = disqueDu(apres, false);
    return premierDisque && secondDisque && premierDisque !== secondDisque;
  };
  const ajouter = (g) => {
    const parties = plagesDu(g).map((p) => p.oeuvre.id);
    if (parties.some((id) => vues.has(id))) return false;   // partie répétée : un autre enregistrement
    parties.forEach((id) => vues.add(id));
    return true;
  };
  const groupes = [groupe];
  for (let i = rang - 1; i >= 0 && prolonge(liste[i], liste[i + 1]) && ajouter(liste[i]); i--) groupes.unshift(liste[i]);
  for (let i = rang + 1; i < liste.length && prolonge(liste[i - 1], liste[i]) && ajouter(liste[i]); i++) groupes.push(liste[i]);
  return groupes;
}

/** Cœur pour une ou plusieurs positions de plages : plein si elles sont toutes favorites. */
function coeur(edition, positions, titreFixe) {
  const tous = (favoris) => positions.every((p) => favoris.has(p));
  if (!jeton()) {
    return tous(edition.favoris) ? creer("span", { classe: "favori actif", texte: "♥", title: titreFixe }) : creer("span");
  }
  const bouton = creer("button", { type: "button", classe: "favori", "data-positions": positions.join("|") });
  const montrer = (oui) => montrerFavori(bouton, oui, positions.length > 1);
  montrer(tous(edition.favoris));
  bouton.addEventListener("click", async () => {
    const voulu = !bouton.classList.contains("actif");
    montrer(voulu);              // réponse immédiate à l'écran…
    bouton.disabled = true;
    try {
      const favoris = await basculerFavori(edition, positions, voulu);
      // Discogs a pu avoir d'autres plages favorites (ajoutées sur un autre appareil) : tous les cœurs suivent,
      // ceux des plages comme ceux des œuvres.
      for (const autre of document.querySelectorAll("#fiche-contenu .favori[data-positions]")) {
        const liste = autre.dataset.positions.split("|");
        montrerFavori(autre, liste.every((p) => favoris.has(p)), liste.length > 1);
      }
    } catch (erreur) {
      montrer(!voulu);           // … annulée si Discogs refuse
      window.alert("Pistes favorites : " + erreur.message);
    }
    bouton.disabled = false;
  });
  return bouton;
}

function montrerFavori(bouton, oui, groupe = false) {
  bouton.textContent = oui ? "♥" : "♡";
  bouton.classList.toggle("actif", oui);
  bouton.title = groupe
    ? (oui ? "Retirer tous les mouvements des pistes favorites" : "Ajouter tous les mouvements aux pistes favorites")
    : (oui ? "Retirer des pistes favorites" : "Ajouter aux pistes favorites");
  bouton.setAttribute("aria-label", bouton.title);
}

let definitionsChamps = null;   // champs personnalisés Discogs, lus une fois par session

/** Ajoute ou retire des plages (une liste de positions) du champ « Pistes favorites » sur Discogs, puis met la page à jour. */
async function basculerFavori(edition, aChanger, ajouter) {
  const { champ, instance, valeurActuelle } = await lireChampDiscogs(edition, CHAMP_FAVORIS);
  const positions = new Set(lirePositions(valeurActuelle));
  for (const position of aChanger) {
    if (ajouter) positions.add(position);
    else positions.delete(position);
  }
  // Rangées dans l'ordre du disque ; une position inconnue de la tracklist reste, à la fin.
  const ordre = toutesLesPlages(edition.plages).map(({ plage }) => plage.position);
  const valeur = [...positions]
    .sort((a, b) => (ordre.indexOf(a) + 1 || 1e6) - (ordre.indexOf(b) + 1 || 1e6))
    .join(", ");
  if (longueurTexte(valeur) > LONGUEUR_MAX_CHAMP) throw new Error("trop de plages pour un champ Discogs (" + LONGUEUR_MAX_CHAMP + " caractères).");

  await ecrireChampDiscogs(edition, champ, instance, valeur);
  // La fiche ouverte garde son objet : on met à jour ses favoris pour les cœurs suivants.
  edition.favoris = new Set(lirePositions(valeur));
  mettreAJourCoeursDeLaFiche();
  return edition.favoris;
}

/**
 * Relit sur Discogs un champ personnalisé du premier exemplaire d'une édition : la valeur du moment,
 * même si elle a changé depuis la synchro. Renvoie { champ, instance, valeurActuelle }.
 */
async function lireChampDiscogs(edition, nomChamp) {
  const [definitions, exemplaires] = await Promise.all([
    definitionsChamps || appelerDiscogs(cheminCollection() + "/fields"),
    appelerDiscogs(cheminCollection() + "/releases/" + edition.release_id),
  ]);
  definitionsChamps = definitions;
  const champ = (definitions.fields || []).find((c) => memeNom(c.name, nomChamp));
  if (!champ) throw new Error("le champ « " + nomChamp + " » n'existe pas dans tes Custom Fields Discogs.");
  // Le premier exemplaire de l'édition (celui de la fiche, sinon le premier rendu par Discogs).
  const liste = exemplaires.releases || [];
  const instance = liste.find((i) => i.instance_id === edition.exemplaires[0].instance_id) || liste[0];
  if (!instance) throw new Error("exemplaire introuvable sur Discogs.");
  const note = (instance.notes || []).find((n) => n.field_id === champ.id);
  return { champ, instance, valeurActuelle: note ? texteBrut(note.value) : "" };
}

/** Écrit la valeur d'un champ sur Discogs, la garde sur cet appareil jusqu'à la synchro, puis recalcule la page. */
async function ecrireChampDiscogs(edition, champ, instance, valeur) {
  await appelerDiscogs(cheminCollection() + "/folders/" + instance.folder_id + "/releases/" + edition.release_id
    + "/instances/" + instance.instance_id + "/fields/" + champ.id,
    { method: "POST", body: JSON.stringify({ value: valeur }) });

  // Gardée sur cet appareil jusqu'à la prochaine synchro, comme les autres modifications.
  // Rangée sous le nom du champ tel que la synchro l'écrit (celui de Discogs).
  const toutes = lireStockage(CLE_MODIFICATIONS, {});
  const modif = toutes[instance.instance_id] || { champs: {} };
  modif.quand = new Date().toISOString();
  modif.champs[champ.name.trim()] = valeur;
  toutes[instance.instance_id] = modif;
  ecrireStockage(CLE_MODIFICATIONS, toutes);
  modifications = toutes;
  reconstruire();
}

// ---------------------------------------------------------------------------
// Statut : un bouton par choix de la liste Discogs « Statut » (🎧 À écouter, ★ Favori…),
// enregistré sur le premier exemplaire. Un clic sur le bouton actif remet « Aucun ».
// ---------------------------------------------------------------------------

function libelleStatut(statut) {
  const repere = repereStatut(statut);
  return repere ? repere + " " + statut : statut;
}

function boutonsStatut(edition) {
  const boutons = optionsStatut().map((statut) => {
    const bouton = creer("button", { type: "button", classe: "bouton bouton-petit bouton-statut", texte: libelleStatut(statut) });
    bouton.dataset.statut = statut;
    return bouton;
  });
  const montrer = (statut) => {
    for (const bouton of boutons) {
      const actif = memeNom(bouton.dataset.statut, statut);
      bouton.classList.toggle("actif", actif);
      bouton.setAttribute("aria-pressed", actif ? "true" : "false");
      bouton.title = actif ? "Retirer « " + bouton.dataset.statut + " »" : "Marquer « " + bouton.dataset.statut + " »";
    }
  };
  montrer(edition.statut);
  for (const bouton of boutons) {
    bouton.addEventListener("click", async () => {
      const avant = edition.statut;
      const voulu = memeNom(bouton.dataset.statut, avant) ? "" : bouton.dataset.statut;
      montrer(voulu);            // réponse immédiate à l'écran…
      boutons.forEach((b) => { b.disabled = true; });
      try {
        await changerStatut(edition, voulu);
      } catch (erreur) {
        montrer(avant);          // … annulée si Discogs refuse
        window.alert("Statut : " + erreur.message);
      }
      boutons.forEach((b) => { b.disabled = false; });
    });
  }
  return boutons;
}

/** Écrit le statut voulu (ou « Aucun » pour "") dans le champ « Statut » du premier exemplaire. */
async function changerStatut(edition, statut) {
  const resultat = await lireChampDiscogs(edition, CHAMP_STATUT);
  const options = resultat.champ.options || [];
  // La valeur écrite est l'option telle qu'elle est écrite sur Discogs (Discogs n'accepte que ses options).
  const option = options.find((o) => memeNom(o, statut || STATUT_NEUTRE));
  if (!option) {
    throw new Error("l'option « " + (statut || STATUT_NEUTRE) + " » n'existe pas dans la liste « " + CHAMP_STATUT + " » sur Discogs.");
  }
  await ecrireChampDiscogs(edition, resultat.champ, resultat.instance, option);
  edition.statut = statut;       // la fiche ouverte garde son objet
}

// ---------------------------------------------------------------------------
// Grande photo : interrupteur « Grande photo : Discogs » en fin de fiche, enregistré dans le
// champ liste Discogs « Photo principale » (« Discogs » ou « Automatique » : l'API ne sait pas vider une liste).
// ---------------------------------------------------------------------------

function interrupteurPhoto(edition) {
  const bouton = creer("button", { type: "button", classe: "bouton bouton-petit bouton-statut", texte: "Grande photo : Discogs" });
  const montrer = (oui) => {
    bouton.classList.toggle("actif", oui);
    bouton.setAttribute("aria-pressed", oui ? "true" : "false");
    bouton.title = oui ? "Revenir à la photo MusicBrainz en grand" : "Afficher la photo Discogs en grand";
  };
  const remplacerPhotos = () => {
    const ancien = $("fiche").querySelector(".fiche-images");
    const nouveau = blocPhotos(edition);
    ancien.replaceWith(nouveau);
    nouveau.querySelectorAll(".vignettes").forEach((bloc) => bloc.ajuster && bloc.ajuster());
  };
  montrer(edition.photoDiscogs);
  bouton.addEventListener("click", async () => {
    const avant = edition.photoDiscogs;
    const voulu = !avant;
    montrer(voulu);
    bouton.disabled = true;
    try {
      const { champ, instance } = await lireChampDiscogs(edition, CHAMP_PHOTO);
      const option = (champ.options || []).find((o) => memeNom(o, voulu ? PHOTO_DISCOGS : PHOTO_AUTOMATIQUE));
      if (!option) {
        throw new Error("l'option « " + (voulu ? PHOTO_DISCOGS : PHOTO_AUTOMATIQUE) + " » n'existe pas dans la liste « "
          + CHAMP_PHOTO + " » sur Discogs.");
      }
      await ecrireChampDiscogs(edition, champ, instance, option);
      edition.photoDiscogs = voulu;   // la fiche ouverte garde son objet
      remplacerPhotos();
    } catch (erreur) {
      montrer(avant);
      window.alert("Grande photo : " + erreur.message);
    }
    bouton.disabled = false;
  });
  return bouton;
}

/** Réglage du jeton sur cet appareil : on le vérifie auprès de Discogs avant de le garder. */
function brancherReglageJeton() {
  const boite = $("reglage-jeton");
  const saisie = $("jeton-saisie");
  const etatJeton = $("jeton-etat");
  const decrire = () => {
    // Le rappel « Ne pas changer sur Discogs » ne concerne que les appareils qui peuvent modifier.
    $("rappel-discogs").hidden = !jeton();
    etatJeton.textContent = jeton()
      ? "Un jeton est enregistré sur cet appareil : le bouton « Modifier mes Custom Fields Discogs » apparaît dans les fiches."
      : "Aucun jeton sur cet appareil : la page est en lecture seule.";
    montrerSaisieJeton($("formulaire-jeton"), Boolean(jeton()));
  };

  $("ouvrir-jeton").addEventListener("click", () => {
    $("filtres").classList.remove("ouvert");   // sur téléphone, on referme le panneau des filtres
    saisie.value = "";
    decrire();
    boite.showModal();
  });
  $("jeton-fermer").addEventListener("click", () => boite.close());
  // Aide de la recherche : bouton « ? » de l'en-tête (ceux de la fiche et de l'onglet Œuvres sont créés avec eux).
  document.querySelectorAll("[data-aide-recherche]").forEach((b) => b.addEventListener("click", () => $("aide-recherche").showModal()));
  $("aide-fermer").addEventListener("click", () => $("aide-recherche").close());
  $("aide-recherche").addEventListener("click", (e) => { if (e.target === $("aide-recherche")) $("aide-recherche").close(); });
  $("jeton-effacer").addEventListener("click", () => {
    ecrireStockage(CLE_JETON, null);
    decrire();
  });
  $("formulaire-jeton").addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    const essai = saisie.value.trim();
    if (!essai) return;
    etatJeton.textContent = "Vérification auprès de Discogs…";
    try {
      const identite = await appelerDiscogs("/oauth/identity", {}, essai);
      if (identite.username !== infosCollection.utilisateur) {
        etatJeton.textContent = "Ce jeton est celui de « " + identite.username + " », pas de " + infosCollection.utilisateur + ".";
        return;
      }
    } catch (erreur) {
      etatJeton.textContent = erreur.message;
      return;
    }
    if (!ecrireStockage(CLE_JETON, essai)) {
      etatJeton.textContent = "Ce navigateur refuse de garder le jeton (navigation privée ?).";
      return;
    }
    saisie.value = "";
    decrire();
  });
}

// ---------------------------------------------------------------------------
// Branchement des événements
// ---------------------------------------------------------------------------

function brancherEvenements() {
  // Recherche : on attend une pause dans la frappe (DELAI_RECHERCHE) avant de recalculer ;
  // la touche Entrée lance la recherche tout de suite.
  let minuterie = null;
  const lancer = () => { clearTimeout(minuterie); lireControles(); afficher(); };
  $("recherche").addEventListener("input", () => {
    clearTimeout(minuterie);
    minuterie = setTimeout(lancer, DELAI_RECHERCHE);
  });
  $("recherche").addEventListener("keydown", (e) => { if (e.key === "Enter") lancer(); });
  $("recherche").addEventListener("efface", lancer);

  for (const id of ["role-recherche", "tri", "filtre-categorie", "filtre-genre", "filtre-style", "filtre-format",
                    "filtre-label", "filtre-annee-min", "filtre-annee-max", "filtre-enreg-min", "filtre-enreg-max", "filtre-localisation", "filtre-double",
                    "filtre-notes", "filtre-musicbrainz", "filtre-oeuvres", "filtre-oeuvres-incompletes", "filtre-favoris",
                    "filtre-ecoute", "filtre-statut", "filtre-enregistrement"]) {
    $(id).addEventListener("change", () => { lireControles(); afficher(); });
  }
  $("filtre-label").addEventListener("input", () => { lireControles(); afficher(); });

  for (const id of ["effacer-filtres", "effacer-filtres-haut", "effacer-filtres-entete"]) {
    $(id).addEventListener("click", () => {
      Object.assign(etat, FILTRES_SEULS_VIDES);
      ecrireControles();
      afficher();
    });
  }

  document.querySelectorAll(".onglet").forEach((bouton) => bouton.addEventListener("click", () => {
    etat.vue = bouton.dataset.vue;   // « Stats & Index » : toujours les statistiques d'abord
    if (etat.vue === "hasard") tirage = null;   // chaque ouverture de l'onglet = un nouveau tirage
    if (etat.vue === "oeuvres") ongletOeuvres.compositeur = null;   // l'onglet montre de nouveau tous les compositeurs
    afficher();
    window.scrollTo({ top: 0 });
  }));
  // Fenêtre redimensionnée : même tirage, seul le nombre de disques montrés s'adapte.
  window.addEventListener("resize", ajusterHasard);

  // Panneau des filtres sur téléphone
  $("ouvrir-filtres").addEventListener("click", () => $("filtres").classList.add("ouvert"));
  for (const id of ["fermer-filtres", "fermer-filtres-bas"]) {
    $(id).addEventListener("click", () => $("filtres").classList.remove("ouvert"));
  }
  document.querySelector(".contenu").addEventListener("click", () => $("filtres").classList.remove("ouvert"));

  // Fiche : bouton de fermeture, et clic sur le fond sombre autour
  $("fermer-fiche").addEventListener("click", () => $("fiche").close());
  $("fiche").addEventListener("click", (evenement) => {
    if (evenement.target === $("fiche")) $("fiche").close();
  });
}

// ---------------------------------------------------------------------------
// Démarrage
// ---------------------------------------------------------------------------

brancherEvenements();
brancherVisionneuse();
// L'en-tête change de hauteur selon la largeur de l'écran (une ou deux lignes).
new ResizeObserver(noterHauteurEntete).observe(document.querySelector(".entete"));
brancherReglageJeton();
brancherReglageJetonGithub();
for (const id of ["recherche", "filtre-label"]) ajouterCroix($(id));
$("rappel-discogs").hidden = !jeton();   // rappel visible seulement avec un jeton
chargerCollection();

// Application installable (PWA) : le service worker n'est actif qu'en https,
// donc une fois le site en ligne sur GitHub Pages (étape 3), pas en test local.
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("service-worker.js").then((inscription) => {
    // Sur iPhone, l'app de l'écran d'accueil est souvent reprise là où on l'avait
    // laissée, sans être relancée : à chaque retour, on demande s'il y a du nouveau.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") inscription.update();
    });
  });

  // Quand une nouvelle version prend le relais, on recharge la page pour l'afficher.
  // Pas au tout premier lancement (rien à remplacer), et pas en pleine fiche :
  // on attend qu'elle soit fermée, pour ne pas perdre une modification en cours.
  let dejaControlee = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!dejaControlee) {
      dejaControlee = true;
      return;
    }
    if ($("fiche").open) $("fiche").addEventListener("close", () => location.reload(), { once: true });
    else location.reload();
  });
}
