/* Build the Explore class graph from the current Turtle ontology.
   The Observatory scene supplies positions and colours, never ontology facts. */
(function (root) {
  "use strict";

  const RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#";
  const RDFS = "http://www.w3.org/2000/01/rdf-schema#";
  const OWL = "http://www.w3.org/2002/07/owl#";
  const SKOS = "http://www.w3.org/2004/02/skos/core#";
  const DR = "http://www.w3id.org/ecsel-dr#";

  function construireScene(texte, modèle, Parser) {
    const quads = new Parser().parse(texte);
    const index = new Map();
    const key = (t) => t.termType + ":" + t.value;
    for (const q of quads) {
      const id = key(q.subject);
      if (!index.has(id)) index.set(id, new Map());
      const predicates = index.get(id);
      if (!predicates.has(q.predicate.value)) predicates.set(q.predicate.value, []);
      predicates.get(q.predicate.value).push(q.object);
    }
    const named = (value) => ({ termType: "NamedNode", value });
    const valeurs = (subject, predicate) => index.get(key(subject))?.get(predicate) || [];
    const littéral = (subject, predicates, ignorerNotes = false) => {
      for (const predicate of predicates) {
        const terms = valeurs(subject, predicate).filter((t) => t.termType === "Literal" &&
          (!ignorerNotes || !/^\s*(Lobe owner|Lobe number|Additional lobes?)\s*:/i.test(t.value)));
        const preferred = terms.find((t) => t.language === "en") ||
          terms.find((t) => !t.language) || terms[0];
        if (preferred) return preferred.value;
      }
      return "";
    };
    const local = (id) => id.slice(Math.max(id.lastIndexOf("#"), id.lastIndexOf("/")) + 1);
    const label = (id) => littéral(named(id), [SKOS + "prefLabel", RDFS + "label"]) ||
      local(id).replace(/_/g, " ");
    const types = (type) => new Set(quads.filter((q) =>
      q.subject.termType === "NamedNode" && q.predicate.value === RDF + "type" &&
      q.object.value === type).map((q) => q.subject.value));
    const classes = types(OWL + "Class");
    for (const id of types(RDFS + "Class")) classes.add(id);
    const propriétésObjet = types(OWL + "ObjectProperty");
    const propriétésDonnées = types(OWL + "DatatypeProperty");
    if (!classes.size) throw new Error("The Turtle ontology contains no named classes.");

    for (const q of quads) {
      if (q.predicate.value === RDFS + "subClassOf" ||
          q.predicate.value === OWL + "equivalentClass" ||
          q.predicate.value === OWL + "disjointWith") {
        if (q.subject.termType === "NamedNode") classes.add(q.subject.value);
        if (q.object.termType === "NamedNode") classes.add(q.object.value);
      }
      if ((q.predicate.value === RDFS + "domain" || q.predicate.value === RDFS + "range") &&
          propriétésObjet.has(q.subject.value) && q.object.termType === "NamedNode") {
        classes.add(q.object.value);
      }
      if (q.predicate.value === RDFS + "domain" && propriétésDonnées.has(q.subject.value) &&
          q.object.termType === "NamedNode") classes.add(q.object.value);
    }

    function membres(term, vus = new Set()) {
      if (term.termType === "NamedNode") return classes.has(term.value) ? [term.value] : [];
      if (term.termType !== "BlankNode" || vus.has(key(term))) return [];
      vus.add(key(term));
      const résultat = [];
      for (const predicate of [OWL + "unionOf", OWL + "intersectionOf"]) {
        for (const tête of valeurs(term, predicate)) {
          let courant = tête;
          while (courant && courant.value !== RDF + "nil" && !vus.has(key(courant))) {
            vus.add(key(courant));
            for (const item of valeurs(courant, RDF + "first")) résultat.push(...membres(item, vus));
            courant = valeurs(courant, RDF + "rest")[0];
          }
        }
      }
      return [...new Set(résultat)];
    }

    const anciens = new Map(modèle.noeuds.map((n) => [n.id, n]));
    const parents = new Map();
    for (const q of quads) {
      if (q.predicate.value !== RDFS + "subClassOf" || q.subject.termType !== "NamedNode" ||
          !classes.has(q.subject.value)) continue;
      const propres = membres(q.object);
      if (!parents.has(q.subject.value)) parents.set(q.subject.value, new Set());
      for (const id of propres) parents.get(q.subject.value).add(id);
    }
    const racines = new Map();
    for (const id of classes) {
      const nom = local(id).replace(/_/g, " ");
      if (/\sLobe$/i.test(nom)) racines.set(id, nom.replace(/\sLobe$/i, ""));
    }
    const couleurs = new Map();
    for (const n of modèle.noeuds) {
      if (n.lobes && n.lobes[0] && !couleurs.has(n.lobes[0])) {
        couleurs.set(n.lobes[0], [n.couleur, n.couleur2 || n.couleur]);
      }
    }
    const lobesDe = (id) => {
      const résultat = [], vus = new Set(), attente = [id];
      while (attente.length) {
        const courant = attente.shift();
        if (vus.has(courant)) continue;
        vus.add(courant);
        if (racines.has(courant)) résultat.push(racines.get(courant));
        for (const parent of parents.get(courant) || []) attente.push(parent);
      }
      for (const term of valeurs(named(id), RDFS + "comment")) {
        const match = /^\s*Additional lobes?\s*:\s*(.+)$/i.exec(term.value);
        if (match) résultat.push(...match[1].split(",").map((s) => s.trim()).filter(Boolean));
      }
      return [...new Set(résultat)];
    };
    const hash = (s) => {
      let h = 2166136261;
      for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
      return h >>> 0;
    };
    const placement = (id) => {
      const ancien = anciens.get(id);
      if (ancien && Number.isFinite(ancien.x) && Number.isFinite(ancien.y)) {
        return { x: ancien.x, y: ancien.y, z: ancien.z || 0 };
      }
      const vus = new Set(), attente = [...(parents.get(id) || [])];
      let ancre = null;
      while (attente.length && !ancre) {
        const courant = attente.shift();
        if (vus.has(courant)) continue;
        vus.add(courant);
        const n = anciens.get(courant);
        if (n && Number.isFinite(n.x) && Number.isFinite(n.y)) ancre = n;
        else for (const parent of parents.get(courant) || []) attente.push(parent);
      }
      const h = hash(id), angle = (h % 10000) * Math.PI * 2 / 10000;
      const z = ((h >>> 14) % 2001) / 1000 - 1;
      const distance = ancre ? 35 + (h % 60) : 180 + (h % 350);
      const horizontal = Math.sqrt(1 - z * z);
      return { x: (ancre?.x || 0) + Math.cos(angle) * horizontal * distance,
        y: (ancre?.y || 0) + Math.sin(angle) * horizontal * distance,
        z: (ancre?.z || 0) + z * distance };
    };
    const moduleDe = (id) => {
      const namespace = id.slice(0, Math.max(id.lastIndexOf("#"), id.lastIndexOf("/")) + 1);
      if (namespace === DR) return "Core";
      const match = /ecsel-dr-([^#\/]+)/i.exec(namespace);
      return match ? match[1].replace(/_/g, " ") : namespace.replace(/[#\/]$/, "").split("/").pop();
    };
    const noeuds = [...classes].map((id) => {
      const ancien = anciens.get(id);
      const lobes = lobesDe(id);
      const palette = couleurs.get(lobes[0]) || ["#898781", "#aaa99f"];
      const commentaire = littéral(named(id), [SKOS + "definition", RDFS + "comment",
        "http://purl.org/dc/terms/description", "http://purl.org/dc/elements/1.1/description"], true);
      return Object.assign({
        id, label: label(id), curie: ancien?.curie || (id.startsWith(DR) ? "dr:" + local(id) : id),
        module: moduleDe(id), couleurModule: "#898781", lobes,
        couleur: palette[0], couleur2: palette[1],
        r: ancien?.r || 5, rf: ancien?.rf || 5,
      }, placement(id), commentaire ? { commentaire } : {});
    });
    const parId = new Map(noeuds.map((n) => [n.id, n]));
    function expression(term, vus = new Set()) {
      if (term.termType === "NamedNode") return label(term.value);
      if (term.termType !== "BlankNode" || vus.has(key(term))) return "Anonymous OWL expression";
      vus.add(key(term));
      for (const [predicate, séparateur] of [[OWL + "unionOf", " or "], [OWL + "intersectionOf", " and "]]) {
        const tête = valeurs(term, predicate)[0];
        if (!tête) continue;
        const éléments = [];
        let courant = tête;
        while (courant && courant.value !== RDF + "nil" && !vus.has(key(courant))) {
          vus.add(key(courant));
          for (const item of valeurs(courant, RDF + "first")) éléments.push(expression(item, vus));
          courant = valeurs(courant, RDF + "rest")[0];
        }
        return courant && courant.value === RDF + "nil" && éléments.length
          ? "(" + éléments.join(séparateur) + ")" : "Anonymous OWL expression";
      }
      return "Anonymous OWL expression";
    }
    const propriétés = [];
    for (const [ids, genre] of [[propriétésObjet, "Object property"], [propriétésDonnées, "Datatype property"]]) {
      for (const id of ids) {
        const sujet = named(id);
        propriétés.push({
          id, label: label(id), genre,
          domaines: valeurs(sujet, RDFS + "domain").map((t) => expression(t)),
          portées: valeurs(sujet, RDFS + "range").map((t) => expression(t)),
          inverses: valeurs(sujet, OWL + "inverseOf").map((t) => expression(t)),
          parents: valeurs(sujet, RDFS + "subPropertyOf").map((t) => expression(t)),
          commentaire: littéral(sujet, [SKOS + "definition", RDFS + "comment"]),
        });
      }
    }
    const styles = new Map();
    for (const l of modèle.liens) if (!styles.has(l.genre)) styles.set(l.genre, l);
    const liens = [], vus = new Set();
    function ajouter(source, target, genre, relation, propriété) {
      if (!parId.has(source) || !parId.has(target)) return;
      const identité = JSON.stringify([source, target, genre, propriété || relation]);
      if (vus.has(identité)) return;
      vus.add(identité);
      const style = styles.get(genre) || styles.get("property");
      const l = { source, target, genre, rel: relation, couleur: style.couleur,
        couleur2: style.couleur2 || style.couleur, ep: style.ep || 1,
        tirets: style.tirets || null, fleche: true };
      if (propriété) l.propriété = propriété;
      liens.push(l);
    }
    for (const q of quads) {
      if (q.subject.termType !== "NamedNode" || !classes.has(q.subject.value)) continue;
      const source = q.subject.value;
      const genre = q.predicate.value === RDFS + "subClassOf" ? "subclass"
        : q.predicate.value === OWL + "equivalentClass" ? "equivalent"
        : q.predicate.value === OWL + "disjointWith" ? "disjoint" : null;
      if (!genre) continue;
      if (q.object.termType === "NamedNode") ajouter(source, q.object.value, genre, local(q.predicate.value));
      if (q.object.termType !== "BlankNode") continue;
      const propriété = valeurs(q.object, OWL + "onProperty")[0];
      if (!propriété || propriété.termType !== "NamedNode") continue;
      for (const [predicate, symbole] of [[OWL + "someValuesFrom", "∃"], [OWL + "allValuesFrom", "∀"],
        [OWL + "onClass", "restriction"]]) {
        for (const term of valeurs(q.object, predicate)) {
          for (const target of membres(term)) ajouter(source, target, "restriction",
            symbole + " " + label(propriété.value), propriété.value);
        }
      }
    }
    for (const id of propriétésObjet) {
      const sujet = named(id);
      const domaines = valeurs(sujet, RDFS + "domain").flatMap((t) => membres(t));
      const portées = valeurs(sujet, RDFS + "range").flatMap((t) => membres(t));
      for (const source of domaines) for (const target of portées) {
        ajouter(source, target, "property", label(id), id);
      }
    }
    for (const id of propriétésDonnées) {
      const sujet = named(id);
      const domaines = valeurs(sujet, RDFS + "domain").flatMap((t) => membres(t));
      const portées = valeurs(sujet, RDFS + "range").filter((t) => t.termType === "NamedNode");
      const portée = portées.map((t) => label(t.value)).join(", ");
      for (const domaine of new Set(domaines)) {
        const n = parId.get(domaine);
        if (!n) continue;
        if (!n.attributs) n.attributs = [];
        n.attributs.push([label(id), portée, id]);
      }
    }
    for (const q of quads) {
      if (q.predicate.value !== RDF + "type" || q.subject.termType !== "NamedNode" ||
          q.object.termType !== "NamedNode" || !parId.has(q.object.value) ||
          classes.has(q.subject.value) || propriétésObjet.has(q.subject.value) ||
          propriétésDonnées.has(q.subject.value)) continue;
      const n = parId.get(q.object.value);
      n.instances = (n.instances || 0) + 1;
    }
    const ontologie = [...types(OWL + "Ontology")][0];
    const version = ontologie ? littéral(named(ontologie), [OWL + "versionInfo"]) : "";
    return Object.assign({}, modèle, { noeuds, liens, propriétés, version });
  }

  root.DR_LIVE_SCENE = construireScene;
  if (typeof module !== "undefined" && module.exports) module.exports = construireScene;
})(typeof window !== "undefined" ? window : globalThis);
