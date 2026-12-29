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
    const QUANTIFICATEURS = [["someValuesFrom", "some"], ["allValuesFrom", "only"], ["hasValue", "value"]];
    const CARDINALITÉS = [["cardinality", "exactly"], ["qualifiedCardinality", "exactly"],
      ["minCardinality", "min"], ["minQualifiedCardinality", "min"],
      ["maxCardinality", "max"], ["maxQualifiedCardinality", "max"]];
    // Several facets may sit on one restriction: they are written one after the other
    function restriction(term, vus) {
      const surPropriété = valeurs(term, OWL + "onProperty")[0];
      if (!surPropriété) return "";
      const nom = surPropriété.termType === "NamedNode" ? label(surPropriété.value) : "inverse property";
      const facettes = [];
      for (const [predicate, mot] of QUANTIFICATEURS) {
        for (const t of valeurs(term, OWL + predicate)) facettes.push(nom + " " + mot + " " + expression(t, vus));
      }
      const cible = valeurs(term, OWL + "onClass")[0] || valeurs(term, OWL + "onDataRange")[0];
      for (const [predicate, mot] of CARDINALITÉS) {
        for (const t of valeurs(term, OWL + predicate)) {
          facettes.push(nom + " " + mot + " " + t.value + (cible ? " " + expression(cible, vus) : ""));
        }
      }
      return facettes.join(" and ");
    }
    function expression(term, vus = new Set()) {
      if (term.termType === "NamedNode") return label(term.value);
      if (term.termType === "Literal") return term.value;
      if (term.termType !== "BlankNode" || vus.has(key(term))) return "Anonymous OWL expression";
      vus.add(key(term));
      const complément = valeurs(term, OWL + "complementOf")[0];
      if (complément) return "not " + expression(complément, vus);
      const surPropriété = restriction(term, vus);
      if (surPropriété) return surPropriété;
      for (const [predicate, séparateur] of [[OWL + "unionOf", " or "], [OWL + "intersectionOf", " and "],
        [OWL + "oneOf", ", "]]) {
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
    /* What the cards list beside the relations: other names, notes, sources…
       Whatever is said of the subject and not shown elsewhere is kept, so that a
       new annotation of the ontology appears without a change here. */
    const NOMS = [SKOS + "prefLabel", RDFS + "label", SKOS + "altLabel", SKOS + "hiddenLabel"];
    const DÉFINITIONS = new Set([SKOS + "definition", RDFS + "comment",
      "http://purl.org/dc/terms/description", "http://purl.org/dc/elements/1.1/description"]);
    // "editorialNote", which has no label in the ontology, reads "Editorial note"
    const nomDAnnotation = (id) => {
      const nom = label(id);
      const mots = nom === local(id) && /^[a-z]+(?:[A-Z][a-z]+)+$/.test(nom)
        ? nom.replace(/([A-Z])/g, (lettre) => " " + lettre.toLowerCase()) : nom;
      return mots.charAt(0).toUpperCase() + mots.slice(1);
    };
    const avecLangue = (t) => t.value + (t.language && t.language !== "en" ? " (" + t.language + ")" : "");
    function compléments(id, nom, définition) {
      const synonymes = new Set(), infos = [];
      for (const predicate of NOMS) {
        for (const t of valeurs(named(id), predicate)) if (t.value !== nom) synonymes.add(avecLangue(t));
      }
      for (const [predicate, termes] of index.get(key(named(id))) || []) {
        if (NOMS.includes(predicate) || predicate.startsWith(RDF) ||
            (predicate.startsWith(OWL) && predicate !== OWL + "versionInfo") ||
            (predicate.startsWith(RDFS) && !/(comment|seeAlso|isDefinedBy)$/.test(predicate))) continue;
        for (const t of termes) {
          if (t.termType === "BlankNode" || (DÉFINITIONS.has(predicate) && t.value === définition)) continue;
          infos.push([nomDAnnotation(predicate), t.termType === "NamedNode" && !/^https?:/.test(t.value) ? local(t.value) : avecLangue(t)]);
        }
      }
      const obsolète = valeurs(named(id), OWL + "deprecated").some((t) => /^(true|1)$/.test(t.value));
      return Object.assign({}, synonymes.size ? { synonymes: [...synonymes] } : {},
        infos.length ? { infos } : {}, obsolète ? { obsolète } : {});
    }
    for (const n of noeuds) {
      Object.assign(n, compléments(n.id, n.label, n.commentaire));
      const axiomes = [];
      for (const [predicate, titre] of [["subClassOf", "Subclass of"], ["equivalentClass", "Equivalent to"],
        ["disjointWith", "Disjoint with"], ["disjointUnionOf", "Disjoint union of"], ["oneOf", "One of"],
        ["unionOf", "Union of"], ["intersectionOf", "Intersection of"], ["complementOf", "Complement of"]]) {
        for (const t of valeurs(named(n.id), (predicate === "subClassOf" ? RDFS : OWL) + predicate)) {
          if (t.termType !== "BlankNode") continue;
          const texte = valeurs(t, RDF + "first").length ? liste(t).map((e) => expression(e)).join(", ") : expression(t);
          const propriété = valeurs(t, OWL + "onProperty")[0];
          axiomes.push([titre, texte, propriété && propriété.termType === "NamedNode" ? propriété.value : null]);
        }
      }
      if (axiomes.length) n.axiomes = axiomes;
    }
    function liste(tête) {
      const éléments = [], vus = new Set();
      for (let t = tête; t && t.value !== RDF + "nil" && !vus.has(key(t)); t = valeurs(t, RDF + "rest")[0]) {
        vus.add(key(t));
        éléments.push(...valeurs(t, RDF + "first"));
      }
      return éléments;
    }
    const TRAITS = [["FunctionalProperty", "Functional"], ["InverseFunctionalProperty", "Inverse functional"],
      ["TransitiveProperty", "Transitive"], ["SymmetricProperty", "Symmetric"], ["AsymmetricProperty", "Asymmetric"],
      ["ReflexiveProperty", "Reflexive"], ["IrreflexiveProperty", "Irreflexive"]];
    const propriétés = [];
    for (const [ids, genre] of [[propriétésObjet, "Object property"], [propriétésDonnées, "Datatype property"]]) {
      for (const id of ids) {
        const sujet = named(id);
        const deType = new Set(valeurs(sujet, RDF + "type").map((t) => t.value));
        const commentaire = littéral(sujet, [SKOS + "definition", RDFS + "comment"]);
        const désignés = (predicate) => valeurs(sujet, predicate)
          .map((t) => (t.termType === "NamedNode" ? t.value : null));
        propriétés.push(Object.assign({
          id, label: label(id), genre,
          traits: TRAITS.filter(([type]) => deType.has(OWL + type)).map(([, nom]) => nom),
          // The IRI of each value written below, or null for an expression: the card opens it
          ids: { domaines: désignés(RDFS + "domain"), portées: désignés(RDFS + "range"),
            inverses: désignés(OWL + "inverseOf"), parents: désignés(RDFS + "subPropertyOf"),
            équivalentes: désignés(OWL + "equivalentProperty") },
          équivalentes: valeurs(sujet, OWL + "equivalentProperty").map((t) => expression(t)),
          domaines: valeurs(sujet, RDFS + "domain").map((t) => expression(t)),
          portées: valeurs(sujet, RDFS + "range").map((t) => expression(t)),
          inverses: valeurs(sujet, OWL + "inverseOf").map((t) => expression(t)),
          parents: valeurs(sujet, RDFS + "subPropertyOf").map((t) => expression(t)),
          commentaire,
        }, compléments(id, label(id), commentaire)));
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
    for (const q of quads) {
      if (q.predicate.value !== OWL + "members") continue;
      if (!valeurs(q.subject, RDF + "type").some((t) => t.value === OWL + "AllDisjointClasses")) continue;
      const disjointes = liste(q.object).filter((t) => t.termType === "NamedNode").map((t) => t.value);
      disjointes.forEach((a, i) => {
        for (const b of disjointes.slice(i + 1)) ajouter(a, b, "disjoint", "disjointWith");
      });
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
    // An individual may also be declared as a class: it is then both
    const individusNommés = types(OWL + "NamedIndividual"), individus = new Set();
    for (const q of quads) {
      if (q.predicate.value !== RDF + "type" || q.subject.termType !== "NamedNode" ||
          q.object.termType !== "NamedNode" || !parId.has(q.object.value) ||
          (classes.has(q.subject.value) && !individusNommés.has(q.subject.value)) ||
          propriétésObjet.has(q.subject.value) || propriétésDonnées.has(q.subject.value)) continue;
      const n = parId.get(q.object.value);
      n.instances = (n.instances || 0) + 1;
      if (!n.individus) n.individus = [];
      n.individus.push([label(q.subject.value), q.subject.value]);
      individus.add(q.subject.value);
    }
    const ontologie = [...types(OWL + "Ontology")][0];
    const version = ontologie ? littéral(named(ontologie), [OWL + "versionInfo"]) : "";
    const sansClasse = [...individusNommés].filter((id) => !individus.has(id)).map((id) => [label(id), id]);
    const àPropos = ontologie ? {
      iri: ontologie,
      titre: littéral(named(ontologie), ["http://purl.org/dc/terms/title", "http://purl.org/dc/elements/1.1/title", RDFS + "label"]),
      description: littéral(named(ontologie), ["http://purl.org/dc/terms/description",
        "http://purl.org/dc/elements/1.1/description", RDFS + "comment"]),
      infos: [...(index.get(key(named(ontologie))) || [])]
        .filter(([predicate]) => predicate !== RDF + "type" && !/(title|description|comment|label|versionInfo)$/.test(predicate))
        .flatMap(([predicate, termes]) => termes.filter((t) => t.termType !== "BlankNode")
          .map((t) => [nomDAnnotation(predicate), avecLangue(t)])),
    } : null;
    return Object.assign({}, modèle, { noeuds, liens, propriétés, version, àPropos, sansClasse,
      nbIndividus: individus.size + sansClasse.length });
  }

  root.DR_LIVE_SCENE = construireScene;
  if (typeof module !== "undefined" && module.exports) module.exports = construireScene;
})(typeof window !== "undefined" ? window : globalThis);
