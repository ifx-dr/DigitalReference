const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const context = { AbortController, AbortSignal, TextEncoder, TextDecoder, setTimeout, clearTimeout };
context.self = context;
vm.runInNewContext(readFileSync(require.resolve("./vendor/n3.min.js"), "utf8"), context);
const build = require("./live_scene.js");
const seed = {
  noeuds: [{ id: "https://example.test/Removed", label: "Stale class", x: 5, y: 6, z: 7 }],
  liens: [{ genre: "property", couleur: "#123456", ep: 1 }],
};
const prefixes = `
@prefix ex: <https://example.test/> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
`;

test("the current TTL, not the seed, defines classes, labels and version", () => {
  const first = build(prefixes + `
    ex:Ontology a owl:Ontology; owl:versionInfo "1".
    ex:New a owl:Class; rdfs:label "New class"@en.
  `, seed, context.N3.Parser);
  assert.equal(first.noeuds.length, 1);
  assert.equal(first.noeuds[0].id, "https://example.test/New");
  assert.equal(first.noeuds[0].label, "New class");
  assert.equal(first.version, "1");
  const next = build(prefixes + `
    ex:Ontology a owl:Ontology; owl:versionInfo "2".
    ex:Next a owl:Class.
  `, seed, context.N3.Parser);
  assert.equal(next.noeuds.length, 1);
  assert.equal(next.noeuds[0].id, "https://example.test/Next");
  assert.equal(next.version, "2");
});

test("maps hierarchy, multi-domain properties, attributes and restrictions without false subclass edges", () => {
  const scene = build(prefixes + `
    ex:A a owl:Class; rdfs:subClassOf ex:B,
      [a owl:Restriction; owl:onProperty ex:uses; owl:someValuesFrom ex:C].
    ex:B a owl:Class. ex:C a owl:Class.
    ex:uses a owl:ObjectProperty; rdfs:domain ex:A, ex:B; rdfs:range ex:C.
    ex:size a owl:DatatypeProperty; rdfs:domain ex:A; rdfs:range xsd:integer.
  `, seed, context.N3.Parser);
  assert.equal(scene.liens.filter((l) => l.genre === "property").length, 2);
  assert.equal(scene.liens.filter((l) => l.genre === "restriction").length, 1);
  const hierarchy = scene.liens.filter((l) => l.genre === "subclass");
  assert.equal(hierarchy.length, 1);
  assert.equal(hierarchy[0].target, "https://example.test/B");
  assert.deepEqual(scene.noeuds.find((n) => n.id.endsWith("/A")).attributs,
    [["size", "integer", "https://example.test/size"]]);
  assert(scene.noeuds.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.z)));
});

test("retains properties without graph endpoints and preserves union expressions in their details", () => {
  const scene = build(prefixes + `
    ex:A a owl:Class. ex:B a owl:Class.
    ex:uses a owl:ObjectProperty; rdfs:domain [owl:unionOf (ex:A ex:B)];
      rdfs:range ex:B; owl:inverseOf ex:usedBy; rdfs:subPropertyOf ex:related.
    ex:standalone a owl:DatatypeProperty.
  `, seed, context.N3.Parser);
  const uses = scene.propriétés.find((p) => p.id.endsWith("/uses"));
  assert.deepEqual(uses.domaines, ["(A or B)"]);
  assert.deepEqual(uses.portées, ["B"]);
  assert.deepEqual(uses.inverses, ["usedBy"]);
  assert.deepEqual(uses.parents, ["related"]);
  const standalone = scene.propriétés.find((p) => p.id.endsWith("/standalone"));
  assert.equal(standalone.genre, "Datatype property");
  assert.deepEqual(standalone.domaines, []);
});

test("keeps cardinalities, characteristics, synonyms, individuals and pairwise disjointness", () => {
  const scene = build(prefixes + `
    @prefix skos: <http://www.w3.org/2004/02/skos/core#> .
    ex:A a owl:Class; skos:prefLabel "A"@en; skos:altLabel "Alpha"@en, "Alfa"@es; skos:editorialNote "To review";
      rdfs:subClassOf [a owl:Restriction; owl:onProperty ex:uses; owl:minQualifiedCardinality 2; owl:onClass ex:B];
      owl:equivalentClass [owl:complementOf ex:B].
    ex:B a owl:Class. ex:C a owl:Class.
    ex:uses a owl:ObjectProperty, owl:FunctionalProperty; rdfs:range ex:B, [owl:unionOf (ex:A ex:B)].
    [] a owl:AllDisjointClasses; owl:members (ex:A ex:B ex:C).
    ex:one a owl:NamedIndividual, ex:B. ex:C a owl:NamedIndividual, ex:B. ex:loose a owl:NamedIndividual.
  `, seed, context.N3.Parser);
  const a = scene.noeuds.find((n) => n.id.endsWith("/A")), b = scene.noeuds.find((n) => n.id.endsWith("/B"));
  assert.deepEqual(a.synonymes, ["Alpha", "Alfa (es)"]);
  assert.deepEqual(a.infos, [["Editorial note", "To review"]]);
  assert.deepEqual(a.axiomes, [["Subclass of", "uses min 2 B", "https://example.test/uses"],
    ["Equivalent to", "not B", null]]);
  assert.equal(scene.liens.filter((l) => l.genre === "disjoint").length, 3);
  assert.deepEqual(b.individus.map(([nom]) => nom), ["one", "C"]);
  assert.deepEqual(scene.sansClasse.map(([nom]) => nom), ["loose"]);
  assert.equal(scene.nbIndividus, 3);
  assert.deepEqual(scene.propriétés[0].traits, ["Functional"]);
  assert.deepEqual(scene.propriétés[0].ids.portées, ["https://example.test/B", null]);
});

test("rejects malformed or class-free Turtle rather than displaying old data", () => {
  assert.throws(() => build("not Turtle {{{", seed, context.N3.Parser));
  assert.throws(() => build(prefixes + "ex:A rdfs:label \"Only a label\".", seed, context.N3.Parser),
    /no named classes/);
});
