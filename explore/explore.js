/* Graph of the Explore page of the Digital Reference website
   (explore/viewer.html, which explore.html shows in a frame).

   The viewer comes from the self-contained page exported by the Digital
   Reference Observatory. Its French names and comments are kept so that it
   can be compared with later exports; what the website adds or changes is
   marked "DR site". live_load.js loads the current DR Turtle ontology;
   layout.js supplies layout and palette hints only. */

/* DR site: live_load.js starts this viewer only after the current ontology
   has been fetched and transformed successfully. */
const etat = document.getElementById("etat");
const S = window.DR_SCENE;
if (!S) {
  etat.textContent = "The graph could not be loaded. Please reload the page.";
  etat.classList.add("erreur");
  throw new Error("explore/scene.js did not load");
}
// DR site: the loading notice stays until the first view is shown (cf. ouvrirLaVue)
/* DR site: the words of the page, in English (the export carries them in a
   "mots" block). */
const M = {
  lang: "en",
  zeroSingulier: false,
  mots: {
    noMatch: "No class, property, lobe or module by that name",
    fullscreen: "Full screen",
    fullscreenExit: "Exit full screen",
    pin: "Pin",
    unpin: "Unpin",
    pinHint: "Keep this class where it is",
    unpinHint: "Hand this class back to the simulation",
    importedFrom: "imported from {source}",
    firstN: "The first {n}:",
    help2d: "Drag to move · scroll to zoom · click a lobe, class or property",
    help3d: "Drag to move · right-drag to turn · scroll to zoom · click a lobe, class or property",
    helpTouch: "Drag to move · pinch to zoom · tap a class",
    back: "Back to {name}",
    subclassOf: "Subclass of",
    subclasses_one: "{n} subclass",
    subclasses_other: "{n} subclasses",
    outgoing_one: "{n} outgoing relation",
    outgoing_other: "{n} outgoing relations",
    incoming_one: "{n} incoming relation",
    incoming_other: "{n} incoming relations",
    pins_one: "{n} pinned",
    pins_other: "{n} pinned",
    instances_one: "{n} individual",
    instances_other: "{n} individuals",
    attributes_one: "{n} attribute",
    attributes_other: "{n} attributes",
    relations_one: "{n} relation",
    relations_other: "{n} relations",
    offPage_one: "and {n} relation to classes not on this page",
    offPage_other: "and {n} relations to classes not on this page",
    classes_one: "{n} class",
    classes_other: "{n} classes",
  },
};
function dire(cle, vars) {
  const modele = M.mots[cle] || cle;
  return vars ? modele.replace(/\{(\w+)\}/g, (tout, nom) => (nom in vars ? String(vars[nom]) : tout)) : modele;
}
/* Le pluriel suit la règle de la langue, recopiée de l'application : le
   français garde le singulier à zéro (« 0 épingle »), l'anglais et
   l'allemand non. Le paramètre ne s'appelle pas « n » : le banc prend
   tout ce qui se lit sur une variable de ce nom pour un champ de nœud. */
function direN(base, combien) {
  const un = combien === 1 || (combien === 0 && M.zeroSingulier);
  return dire(base + (un ? "_one" : "_other"), { n: combien.toLocaleString(M.lang) });
}
const parId = new Map(S.noeuds.map((n) => [n.id, n]));
const propriétésParId = new Map((S.propriétés || []).map((p) => [p.id, p]));
const hote = document.getElementById("toile");
const couche = document.getElementById("noms");
const mouvementRéduit = window.matchMedia("(prefers-reduced-motion: reduce)");
const boutonExplosion = document.getElementById("explosion");

const panneau = document.getElementById("fiche");
const corps = document.getElementById("fiche-corps");

/* Les arêtes sont redonnées PAR IDENTIFIANT à chaque montage : les deux
   moteurs remplacent source et target par les objets nœuds, et rendre à
   l'autre un lien déjà résolu par le premier finit mal. */
const liensBruts = S.liens.map((l) => Object.assign({}, l, {
  source: typeof l.source === "object" ? l.source.id : l.source,
  target: typeof l.target === "object" ? l.target.id : l.target,
}));

/* ==================================================================
   LES DEUX THÈMES.

   Une page déposée dans un site sombre doit pouvoir passer en sombre.
   Un thème n'est pas qu'un fond : l'encre des noms, celle des relations,
   le halo qui les détoure et la PALETTE des classes changent ensemble —
   une teinte catégorielle faite pour du papier se noie sur du noir.

   Rien n'est recalculé ici : les deux jeux sont arrivés tout faits dans
   la scène (l'application est seule à savoir comment elle colore, et
   emporter sa palette aurait fait deux vérités). Le second peut manquer
   — une vieille page, une figure sans palette : l'interrupteur
   disparaît alors, plutôt que de mener à une page illisible.

   Le CSS, lui, ne connaît que des variables : basculer revient à poser
   un attribut sur la racine, et tout le décor suit d'un coup. ======== */
const THEME_A = {
  fond: S.fond, sombre: S.sombre, encre: S.encre,
  encreLien: S.encreLien, halo: S.halo, second: false,
};
const THEME_B = S.autre
  ? {
      fond: S.autre.fond, sombre: S.autre.sombre, encre: S.autre.encre,
      encreLien: S.autre.encreLien, halo: S.autre.halo, second: true,
    }
  : null;
var TH = THEME_A;
/* La couleur d'un nœud ou d'un trait DANS LE THÈME COURANT. Les objets
   portent celle du thème d'origine et, s'il a été emporté, celle de
   l'autre ; à défaut on garde la première — une teinte un peu fausse
   vaut mieux qu'un disque invisible. */
const couleurN = (n) => (TH.second && n.couleur2 ? n.couleur2 : n.couleur);
const couleurL = (l) => (TH.second && l.couleur2 ? l.couleur2 : l.couleur);

/* ==================================================================
   CE QUE LA SÉLECTION ÉTEINT.

   Choisir une classe, dans l'application, voile tout ce qui ne la touche
   pas : c'est ce qui rend une sélection lisible au milieu de mille
   disques, et sans cela la fiche parle d'une classe qu'on ne retrouve
   pas dans le nuage. La page exportée fait de même, à la même opacité.

   Le voisinage est calculé UNE fois : à chaque image, la question « ce
   nœud touche-t-il le choisi ? » se pose autant de fois qu'il y a de
   disques. ========================================================= */
const voisinage = new Map();
for (const l of liensBruts) {
  if (!voisinage.has(l.source)) voisinage.set(l.source, new Set());
  if (!voisinage.has(l.target)) voisinage.set(l.target, new Set());
  voisinage.get(l.source).add(l.target);
  voisinage.get(l.target).add(l.source);
}
const OPACITE_VOILE = 0.14;
/* DR site: the lobe or module chosen in the left panel, as
   { type: "lobe" | "module", name, members: Set of class ids }. Without a
   class chosen, it dims every class outside it, and every relation that
   does not stay inside it. */
let selectedGroup = null;
/* DR site: whether the right panel shows the chosen lobe or module (and not a class). */
let groupCardShown = false;
function voiléN(id) {
  if (!choisi) return selectedGroup ? !selectedGroup.members.has(id) : false;
  if (id === choisi) return false;
  const v = voisinage.get(choisi);
  return !(v && v.has(id));
}
function voiléL(l) {
  const a = typeof l.source === "object" ? l.source.id : l.source;
  const b = typeof l.target === "object" ? l.target.id : l.target;
  if (!choisi) return selectedGroup ? !(selectedGroup.members.has(a) && selectedGroup.members.has(b)) : false;
  return a !== choisi && b !== choisi;
}
let propriétésVisibles = true;
const lienDePropriété = (l) => l.genre === "property" || l.genre === "restriction" || l.genre === "induced";

/* ==================================================================
   LES ÉPINGLES, LE TEMPS DE LA PAGE.

   Épingler, c'est dire « celle-ci reste là » : on écarte le voisinage
   pour lire un amas, et l'on veut que ce qu'on vient de dégager ne soit
   pas ravalé par la simulation dès qu'on lâche.

   La mémoire ne va pas plus loin que l'onglet : pas de stockage, pas de
   fichier réécrit — recharger rend la page telle qu'elle a été envoyée.
   C'est voulu, et c'est ce qui permet d'essayer sans rien abîmer.

   Les positions FIXÉES sont posées sur les objets nœuds eux-mêmes, qui
   survivent au changement de vue : une classe épinglée à plat l'est
   encore en volume. ================================================ */
const épinglés = new Set();
function basculerÉpingle(id) {
  const n = parId.get(id);
  if (!n) return;
  if (vue && vue.libérerPourInteragir) vue.libérerPourInteragir(n);
  if (épinglés.has(id)) {
    épinglés.delete(id);
    n.fx = null; n.fy = null; n.fz = null;
    donnerDeLEnergie(2000); // le voisinage se referme sur la place libérée
  } else {
    épinglés.add(id);
    n.fx = n.x; n.fy = n.y; n.fz = n.z;
  }
  majÉpingles();
}
/* À l'ouverture d'une vue : ce qui était épinglé le reste, à la place
   qu'il occupe MAINTENANT (et non celle d'alors : entre-temps la
   physique a pu tourner). */
function reposerLesÉpingles() {
  for (const id of épinglés) {
    const n = parId.get(id);
    if (!n) continue;
    n.fx = n.x; n.fy = n.y; n.fz = n.z;
  }
}

/* ==================================================================
   LA FICHE D'UNE CLASSE.

   Une page où l'on ne peut que regarder n'est qu'une image qui bouge.
   Dans l'application, cliquer une classe ouvre un panneau : son nom
   court, son module, sa définition, ses attributs, ses voisines — et
   c'est là qu'on APPREND quelque chose. La page exportée porte le même
   panneau, avec les mêmes données, emportées dans la scène.

   TOUT EST ÉCRIT PAR textContent, jamais par innerHTML : ce qui
   s'affiche ici sort d'une ontologie, c'est-à-dire d'un fichier que
   quelqu'un d'autre a écrit. Une définition contenant une balise doit
   se lire comme du texte, et non s'exécuter chez le destinataire de la
   page.

   La classe ouverte est retenue AU-DESSUS des deux vues : on garde sa
   fiche en basculant de 2D en 3D, comme dans l'application. ========= */
var choisi = null;
let propriétéChoisie = null;

function bloc(balise, classe, texte) {
  const el = document.createElement(balise);
  if (classe) el.className = classe;
  if (texte !== undefined && texte !== null) el.textContent = texte;
  return el;
}

/* Les voisines se lisent sur les arêtes BRUTES : leurs extrémités y sont
   encore des identifiants, quelle que soit la vue montée — les deux
   moteurs remplacent les leurs par des objets. */
const PLAFOND_VOISINES = 80;
function voisinesDe(id) {
  const out = [];
  for (const l of liensBruts) {
    if (l.source === id) out.push({ sortant: true, rel: l.rel || "", autre: l.target, genre: l.genre });
    else if (l.target === id) out.push({ sortant: false, rel: l.rel || "", autre: l.source, genre: l.genre });
  }
  /* Rangées par relation puis par nom, et plafonnées à quatre-vingts :
     les deux règles du panneau de l'application. Un pôle d'ontologie en
     porte trois cents, et une liste de trois cents boutons n'est pas une
     fiche — c'est un mur qu'on referme. */
  const nom = (v) => { const o = parId.get(v.autre); return o ? o.label : v.autre; };
  out.sort((a, b) => a.rel.localeCompare(b.rel) || nom(a).localeCompare(nom(b)));
  return out;
}

/* DR site: the parents of each class (its subClassOf relations), and the
   line of first parents up to a root, eight levels at most. */
const parentsDe = new Map();
for (const l of liensBruts) {
  if (l.genre !== "subclass" || l.source === l.target || !parId.has(l.target)) continue;
  if (!parentsDe.has(l.source)) parentsDe.set(l.source, []);
  parentsDe.get(l.source).push(l.target);
}
for (const parents of parentsDe.values()) {
  parents.sort((a, b) => parId.get(a).label.localeCompare(parId.get(b).label));
}
function cheminDesParents(id) {
  const chemin = [];
  const vus = new Set([id]);
  let courant = id;
  while (chemin.length < 8) {
    const parent = (parentsDe.get(courant) || []).find((p) => !vus.has(p));
    if (!parent) break;
    vus.add(parent);
    chemin.unshift(parent);
    courant = parent;
  }
  return chemin;
}

/* DR site: THE WAY BACK. The classes, lobes and modules opened one from
   another are remembered (by their address), and the card offers to go
   back to the previous one, as a browser does with pages. The trail starts
   again when everything is closed. */
const pasPrécédents = [];
let enRetour = false;
function noterLePas() {
  if (enRetour) return;
  const ici = adresseDuChoix();
  if (ici && pasPrécédents[pasPrécédents.length - 1] !== ici) pasPrécédents.push(ici);
  if (pasPrécédents.length > 60) pasPrécédents.shift();
}
function boutonRetour() {
  const ici = adresseDuChoix();
  while (pasPrécédents.length && pasPrécédents[pasPrécédents.length - 1] === ici) pasPrécédents.pop();
  const là = pasPrécédents[pasPrécédents.length - 1];
  const nom = là && nomDeLAdresse(là);
  if (!nom) return null;
  const b = bloc("button", "retour", "‹ " + dire("back", { name: nom }));
  b.type = "button";
  b.addEventListener("click", () => {
    pasPrécédents.pop();
    enRetour = true;
    try {
      appliquerLAdresse("#" + là, false);
    } finally {
      enRetour = false;
    }
  });
  return b;
}

// DR site: a row of the card that opens another class
function ligneVoisine(v, façon) {
  const b = bloc("button", "voisine");
  b.type = "button";
  const autre = parId.get(v.autre);
  const nom = autre ? autre.label : v.autre;
  /* L'espace est DANS le span, comme dans l'application : deux
     éléments collés faisaient lire « ←produit » d'un seul mot. */
  if (façon === "sortant") {
    b.appendChild(bloc("span", "voisine-rel", (v.rel || "") + " → "));
    b.appendChild(document.createTextNode(nom));
  } else if (façon === "entrant") {
    b.appendChild(document.createTextNode(nom));
    b.appendChild(bloc("span", "voisine-rel", " → " + (v.rel || "")));
  } else {
    const p = bloc("span", "pastille");
    if (autre) p.style.background = couleurN(autre);
    b.appendChild(p);
    b.appendChild(document.createTextNode(nom));
  }
  b.addEventListener("click", () => { montrerFiche(v.autre); viserChoisi(); });
  return b;
}

// DR site: a long definition is folded to a few lines, so that the relations stay near; the rest is one click away
function ajouterDéfinition(texte) {
  const p = bloc("p", "def", texte);
  corps.appendChild(p);
  if (texte.length <= 320) return;
  p.classList.add("replie");
  const plus = bloc("button", "plus", "Show more");
  plus.type = "button";
  plus.addEventListener("click", () => {
    plus.textContent = p.classList.toggle("replie") ? "Show more" : "Show less";
  });
  corps.appendChild(plus);
}

function rhabillerTout() {
  if (vue && vue.rhabiller) vue.rhabiller();
}

function montrerFiche(id) {
  propriétéChoisie = null;
  const n = id ? parId.get(id) : null;
  if (n && id !== choisi) noterLePas();
  choisi = n ? id : null;
  rhabillerTout();
  if (!n) {
    /* DR site: closing a class comes back to the chosen lobe or module. */
    if (!selectedGroup) {
      panneau.hidden = true;
      pasPrécédents.length = 0;
    } else if (!groupCardShown) showGroupCard();
    écrireLAdresse();
    return;
  }
  groupCardShown = false;

  corps.textContent = "";
  const retour = boutonRetour();
  if (retour) corps.appendChild(retour);
  /* DR site: where the class sits in the hierarchy, from its root down to
     its parent; a click opens a level. */
  const chemin = cheminDesParents(id);
  if (chemin.length) {
    const ligne = bloc("div", "chemin");
    if (chemin.length > 4) ligne.appendChild(document.createTextNode("… › "));
    for (const parent of chemin.slice(-4)) {
      const b = bloc("button", "lien-classe", parId.get(parent).label);
      b.type = "button";
      b.addEventListener("click", () => { montrerFiche(parent); viserChoisi(); });
      ligne.appendChild(b);
      ligne.appendChild(document.createTextNode(" › "));
    }
    corps.appendChild(ligne);
  }
  corps.appendChild(bloc("h2", null, n.label));
  if (n.curie) {
    const c = bloc("div", "curie", n.curie);
    c.title = n.id; // l'identifiant entier, au survol
    corps.appendChild(c);
  }
  if (n.module || (n.lobes && n.lobes.length)) {
    const rang = bloc("div", "badges");
    /* DR site: the module and the lobes are buttons that choose them. */
    if (n.module) {
      const b = groupBadge("module", n.module);
      const pastille = bloc("span", "pastille");
      pastille.style.background = n.couleurModule || n.couleur;
      b.appendChild(pastille);
      b.appendChild(document.createTextNode(n.module));
      rang.appendChild(b);
    }
    for (const lo of n.lobes || []) {
      const b = groupBadge("lobe", lo);
      b.appendChild(document.createTextNode(lo));
      rang.appendChild(b);
    }
    corps.appendChild(rang);
  }
  /* D'OÙ elle vient et COMBIEN de choses elle décrit : deux faits que le
     panneau de l'application porte dans ses données et qui changent la
     lecture d'une classe — une classe importée n'est pas du projet, une
     classe à trois cents individus n'est pas une idée abstraite. */
  if (n.provenance || n.instances) {
    const rang2 = bloc("div", "badges");
    if (n.provenance) rang2.appendChild(bloc("span", "badge", dire("importedFrom", { source: n.provenance })));
    if (n.instances) rang2.appendChild(bloc("span", "badge", direN("instances", n.instances)));
    corps.appendChild(rang2);
  }
  if (n.commentaire) ajouterDéfinition(n.commentaire);

  if (n.attributs && n.attributs.length) {
    corps.appendChild(bloc("h4", null, direN("attributes", n.attributs.length)));
    const table = bloc("table", "attrs");
    const tbody = document.createElement("tbody");
    for (const a of n.attributs) {
      const tr = document.createElement("tr");
      const nom = bloc("td");
      const propriété = propriétésParId.get(a[2]);
      if (propriété) {
        const bouton = bloc("button", "lien-classe", a[0]);
        bouton.type = "button";
        bouton.addEventListener("click", () => montrerPropriété(propriété));
        nom.appendChild(bouton);
      } else nom.textContent = a[0];
      tr.appendChild(nom);
      tr.appendChild(bloc("td", "portee", a[1] || ""));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    corps.appendChild(table);
  }

  const voisines = voisinesDe(id);
  /* DR site: the hierarchy apart from the other relations, and each
     relation written in its direction: "has demand → Demand Snapshot"
     goes from this class, "Customer → purchases" comes to it. */
  const hiérarchie = (v) => v.genre === "subclass" && v.autre !== id;
  const sortantes = voisines.filter((v) => !hiérarchie(v) && v.sortant);
  const entrantes = voisines.filter((v) => !hiérarchie(v) && !v.sortant);
  const filles = voisines.filter((v) => hiérarchie(v) && !v.sortant);
  const sections = [
    [dire("subclassOf"), voisines.filter((v) => hiérarchie(v) && v.sortant), "classe"],
    [direN("subclasses", filles.length), filles, "classe"],
    [direN("outgoing", sortantes.length), sortantes, "sortant"],
    [direN("incoming", entrantes.length), entrantes, "entrant"],
  ];
  for (const [titre, liste, façon] of sections) {
    if (!liste.length) continue;
    corps.appendChild(bloc("h4", null, titre));
    /* Un pôle d'ontologie porte trois cents relations, et une liste de
       trois cents boutons n'est pas une fiche : chaque liste est plafonnée. */
    if (liste.length > PLAFOND_VOISINES) {
      corps.appendChild(bloc("p", "coupe", dire("firstN", { n: PLAFOND_VOISINES })));
    }
    for (const v of liste.slice(0, PLAFOND_VOISINES)) corps.appendChild(ligneVoisine(v, façon));
  }
  /* Ce que la page NE porte PAS. Une classe peut tenir tout un pan de
     l'ontologie et paraître isolée ici, faute d'avoir épinglé ses
     voisines : le dire coûte une ligne et évite le contresens. */
  if (n.horsPage) corps.appendChild(bloc("p", "coupe", direN("offPage", n.horsPage)));

  /* ÉPINGLER : le seul geste de la page qui change le graphe plutôt que
     la vue. Il est ici, au bas de la fiche, parce qu'il porte sur la
     classe dont on vient de lire le nom — et non sous le pointeur, où il
     aurait fallu deviner ce qu'on tenait. */
  const actions = bloc("div", "fiche-actions");
  const bÉpingle = bloc("button", "epingler");
  bÉpingle.type = "button";
  bÉpingle.addEventListener("click", () => { basculerÉpingle(id); écrireÉtatÉpingle(bÉpingle, id); });
  écrireÉtatÉpingle(bÉpingle, id);
  actions.appendChild(bÉpingle);
  corps.appendChild(actions);

  panneau.hidden = false;
  panneau.scrollTop = 0;
  écrireLAdresse();
}

function montrerPropriété(propriété) {
  montrerFiche(null);
  propriétéChoisie = propriété;
  groupCardShown = false;
  corps.textContent = "";
  corps.appendChild(bloc("h2", null, propriété.label));
  corps.appendChild(bloc("div", "curie", propriété.id));
  corps.appendChild(bloc("p", "badge", propriété.genre));
  if (propriété.commentaire) ajouterDéfinition(propriété.commentaire);
  for (const [titre, valeurs] of [
    ["Domain", propriété.domaines], ["Range", propriété.portées],
    ["Inverse of", propriété.inverses], ["Subproperty of", propriété.parents],
  ]) {
    if (!valeurs.length) continue;
    corps.appendChild(bloc("h4", null, titre));
    for (const valeur of valeurs) corps.appendChild(bloc("div", null, valeur));
  }
  panneau.hidden = false;
  panneau.scrollTop = 0;
}

function écrireÉtatÉpingle(bouton, id) {
  const posée = épinglés.has(id);
  bouton.textContent = "📌 " + dire(posée ? "unpin" : "pin");
  bouton.classList.toggle("posee", posée);
  bouton.title = dire(posée ? "unpinHint" : "pinHint");
}

/* Ce que les épingles changent AILLEURS que dans la fiche : le compteur
   du pied, et les anneaux dans le nuage (chaque vue sait poser les
   siens). */
function majÉpingles() {
  const n = épinglés.size;
  const coin = document.getElementById("epingles");
  if (coin) {
    coin.hidden = n === 0;
    const nb = document.getElementById("epingles-nb");
    if (nb) nb.textContent = "📌 " + direN("pins", n);
  }
  if (vue && vue.majÉpingles) vue.majÉpingles();
}

/* Amener la classe ouverte sous les yeux — la vue montée sait comment,
   l'une en déplaçant son repère, l'autre sa caméra. */
function viserChoisi() {
  const n = choisi ? parId.get(choisi) : null;
  if (n && vue && vue.viser) vue.viser(n);
}

/* DR site: the cross and Escape close the class first, then the lobe or
   module. Escape in the search field only empties the field. */
function fermerLaFiche() {
  if (propriétéChoisie) {
    propriétéChoisie = null;
    if (selectedGroup) showGroupCard();
    else panneau.hidden = true;
  } else if (choisi) montrerFiche(null);
  else if (selectedGroup) selectGroup(null);
}
document.getElementById("fiche-x").addEventListener("click", fermerLaFiche);
document.addEventListener("keydown", (ev) => {
  if (ev.key !== "Escape" || (ev.target.closest && ev.target.closest("#recherche"))) return;
  if (propriétéChoisie || choisi || selectedGroup) fermerLaFiche();
});
// DR site: + and − zoom, / goes to the search field, as long as one is not typing
document.addEventListener("keydown", (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey || (ev.target.closest && ev.target.closest("input, textarea"))) return;
  const bouton = { "+": "zoom-plus", "=": "zoom-plus", "-": "zoom-moins" }[ev.key];
  if (bouton) document.getElementById(bouton).click();
  else if (ev.key === "/") {
    ev.preventDefault();
    document.getElementById("q").focus();
  }
});

/* ==================================================================
   DR site: CHOOSING A LOBE OR A MODULE.

   The left panel lists the lobes and the modules of the classes. Choosing
   one dims the rest of the graph and frames it; the right panel describes
   it and lists its classes, which are named in the graph as far as there
   is room (cf. WHICH NAMES TO WRITE). ============================== */
const groupsByType = { lobe: new Map(), module: new Map() };
for (const n of S.noeuds) {
  for (const name of n.lobes || []) addToGroup("lobe", name, n);
  if (n.module) addToGroup("module", n.module, n);
}
function addToGroup(type, name, n) {
  let group = groupsByType[type].get(name);
  if (!group) {
    group = { type, name, members: new Set(), colourCounts: new Map() };
    groupsByType[type].set(name, group);
  }
  group.members.add(n.id);
  /* A class has the colour of its first lobe, which is therefore the
     colour of that lobe. Modules have a colour of their own. */
  let colours = null;
  if (type === "module") colours = [n.couleurModule || n.couleur, n.couleurModule || n.couleur];
  else if (n.lobes[0] === name) colours = [n.couleur, n.couleur2 || n.couleur];
  if (colours) {
    const key = colours.join("|");
    group.colourCounts.set(key, (group.colourCounts.get(key) || 0) + 1);
  }
}
for (const groups of Object.values(groupsByType)) {
  for (const group of groups.values()) {
    let best = null;
    for (const [key, count] of group.colourCounts) if (!best || count > best[1]) best = [key, count];
    [group.colour, group.colour2] = best ? best[0].split("|") : ["#898781", "#898781"];
    delete group.colourCounts;
    /* Each lobe is also a class of the Digital Reference ("Cloud Lobe"),
       which carries its definition. */
    if (group.type === "lobe") {
      const lobeClass = S.noeuds.find((n) => n.label === group.name + " Lobe");
      group.classId = lobeClass ? lobeClass.id : null;
    }
  }
}
const groupColour = (group) => (TH.second ? group.colour2 : group.colour);

const groupPanel = document.getElementById("groupes");
const groupHead = document.getElementById("groupes-tete");
const groupBody = document.getElementById("groupes-corps");
const groupList = document.getElementById("groupes-liste");
const groupTypeButtons = document.querySelectorAll("#groupes-types button");
const narrowScreen = window.matchMedia("(max-width: 640px)");
let listedType = "lobe";

function renderGroupList() {
  groupList.textContent = "";
  const groups = Array.from(groupsByType[listedType].values())
    .sort((a, b) => a.name.localeCompare(b.name, M.lang, { sensitivity: "base" }));
  for (const group of groups) {
    const b = bloc("button", "groupe");
    b.type = "button";
    b.setAttribute("aria-pressed", String(group === selectedGroup));
    const pastille = bloc("span", "pastille");
    pastille.style.background = groupColour(group);
    b.appendChild(pastille);
    b.appendChild(bloc("span", "g-nom", group.name));
    b.appendChild(bloc("span", "g-nb", group.members.size.toLocaleString(M.lang)));
    b.addEventListener("click", () => selectGroup(group === selectedGroup ? null : group));
    const li = document.createElement("li");
    li.appendChild(b);
    groupList.appendChild(li);
  }
  for (const t of groupTypeButtons) t.setAttribute("aria-pressed", String(t.dataset.type === listedType));
}
for (const t of groupTypeButtons) {
  t.addEventListener("click", () => { listedType = t.dataset.type; renderGroupList(); });
}
function openGroupPanel(open) {
  groupBody.hidden = !open;
  groupHead.setAttribute("aria-expanded", String(open));
  groupHead.querySelector(".fleche").textContent = open ? "▾" : "▸";
}
groupHead.addEventListener("click", () => openGroupPanel(groupBody.hidden));
openGroupPanel(!narrowScreen.matches);
renderGroupList();

/* The module and lobe badges of a class card. */
function groupBadge(type, name) {
  const b = bloc("button", "badge");
  b.type = "button";
  b.title = "Show the " + name + " " + type;
  b.addEventListener("click", () => selectGroup(groupsByType[type].get(name)));
  return b;
}

function selectGroup(group) {
  if (group && (group !== selectedGroup || choisi)) noterLePas();
  selectedGroup = group || null;
  choisi = null;
  propriétéChoisie = null;
  groupCardShown = false;
  rhabillerTout();
  renderGroupList();
  écrireLAdresse();
  if (!selectedGroup) {
    panneau.hidden = true;
    pasPrécédents.length = 0;
    if (vue) vue.cadrer();
    return;
  }
  showGroupCard();
  // On a phone the list would hide the graph it has just changed.
  if (narrowScreen.matches) openGroupPanel(false);
  frameGroup(800);
}

function showGroupCard() {
  const group = selectedGroup;
  corps.textContent = "";
  const retour = boutonRetour();
  if (retour) corps.appendChild(retour);
  corps.appendChild(bloc("h2", null, group.name));
  const rang = bloc("div", "badges");
  const genre = bloc("span", "badge");
  const pastille = bloc("span", "pastille");
  pastille.style.background = groupColour(group);
  genre.appendChild(pastille);
  genre.appendChild(document.createTextNode(group.type === "lobe" ? "Lobe" : "Module"));
  rang.appendChild(genre);
  corps.appendChild(rang);

  if (group.type === "lobe") {
    const lobeClass = group.classId ? parId.get(group.classId) : null;
    if (lobeClass && lobeClass.commentaire) ajouterDéfinition(lobeClass.commentaire);
    const actions = bloc("div", "fiche-actions");
    if (lobeClass) {
      const ouvrir = bloc("button", "epingler", "Open the " + lobeClass.label + " class");
      ouvrir.type = "button";
      ouvrir.addEventListener("click", () => { montrerFiche(lobeClass.id); viserChoisi(); });
      actions.appendChild(ouvrir);
    }
    const plus = bloc("a", "en-savoir", "About this lobe ↗");
    plus.href = "../lobes.html#" + group.name.replace(/\s/g, "_") + "_Lobe";
    plus.target = "_blank";
    plus.rel = "noopener";
    actions.appendChild(plus);
    corps.appendChild(actions);
  }

  /* DR site: what the group is tied to: for a lobe, the lobes its classes
     have relations with; for a module, the lobes its classes belong to.
     A click chooses one. */
  const liés = group.type === "lobe" ? lobesLiés(group) : lobesDuModule(group);
  if (liés.length) {
    corps.appendChild(bloc("h4", null, group.type === "lobe" ? "Linked lobes" : "Lobes"));
    const rangLiés = bloc("div", "badges");
    for (const [autre, nombre] of liés) {
      const b = groupBadge("lobe", autre.name);
      b.title += " (" + direN(group.type === "lobe" ? "relations" : "classes", nombre) + ")";
      const point = bloc("span", "pastille");
      point.style.background = groupColour(autre);
      b.appendChild(point);
      b.appendChild(document.createTextNode(autre.name));
      b.appendChild(bloc("span", "nb", nombre.toLocaleString(M.lang)));
      rangLiés.appendChild(b);
    }
    corps.appendChild(rangLiés);
  }

  corps.appendChild(bloc("h4", null, direN("classes", group.members.size)));
  const classes = Array.from(group.members, (id) => parId.get(id))
    .sort((a, b) => a.label.localeCompare(b.label, M.lang, { sensitivity: "base" }));
  // DR site: classes sharing a name are told apart by their curie (or the namespace of their IRI)
  const nomsVus = new Set();
  const homonymes = new Set();
  for (const n of classes) {
    const nom = n.label.toLowerCase();
    if (nomsVus.has(nom)) homonymes.add(nom);
    nomsVus.add(nom);
  }
  for (const n of classes) {
    const b = bloc("button", "voisine");
    b.type = "button";
    const p = bloc("span", "pastille");
    p.style.background = couleurN(n);
    b.appendChild(p);
    b.appendChild(document.createTextNode(n.label));
    if (homonymes.has(n.label.toLowerCase())) {
      b.appendChild(bloc("span", "homonyme", n.curie || n.id.replace(/[#/][^#/]*$/, "").split(/[#/]/).pop()));
    }
    if (n.curie) b.title = n.curie;
    b.addEventListener("click", () => { montrerFiche(n.id); viserChoisi(); });
    corps.appendChild(b);
  }
  panneau.hidden = false;
  panneau.scrollTop = 0;
  groupCardShown = true;
}

// The lobes linked to a lobe, by the number of relations between their classes
function lobesLiés(group) {
  const nombres = new Map();
  for (const l of liensBruts) {
    const dedans = group.members.has(l.source);
    if (dedans === group.members.has(l.target)) continue;
    const autre = parId.get(dedans ? l.target : l.source);
    for (const nom of (autre && autre.lobes) || []) nombres.set(nom, (nombres.get(nom) || 0) + 1);
  }
  return classerLesLobes(nombres);
}
// The lobes of the classes of a module, by number of classes
function lobesDuModule(group) {
  const nombres = new Map();
  for (const id of group.members) {
    for (const nom of parId.get(id).lobes || []) nombres.set(nom, (nombres.get(nom) || 0) + 1);
  }
  return classerLesLobes(nombres);
}
function classerLesLobes(nombres) {
  return [...nombres]
    .filter(([nom]) => groupsByType.lobe.has(nom))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([nom, nombre]) => [groupsByType.lobe.get(nom), nombre]);
}

/* The part of the graph the panels leave free: on a wide screen the list
   on the left and the card on the right, on a phone the card at the
   bottom. The chosen group is framed in it. */
function freeMargins() {
  const cadre = hote.getBoundingClientRect();
  const margins = { left: 0, right: 0, bottom: 0 };
  if (!panneau.hidden) {
    const p = panneau.getBoundingClientRect();
    if (narrowScreen.matches) margins.bottom = Math.max(0, cadre.bottom - p.top);
    else margins.right = Math.max(0, cadre.right - p.left);
  }
  if (!groupBody.hidden && !narrowScreen.matches) {
    margins.left = Math.max(0, groupPanel.getBoundingClientRect().right - cadre.left);
  }
  return margins;
}
function frameGroup(ms) {
  if (!vue || !selectedGroup) return;
  const members = selectedGroup.members;
  vue.frameNodes((n) => members.has(n.id), ms, freeMargins());
}
// A class with its neighbours, big enough for their names to be read (a search, an address)
function frameChoisi(ms) {
  if (!vue || !choisi) return;
  const voisins = voisinage.get(choisi);
  vue.frameNodes((n) => n.id === choisi || (!!voisins && voisins.has(n.id)), ms, freeMargins());
}

/* DR site: the middle button turns the graph; without this the browser
   also starts its own scrolling (autoscroll), which moves the website's
   page around the frame. */
document.addEventListener("mousedown", (ev) => {
  if (ev.button === 1) ev.preventDefault();
});

/* DR site: when a class has been dragged in 3D, the library sends a
   made-up "pointerup" to its camera controls, which cannot handle it with
   a mouse: an error at every drag, already in the exported page. The real
   "pointerup" that follows resets them all the same, so the made-up one is
   stopped before it reaches them. */
document.addEventListener("pointerup", (ev) => {
  if (!ev.isTrusted && ev.pointerType === "touch") ev.stopImmediatePropagation();
}, true);

/* ==================================================================
   DR site: WHICH NAMES TO WRITE.

   The export wrote the same 83 class names at any zoom: from afar they
   piled up into a blot, and zooming out made it worse. Now:
   - from afar only the lobes are named, over the core of their classes,
     and clicking such a name chooses the lobe;
   - closer, the classes are named as they grow on the screen, the
     biggest first;
   - a chosen class, its neighbours and the classes of a chosen lobe or
     module are named at any zoom;
   - and a name is never written over another one: the less important
     one waits until there is room.
   Names are chips (a dot of the colour and the name, on a pale ground)
   with room around them, never under the panels and buttons, and only a
   score or so at once (cf. placeLabels); the class under the pointer is
   always named, and relations are named for the chosen class only.
   Each view works out where its names would go, in screen pixels; the
   choice is made here. ============================================== */
// A class is named once its radius times the zoom reaches this (zoom 1: the whole graph in view)
const CLASS_NAME_SIZE = 18;
// The lobe names fade out between these zooms, as the class names take over
const LOBE_NAMES_FADE = [1.3, 2];
const FONT_FAMILY = 'system-ui, -apple-system, "Segoe UI", sans-serif';
/* DR site: class names are written as small chips (a dot of the class's
   colour and the name, on a pale ground), which read over the relations
   and keep apart from one another. */
const CHIP_FONT_SIZE = 12.5;
const CLASS_FONT = CHIP_FONT_SIZE + "px " + FONT_FAMILY;
const CHOSEN_FONT = "bold 13.5px " + FONT_FAMILY;
const CHIP_PAD = 7, CHIP_DOT = 7, CHIP_GAP = 5, CHIP_HEIGHT = 20;
const CHIP_EXTRA = 2 * CHIP_PAD + CHIP_DOT + CHIP_GAP;
const LINK_FONT = (S.policeLien || 12) + "px " + FONT_FAMILY;
const LOBE_FONT_SIZE = 14;
const LOBE_FONT = "bold " + LOBE_FONT_SIZE + "px " + FONT_FAMILY;
// The coloured dot before a lobe name, and the gap after it
const LOBE_DOT = 14;
// The ground around a lobe name, on either side, and its height
const LOBE_PAD = 8, LOBE_HEIGHT = LOBE_FONT_SIZE + 9;

const textMeasure = document.createElement("canvas").getContext("2d");
function textWidth(text, font) {
  textMeasure.font = font;
  return textMeasure.measureText(text).width;
}
// The width of a class chip, and of the chosen class's one (bold)
const classNameWidth = (n) => (n.__largeurNom === undefined ? (n.__largeurNom = textWidth(n.label, CLASS_FONT) + CHIP_EXTRA) : n.__largeurNom);
const chosenNameWidth = (n) => textWidth(n.label, CHOSEN_FONT) + CHIP_EXTRA;
const lobeNameWidth = (group) => (group.nameWidth === undefined ? (group.nameWidth = textWidth(group.name, LOBE_FONT) + LOBE_DOT + 2 * LOBE_PAD) : group.nameWidth);

const lobeNamesAlpha = (zoom) =>
  Math.max(0, Math.min(1, (LOBE_NAMES_FADE[1] - zoom) / (LOBE_NAMES_FADE[1] - LOBE_NAMES_FADE[0])));

// A click on a lobe name in the graph chooses that lobe, or lets it go if it was chosen
const toggleLobe = (group) => selectGroup(group === selectedGroup ? null : group);

// With a class or a group chosen, only the lobes concerned keep their name
function lobeNamed(group) {
  if (choisi) {
    const n = parId.get(choisi);
    return !!n && (n.lobes || []).includes(group.name);
  }
  return !selectedGroup || selectedGroup === group;
}

// DR site: the class under the pointer (cf. onNodeHover in both views), whose name is always written
let survolé = null;

// 0: the chosen class and the one under the pointer, always named; 2: the classes a choice lights up; 3: the others, once big enough
function classTier(n) {
  if (n.id === choisi || n.id === survolé) return 0;
  return choisi || selectedGroup ? 2 : 3;
}

/* The core of each lobe: the classes near the densest spot of those it
   colours (a class has the colour of its first lobe). The lobe is named
   in its middle; the middle of all its classes often falls between its
   clusters, or in the middle of the graph. Found again every two
   seconds, as the classes move. */
let lobeCores = [], lobeCoresTime = -Infinity, lobeCoresIn3d = null;
function currentLobeCores(en3d) {
  const now = performance.now();
  if (now - lobeCoresTime < 2000 && lobeCoresIn3d === en3d) return lobeCores;
  lobeCoresTime = now;
  lobeCoresIn3d = en3d;
  const distanceAuCarré = (a, b) => {
    const dx = a.x - b.x, dy = a.y - b.y, dz = en3d ? (a.z || 0) - (b.z || 0) : 0;
    return dx * dx + dy * dy + dz * dz;
  };
  const placed = S.noeuds.filter((n) => typeof n.x === "number");
  if (!placed.length) return (lobeCores = []);
  const centre = { x: 0, y: 0, z: 0 };
  for (const n of placed) { centre.x += n.x; centre.y += n.y; centre.z += n.z || 0; }
  centre.x /= placed.length; centre.y /= placed.length; centre.z /= placed.length;
  const spread = placed.map((n) => distanceAuCarré(n, centre)).sort((a, b) => a - b);
  const near = 0.0625 * (spread[Math.floor(spread.length * 0.98)] || 1);
  lobeCores = [];
  for (const group of groupsByType.lobe.values()) {
    const own = [];
    for (const id of group.members) {
      const n = parId.get(id);
      if (typeof n.x === "number" && n.lobes[0] === group.name) own.push(n);
    }
    if (!own.length) continue;
    let densest = own[0], most = -1;
    for (const a of own) {
      let count = 0;
      for (const b of own) if (distanceAuCarré(a, b) < near) count++;
      if (count > most) { most = count; densest = a; }
    }
    lobeCores.push({ group, core: own.filter((n) => distanceAuCarré(densest, n) < near) });
  }
  return lobeCores;
}

/* Keeps, in order of importance, the names that fit. A name written at
   the previous image counts half as much again, so that the names do not
   flicker as the graph moves, without keeping out a much more important
   one; and it first tries the place it had. Candidates: { key, tier,
   weight, x, y (centre), w, h, offsets? } in pixels; a name with offsets
   may move by one of them (in order) when its place is taken. Returns the
   names placed, moved to their place, and the place of each by key, to
   give back at the next image.
   DR site: the names keep some room around them, none is written under
   the panels and buttons over the graph (obstacles) nor across the edge
   of the canvas (area: { w, h }), and at most `budget` names of classes
   and relations are written at once (the chosen class, the one under the
   pointer and the lobe names do not count): a few names that can be read
   say more than a wall of them. */
const LABEL_CELL = 64;
const LABEL_ROOM_X = 9, LABEL_ROOM_Y = 5;
function placeLabels(candidates, previous, obstacles, budget, area) {
  const importance = (c) => c.weight * (previous.has(c.key) ? 1.5 : 1);
  candidates.sort((a, b) => a.tier - b.tier || importance(b) - importance(a));
  const grid = new Map();
  const remember = (box) => {
    for (let a = Math.floor(box.left / LABEL_CELL); a <= Math.floor(box.right / LABEL_CELL); a++) {
      for (let b = Math.floor(box.top / LABEL_CELL); b <= Math.floor(box.bottom / LABEL_CELL); b++) {
        const cell = a + "," + b;
        if (!grid.has(cell)) grid.set(cell, []);
        grid.get(cell).push(box);
      }
    }
  };
  for (const o of obstacles || []) remember(o);
  const placed = [];
  const places = new Map();
  let counted = 0;
  for (const c of candidates) {
    if (c.tier >= 2 && budget !== undefined && counted >= budget) continue;
    const offsets = c.offsets || [[0, 0]];
    const order = offsets.map((offset, i) => i);
    const before = previous.get(c.key);
    if (before > 0 && before < offsets.length) order.unshift(order.splice(before, 1)[0]);
    for (const i of order) {
      const x = c.x + offsets[i][0], y = c.y + offsets[i][1];
      // The lobe names, on their own ground, may come closer to one another
      const roomX = c.kind === "lobe" ? 3 : LABEL_ROOM_X, roomY = c.kind === "lobe" ? 2 : LABEL_ROOM_Y;
      const box = { left: x - c.w / 2 - roomX, right: x + c.w / 2 + roomX, top: y - c.h / 2 - roomY, bottom: y + c.h / 2 + roomY };
      const covers = (o) => o.left < box.right && box.left < o.right && o.top < box.bottom && box.top < o.bottom;
      if (c.tier > 0) {
        if (area && (box.left < 0 || box.top < 0 || box.right > area.w || box.bottom > area.h)) continue;
        let taken = false;
        for (let a = Math.floor(box.left / LABEL_CELL); a <= Math.floor(box.right / LABEL_CELL) && !taken; a++) {
          for (let b = Math.floor(box.top / LABEL_CELL); b <= Math.floor(box.bottom / LABEL_CELL) && !taken; b++) {
            const cell = grid.get(a + "," + b);
            if (cell && cell.some(covers)) taken = true;
          }
        }
        if (taken) continue;
      }
      remember(box);
      c.dx = offsets[i][0];
      c.dy = offsets[i][1];
      c.x = x;
      c.y = y;
      places.set(c.key, i);
      placed.push(c);
      if (c.tier >= 2) counted++;
      break;
    }
  }
  return { placed, places };
}
// Where a lobe name may go when its own place is taken: above, below, then on either side
const lobeNameOffsets = (w, h) => [[0, 0], [0, -h - 2], [0, h + 2], [w / 2 + 6, 0], [-w / 2 - 6, 0]];

/* DR site: the panels and buttons that lie over the graph (the search, the
   lists, the card, the zoom buttons, the bar at the bottom…), in pixels of
   the canvas: no name is written under them. Measured a few times a second. */
const PANNEAUX_SUR_LE_GRAPHE = ["recherche", "groupes", "legende", "fiche", "zoom", "pied", "astuce"];
let zonesPrises = [], zonesPrisesQuand = -Infinity;
function zonesOccupées() {
  const maintenant = performance.now();
  if (maintenant - zonesPrisesQuand < 250) return zonesPrises;
  zonesPrisesQuand = maintenant;
  const o = hote.getBoundingClientRect();
  zonesPrises = [];
  for (const id of PANNEAUX_SUR_LE_GRAPHE) {
    const el = document.getElementById(id);
    if (!el || el.hidden) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    zonesPrises.push({ left: r.left - o.left, right: r.right - o.left, top: r.top - o.top, bottom: r.bottom - o.top });
  }
  return zonesPrises;
}
// How many names of classes at once: about one for 36,000 square pixels of graph, a few more for a choice
function budgetDeNoms() {
  const parAire = Math.round((hote.clientWidth * hote.clientHeight) / 36000);
  return Math.round(Math.max(6, Math.min(30, parAire)) * (choisi || selectedGroup ? 1.4 : 1));
}

/* ==================================================================
   CHERCHER UNE CLASSE.

   Une page qui porte mille classes n'est consultable qu'à condition
   qu'on puisse en NOMMER une : sans champ de recherche, retrouver
   « SupplierMeasurement905 » dans le nuage revient à jouer à Où est
   Charlie, et l'on referme.

   La comparaison est faite SANS ACCENTS ni casse — chercher « procede »
   doit trouver « Procédé ». Les noms courts comptent aussi : c'est par
   eux qu'une ontologie se cite dans un document.

   Tout tient en mémoire (quelques milliers de chaînes au plus, on est
   dans une page qu'on a soi-même exportée) : on replie donc les formes
   comparables une fois pour toutes, et la frappe ne fait plus qu'un
   parcours. ======================================================== */
/* Les marques combinantes s'écrivent ÉCHAPPÉES : dans un gabarit brut
   elles partiraient telles quelles dans le fichier, et une marque nue au
   milieu d'une classe de caractères est illisible pour qui relit — c'est
   déjà arrivé une fois dans ce projet. */
const sansAccents = (t) =>
  String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const repliés = S.noeuds.map((n) => ({
  n: n,
  cle: sansAccents(n.label) + " " + sansAccents(n.curie),
}));
const propriétésRepliées = [...propriétésParId.values()].map((p) => ({
  p, cle: sansAccents(p.label) + " " + sansAccents(p.id),
}));
const PLAFOND_RESULTATS = 14;
// DR site: the lobes and the modules are found too, before the classes
const groupesRepliés = [...groupsByType.lobe.values(), ...groupsByType.module.values()]
  .map((g) => ({ g, cle: sansAccents(g.name) }));
const PLAFOND_GROUPES = 3;

const champ = document.getElementById("q");
const listeRes = document.getElementById("resultats");

function chercher(texte) {
  const q = sansAccents(texte).trim();
  listeRes.textContent = "";
  if (!q) { listeRes.hidden = true; return; }
  const groupes = groupesRepliés
    .filter((r) => r.cle.startsWith(q) || r.cle.includes(" " + q))
    .slice(0, PLAFOND_GROUPES)
    .map((r) => r.g);
  /* Ce qui COMMENCE par ce qu'on tape d'abord : en tapant « test », on
     veut « TestContact » avant « ParameterTest992 ». */
  const debut = [], dedans = [];
  for (const r of repliés) {
    const i = r.cle.indexOf(q);
    if (i < 0) continue;
    (i === 0 || r.cle[i - 1] === " " ? debut : dedans).push(r.n);
    if (debut.length >= PLAFOND_RESULTATS) break;
  }
  const propriétés = propriétésRepliées.filter((r) => r.cle.includes(q))
    .sort((a, b) => Number(!a.cle.startsWith(q)) - Number(!b.cle.startsWith(q)))
    .slice(0, 5).map((r) => r.p);
  const trouvés = debut.concat(dedans).slice(0, PLAFOND_RESULTATS - groupes.length - propriétés.length);
  if (!trouvés.length && !groupes.length && !propriétés.length) {
    listeRes.appendChild(bloc("li", "rien", dire("noMatch")));
    listeRes.hidden = false;
    return;
  }
  for (const g of groupes) {
    const li = document.createElement("li");
    const b = bloc("button", "r-groupe");
    b.type = "button";
    const point = bloc("span", "pastille");
    point.style.background = groupColour(g);
    b.appendChild(point);
    b.appendChild(bloc("span", "r-label", g.name));
    b.appendChild(bloc("span", "r-curie", g.type === "lobe" ? "Lobe" : "Module"));
    b.addEventListener("click", () => { selectGroup(g); fermerLaRecherche(); });
    li.appendChild(b);
    listeRes.appendChild(li);
  }
  for (const n of trouvés) {
    const li = document.createElement("li");
    const b = bloc("button", null);
    b.type = "button";
    b.appendChild(bloc("span", "r-label", n.label));
    if (n.curie) {
      b.appendChild(bloc("span", "r-curie", n.curie));
      b.title = n.curie;
    }
    b.addEventListener("click", () => { ouvrirDepuisLaRecherche(n.id); });
    li.appendChild(b);
    listeRes.appendChild(li);
  }
  for (const propriété of propriétés) {
    const li = document.createElement("li");
    const b = bloc("button", null);
    b.type = "button";
    b.appendChild(bloc("span", "r-label", propriété.label));
    b.appendChild(bloc("span", "r-curie", propriété.genre));
    b.addEventListener("click", () => { montrerPropriété(propriété); fermerLaRecherche(); });
    li.appendChild(b);
    listeRes.appendChild(li);
  }
  listeRes.hidden = false;
}

function fermerLaRecherche() {
  listeRes.hidden = true;
  champ.blur();
}

// DR site: a class found is framed with its neighbours, rather than only brought to the middle
function ouvrirDepuisLaRecherche(id) {
  montrerFiche(id);
  frameChoisi(700);
  fermerLaRecherche();
}

champ.addEventListener("input", () => chercher(champ.value));
champ.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") { champ.value = ""; chercher(""); champ.blur(); }
  else if (ev.key === "Enter") {
    const premier = listeRes.querySelector("button");
    if (premier) premier.click();
  } else if (ev.key === "ArrowDown") {
    // DR site: the arrows go through the results, Escape comes back to the field
    const premier = listeRes.querySelector("button");
    if (premier) { ev.preventDefault(); premier.focus(); }
  }
});
listeRes.addEventListener("keydown", (ev) => {
  const boutons = [...listeRes.querySelectorAll("button")];
  const i = boutons.indexOf(document.activeElement);
  if (i < 0) return;
  if (ev.key === "ArrowDown" && i < boutons.length - 1) { ev.preventDefault(); boutons[i + 1].focus(); }
  else if (ev.key === "ArrowUp") { ev.preventDefault(); (i > 0 ? boutons[i - 1] : champ).focus(); }
  else if (ev.key === "Escape") { ev.preventDefault(); champ.focus(); }
});
/* Un clic ailleurs referme la liste — mais pas un clic DANS la liste,
   qui doit d'abord ouvrir la classe. */
document.addEventListener("pointerdown", (ev) => {
  if (!listeRes.hidden && !ev.target.closest("#recherche")) listeRes.hidden = true;
}, true);

/* ==================================================================
   LA LÉGENDE DES TRAITS.

   Un graphe d'ontologie dit autant par la NATURE de ses arêtes que par
   leur présence : un pointillé gris (une sous-classe) et un trait plein
   bleu (une propriété) ne racontent pas la même histoire, et sans
   légende le lecteur d'une page reçue devine — ou renonce.

   Elle ne liste que les natures effectivement présentes (le tri est fait
   à l'export), et se replie : sur un schéma qu'on connaît, elle n'a
   besoin d'être lue qu'une fois. ==================================== */
const boiteLegende = document.getElementById("legende");
const corpsLegende = document.getElementById("legende-corps");
const teteLegende = document.getElementById("legende-tete");
const SVGNS = "http://www.w3.org/2000/svg";

function ecrireLaLegende() {
  if (!S.legende || !S.legende.length) { boiteLegende.hidden = true; return; }
  corpsLegende.textContent = "";
  for (const e of S.legende) {
    const ligne = bloc("div", "ligne");
    /* Le trait est DESSINÉ, pointillé compris : une pastille de couleur
       ne dirait pas la moitié de ce qui distingue deux natures. */
    const svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("viewBox", "0 0 26 8");
    svg.setAttribute("width", "26");
    svg.setAttribute("height", "8");
    const trait = document.createElementNS(SVGNS, "line");
    trait.setAttribute("x1", "1"); trait.setAttribute("y1", "4");
    trait.setAttribute("x2", "25"); trait.setAttribute("y2", "4");
    trait.setAttribute("stroke", TH.second && e.couleur2 ? e.couleur2 : e.couleur);
    trait.setAttribute("stroke-width", "2");
    if (e.tirets && e.tirets.length) trait.setAttribute("stroke-dasharray", e.tirets.join(" "));
    svg.appendChild(trait);
    ligne.appendChild(svg);
    ligne.appendChild(bloc("span", null, e.nom));
    corpsLegende.appendChild(ligne);
  }
  const ligne = bloc("div", "ligne");
  const svg = document.createElementNS(SVGNS, "svg");
  svg.setAttribute("viewBox", "0 0 26 8");
  svg.setAttribute("width", "26");
  svg.setAttribute("height", "8");
  const carré = document.createElementNS(SVGNS, "rect");
  carré.setAttribute("x", "5"); carré.setAttribute("y", "1");
  carré.setAttribute("width", "6"); carré.setAttribute("height", "6");
  carré.setAttribute("fill", TH.second ? "#8ab7ef" : "#3976b9");
  svg.appendChild(carré);
  const rond = document.createElementNS(SVGNS, "circle");
  rond.setAttribute("cx", "18"); rond.setAttribute("cy", "4"); rond.setAttribute("r", "3");
  rond.setAttribute("fill", TH.second ? "#e5ba58" : "#c58a16");
  svg.appendChild(rond);
  ligne.appendChild(svg);
  ligne.appendChild(bloc("span", null, "Object / datatype markers"));
  corpsLegende.appendChild(ligne);
  teteLegende.title = "In 3D, arrowheads appear when zoomed in or when a class is selected.";
  boiteLegende.hidden = false;
}
teteLegende.addEventListener("click", () => {
  const onFerme = !corpsLegende.hidden;
  corpsLegende.hidden = onFerme;
  teteLegende.querySelector(".fleche").textContent = onFerme ? "▸" : "▾";
});
ecrireLaLegende();
// DR site: on a phone or in a short window the legend starts folded, the graph and the list need the room.
if (window.matchMedia("(max-width: 640px), (max-height: 560px)").matches) teteLegende.click();

/* ==================================================================
   L'INTERRUPTEUR CLAIR / SOMBRE.

   Une icône seule, parce qu'un bouton de thème se reconnaît à sa lune.
   Il DISPARAÎT si la scène n'a pas emporté le second jeu de couleurs :
   un interrupteur qui ne mènerait qu'à du texte gris sur du noir vaut
   moins que pas d'interrupteur du tout. ============================= */
const boutonTheme = document.getElementById("theme");
if (!THEME_B) {
  boutonTheme.hidden = true;
} else {
  boutonTheme.addEventListener("click", () => {
    TH = TH.second ? THEME_A : THEME_B;
    if (TH.second) document.documentElement.setAttribute("data-theme", "2");
    else document.documentElement.removeAttribute("data-theme");
    ecrireLaLegende();
    rhabillerTout();
    // DR site: the lobe colours of the list and of the card follow the theme.
    renderGroupList();
    if (groupCardShown) {
      const haut = panneau.scrollTop;
      showGroupCard();
      panneau.scrollTop = haut;
    }
  });
}

/* Libérer d'un coup tout ce qu'on a retenu. */
document.getElementById("liberer").addEventListener("click", () => {
  for (const id of Array.from(épinglés)) basculerÉpingle(id);
  if (choisi) montrerFiche(choisi);
});

// DR site: the size of the graph, written in the page by the export, is counted here.
document.getElementById("compte").append(
  (S.version ? " " + S.version : "") +
  " · " + direN("classes", S.noeuds.length) + " · " + direN("relations", S.liens.length)
);
if (S.source) document.getElementById("compte").title = "Loaded from " + S.source;

/* ==================================================================
   LE PLEIN ÉCRAN.

   Une page déposée dans un site vit dans un cadre de six cents pixels ;
   un graphe de mille classes y est illisible. Le plein écran est la
   seule façon de lui rendre l'écran entier sans quitter le site qui le
   porte.

   Le bouton se met à jour sur l'ÉVÉNEMENT et non sur le clic : sortir
   par la touche Échap ne passe pas par lui, et un bouton qui dirait
   encore « quitter » après coup serait un menteur. Et la demande peut
   être REFUSÉE — une page en cadre sans l'autorisation adéquate : on
   ne casse alors rien, le bouton reste ce qu'il est. ================ */
const boutonPlein = document.getElementById("plein");
const cadreGlobal = document.getElementById("cadre");
// DR site: no button where the browser cannot do it (e.g. on an iPhone).
if (!document.fullscreenEnabled) boutonPlein.hidden = true;
boutonPlein.addEventListener("click", () => {
  if (document.fullscreenElement) {
    if (document.exitFullscreen) document.exitFullscreen();
  } else if (cadreGlobal.requestFullscreen) {
    const p = cadreGlobal.requestFullscreen();
    if (p && p.catch) p.catch(() => {});
  }
});
document.addEventListener("fullscreenchange", () => {
  const dedans = !!document.fullscreenElement;
  boutonPlein.textContent = dire(dedans ? "fullscreenExit" : "fullscreen");
  /* Le conteneur change de taille sans que la fenêtre change : c'est
     l'observateur de taille, plus bas, qui prévient les moteurs — on lui
     laisse une image pour que la mesure soit celle d'après. */
});

/* ---- L'énergie : nulle au repos, un plancher doux après un geste ----
   La bibliothèque n'expose pas la température visée ; on l'obtient par
   l'autre bout, en plancheant l'alpha que reçoivent les deux forces qui
   ramènent un nœud à sa place. Doux (0,05 contre le 1 d'un vrai
   réchauffage, qui secouerait tout le graphe) et borné dans le temps. */
/* Le gris d'un trait éteint : celui de l'application, thème par thème. */
const COULEUR_VOILEE = () => (TH.sombre ? "rgba(90,89,82,0.30)" : "rgba(165,163,155,0.35)");
var energieJusqua = 0;
const PLANCHER = 0.05;
const donnerDeLEnergie = (ms) => { energieJusqua = Math.max(energieJusqua, performance.now() + (ms || 3000)); };
const plancher = () => (performance.now() < energieJusqua ? PLANCHER : 0);

/* ---- L'oscillation propre à chaque nœud : zéro en moyenne, donc
        aucune dérive d'ensemble. C'est ce qui fait qu'un graphe posé a
        l'air vivant plutôt qu'imprimé. ---- */
function forceRespiration(en3d) {
  const AMP = en3d ? 0.035 : 0.03;
  const f = function () {
    const t = performance.now() / 1000;
    for (const n of f._n || []) {
      if (n.fx != null) continue;
      if (n.__p === undefined) {
        n.__p = Math.random() * Math.PI * 2; n.__w = 0.5 + Math.random() * 0.9;
        n.__q = Math.random() * Math.PI * 2; n.__v = 0.5 + Math.random() * 0.9;
        n.__r = Math.random() * Math.PI * 2; n.__u = 0.5 + Math.random() * 0.9;
      }
      n.vx += AMP * Math.sin(t * n.__w + n.__p);
      n.vy += AMP * Math.cos(t * n.__v + n.__q);
      if (en3d) n.vz = (n.vz || 0) + AMP * Math.sin(t * n.__u + n.__r);
    }
  };
  f.initialize = (ns) => { f._n = ns; };
  return f;
}

/* ---- Deux disques ne se superposent pas. La répulsion agit sur des
        POINTS, pas sur des surfaces : sans cette contrainte, un pôle
        avale ses petits voisins et un amas se lit comme une tache. ---- */
function forceEcartement() {
  const PAD = 3;
  const f = function () {
    const ns = f._n || [];
    if (ns.length < 2) return;
    for (let passe = 0; passe < 2; passe++) {
      for (let i = 0; i < ns.length; i++) {
        const a = ns[i];
        if (typeof a.x !== "number") continue;
        for (let j = i + 1; j < ns.length; j++) {
          const b = ns[j];
          if (typeof b.x !== "number") continue;
          let dx = b.x + (b.vx || 0) - a.x - (a.vx || 0);
          let dy = b.y + (b.vy || 0) - a.y - (a.vy || 0);
          const dmin = a.rf + b.rf + PAD;
          let d2 = dx * dx + dy * dy;
          if (d2 >= dmin * dmin) continue;
          if (d2 === 0) { dx = (i % 7) - 3 || 1; dy = (j % 5) - 2 || 1; d2 = dx * dx + dy * dy; }
          const d = Math.sqrt(d2);
          const p = ((dmin - d) / d) / 2;
          if (a.fx == null) { a.vx -= dx * p; a.vy -= dy * p; }
          if (b.fx == null) { b.vx += dx * p; b.vy += dy * p; }
        }
      }
    }
  };
  f.initialize = (ns) => { f._n = ns; };
  return f;
}

/* Au-delà, le coût en carré du nombre de nœuds ne se justifie plus : la
   répulsion seule suffit à tenir un grand graphe écarté, et c'est ce que
   fait déjà l'application sur les vues les plus peuplées. */
const PLAFOND_ECARTEMENT = 420;
let échelleDisposition3d = 1;

function poserLesForces(g, en3d) {
  const e = S.ecartement || 1;
  const échelle = en3d ? échelleDisposition3d : 1;
  const charge = g.d3Force("charge");
  if (charge) {
    if (charge.strength) charge.strength((n) => (en3d ? -30 - 2.2 * n.rf : -34 - 3.4 * n.rf) * e * échelle * échelle);
    if (charge.distanceMax) charge.distanceMax((en3d ? 420 : 900) * e * échelle);
    if (charge.theta) charge.theta(1.2);
  }
  const lien = g.d3Force("link");
  if (lien && lien.distance) {
    lien.distance((l) => (en3d
      ? 30 + 1.2 * ((l.source.rf || 4) + (l.target.rf || 4))
      : 38 + 1.6 * ((l.source.rf || 6) + (l.target.rf || 6))) * e * échelle);
  }
  /* Les deux forces qui RAMÈNENT un nœud lâché reçoivent l'alpha
     planchonné : sans cela il resterait planté là où on l'a laissé, et
     l'on ne saurait plus distinguer un nœud déplacé d'un nœud fixé. */
  for (const nom of ["charge", "link"]) {
    const f = g.d3Force(nom);
    if (typeof f !== "function") continue;
    const enveloppe = (alpha) => f(Math.max(alpha, plancher()));
    Object.setPrototypeOf(enveloppe, f);
    if (f.initialize) enveloppe.initialize = (...a) => f.initialize(...a);
    g.d3Force(nom, enveloppe);
  }
  if (!en3d && S.noeuds.length <= PLAFOND_ECARTEMENT) g.d3Force("ecart", forceEcartement());
  g.d3Force("respiration", forceRespiration(en3d));
}

function créerExplosion(g, en3d) {
  let état = null;
  function finir() {
    if (!état) return;
    for (const p of état.positions.values()) {
      const n = p.node;
      n.x = p.x; n.y = p.y;
      n.fx = p.fx; n.fy = p.fy;
      n.vx = 0; n.vy = 0;
      if (en3d) { n.z = p.z; n.fz = p.fz; n.vz = 0; }
    }
    for (const { node } of état.retenus.values()) {
      if (épinglés.has(node.id)) continue;
      node.fx = null; node.fy = null;
      node.vx = 0; node.vy = 0;
      if (en3d) { node.fz = null; node.vz = 0; }
    }
    for (const [nom, force] of état.forces) g.d3Force(nom, force);
    état = null;
  }
  function commencer() {
    finir();
    if (mouvementRéduit.matches || !S.noeuds.length) return;
    const positions = new Map();
    let x = 0, y = 0, z = 0, index = 0;
    for (const n of S.noeuds) {
      const i = index++, azimut = i * 2.399963;
      const hauteur = 1 - 2 * ((i * 73 % 101) + 0.5) / 101;
      const horizontal = en3d ? Math.sqrt(1 - hauteur * hauteur) : 1;
      const p = { node: n, x: n.x, y: n.y, z: n.z || 0, r: n.r,
        fx: n.fx, fy: n.fy, fz: n.fz,
        phase: ((i * 37) % 101) / 101,
        dx: Math.cos(azimut) * horizontal, dy: Math.sin(azimut) * horizontal,
        dz: en3d ? hauteur : 0 };
      positions.set(n.id, p);
      x += p.x; y += p.y; z += en3d ? p.z : 0;
    }
    x /= positions.size; y /= positions.size; z /= positions.size;
    for (const p of positions.values()) {
      p.tx = p.x - x; p.ty = p.y - y; p.tz = en3d ? p.z - z : 0;
      p.rayon = Math.hypot(p.tx, p.ty, p.tz);
      if (!p.rayon) continue;
      p.tx /= p.rayon; p.ty /= p.rayon; p.tz /= p.rayon;
      const projection = p.dx * p.tx + p.dy * p.ty + p.dz * p.tz;
      p.dx -= projection * p.tx; p.dy -= projection * p.ty; p.dz -= projection * p.tz;
      const longueur = Math.hypot(p.dx, p.dy, p.dz);
      if (longueur > 1e-8) {
        p.dx /= longueur; p.dy /= longueur; p.dz /= longueur;
      } else {
        p.dx = p.dy = p.dz = 0;
      }
    }
    // Avoid force and collision work while the nodes share their starting point.
    const forces = ["charge", "link", "ecart"]
      .map((nom) => [nom, g.d3Force(nom)]).filter(([, force]) => force);
    for (const [nom] of forces) g.d3Force(nom, null);
    état = { positions, retenus: new Map(), forces, x, y, z, elapsed: 0, last: null };
    for (const p of positions.values()) {
      const n = p.node;
      n.x = n.fx = x; n.y = n.fy = y;
      n.vx = n.vy = 0;
      if (en3d) { n.z = n.fz = z; n.vz = 0; }
    }
  }
  function avancer(temps) {
    if (!état) return;
    if (état.last !== null) état.elapsed += temps - état.last;
    état.last = temps;
    const t = Math.min(1, état.elapsed / 18000);
    for (const p of état.retenus.values()) {
      p.node.x = p.node.fx = p.x;
      p.node.y = p.node.fy = p.y;
      if (en3d) p.node.z = p.node.fz = p.z;
    }
    for (const p of état.positions.values()) {
      const n = p.node;
      const delay = p.phase * 0.12;
      const u = Math.max(0, Math.min(1, (t - delay) / (1 - delay)));
      const arrivée = 1 - Math.pow(1 - u, 2.2);
      const courbe = 1.6 * (1 - u);
      const dx = p.tx + p.dx * courbe, dy = p.ty + p.dy * courbe, dz = p.tz + p.dz * courbe;
      const longueur = Math.hypot(dx, dy, dz) || 1;
      const distance = p.rayon * arrivée / longueur;
      n.x = n.fx = état.x + dx * distance;
      n.y = n.fy = état.y + dy * distance;
      if (en3d) n.z = n.fz = état.z + dz * distance;
    }
    if (t === 1) { finir(); réveiller(); }
    return t;
  }
  function retirer(n) {
    if (!état) return;
    état.retenus.delete(n.id);
    const p = état.positions.get(n.id);
    if (!p) return;
    état.positions.delete(n.id);
    n.fx = p.fx; n.fy = p.fy;
    if (en3d) n.fz = p.fz;
  }
  function retenir(n) {
    if (!état) return false;
    état.retenus.set(n.id, { node: n, x: n.x, y: n.y, z: n.z || 0 });
    n.fx = n.x; n.fy = n.y;
    if (en3d) n.fz = n.z;
    return true;
  }
  const adapterMouvement = () => { if (mouvementRéduit.matches) finir(); };
  mouvementRéduit.addEventListener("change", adapterMouvement);
  return {
    commencer, finir, avancer, retirer, retenir,
    état: () => état,
    positionFinale: (n) => (état && état.positions.get(n.id)) || n,
    reprendre: () => { if (état) état.last = null; },
    detruire: () => {
      finir();
      mouvementRéduit.removeEventListener("change", adapterMouvement);
    },
  };
}

function créerZoomAutomatique(appliquer) {
  let précédent = null;
  const annuler = () => { précédent = null; };
  const geste = (ev) => {
    if (ev.target instanceof Element &&
        ev.target.closest("#toile, #zoom, #recherche, #groupes, #fiche")) annuler();
  };
  const clavier = (ev) => {
    if (["+", "=", "-", "/"].includes(ev.key) ||
        (ev.target instanceof Element && ev.target.closest("#recherche, #groupes, #fiche, #zoom"))) annuler();
  };
  document.addEventListener("pointerdown", geste, true);
  document.addEventListener("wheel", geste, true);
  document.addEventListener("keydown", clavier, true);
  return {
    commencer: () => { précédent = 1; },
    avancer: (t) => {
      if (précédent === null || t === undefined) return;
      const fondu = t * t * t * (10 + t * (6 * t - 15));
      const facteur = 1 + 0.3 * fondu;
      appliquer(facteur / précédent);
      précédent = facteur;
      if (t === 1) annuler();
    },
    annuler,
    detruire: () => {
      document.removeEventListener("pointerdown", geste, true);
      document.removeEventListener("wheel", geste, true);
      document.removeEventListener("keydown", clavier, true);
    },
  };
}

/* ---- Ce qui est commun aux deux vues ---- */
function reglagesCommuns(g) {
  return g
    .backgroundColor(S.fond)
    .nodeId("id")
    // DR site: the class under the pointer gets its chip (cf. classTier) instead of a floating tooltip
    .nodeLabel(() => "")
    .onNodeHover((n) => { survolé = n ? n.id : null; })
    .cooldownTicks(Infinity)
    /* ET LE TEMPS AUSSI. La bibliothèque arrête son moteur au bout de
       quinze secondes — c'est sa valeur par défaut, faite pour un layout
       qui converge puis se tait. Ici la simulation ne converge pas, elle
       RESPIRE : mesuré, la page s'animait un quart de minute puis se
       figeait, et l'on ne pouvait plus tirer une classe qu'une fois. */
    /* LE FOND EST PEINT PAR LE MOTEUR, pas par la page : les deux
       moteurs remplissent leur toile avant de dessiner. Sans cette
       ligne, basculer en sombre noircissait les panneaux et laissait le
       nuage sur du papier blanc. */
    .backgroundColor(TH.fond)
    .cooldownTime(Infinity)
    .warmupTicks(0)
    .d3AlphaDecay(0.03)
    .d3VelocityDecay(0.35)
    .d3AlphaMin(0)
    /* La couleur d'un trait dépend de trois choses : sa nature (elle est
       dans la scène), le thème courant, et la sélection. Les deux
       moteurs relisent cet accesseur, il n'y a donc rien à repousser. */
    .linkColor((l) => (voiléL(l) ? COULEUR_VOILEE() : couleurL(l)))
    .linkDirectionalArrowLength((l) => (l.fleche ? 3.5 : 0))
    /* La pointe AU RAS de la bille d'arrivée — chaque moteur connaît le vrai
       rayon (cf. nodeVal) —, et sur SA courbe quand plusieurs relations
       relient les deux mêmes classes : un trait par relation, comme dans
       l'application. */
    .linkDirectionalArrowRelPos(1)
    .linkCurvature((l) => l.courbure || 0)
    .onNodeDrag(() => donnerDeLEnergie(2500))
    /* La bibliothèque fixe le nœud qu'elle vient de traîner ; on le rend
       à la simulation, SAUF s'il est épinglé — c'est là toute la
       différence entre tirer pour regarder et retenir pour composer. */
    .onNodeDragEnd((n) => {
      if (n && !épinglés.has(n.id)) { n.fx = null; n.fy = null; n.fz = null; }
      donnerDeLEnergie();
    });
}

/* ================================ 2D ================================ */
// The opening view intentionally extends beyond the viewport; Fit still shows the whole graph.
const ZOOM_INITIAL_2D = 3.2;
const DISTANCE_INITIALE_3D = 0.32;

function monter2d() {
  hote.style.visibility = "hidden";
  const g = new ForceGraph(hote);
  const animation = créerExplosion(g, false);
  const zoomAuto = créerZoomAutomatique((facteur) => g.zoom(g.zoom() / facteur, 0));
  let prêtÀMontrer = false;
  reglagesCommuns(g)
    .minZoom(0.02)
    .maxZoom(24)
    .linkVisibility((l) => propriétésVisibles || !lienDePropriété(l))
    .linkWidth((l) => l.ep)
    /* Le rayon DESSINÉ, que la bibliothèque prend pour poser la pointe
       (racine carrée de la valeur × taille relative). Sans lui elle croit
       des disques de quatre, et la pointe finit sous le disque d'arrivée.
       Et une pointe de six : le sens se lit sur elle. */
    .nodeRelSize(1)
    .nodeVal((n) => n.r * n.r)
    .linkDirectionalArrowLength((l) => (l.fleche ? 6 : 0))
    .nodeCanvasObject((n, ctx, echelle) => {
      const voilé = voiléN(n.id);
      ctx.globalAlpha = voilé ? OPACITE_VOILE : 1;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, 2 * Math.PI);
      ctx.fillStyle = couleurN(n);
      ctx.fill();
      /* L'anneau de la classe ouverte : le même repère qu'en volume, et
         la seule chose qui relie le panneau au nuage. */
      if (n.id === choisi) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 3 / echelle, 0, 2 * Math.PI);
        ctx.lineWidth = 2 / echelle;
        ctx.strokeStyle = TH.encre;
        ctx.stroke();
      }
      /* Et l'anneau ORANGE de ce qui est retenu — pointillé, comme dans
         l'application, pour qu'il ne se confonde pas avec le précédent. */
      if (épinglés.has(n.id)) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 3.5 / echelle, 0, 2 * Math.PI);
        ctx.lineWidth = 1.6 / echelle;
        ctx.strokeStyle = "#e8a33d";
        ctx.setLineDash([4 / echelle, 3 / echelle]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
    })
    .nodePointerAreaPaint((n, couleur, ctx) => {
      ctx.fillStyle = couleur;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r + 3, 0, 2 * Math.PI);
      ctx.fill();
    });
  if (typeof g.linkLineDash === "function") g.linkLineDash((l) => l.tirets);

  /* DR site: the zoom at which the whole graph fits, found again every two
     seconds as the graph moves: names depend on the zoom relative to it.
     And the names written at the previous image, and the lobe names that
     can be clicked. */
  let kEnsemble = 0, kEnsembleTemps = -Infinity;
  function zoomDeLEnsemble(k) {
    const maintenant = performance.now();
    if (maintenant - kEnsembleTemps > 2000) {
      kEnsembleTemps = maintenant;
      const box = g.getGraphBbox();
      if (box) {
        kEnsemble = Math.min(
          Math.max(1, hote.clientWidth - 92) / Math.max(1, box.x[1] - box.x[0]),
          Math.max(1, hote.clientHeight - 92) / Math.max(1, box.y[1] - box.y[0])
        );
      }
    }
    return kEnsemble > 0 ? k / kEnsemble : 0;
  }
  let écritsAvant = new Map();
  let lobesÉcrits = [];
  const attributs2d = [];
  for (const n of S.noeuds) {
    for (let i = 0; i < (n.attributs || []).length; i++) {
      const propriété = propriétésParId.get(n.attributs[i][2]);
      if (!propriété) continue;
      const angle = (attributs2d.length + 1) * 2.399963;
      const distance = (n.r || 4) + 24 + 8 * Math.sqrt(i);
      attributs2d.push({ n, propriété, x: Math.cos(angle) * distance, y: Math.sin(angle) * distance });
    }
  }
  let liensPropriétés = [];
  function milieuLien2d(l, p) {
    const a = l.source, b = l.target;
    if (!a || !b || typeof a.x !== "number" || typeof b.x !== "number") return false;
    p.x = (a.x + b.x) / 2;
    p.y = (a.y + b.y) / 2;
    if (l.courbure) {
      p.x += l.courbure * (b.y - a.y) / 2;
      p.y -= l.courbure * (b.x - a.x) / 2;
    }
    return true;
  }

  /* Les noms, par-dessus tous les disques — posés avant, ils passeraient
     dessous. Ils suivent leur nœud : la physique les déplace avec lui. */
  g.onRenderFramePre(() => zoomAuto.avancer(animation.avancer(performance.now())));
  g.onRenderFramePost((ctx, echelle) => {
    /* Le même filet qu'en volume : une épingle rendue à la simulation par
       la bibliothèque est reposée à l'image suivante. */
    if (épinglés.size && !glisse.n) {
      for (const id of épinglés) {
        const n = parId.get(id);
        if (n && n.fx == null && typeof n.x === "number") { n.fx = n.x; n.fy = n.y; }
      }
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    const police = CHIP_FONT_SIZE / echelle;
    const policeLien = (S.policeLien || 12) / echelle;

    if (propriétésVisibles) {
      ctx.save();
      const p = { x: 0, y: 0 };
      const étatExplosion = animation.état();
      const écart = étatExplosion ? Math.min(1, étatExplosion.elapsed / 2500) : 1;
      for (const éteint of choisi || selectedGroup ? [false, true] : [false]) {
        ctx.globalAlpha = éteint ? 0.12 : 0.6;
        ctx.lineWidth = 1 / echelle;
        ctx.strokeStyle = TH.encreLien;
        ctx.beginPath();
        for (const a of attributs2d) {
          if (voiléN(a.n.id) !== éteint || typeof a.n.x !== "number" || typeof a.n.y !== "number") continue;
          ctx.moveTo(a.n.x, a.n.y);
          ctx.lineTo(a.n.x + a.x * écart, a.n.y + a.y * écart);
        }
        ctx.stroke();
        ctx.fillStyle = TH.second ? "#e5ba58" : "#c58a16";
        ctx.beginPath();
        for (const a of attributs2d) {
          if (voiléN(a.n.id) !== éteint || typeof a.n.x !== "number" || typeof a.n.y !== "number") continue;
          const x = a.n.x + a.x * écart, y = a.n.y + a.y * écart, rayon = 2.5 / echelle;
          ctx.moveTo(x + rayon, y);
          ctx.arc(x, y, rayon, 0, 2 * Math.PI);
        }
        ctx.fill();
        ctx.globalAlpha = éteint ? 0.12 : 0.8;
        ctx.fillStyle = TH.second ? "#8ab7ef" : "#3976b9";
        ctx.beginPath();
        for (const l of liensPropriétés) {
          if (voiléL(l) !== éteint || !milieuLien2d(l, p)) continue;
          ctx.rect(p.x - 2 / echelle, p.y - 2 / echelle, 4 / echelle, 4 / echelle);
        }
        ctx.fill();
      }
      ctx.restore();
    }

    /* DR site: the names are chosen in screen pixels (cf. WHICH NAMES TO
       WRITE), then written in the coordinates of the graph. */
    const zoom = zoomDeLEnsemble(echelle);
    const largeurToile = hote.clientWidth, hauteurToile = hote.clientHeight;
    const àLÉcran = (x, y) => {
      const p = g.graph2ScreenCoords(x, y);
      return p.x < -80 || p.y < -40 || p.x > largeurToile + 80 || p.y > hauteurToile + 40 ? null : p;
    };
    const candidats = [];
    const fondu = lobeNamesAlpha(zoom || 1);
    if (fondu > 0.02) {
      for (const { group, core } of currentLobeCores(false)) {
        if (!lobeNamed(group)) continue;
        let x = 0, y = 0;
        for (const n of core) { x += n.x; y += n.y; }
        x /= core.length; y /= core.length;
        const p = àLÉcran(x, y);
        if (!p) continue;
        candidats.push({ kind: "lobe", key: "lobe:" + group.name, group, tier: 1, weight: group.members.size,
          x: p.x, y: p.y, w: lobeNameWidth(group), h: LOBE_HEIGHT, gx: x, gy: y, alpha: fondu,
          offsets: lobeNameOffsets(lobeNameWidth(group), LOBE_HEIGHT) });
      }
    }
    if (zoom) {
      for (const n of S.noeuds) {
        /* Un nom voilé ne s'atténue pas : il s'en va. À un huitième de
           teinte il ne se lit plus, et il continue d'occuper la place de
           celui qu'on veut lire. */
        if (typeof n.x !== "number" || voiléN(n.id)) continue;
        const tier = classTier(n);
        if (tier === 3 && n.r * zoom < CLASS_NAME_SIZE) continue;
        const largeur = n.id === choisi ? chosenNameWidth(n) : classNameWidth(n);
        let x = n.x, y = n.y;
        const ecart = n.r + (3 + CHIP_HEIGHT / 2) / echelle;
        if (n.lpos === 1) y = n.y - ecart;
        else if (n.lpos === 2) x = n.x + largeur / echelle / 2 + n.r + 3 / echelle;
        else if (n.lpos === 3) x = n.x - largeur / echelle / 2 - n.r - 3 / echelle;
        else y = n.y + ecart;
        const p = àLÉcran(x, y);
        if (!p) continue;
        candidats.push({ kind: "classe", key: n.id, text: n.label, tier, weight: n.r + (n.lpos !== undefined ? 20 : 0),
          x: p.x, y: p.y, w: largeur, h: CHIP_HEIGHT, gx: x, gy: y });
      }
      for (const l of g.graphData().links) {
        // DR site: the names of relations are those of the chosen class only
        if (!l.rel || !choisi || voiléL(l) || (!propriétésVisibles && lienDePropriété(l))) continue;
        const a = l.source, b = l.target;
        if (!a || typeof a.x !== "number" || !b || typeof b.x !== "number") continue;
        const t = l.lt === undefined ? 0.5 : l.lt;
        let mx = a.x + (b.x - a.x) * t;
        let my = a.y + (b.y - a.y) * t;
        /* Sur SA courbe : la Bézier quadratique de la bibliothèque, point de
           contrôle au milieu décalé de courbure × (dy, −dx). */
        if (l.courbure) {
          const cx = (a.x + b.x) / 2 + l.courbure * (b.y - a.y);
          const cy = (a.y + b.y) / 2 - l.courbure * (b.x - a.x);
          const u = 1 - t;
          mx = u * u * a.x + 2 * u * t * cx + t * t * b.x;
          my = u * u * a.y + 2 * u * t * cy + t * t * b.y;
        } else if (l.lslot) {
          const dx = b.x - a.x, dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          let px = -dy / len, py = dx / len;
          if (l.lflip) { px = -px; py = -py; }
          const gap = Math.max(6 / echelle, 2.5);
          mx += px * gap * l.lslot;
          my += py * gap * l.lslot;
        }
        const p = àLÉcran(mx, my);
        if (!p) continue;
        candidats.push({ kind: "relation", key: "lien:" + a.id + ">" + b.id + ":" + l.rel, text: l.rel, tier: 2, weight: 12,
          x: p.x, y: p.y, w: textWidth(l.rel, LINK_FONT), h: (S.policeLien || 12) + 3, gx: mx, gy: my });
      }
    }
    const { placed: écrits, places } = placeLabels(candidats, écritsAvant, zonesOccupées(), budgetDeNoms(),
      { w: largeurToile, h: hauteurToile });
    écritsAvant = places;
    // A lobe name that is fading out is no longer clicked instead of the class under it
    lobesÉcrits = écrits.filter((c) => c.kind === "lobe" && c.alpha >= 0.5);

    // DR site: the pale ground of a name, with round ends
    const fondDeNom = (gauche, haut, largeur, hauteur) => {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(gauche, haut, largeur, hauteur, hauteur / 2);
      else ctx.rect(gauche, haut, largeur, hauteur);
      ctx.fill();
    };
    // The classes: a chip with a dot of the class's colour, the chosen one in bold and ringed
    ctx.textAlign = "left";
    for (const c of écrits) {
      if (c.kind !== "classe") continue;
      const n = parId.get(c.key);
      const choisie = c.key === choisi;
      const largeur = c.w / echelle, hauteur = CHIP_HEIGHT / echelle;
      const gauche = c.gx - largeur / 2;
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = TH.halo;
      fondDeNom(gauche, c.gy - hauteur / 2, largeur, hauteur);
      ctx.globalAlpha = 1;
      if (choisie) {
        ctx.lineWidth = 1.5 / echelle;
        ctx.strokeStyle = TH.encre;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(gauche + (CHIP_PAD + CHIP_DOT / 2) / echelle, c.gy, CHIP_DOT / 2 / echelle, 0, 2 * Math.PI);
      ctx.fillStyle = n ? couleurN(n) : TH.encre;
      ctx.fill();
      ctx.font = choisie ? "bold " + 13.5 / echelle + "px " + FONT_FAMILY : police + "px " + FONT_FAMILY;
      ctx.fillStyle = TH.encre;
      ctx.fillText(c.text, gauche + (CHIP_PAD + CHIP_DOT + CHIP_GAP) / echelle, c.gy);
    }
    ctx.textAlign = "center";
    ctx.font = policeLien + "px " + FONT_FAMILY;
    ctx.lineWidth = 2.5 / echelle;
    ctx.strokeStyle = TH.halo;
    ctx.fillStyle = TH.encreLien;
    for (const c of écrits) {
      if (c.kind !== "relation") continue;
      ctx.strokeText(c.text, c.gx, c.gy);
      ctx.fillText(c.text, c.gx, c.gy);
    }
    // The lobe names: a chip too, bigger, with a dot of the lobe's colour
    ctx.font = "bold " + LOBE_FONT_SIZE / echelle + "px " + FONT_FAMILY;
    ctx.textAlign = "left";
    for (const c of écrits) {
      if (c.kind !== "lobe") continue;
      const gauche = c.gx + (c.dx - c.w / 2) / echelle;
      const milieu = c.gy + c.dy / echelle;
      const hauteur = LOBE_HEIGHT / echelle;
      ctx.globalAlpha = c.alpha * 0.92;
      ctx.fillStyle = TH.halo;
      fondDeNom(gauche, milieu - hauteur / 2, c.w / echelle, hauteur);
      ctx.globalAlpha = c.alpha;
      ctx.beginPath();
      ctx.arc(gauche + (LOBE_PAD + 4) / echelle, milieu, 4 / echelle, 0, 2 * Math.PI);
      ctx.fillStyle = groupColour(c.group);
      ctx.fill();
      ctx.fillStyle = TH.encre;
      ctx.fillText(c.group.name, gauche + (LOBE_PAD + LOBE_DOT) / echelle, milieu);
    }
    ctx.globalAlpha = 1;
    if (prêtÀMontrer) { hote.style.visibility = ""; prêtÀMontrer = false; }
  });

  g.graphData({ nodes: S.noeuds, links: liensBruts.map((l) => Object.assign({}, l)) });
  liensPropriétés = g.graphData().links.filter((l) =>
    l.genre === "property" && propriétésParId.has(l.propriété));
  poserLesForces(g, false);
  reposerLesÉpingles();
  couche.style.display = "none";
  couche.innerHTML = "";

  /* ------------------------------------------------------------------
     ATTRAPER UN NŒUD À LA MAIN.

     La bibliothèque désigne ce qui est sous la souris en relisant un
     canvas où chaque nœud est peint dans une couleur qui l'identifie. Ce
     canvas n'est repeint qu'une fois toutes les huit dixièmes de seconde,
     et dans le repère du GRAPHE — deux défauts qui se cumulent : la carte
     a du retard sur un graphe qui respire, et la zone de capture rétrécit
     avec le dézoom. Mesuré dans l'application : deux glissements sur cinq
     attrapaient leur nœud, les trois autres déplaçaient la vue.

     On fait donc le même travail qu'elle : la distance aux positions
     RÉELLES, à l'instant du geste, avec une tolérance en pixels d'écran —
     viser une bille revient au même de près et de loin.

     Le relâchement LIBÈRE le nœud (et non le fixe) : c'est ce qui fait
     l'élasticité, le voisinage le ramène. ------------------------------ */
  g.enableNodeDrag(false);
  const toile2d = hote;
  let cadre = toile2d.getBoundingClientRect();
  const remesurer = () => { cadre = toile2d.getBoundingClientRect(); };
  window.addEventListener("resize", remesurer);
  window.addEventListener("scroll", remesurer, true);

  /* Le drapeau « bouge » distingue le CLIC du GLISSEMENT : sans lui, tirer une classe
     ouvrait sa fiche en la relâchant, et l'on ne pouvait plus déplacer
     quoi que ce soit sans se faire interrompre. Trois pixels — la main
     tremble un peu sur un clic franc. */
  const SEUIL_CLIC = 3;
  const glisse = { n: null, dx: 0, dy: 0, pointeur: -1, bouge: false, x0: 0, y0: 0 };
  const presseFond = { actif: false, x0: 0, y0: 0, propriété: null, lobe: null };
  const sous = (ev) => {
    const p = g.screen2GraphCoords(ev.clientX - cadre.left, ev.clientY - cadre.top);
    const k = g.zoom() || 1;
    let meilleur = null, meilleureD = Infinity;
    for (const n of g.graphData().nodes) {
      if (typeof n.x !== "number") continue;
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d < n.r + 6 / k && d < meilleureD) { meilleureD = d; meilleur = n; }
    }
    return { n: meilleur, p };
  };
  // DR site: the lobe name written under the pointer, if any
  const nomDeLobeSous = (ev) => {
    const x = ev.clientX - cadre.left, y = ev.clientY - cadre.top;
    return lobesÉcrits.find((c) => Math.abs(x - c.x) <= c.w / 2 && Math.abs(y - c.y) <= c.h / 2);
  };
  const propriétéSous = (ev) => {
    if (!propriétésVisibles) return null;
    const p = g.screen2GraphCoords(ev.clientX - cadre.left, ev.clientY - cadre.top);
    const k = g.zoom() || 1;
    const rayon = ev.pointerType === "touch" ? 9 : 6;
    const étatExplosion = animation.état();
    const écart = étatExplosion ? Math.min(1, étatExplosion.elapsed / 2500) : 1;
    let meilleure = null, distance = rayon * rayon;
    const vérifier = (x, y, propriété) => {
      const d = ((x - p.x) ** 2 + (y - p.y) ** 2) * k * k;
      if (d < distance) { meilleure = propriété; distance = d; }
    };
    for (const a of attributs2d) {
      if (!voiléN(a.n.id) && typeof a.n.x === "number" && typeof a.n.y === "number") {
        vérifier(a.n.x + a.x * écart, a.n.y + a.y * écart, a.propriété);
      }
    }
    const milieu = { x: 0, y: 0 };
    for (const l of liensPropriétés) {
      if (!voiléL(l) && milieuLien2d(l, milieu)) {
        vérifier(milieu.x, milieu.y, propriétésParId.get(l.propriété));
      }
    }
    return meilleure ? { propriété: meilleure, distance: Math.sqrt(distance) } : null;
  };
  const debut = (ev) => {
    if (ev.button !== 0 || glisse.n) return;
    const t = sous(ev);
    const propriété = propriétéSous(ev);
    const lobe = nomDeLobeSous(ev);
    // DR site: a lobe name is above the classes it covers, as in 3D
    if (!t.n || lobe || (propriété && propriété.distance <= 3)) {
      /* Rien sous le doigt : la vue se déplacera, comme il faut — et si
         elle ne se déplace pas, c'était un clic dans le vide, qui ferme
         la fiche. */
      presseFond.actif = true;
      presseFond.x0 = ev.clientX;
      presseFond.y0 = ev.clientY;
      presseFond.propriété = propriété && propriété.propriété;
      presseFond.lobe = lobe;
      return;
    }
    animation.retirer(t.n);
    glisse.n = t.n;
    glisse.bouge = false;
    glisse.x0 = ev.clientX;
    glisse.y0 = ev.clientY;
    glisse.dx = t.n.x - t.p.x;
    glisse.dy = t.n.y - t.p.y;
    glisse.pointeur = ev.pointerId;
    t.n.fx = t.n.x;
    t.n.fy = t.n.y;
    g.enablePanInteraction(false);
    if (toile2d.setPointerCapture) toile2d.setPointerCapture(ev.pointerId);
    donnerDeLEnergie(4000);
  };
  const bouge = (ev) => {
    const n = glisse.n;
    if (!n || ev.pointerId !== glisse.pointeur) return;
    if (Math.abs(ev.clientX - glisse.x0) > SEUIL_CLIC || Math.abs(ev.clientY - glisse.y0) > SEUIL_CLIC) {
      glisse.bouge = true;
    }
    const p = g.screen2GraphCoords(ev.clientX - cadre.left, ev.clientY - cadre.top);
    n.x = n.fx = p.x + glisse.dx;
    n.y = n.fy = p.y + glisse.dy;
    donnerDeLEnergie(4000);
  };
  const fin = (ev) => {
    const n = glisse.n;
    if (!n) {
      if (presseFond.actif && ev.type === "pointerup") {
        const immobile =
          Math.abs(ev.clientX - presseFond.x0) <= SEUIL_CLIC &&
          Math.abs(ev.clientY - presseFond.y0) <= SEUIL_CLIC;
        if (immobile) {
          // DR site: a click on the name of a lobe chooses it.
          if (presseFond.lobe) toggleLobe(presseFond.lobe.group);
          else if (presseFond.propriété && propriétésVisibles) montrerPropriété(presseFond.propriété);
          else montrerFiche(null);
        }
      }
      presseFond.actif = false;
      presseFond.propriété = null;
      presseFond.lobe = null;
      return;
    }
    if (ev.pointerId !== glisse.pointeur && ev.type !== "pointercancel") return;
    glisse.n = null;
    glisse.pointeur = -1;
    /* Une classe ÉPINGLÉE reste où on la dépose : c'est tout l'intérêt
       d'une épingle, et la lâcher ici l'aurait rendue à la simulation. */
    if (épinglés.has(n.id)) {
      n.fx = n.x;
      n.fy = n.y;
    } else if (!animation.retenir(n)) {
      n.fx = null;
      n.fy = null;
    }
    g.enablePanInteraction(true);
    donnerDeLEnergie();
    if (!glisse.bouge && ev.type === "pointerup") montrerFiche(n.id);
  };
  toile2d.addEventListener("pointerdown", debut, true);
  toile2d.addEventListener("pointermove", bouge);
  toile2d.addEventListener("pointerup", fin);
  toile2d.addEventListener("pointercancel", fin);

  function boîteFinale(filtre) {
    const nodes = g.graphData().nodes.filter(filtre).map(animation.positionFinale);
    if (!nodes.length) return null;
    const box = { x: [Infinity, -Infinity], y: [Infinity, -Infinity] };
    for (const n of nodes) {
      box.x[0] = Math.min(box.x[0], n.x - n.r);
      box.x[1] = Math.max(box.x[1], n.x + n.r);
      box.y[0] = Math.min(box.y[0], n.y - n.r);
      box.y[1] = Math.max(box.y[1], n.y + n.r);
    }
    return box;
  }
  function commencerExplosion() {
    animation.commencer();
    if (animation.état() && !choisi && !selectedGroup) zoomAuto.commencer();
  }
  let vivant = true;
  return {
    g,
    cadrer: () => {
      if (!animation.état()) { g.zoomToFit(400, 46); return; }
      const box = boîteFinale(() => true);
      if (!box) return;
      const k = Math.min((hote.clientWidth - 92) / Math.max(1, box.x[1] - box.x[0]),
        (hote.clientHeight - 92) / Math.max(1, box.y[1] - box.y[0]));
      g.centerAt((box.x[0] + box.x[1]) / 2, (box.y[0] + box.y[1]) / 2, 400);
      g.zoom(Math.max(0.02, k), 400);
    },
    viser: (n) => g.centerAt(n.x, n.y, 500),
    // DR site: the + and − buttons
    zoomer: (f) => g.zoom(g.zoom() * f, 250),
    /* DR site: frame some classes in the part of the canvas that the
       panels leave free. */
    frameNodes: (filtre, ms, margins) => {
      const box = animation.état() ? boîteFinale(filtre) : g.getGraphBbox(filtre);
      if (!box) return;
      const PAD = 40;
      const w = Math.max(80, hote.clientWidth - margins.left - margins.right - 2 * PAD);
      const h = Math.max(80, hote.clientHeight - margins.bottom - 2 * PAD);
      const k = Math.min(4, w / Math.max(1, box.x[1] - box.x[0]), h / Math.max(1, box.y[1] - box.y[0]));
      // How far the middle of the free part is from the middle of the canvas, in pixels
      const dx = (margins.left - margins.right) / 2;
      const dy = -margins.bottom / 2;
      g.centerAt((box.x[0] + box.x[1]) / 2 - dx / k, (box.y[0] + box.y[1]) / 2 - dy / k, ms);
      g.zoom(k, ms);
    },
    /* À plat, les anneaux sont PEINTS : rien à tenir à jour, la prochaine
       image les portera. */
    majÉpingles: () => {},
    rhabiller: () => { g.backgroundColor(TH.fond); },
    ouverture: () => {
      setTimeout(() => {
        if (!vivant) return;
        g.zoomToFit(0, 46);
        const zoom = ZOOM_INITIAL_2D / (mouvementRéduit.matches ? 1.3 : 1);
        g.zoom(Math.min(24, g.zoom() * zoom), 0);
        commencerExplosion();
        prêtÀMontrer = true;
      }, 60);
    },
    explosion: commencerExplosion,
    animationEnCours: () => !!animation.état(),
    libérerPourInteragir: animation.retirer,
    réveil: animation.reprendre,
    detruire: () => {
      vivant = false;
      zoomAuto.detruire();
      animation.detruire();
      hote.style.visibility = "";
      window.removeEventListener("resize", remesurer);
      window.removeEventListener("scroll", remesurer, true);
      toile2d.removeEventListener("pointerdown", debut, true);
      toile2d.removeEventListener("pointermove", bouge);
      toile2d.removeEventListener("pointerup", fin);
      toile2d.removeEventListener("pointercancel", fin);
      if (g._destructor) g._destructor();
    },
  };
}

/* ================================ 3D ================================ */
function monter3d() {
  if (!vue && S.noeuds.length) {
    échelleDisposition3d = 1.8;
    const centre = { x: 0, y: 0, z: 0 };
    for (const n of S.noeuds) {
      centre.x += n.x;
      centre.y += n.y;
      centre.z += n.z || 0;
    }
    centre.x /= S.noeuds.length; centre.y /= S.noeuds.length; centre.z /= S.noeuds.length;
    const cellule = (n) => [n.x, n.y, n.z || 0].map((v) => Math.floor(v / 120)).join(",");
    const densité = new Map();
    for (const n of S.noeuds) {
      const clé = cellule(n);
      densité.set(clé, (densité.get(clé) || 0) + 1);
    }
    for (const n of S.noeuds) {
      let hash = 2166136261;
      for (let i = 0; i < n.id.length; i++) hash = Math.imul(hash ^ n.id.charCodeAt(i), 16777619);
      hash >>>= 0;
      const angle = (hash % 10000) * 2 * Math.PI / 10000;
      const z = ((hash >>> 14) % 2001) / 1000 - 1;
      const horizontal = Math.sqrt(1 - z * z);
      const écart = Math.min(260, 55 + 35 * Math.sqrt(densité.get(cellule(n))));
      n.x = centre.x + (n.x - centre.x + Math.cos(angle) * horizontal * écart) * échelleDisposition3d * 1.5;
      n.y = centre.y + (n.y - centre.y + Math.sin(angle) * horizontal * écart) * échelleDisposition3d;
      n.z = centre.z + ((n.z || 0) - centre.z + z * écart) * échelleDisposition3d * 0.8;
    }
  }
  /* ------------------------------------------------------------------
     UN NUAGE À PLAT N'EST PAS UN NUAGE.

     Une scène exportée depuis la vue à plat n'a pas de profondeur : tous
     les nœuds y sont sur le même plan. Donnée telle quelle à la vue en
     volume, elle s'ouvre en carton découpé — et la simulation met de
     longues secondes à l'épaissir, parce qu'une répulsion entre points
     coplanaires ne pousse dans aucune direction hors du plan.

     Une profondeur d'amorce, de l'ordre de l'écart entre deux classes,
     suffit : elle donne à la simulation de quoi travailler, et l'on voit
     tout de suite un volume. */
  const sansProfondeur = S.noeuds.every((n) => !n.z);
  if (sansProfondeur) {
    let etendue = 0;
    for (const n of S.noeuds) etendue = Math.max(etendue, Math.abs(n.x), Math.abs(n.y));
    const amorce = Math.max(20, etendue / Math.max(2, Math.sqrt(S.noeuds.length)));
    for (const n of S.noeuds) n.z = (Math.random() - 0.5) * amorce;
  }
  const g = new ForceGraph3D(hote, { controlType: "orbit" });
  let unitéLigne = null, directionLigne = null, axeLigne = null;
  g.linkPositionUpdate((objet, position, lien) => {
    if (objet.type !== "Line") return false;
    const a = position.start, b = position.end;
    const distance = Math.hypot(b.x - a.x, (b.y || 0) - (a.y || 0), (b.z || 0) - (a.z || 0));
    if (lien.courbure || !distance) {
      if (objet.geometry === unitéLigne) {
        objet.geometry = unitéLigne.clone();
        objet.position.set(0, 0, 0);
        objet.quaternion.identity();
        objet.scale.set(1, 1, 1);
      }
      return false;
    }
    if (!unitéLigne) {
      unitéLigne = objet.geometry.clone();
      const points = unitéLigne.getAttribute("position");
      points.array.set([0, 0, 0, 0, 0, 1]);
      points.needsUpdate = true;
      unitéLigne.computeBoundingSphere();
      directionLigne = objet.position.clone();
      axeLigne = objet.position.clone().set(0, 0, 1);
    }
    if (objet.geometry !== unitéLigne) {
      const précédente = objet.geometry;
      objet.geometry = unitéLigne;
      précédente.dispose();
    }
    objet.position.set(a.x, a.y || 0, a.z || 0);
    // Uniform scaling preserves the graph library's line hit-test threshold.
    objet.scale.set(distance, distance, distance);
    directionLigne.set(b.x - a.x, (b.y || 0) - (a.y || 0), (b.z || 0) - (a.z || 0))
      .multiplyScalar(1 / distance);
    objet.quaternion.setFromUnitVectors(axeLigne, directionLigne);
    return true;
  });
  reglagesCommuns(g)
    /* Le rayon d'une sphère vaut la RACINE CUBIQUE de sa valeur : lui
       passer le rayon voulu tel quel donnait des billes de deux pixels. */
    .nodeVal((n) => n.r * n.r * n.r)
    .nodeRelSize(1)
    .nodeColor((n) => n.couleur)
    .nodeResolution(12)
    .nodeOpacity(1)
    .showNavInfo(false)
    .onNodeDrag((n) => { animation.retirer(n); donnerDeLEnergie(2500); })
    .onNodeDragEnd((n) => {
      if (n && !épinglés.has(n.id) && !animation.retenir(n)) { n.fx = null; n.fy = null; n.fz = null; }
      donnerDeLEnergie();
    })
    /* Ici le pointage de la bibliothèque fait l'affaire : il lance un
       rayon dans la scène à l'instant du clic, et non dans une carte
       repeinte toutes les huit dixièmes de seconde comme à plat.
       DR site: a click on a lobe name chooses the lobe, even over a class. */
    .onNodeClick((n, ev) => {
      const lobe = ev && nomDeLobeSous(ev);
      const propriété = ev && propriétéSous(ev, 3);
      if (lobe) toggleLobe(lobe.group);
      else if (propriété) montrerPropriété(propriété);
      else montrerFiche(n.id);
    })
    .onBackgroundClick((ev) => {
      const propriété = ev && propriétéSous(ev);
      const lobe = ev && nomDeLobeSous(ev);
      if (lobe) toggleLobe(lobe.group);
      else if (propriété) montrerPropriété(propriété);
      else montrerFiche(null);
    })
    // Lobe names take precedence; property links and markers open their details.
    .onLinkClick((l, ev) => {
      const propriété = (ev && propriétéSous(ev)) || propriétésParId.get(l.propriété);
      const lobe = ev && nomDeLobeSous(ev);
      if (lobe) toggleLobe(lobe.group);
      else if (propriété && propriétésVisibles) montrerPropriété(propriété);
    })
    .linkOpacity(0.5)
    .graphData({ nodes: S.noeuds, links: liensBruts.map((l) => Object.assign({}, l)) });
  poserLesForces(g, true);
  reposerLesÉpingles();

  const animation = créerExplosion(g, true);
  const zoomAuto = créerZoomAutomatique((facteur) => {
    const cam = g.camera(), controls = g.controls && g.controls();
    if (!cam || !controls || !controls.target) return;
    const t = controls.target, p = cam.position;
    g.cameraPosition({ x: t.x + (p.x - t.x) * facteur, y: t.y + (p.y - t.y) * facteur,
      z: t.z + (p.z - t.z) * facteur }, { x: t.x, y: t.y, z: t.z }, 0);
  });
  let afficherAttributs = false;
  function commencerExplosion() {
    afficherAttributs = true;
    animation.commencer();
    if (animation.état() && !choisi && !selectedGroup) zoomAuto.commencer();
  }
  const positionFinale = animation.positionFinale;

  /* ------------------------------------------------------------------
     LES BOUTONS DE LA SOURIS, COMME DANS L'APPLICATION.

     Clic DROIT pour tourner autour, clic GAUCHE pour déplacer. C'est
     l'inverse du réglage d'usine, et c'est le bon : la main gauche d'une
     souris sert à saisir — un nœud, la vue — tandis que tourner autour
     d'un objet est le geste qu'on fait en second, celui qu'on ne veut pas
     déclencher par mégarde en visant une classe.

     Les valeurs sont celles de three (MOUSE.ROTATE = 0, MOUSE.PAN = 2),
     écrites en clair : la page n'embarque pas three, seulement le moteur
     de graphe, et il ne publie pas ses constantes. */
  const ctrl = g.controls && g.controls();
  if (ctrl) ctrl.mouseButtons = { LEFT: 2, MIDDLE: 0, RIGHT: 0 };
  /* DR site: the wheel zooms towards the pointer, not towards the middle
     of the view: one aims at what one wants to see closer. */
  if (ctrl) ctrl.zoomToCursor = true;

  /* ------------------------------------------------------------------
     …ET LE CLIC DROIT IGNORE LES CLASSES.

     Le glissement de nœud lance son rayon sans regarder quel bouton est
     enfoncé : viser une bille pour tourner autour d'elle l'attrapait et
     la traînait, au lieu de faire pivoter la vue. Un lancer de rayon qui
     ne répond rien retire la sphère du pointage sans la retirer de la
     scène — elle se voit, elle ne s'attrape plus, et les contrôles
     d'orbite reçoivent le geste.

     Le bouton est relevé en CAPTURE sur le conteneur : il est ainsi connu
     avant que la toile, plus bas, ne traite l'événement — donc avant que
     le rayon ne parte. */
  let boutonEnfoncé = -1;
  const noterBouton = (ev) => { boutonEnfoncé = ev.button; };
  const oublierBouton = () => { boutonEnfoncé = -1; };
  hote.addEventListener("pointerdown", noterBouton, true);
  window.addEventListener("pointerup", oublierBouton, true);
  window.addEventListener("pointercancel", oublierBouton, true);

  /* ------------------------------------------------------------------
     HABILLER LA SCÈNE : couleur du thème, et extinction de ce que la
     sélection ne touche pas.

     En volume, une couleur n'est pas relue à chaque image comme sur une
     toile plate : elle est cuite dans un MATÉRIAU au moment du digest.
     Repousser l'accesseur de couleur ferait donc reconstruire les mille
     billes et les deux mille traits à chaque clic — c'est la leçon que
     l'application a déjà payée. On écrit donc les matériaux nous-mêmes,
     objet par objet.

     Et ils sont MUTUALISÉS par (couleur, éteint) : deux matériaux par
     teinte au lieu de mille, donc aucune recompilation de shader quand
     une sélection change — encore une leçon de l'application.

     Les objets naissent au digest, une milliseconde plus tard et par
     lots : tant qu'il en manque, on repasse à l'image suivante. */
  let protoN = null, protoL = null;
  const matsN = new Map(), matsL = new Map();
  function matériau(cache, proto, couleur, éteint) {
    if (!proto) return null;
    const clé = couleur + (éteint ? "|0" : "|1");
    let m = cache.get(clé);
    if (!m) {
      m = proto.clone();
      if (m.color && m.color.set) m.color.set(couleur);
      if (éteint) { m.transparent = true; m.opacity = OPACITE_VOILE; }
      else { m.transparent = proto.transparent; m.opacity = proto.opacity; }
      m.depthWrite = !éteint;
      cache.set(clé, m);
    }
    return m;
  }
  const formesFlèches = new Map();
  let habits = 0, habitsPosés = -1, flèchesVisibles = false;
  function habiller() {
    const data = g.graphData();
    let manque = false;
    for (const n of data.nodes) {
      const o = n.__threeObj;
      if (!o) { manque = true; continue; }
      /* Le clic droit ignore les classes : un rayon qui ne répond rien
         retire la bille du pointage sans la retirer de la scène. */
      if (!o.__gardée) {
        const rayonOriginal = o.raycast.bind(o);
        o.raycast = function (rc, is) {
          if (boutonEnfoncé > 0) return;
          rayonOriginal(rc, is);
        };
        o.__gardée = true;
      }
      if (!protoN && o.material) protoN = o.material;
      const m = matériau(matsN, protoN, couleurN(n), voiléN(n.id));
      if (m && o.material !== m) o.material = m;
    }
    for (const l of data.links) {
      const o = l.__lineObj;
      if (!o) { manque = true; continue; }
      const visible = propriétésVisibles || !lienDePropriété(l);
      o.visible = visible;
      if (l.__arrowObj) {
        const flèche = l.__arrowObj;
        flèche.visible = visible && (flèchesVisibles || (!!choisi && !voiléL(l)));
        const forme = flèche.geometry;
        if (forme && forme.type === "ConeGeometry" && forme.parameters) {
          // The graph creates identical transformed cones separately for every arrow.
          const clé = JSON.stringify(forme.parameters);
          const partagée = formesFlèches.get(clé);
          if (!partagée) formesFlèches.set(clé, forme);
          else if (forme !== partagée) {
            flèche.geometry = partagée;
            forme.dispose();
          }
        }
      }
      if (!o.__propriétéGardée) {
        const rayonOriginal = o.raycast.bind(o);
        o.raycast = (rc, is) => {
          if (propriétésVisibles || !lienDePropriété(l)) rayonOriginal(rc, is);
        };
        o.__propriétéGardée = true;
      }
      if (!protoL && o.material) protoL = o.material;
      const m = matériau(matsL, protoL, couleurL(l), voiléL(l));
      if (m && o.material !== m) o.material = m;
    }
    if (!manque) habitsPosés = habits;
  }

  /* Les noms, en HTML par-dessus la scène : il faudrait three pour
     fabriquer des sprites, et l'embarquer une seconde fois coûterait un
     mégaoctet pour écrire des mots. Ils portent une RÉFÉRENCE au nœud,
     non sa position d'alors : la physique les emmène avec lui. */
  couche.style.display = "";
  couche.innerHTML = "";
  const toileAttributs = document.createElement("canvas");
  toileAttributs.className = "explosion-attributs";
  toileAttributs.hidden = true;
  couche.appendChild(toileAttributs);
  const dessinAttributs = toileAttributs.getContext("2d");
  const liensPropriétés = g.graphData().links.filter((l) =>
    l.genre === "property" && propriétésParId.has(l.propriété));
  const attributsExplosion = [];
  for (const n of S.noeuds) {
    for (let i = 0; i < (n.attributs || []).length; i++) {
      const angle = (attributsExplosion.length + 1) * 2.399963;
      const z = 1 - 2 * (((attributsExplosion.length * 73) % 101) + 0.5) / 101;
      const horizontal = Math.sqrt(1 - z * z);
      const distance = (n.r || 4) + 24 + 8 * Math.sqrt(i);
      attributsExplosion.push({ n, propriété: propriétésParId.get(n.attributs[i][2]),
        x: Math.cos(angle) * horizontal * distance,
        y: Math.sin(angle) * horizontal * distance, z: z * distance });
    }
  }
  /* L'anneau de la classe ouverte. En HTML, comme les noms, et pour la
     même raison : dessiner un cercle dans la scène demanderait three, et
     l'embarquer une seconde fois coûterait un mégaoctet pour un rond. */
  const anneau = bloc("div", "anneau");
  anneau.style.display = "none";
  couche.appendChild(anneau);
  /* Les anneaux d'épingle, un par classe retenue. Ils naissent et
     meurent avec elles : une page où l'on n'épingle rien ne porte aucun
     élément de plus. */
  const anneauxÉpingle = new Map();
  /* DR site: the names to write are chosen at each image (cf. WHICH NAMES
     TO WRITE). Their elements are made the first time they are needed,
     then kept, and only shown or hidden. */
  const libellés = new Map();
  let écritsAvant = new Map();
  /* The lobe names written, and the one under the pointer. They let the
     gestures through to the graph, like the class names: a click on one is
     recognised in the click handlers of the library (cf. onNodeClick). */
  let lobesÉcrits = [];
  let lobeSurvolé = null;
  let propriétésÉcrites = [];
  const propriétéSous = (ev, rayon = 8) => {
    if (!propriétésVisibles) return null;
    const cadre = hote.getBoundingClientRect();
    const x = ev.clientX - cadre.left, y = ev.clientY - cadre.top;
    let meilleure = null, distance = rayon * rayon;
    for (const p of propriétésÉcrites) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < distance) { meilleure = p.propriété; distance = d; }
    }
    return meilleure;
  };
  const nomDeLobeSous = (ev) => {
    const cadre = hote.getBoundingClientRect();
    const x = ev.clientX - cadre.left, y = ev.clientY - cadre.top;
    return lobesÉcrits.find((c) => Math.abs(x - c.x) <= c.w / 2 && Math.abs(y - c.y) <= c.h / 2);
  };
  const survolerLesLobes = (ev) => {
    const c = nomDeLobeSous(ev);
    const el = c ? libellés.get(c.key).el : null;
    if (el === lobeSurvolé) return;
    if (lobeSurvolé) lobeSurvolé.classList.remove("survol");
    if (el) el.classList.add("survol");
    lobeSurvolé = el;
  };
  hote.addEventListener("pointermove", survolerLesLobes);
  function libellé(c) {
    let item = libellés.get(c.key);
    if (item) return item;
    const el = document.createElement("span");
    item = { el, pastille: null, couleur: "", montré: false };
    if (c.kind === "lobe") {
      el.className = "nom nom-lobe";
      item.pastille = bloc("span", "pastille");
      el.appendChild(item.pastille);
      el.appendChild(document.createTextNode(c.group.name));
    } else if (c.kind === "classe") {
      // DR site: a chip, with a dot of the class's colour (cf. WHICH NAMES TO WRITE)
      el.className = "nom";
      item.pastille = bloc("span", "pastille");
      el.appendChild(item.pastille);
      el.appendChild(document.createTextNode(c.text));
    } else {
      el.className = "nom relation";
      el.textContent = c.text;
    }
    el.style.display = "none";
    couche.appendChild(el);
    libellés.set(c.key, item);
    return item;
  }
  const liensNommés = [];
  for (const l of g.graphData().links) {
    if (!l.rel) continue;
    /* Les extrémités sont encore des IDENTIFIANTS à cet instant : le
       digest qui les remplacera par les objets nœuds est programmé une
       milliseconde plus tard. Une étiquette qui aurait retenu la chaîne
       ne suivrait jamais rien — mesuré, aucun nom de relation n'appa-
       raissait en volume. On résout donc nous-mêmes. */
    const a = typeof l.source === "object" ? l.source : parId.get(l.source);
    const b = typeof l.target === "object" ? l.target : parId.get(l.target);
    if (!a || !b) continue;
    liensNommés.push({ lien: l, a: a, b: b, c: l.courbure || 0, key: "lien:" + liensNommés.length });
  }

  /* DR site: the names of this image. The zoom is the distance at which
     the whole graph fits (found by cadrer) over the distance to the point
     looked at; a class must also be near enough itself, so that the far
     side of the graph is not named. */
  let reculEnsemble = 0;
  function écrireLesNoms(cam, l, h, pxParUnite) {
    const cible = ctrl && ctrl.target;
    const recul = cible ? Math.hypot(cam.position.x - cible.x, cam.position.y - cible.y, cam.position.z - cible.z) : 0;
    const zoom = reculEnsemble && recul ? reculEnsemble / recul : 0;
    const dedans = () => ou.x >= -80 && ou.y >= -40 && ou.x <= l + 80 && ou.y <= h + 40;
    /* Ce qui est loin s'efface : sans cela les noms du fond se mêlent
       à ceux du premier plan et l'on ne sait plus lequel est lequel. */
    const opacité = () => Math.max(0.18, Math.min(1, 900 / ou.d));
    const candidats = [];
    const fondu = lobeNamesAlpha(zoom || 1);
    if (fondu > 0.02) {
      for (const { group, core } of currentLobeCores(true)) {
        if (!lobeNamed(group)) continue;
        let x = 0, y = 0, z = 0;
        for (const n of core) { x += n.x; y += n.y; z += n.z || 0; }
        if (!projeter(cam, l, h, x / core.length, y / core.length, z / core.length, ou) || !dedans()) continue;
        candidats.push({ kind: "lobe", key: "lobe:" + group.name, group, tier: 1, weight: group.members.size,
          x: ou.x, y: ou.y, w: lobeNameWidth(group), h: LOBE_HEIGHT, opacity: fondu,
          offsets: lobeNameOffsets(lobeNameWidth(group), LOBE_HEIGHT) });
      }
    }
    if (zoom) {
      for (const n of S.noeuds) {
        /* Un nom que la sélection éteint s'en va, il ne pâlit pas : à un
           septième de teinte il ne se lit plus et tient toujours la
           place de celui qu'on cherche. */
        if (typeof n.x !== "number" || voiléN(n.id)) continue;
        const tier = classTier(n);
        if (!projeter(cam, l, h, n.x, n.y, n.z || 0, ou) || !dedans()) continue;
        if (tier === 3 && n.r * Math.min(zoom, reculEnsemble / ou.d) < CLASS_NAME_SIZE) continue;
        /* DR site: the names of the classes a choice lights up stay plain;
           the others pale with the distance, and the far ones are left
           out, so that the names written are those of the classes near. */
        const pâleur = tier <= 2 ? 1 : opacité();
        if (pâleur < 0.35) continue;
        const sous = (n.r * pxParUnite) / ou.d + 7;
        candidats.push({ kind: "classe", key: n.id, text: n.label, tier, node: n,
          weight: (n.r + (n.lpos !== undefined ? 20 : 0)) * (reculEnsemble ? reculEnsemble / ou.d : 1),
          x: ou.x, y: ou.y + sous + CHIP_HEIGHT / 2, w: n.id === choisi ? chosenNameWidth(n) : classNameWidth(n), h: CHIP_HEIGHT,
          transform: "translate(-50%," + sous + "px) translate(" + ou.x + "px," + ou.y + "px)", opacity: pâleur });
      }
      for (const r of liensNommés) {
        const a = r.a, b = r.b;
        // DR site: the names of relations are those of the chosen class only
        if (!choisi || (!propriétésVisibles && lienDePropriété(r.lien)) ||
            typeof a.x !== "number" || typeof b.x !== "number" || voiléL(r.lien)) continue;
        let x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = ((a.z || 0) + (b.z || 0)) / 2;
        /* Sur SA courbe quand plusieurs relations relient les deux mêmes
           classes : le milieu d'une Bézier quadratique est à mi-chemin du
           point de contrôle, que la bibliothèque décale de courbure fois
           (dy, -dx, 0) — ou (-dz, 0, dx) pour un trait parallèle à z. */
        if (r.c) {
          const dx = b.x - a.x, dy = b.y - a.y, dz = (b.z || 0) - (a.z || 0);
          if (dx !== 0 || dy !== 0) { x += (r.c * dy) / 2; y -= (r.c * dx) / 2; }
          else { x -= (r.c * dz) / 2; z += (r.c * dx) / 2; }
        }
        if (!projeter(cam, l, h, x, y, z, ou) || !dedans()) continue;
        candidats.push({ kind: "relation", key: r.key, text: r.lien.rel, tier: 2, weight: 12,
          x: ou.x, y: ou.y, w: textWidth(r.lien.rel, LINK_FONT), h: (S.policeLien || 12) + 3, opacity: opacité() });
      }
    }
    const { placed: écrits, places } = placeLabels(candidats, écritsAvant, zonesOccupées(), budgetDeNoms(), { w: l, h });
    // A lobe name that is fading out is no longer clicked instead of the class under it
    lobesÉcrits = écrits.filter((c) => c.kind === "lobe" && c.opacity >= 0.5);
    if (lobeSurvolé && !lobesÉcrits.some((c) => libellés.get(c.key).el === lobeSurvolé)) {
      lobeSurvolé.classList.remove("survol");
      lobeSurvolé = null;
    }
    for (const c of écrits) {
      const item = libellé(c);
      if (!item.montré) { item.el.style.display = ""; item.montré = true; }
      item.el.style.transform = c.transform || "translate(-50%,-50%) translate(" + c.x + "px," + c.y + "px)";
      item.el.style.opacity = String(c.opacity);
      if (item.pastille) {
        const couleur = c.kind === "lobe" ? groupColour(c.group) : couleurN(c.node);
        if (item.couleur !== couleur) { item.pastille.style.background = couleur; item.couleur = couleur; }
      }
      if (c.kind === "classe") {
        const choisie = c.key === choisi;
        if (item.choisie !== choisie) { item.el.classList.toggle("choisi", choisie); item.choisie = choisie; }
      }
    }
    for (const [key, item] of libellés) {
      if (item.montré && !places.has(key)) { item.el.style.display = "none"; item.montré = false; }
    }
    écritsAvant = places;
  }

  /* Le produit projection × vue, refait par image : ce que fait
     Vector3.project de three, sans avoir besoin de three. */
  function projeter(cam, l, h, x, y, z, out) {
    const P = cam.projectionMatrix.elements;
    const V = cam.matrixWorldInverse.elements;
    const vx = V[0] * x + V[4] * y + V[8] * z + V[12];
    const vy = V[1] * x + V[5] * y + V[9] * z + V[13];
    const vz = V[2] * x + V[6] * y + V[10] * z + V[14];
    const cw = P[3] * vx + P[7] * vy + P[11] * vz + P[15];
    if (cw <= 0) return false;
    out.x = ((P[0] * vx + P[4] * vy + P[8] * vz + P[12]) / cw) * 0.5 * l + l / 2;
    out.y = -((P[1] * vx + P[5] * vy + P[9] * vz + P[13]) / cw) * 0.5 * h + h / 2;
    out.d = cw;
    return true;
  }

  function dessinerAttributs(cam, l, h) {
    propriétésÉcrites = [];
    if (!propriétésVisibles || !afficherAttributs ||
        (!attributsExplosion.length && !liensPropriétés.length)) {
      toileAttributs.hidden = true;
      return;
    }
    toileAttributs.hidden = false;
    if (toileAttributs.width !== l || toileAttributs.height !== h) {
      toileAttributs.width = l;
      toileAttributs.height = h;
    }
    dessinAttributs.clearRect(0, 0, l, h);
    const départ = { x: 0, y: 0, d: 1 }, arrivée = { x: 0, y: 0, d: 1 };
    const étatExplosion = animation.état();
    const écart = étatExplosion ? Math.min(1, étatExplosion.elapsed / 2500) : 1;
    for (const éteint of [false, true]) {
      dessinAttributs.globalAlpha = éteint ? 0.12 : 0.6;
      dessinAttributs.strokeStyle = TH.encreLien;
      dessinAttributs.fillStyle = TH.encreLien;
      dessinAttributs.beginPath();
      const points = [];
      for (const a of attributsExplosion) {
        const n = a.n;
        if (voiléN(n.id) !== éteint ||
            !projeter(cam, l, h, n.x, n.y, n.z || 0, départ) ||
            !projeter(cam, l, h, n.x + a.x * écart, n.y + a.y * écart,
              (n.z || 0) + a.z * écart, arrivée)) continue;
        dessinAttributs.moveTo(départ.x, départ.y);
        dessinAttributs.lineTo(arrivée.x, arrivée.y);
        points.push([arrivée.x, arrivée.y]);
        if (!éteint && a.propriété && arrivée.x >= 0 && arrivée.x <= l && arrivée.y >= 0 && arrivée.y <= h) {
          propriétésÉcrites.push({ x: arrivée.x, y: arrivée.y, propriété: a.propriété });
        }
      }
      dessinAttributs.stroke();
      dessinAttributs.fillStyle = TH.second ? "#e5ba58" : "#c58a16";
      dessinAttributs.beginPath();
      for (const p of points) {
        dessinAttributs.moveTo(p[0] + 2.5, p[1]);
        dessinAttributs.arc(p[0], p[1], 2.5, 0, 2 * Math.PI);
      }
      dessinAttributs.fill();
    }
    const milieu = { x: 0, y: 0, d: 1 };
    for (const éteint of [false, true]) {
      dessinAttributs.globalAlpha = éteint ? 0.12 : 0.8;
      dessinAttributs.fillStyle = TH.second ? "#8ab7ef" : "#3976b9";
      dessinAttributs.beginPath();
      for (const lien of liensPropriétés) {
        const propriété = propriétésParId.get(lien.propriété);
        const a = lien.source, b = lien.target;
        if (voiléL(lien) !== éteint ||
            typeof a.x !== "number" || typeof b.x !== "number") continue;
        let x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = ((a.z || 0) + (b.z || 0)) / 2;
        if (lien.courbure) {
          const dx = b.x - a.x, dy = b.y - a.y, dz = (b.z || 0) - (a.z || 0);
          if (dx || dy) { x += lien.courbure * dy / 2; y -= lien.courbure * dx / 2; }
          else z += lien.courbure * dx / 2;
          if (!dx && !dy) x -= lien.courbure * dz / 2;
        }
        if (!projeter(cam, l, h, x, y, z, milieu) ||
            milieu.x < 0 || milieu.x > l || milieu.y < 0 || milieu.y > h) continue;
        dessinAttributs.rect(milieu.x - 2, milieu.y - 2, 4, 4);
        if (!éteint) propriétésÉcrites.push({ x: milieu.x, y: milieu.y, propriété });
      }
      dessinAttributs.fill();
    }
    dessinAttributs.globalAlpha = 1;
  }

  /* FILET. La bibliothèque rend à la simulation le nœud qu'elle vient de
     traîner, et selon les versions elle le fait APRÈS nous avoir prévenus.
     Une épingle relâchée de la sorte est reposée à l'image suivante : le
     geste reste juste, et la classe ne s'échappe pas sous les yeux. */
  function tenirLesÉpingles() {
    for (const id of épinglés) {
      const n = parId.get(id);
      if (n && n.fx == null && typeof n.x === "number") {
        n.fx = n.x; n.fy = n.y; n.fz = n.z;
      }
    }
  }

  const ou = { x: 0, y: 0, d: 1 };
  let vivant = true;
  // DR site: asleep (cf. SLEEP), nothing moves on the screen: the loop waits to be woken up
  let replacerEnAttente = false;
  function replacer(temps) {
    if (!vivant) return;
    if (endormi) {
      animation.reprendre();
      replacerEnAttente = true;
      return;
    }
    zoomAuto.avancer(animation.avancer(temps));
    if (épinglés.size) tenirLesÉpingles();
    const cam = g.camera();
    const l = hote.clientWidth, h = hote.clientHeight;
    if (cam) {
      const cible = ctrl && ctrl.target;
      const recul = cible && Math.hypot(cam.position.x - cible.x, cam.position.y - cible.y, cam.position.z - cible.z);
      const montrerFlèches = !!(recul && reculEnsemble && reculEnsemble / recul >= 1.8);
      if (montrerFlèches !== flèchesVisibles) { flèchesVisibles = montrerFlèches; habits++; }
      if (habitsPosés !== habits) habiller();
      cam.updateMatrixWorld();
      const fov = ((cam.fov || 50) * Math.PI) / 180;
      const pxParUnite = h / (2 * Math.tan(fov / 2));
      dessinerAttributs(cam, l, h);
      écrireLesNoms(cam, l, h, pxParUnite);
      /* Les anneaux d'épingle, posés puis suivis comme les noms. */
      for (const id of épinglés) {
        if (anneauxÉpingle.has(id)) continue;
        const el = bloc("div", "anneau epingle");
        couche.appendChild(el);
        anneauxÉpingle.set(id, el);
      }
      for (const [id, el] of anneauxÉpingle) {
        if (!épinglés.has(id)) { el.remove(); anneauxÉpingle.delete(id); continue; }
        const n = parId.get(id);
        if (!n || typeof n.x !== "number" || !projeter(cam, l, h, n.x, n.y, n.z || 0, ou)) {
          el.style.display = "none";
          continue;
        }
        const d = Math.max(14, ((n.r * pxParUnite) / ou.d) * 2 + 8);
        el.style.display = "";
        el.style.width = d + "px";
        el.style.height = d + "px";
        el.style.opacity = voiléN(id) ? String(OPACITE_VOILE) : "1";
        el.style.transform = "translate(-50%,-50%) translate(" + ou.x + "px," + ou.y + "px)";
      }
      const vedette = choisi ? parId.get(choisi) : null;
      if (!vedette || typeof vedette.x !== "number" ||
          !projeter(cam, l, h, vedette.x, vedette.y, vedette.z || 0, ou)) {
        anneau.style.display = "none";
      } else {
        /* Le diamètre suit la perspective — l'anneau colle à la bille de
           près comme de loin —, avec un minimum pour qu'il reste visible
           quand la classe n'est plus qu'un point au fond. */
        const d = Math.max(16, ((vedette.r * pxParUnite) / ou.d) * 2 + 10);
        anneau.style.display = "";
        anneau.style.width = d + "px";
        anneau.style.height = d + "px";
        anneau.style.transform = "translate(-50%,-50%) translate(" + ou.x + "px," + ou.y + "px)";
      }
    }
    requestAnimationFrame(replacer);
  }
  requestAnimationFrame(replacer);

  const cadrer = (ms, facteur = 1) => {
    /* DR site: animated, the fit and the turn below are two moves at once,
       and the last one wins, keeping the distance and the target of before:
       after a lobe had been framed, the whole graph never came back. The pose
       is therefore found by an immediate re-framing, and then travelled to
       in one move. */
    const cam0 = g.camera();
    const ctrl0 = g.controls && g.controls();
    if (ms && cam0 && ctrl0 && ctrl0.target) {
      const depart = { x: cam0.position.x, y: cam0.position.y, z: cam0.position.z };
      const cibleDepart = { x: ctrl0.target.x, y: ctrl0.target.y, z: ctrl0.target.z };
      cadrer(0);
      const t = g.controls().target;
      const arrivee = { x: cam0.position.x, y: cam0.position.y, z: cam0.position.z };
      const cibleArrivee = { x: t.x, y: t.y, z: t.z };
      g.cameraPosition(depart, cibleDepart, 0);
      g.cameraPosition(arrivee, cibleArrivee, ms);
      return;
    }
    /* DR site: fitted on the places of the classes rather than on the drawn
       spheres (what zoomToFit measures): in a tab opened in the background
       nothing has been drawn yet, everything measured as one sphere in the
       middle, and the graph opened from a few steps away. The camera aims at
       the middle of the classes, far enough for all of them to fit. */
    const camFit = g.camera();
    const noeudsFit = g.graphData().nodes.filter((n) => typeof n.x === "number").map(positionFinale);
    if (camFit && noeudsFit.length) {
      let cx = 0, cy = 0, cz = 0;
      for (const n of noeudsFit) { cx += n.x; cy += n.y; cz += n.z || 0; }
      cx /= noeudsFit.length; cy /= noeudsFit.length; cz /= noeudsFit.length;
      let rayon = 0;
      for (const n of noeudsFit) rayon = Math.max(rayon,
        Math.hypot(n.x - cx, n.y - cy, (n.z || 0) - cz) + (n.r || 0));
      const H = Math.max(1, hote.clientHeight);
      const tanDemiFov = Math.tan(((camFit.fov || 50) * Math.PI) / 360);
      const demiAngle = Math.atan((tanDemiFov * Math.min(hote.clientWidth || H, H)) / H);
      const reculFit = Math.max(120, facteur * rayon / Math.sin(demiAngle));
      g.cameraPosition({ x: cx, y: cy, z: cz + reculFit }, { x: cx, y: cy, z: cz }, 0);
    } else {
      g.zoomToFit(0, 60);
    }
    // DR site: the distance at which the whole graph fits is the zoom 1 of the names (cf. écrireLesNoms)
    const camEnsemble = g.camera();
    const cibleEnsemble = g.controls() && g.controls().target;
    if (camEnsemble && cibleEnsemble) {
      reculEnsemble = Math.hypot(camEnsemble.position.x - cibleEnsemble.x,
        camEnsemble.position.y - cibleEnsemble.y, camEnsemble.position.z - cibleEnsemble.z);
    }
    /* Le cadrage ne change que la DISTANCE ; on remet la caméra sur l'angle
       sous lequel la vue était regardée. La distance reste celle qu'il vient
       de trouver : la page s'ouvre entière, sur un mur comme sur un
       téléphone. */
    const d = S.direction;
    if (!d) return;
    const cam = g.camera();
    const cible = (g.controls() && g.controls().target) || { x: 0, y: 0, z: 0 };
    if (!cam) return;
    const recul = Math.hypot(cam.position.x - cible.x, cam.position.y - cible.y, cam.position.z - cible.z) || 300;
    const n = Math.hypot(d[0], d[1], d[2]) || 1;
    g.cameraPosition(
      { x: cible.x + (d[0] / n) * recul, y: cible.y + (d[1] / n) * recul, z: cible.z + (d[2] / n) * recul },
      cible,
      ms === undefined ? 0 : ms
    );
  };
  return {
    g,
    cadrer: () => cadrer(500),
    /* DR site: the + and − buttons bring the camera nearer to what it
       looks at, or further, within reason. */
    zoomer: (f) => {
      const cam = g.camera();
      const ctrl2 = g.controls && g.controls();
      if (!cam || !ctrl2 || !ctrl2.target) return;
      const t = ctrl2.target, p = cam.position;
      const recul = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z) || 1;
      const voulu = Math.max(30, Math.min(recul / f, 3 * (reculEnsemble || recul)));
      const s = voulu / recul;
      g.cameraPosition(
        { x: t.x + (p.x - t.x) * s, y: t.y + (p.y - t.y) * s, z: t.z + (p.z - t.z) * s },
        { x: t.x, y: t.y, z: t.z },
        250
      );
    },
    /* DR site: frame some classes in the part of the canvas that the
       panels leave free, seen from the same direction as now. */
    frameNodes: (filtre, ms, margins) => {
      const cam = g.camera();
      const ctrl2 = g.controls && g.controls();
      if (!cam || !ctrl2 || !ctrl2.target) return;
      const noeuds = g.graphData().nodes.filter((n) => filtre(n) && typeof n.x === "number").map(positionFinale);
      if (!noeuds.length) return;
      let cx = 0, cy = 0, cz = 0;
      for (const n of noeuds) { cx += n.x; cy += n.y; cz += n.z || 0; }
      cx /= noeuds.length; cy /= noeuds.length; cz /= noeuds.length;
      let rayon = 0;
      for (const n of noeuds) rayon = Math.max(rayon, Math.hypot(n.x - cx, n.y - cy, (n.z || 0) - cz) + n.r);
      const H = hote.clientHeight;
      const w = Math.max(80, hote.clientWidth - margins.left - margins.right);
      const h = Math.max(80, H - margins.bottom);
      // The sphere around the classes fits in the smaller side of the free part
      const tanDemiFov = Math.tan(((cam.fov || 50) * Math.PI) / 360);
      const demiAngle = Math.atan((tanDemiFov * Math.min(w, h)) / H);
      const recul = Math.max(120, (rayon / Math.sin(demiAngle)) * 1.05);
      // From the target towards the camera, then the right and the up of the screen
      const t = ctrl2.target, p = cam.position;
      const lb = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z) || 1;
      const bx = (p.x - t.x) / lb, by = (p.y - t.y) / lb, bz = (p.z - t.z) / lb;
      const lr = Math.hypot(bz, bx) || 1;
      const rx = bz / lr, rz = -bx / lr;
      const ux = by * rz, uy = bz * rx - bx * rz, uz = -by * rx;
      // The middle of the classes goes to the middle of the free part
      const pixel = (2 * recul * tanDemiFov) / H;
      const dx = ((margins.left - margins.right) / 2) * pixel;
      const dy = (margins.bottom / 2) * pixel;
      const cible = { x: cx - rx * dx - ux * dy, y: cy - uy * dy, z: cz - rz * dx - uz * dy };
      g.cameraPosition(
        { x: cible.x + bx * recul, y: cible.y + by * recul, z: cible.z + bz * recul },
        cible,
        ms
      );
    },
    /* On DÉPLACE la caméra avec sa cible, au lieu de la faire pivoter sur
       place : tourner la tête vers une voisine ferait basculer tout le
       nuage sous les yeux, et l'on ne saurait plus d'où l'on vient. */
    /* Les anneaux sont posés par la boucle d'image ; changer de thème ou
       de sélection, en revanche, demande de repeindre les matériaux. */
    majÉpingles: () => {},
    rhabiller: () => { habits++; g.backgroundColor(TH.fond); },
    majPropriétés: () => {
      habits++;
      if (!propriétésVisibles) toileAttributs.hidden = true;
    },
    viser: (n) => {
      const cam = g.camera();
      const ctrl2 = g.controls && g.controls();
      if (!cam || !ctrl2 || !ctrl2.target) return;
      const t = ctrl2.target;
      const dx = n.x - t.x, dy = n.y - t.y, dz = (n.z || 0) - t.z;
      g.cameraPosition(
        { x: cam.position.x + dx, y: cam.position.y + dy, z: cam.position.z + dz },
        { x: n.x, y: n.y, z: n.z || 0 },
        500
      );
    },
    ouverture: () => {
      setTimeout(() => {
        if (!vivant) return;
        const distance = DISTANCE_INITIALE_3D * (mouvementRéduit.matches ? 1.3 : 1);
        commencerExplosion();
        cadrer(0, distance);
      }, 60);
    },
    explosion: commencerExplosion,
    animationEnCours: () => !!animation.état(),
    libérerPourInteragir: animation.retirer,
    // DR site: the names and the rings follow the graph again when it wakes up
    réveil: () => {
      if (!replacerEnAttente) return;
      replacerEnAttente = false;
      requestAnimationFrame(replacer);
    },
    detruire: () => {
      vivant = false;
      zoomAuto.detruire();
      animation.detruire();
      couche.innerHTML = "";
      hote.removeEventListener("pointerdown", noterBouton, true);
      hote.removeEventListener("pointermove", survolerLesLobes);
      window.removeEventListener("pointerup", oublierBouton, true);
      window.removeEventListener("pointercancel", oublierBouton, true);
      if (g._destructor) g._destructor();
    },
  };
}

/* ---- La bascule ----------------------------------------------------
   Les objets nœuds sont les MÊMES d'une vue à l'autre : leurs positions
   survivent donc au changement. En passant à plat, la profondeur cesse
   simplement d'être lue ; en passant en volume, la simulation la trouve
   — c'est ce que fait l'application, où les deux dispositions sont
   indépendantes. */
let vue = null;
let modeCourant = null;
/* DR site: each view has its own library (force-graph for 2D,
   3d-force-graph for 3D, six times heavier), loaded the first time the
   view is opened: a visitor who keeps to one view does not download the
   other. viewer.html starts downloading the library of the first view
   with the page (cf. DR_VIEW). */
let modeVoulu = null;
const BIBLIOTHEQUES = {
  "2d": { src: "vendor/force-graph.min.js", nom: "2D", prête: () => typeof ForceGraph === "function" },
  "3d": { src: "vendor/3d-force-graph.min.js", nom: "3D", prête: () => typeof ForceGraph3D === "function" },
};
const chargements = {};
function chargerLaBibliotheque(m) {
  const b = BIBLIOTHEQUES[m];
  if (b.prête()) return Promise.resolve();
  if (!chargements[m]) {
    chargements[m] = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = b.src;
      script.onload = () => (b.prête() ? resolve() : reject(new Error(b.src)));
      script.onerror = () => { script.remove(); reject(new Error(b.src)); };
      document.head.appendChild(script);
    });
    // A failed download is tried again at the next switch
    chargements[m].catch(() => { delete chargements[m]; });
  }
  return chargements[m];
}
// Before the first view the notice covers the frame; over a view it is a small label
function annoncer(texte, erreur) {
  etat.textContent = texte;
  etat.classList.toggle("erreur", !!erreur);
  etat.classList.toggle("leger", !!vue);
  etat.hidden = false;
}
function basculer(m) {
  modeVoulu = m;
  if (modeCourant === m) { if (vue) etat.hidden = true; return; }
  if (vue && !BIBLIOTHEQUES[m].prête()) annoncer("Loading the " + BIBLIOTHEQUES[m].nom + " view…");
  chargerLaBibliotheque(m).then(
    () => { if (modeVoulu === m) ouvrirLaVue(m); },
    () => { if (modeVoulu === m) annoncer("The " + BIBLIOTHEQUES[m].nom + " view could not be loaded. Please reload the page.", true); }
  );
}
function ouvrirLaVue(m) {
  etat.hidden = true;
  if (vue) vue.detruire();
  hote.innerHTML = "";
  modeCourant = m;
  vue = m === "3d" ? monter3d() : monter2d();
  endormi = false;
  if (vue.ouverture) vue.ouverture();
  else setTimeout(() => vue.g.zoomToFit(0, 46), 0);
  // DR site: a chosen class, lobe or module stays framed in the other view.
  if (choisi) setTimeout(() => frameChoisi(600), 450);
  else if (selectedGroup) {
    const groupe = selectedGroup;
    setTimeout(() => frameGroup(600), 450);
    /* The flat layout keeps moving for a while after the switch: the group
       is framed again once it has settled, unless something else was chosen. */
    if (m === "2d") {
      setTimeout(() => {
        if (selectedGroup === groupe && !choisi && modeCourant === "2d" &&
            !(vue && vue.animationEnCours && vue.animationEnCours())) frameGroup(800);
      }, 2200);
    }
  }
  for (const b of document.querySelectorAll("#vues button")) {
    b.classList.toggle("actif", b.dataset.v === m);
  }
  boutonExplosion.hidden = mouvementRéduit.matches;
  document.getElementById("proprietes").hidden = false;
  const aideDuMode = dire(m === "3d" ? "help3d" : "help2d");
  document.getElementById("aide").textContent = aideDuMode;
  // DR site: the same, over the graph, until the first gesture (cf. oublierLAstuce)
  const astuce = document.getElementById("astuce");
  if (astuce) astuce.textContent = window.matchMedia("(pointer: coarse)").matches ? dire("helpTouch") : aideDuMode;
  /* La physique repart à froid : l'arrangement reçu est conservé, et rien
     ne bouge tant que personne n'a touché à rien. */
  energieJusqua = 0;
  réveiller();
  appliquerLeSommeil();
  écrireLAdresse();
}

for (const b of document.querySelectorAll("#vues button")) {
  b.addEventListener("click", () => basculer(b.dataset.v));
}
// DR site: with a lobe or module chosen, re-framing comes back to it.
document.getElementById("recadrer").addEventListener("click", () => {
  if (selectedGroup) frameGroup(500);
  else if (vue) vue.cadrer();
});
const ZOOM_PAS = 1.6;
document.getElementById("zoom-plus").addEventListener("click", () => { if (vue && vue.zoomer) vue.zoomer(ZOOM_PAS); });
document.getElementById("zoom-moins").addEventListener("click", () => { if (vue && vue.zoomer) vue.zoomer(1 / ZOOM_PAS); });
const boutonPropriétés = document.getElementById("proprietes");
boutonPropriétés.addEventListener("click", () => {
  propriétésVisibles = !propriétésVisibles;
  boutonPropriétés.setAttribute("aria-pressed", String(propriétésVisibles));
  boutonPropriétés.textContent = "Properties: " + (propriétésVisibles ? "on" : "off");
  if (vue && vue.majPropriétés) vue.majPropriétés();
  réveiller();
});
boutonExplosion.addEventListener("click", () => { if (vue && vue.explosion) vue.explosion(); });
mouvementRéduit.addEventListener("change", () => {
  boutonExplosion.hidden = mouvementRéduit.matches;
});
const ro = new ResizeObserver(() => {
  if (!vue) return;
  vue.g.width(hote.clientWidth);
  vue.g.height(hote.clientHeight);
  // DR site: a resized canvas is blank until it is drawn again
  réveiller();
});
ro.observe(hote);

/* Une page qu'on a laissée dans un onglet ne doit pas faire tourner une
   simulation pour personne.

   ==================================================================
   DR site: SLEEP.

   The export lets the graph rest only in a hidden tab: otherwise the
   simulation keeps the classes breathing and the library draws every
   frame, which keeps a processor busy for a page nobody is looking at.
   The graph now also sleeps (its animation is paused) when its frame is
   out of sight, and after some seconds without a gesture; the next
   gesture, a resize or a choice wakes it up. ======================== */
const SOMMEIL_MS = 15000;
const sommeil = { onglet: document.hidden, horsChamp: false, inactif: false };
let endormi = false;
let dernierGeste = performance.now();

// DR site: the hint over the graph fades away at the reader's first gesture
function oublierLAstuce(ev) {
  if (!ev.isTrusted) return;
  for (const type of ["pointerdown", "wheel", "keydown"]) document.removeEventListener(type, oublierLAstuce, true);
  const astuce = document.getElementById("astuce");
  if (!astuce) return;
  astuce.classList.add("partie");
  setTimeout(() => astuce.remove(), 600);
}
for (const type of ["pointerdown", "wheel", "keydown"]) {
  document.addEventListener(type, oublierLAstuce, { capture: true, passive: true });
}
function appliquerLeSommeil() {
  const dormir = sommeil.onglet || sommeil.horsChamp || sommeil.inactif;
  if (!vue || dormir === endormi) return;
  endormi = dormir;
  if (dormir) {
    vue.g.pauseAnimation();
  } else {
    vue.g.resumeAnimation();
    if (vue.réveil) vue.réveil();
  }
}
function réveiller() {
  dernierGeste = performance.now();
  if (!sommeil.inactif) return;
  sommeil.inactif = false;
  appliquerLeSommeil();
}
setInterval(() => {
  const maintenant = performance.now();
  if (sommeil.inactif || maintenant - dernierGeste < SOMMEIL_MS || maintenant < energieJusqua ||
      (vue && vue.animationEnCours && vue.animationEnCours())) return;
  sommeil.inactif = true;
  appliquerLeSommeil();
}, 1000);
for (const type of ["pointerdown", "keydown", "wheel"]) {
  document.addEventListener(type, réveiller, { capture: true, passive: true });
}
hote.addEventListener("pointermove", réveiller, { passive: true });
document.addEventListener("visibilitychange", () => {
  sommeil.onglet = document.hidden;
  appliquerLeSommeil();
});
new IntersectionObserver((entrées) => {
  sommeil.horsChamp = !entrées[entrées.length - 1].isIntersecting;
  appliquerLeSommeil();
}).observe(cadreGlobal);

/* ==================================================================
   DR site: THE ADDRESS OF WHAT IS SHOWN.

   The address names the class, lobe or module that is open, and the view
   when it is not the usual one: explore.html#lobe=Cloud, #module=AT,
   #class=dr:Product, …&view=2d. A view of the graph can thus be shared,
   and other pages can link to it (lobes.html does). In the frame of
   explore.html, the page sends its address to the website's page, which
   shows it in its own; and the website's page sends a new address
   typed by the reader to this one. =================================== */
// The usual view: 3D, or 2D on touch screens, where it is lighter and easier to handle (as in viewer.html)
const modeParDéfaut = window.matchMedia("(pointer: coarse)").matches ? "2d" : "3d";
const enCadre = window.parent !== window;
let adresseÉcrite = null;

function lireLAdresse(adresse) {
  const valeurs = {};
  for (const morceau of String(adresse || "").replace(/^#/, "").split("&")) {
    const i = morceau.indexOf("=");
    if (i < 1) continue;
    try {
      valeurs[morceau.slice(0, i)] = decodeURIComponent(morceau.slice(i + 1));
    } catch (erreur) {
      // A broken piece of address is left aside
    }
  }
  return valeurs;
}
// A lobe or module by its name, spaces written as they are or as "_"
function trouverGroupe(type, nom) {
  if (!nom) return null;
  const cherché = nom.replace(/_/g, " ").toLowerCase();
  return groupsByType[type].get(nom) ||
    [...groupsByType[type].values()].find((g) => g.name.toLowerCase() === cherché) || null;
}
function appliquerLAdresse(adresse, auDépart) {
  const a = lireLAdresse(adresse);
  const classe = a.class ? parId.get(a.class) || S.noeuds.find((n) => n.curie === a.class) : null;
  const groupe = trouverGroupe("lobe", a.lobe) || trouverGroupe("module", a.module);
  // At the start the view of the address is already the one opening (cf. DR_VIEW)
  if (!auDépart && (a.view === "2d" || a.view === "3d")) basculer(a.view);
  if (classe) {
    if (choisi !== classe.id) { montrerFiche(classe.id); frameChoisi(700); }
  } else if (groupe) {
    if (selectedGroup !== groupe || choisi) selectGroup(groupe);
  } else if (!auDépart && (choisi || selectedGroup)) {
    selectGroup(null);
  }
}
const encoder = (texte) => encodeURIComponent(texte).replace(/%3A/gi, ":");
// What is open, as the address writes it (without the view), e.g. "lobe=Cloud"
function adresseDuChoix() {
  if (choisi) {
    const n = parId.get(choisi);
    return "class=" + encoder(n.curie || n.id);
  }
  if (selectedGroup) return selectedGroup.type + "=" + encoder(selectedGroup.name.replace(/ /g, "_"));
  return "";
}
// The name of what an address opens (for the button that goes back to it)
function nomDeLAdresse(adresse) {
  const a = lireLAdresse(adresse);
  if (a.class) {
    const classe = parId.get(a.class) || S.noeuds.find((n) => n.curie === a.class);
    return classe ? classe.label : null;
  }
  const groupe = trouverGroupe("lobe", a.lobe) || trouverGroupe("module", a.module);
  return groupe ? groupe.name : null;
}
function écrireLAdresse() {
  const morceaux = [];
  const choix = adresseDuChoix();
  if (choix) morceaux.push(choix);
  if (modeCourant && modeCourant !== modeParDéfaut) morceaux.push("view=" + modeCourant);
  const adresse = morceaux.length ? "#" + morceaux.join("&") : "";
  if (adresse === adresseÉcrite) return;
  adresseÉcrite = adresse;
  // The frame keeps its own address too, for a reload of the frame alone
  history.replaceState(null, "", adresse || location.pathname + location.search);
  if (enCadre) window.parent.postMessage({ drExplore: adresse }, "*");
}
window.addEventListener("message", (ev) => {
  if (ev.source !== window.parent || !ev.data || typeof ev.data.drExploreGo !== "string") return;
  réveiller();
  appliquerLAdresse(ev.data.drExploreGo, false);
});
// Opened alone, the page follows an address changed by the reader
window.addEventListener("hashchange", () => {
  if (enCadre) return;
  réveiller();
  appliquerLAdresse(location.hash, false);
});

appliquerLAdresse(location.hash, true);
basculer(window.DR_VIEW === "2d" || window.DR_VIEW === "3d" ? window.DR_VIEW : modeParDéfaut);
