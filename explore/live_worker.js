/* Keep Turtle parsing and graph preparation off the rendering thread. */
importScripts("vendor/n3.min.js", "live_scene.js");

self.onmessage = async (event) => {
  const source = "https://raw.githubusercontent.com/tibonto/dr/master/DigitalReference.ttl";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetch(source, { cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error("The ontology server returned HTTP " + response.status + ".");
    const texte = await response.text();
    const scene = self.DR_LIVE_SCENE(texte, event.data, N3.Parser);
    scene.source = source;
    self.postMessage({ scene });
  } catch (error) {
    self.postMessage({ error: error.name === "AbortError"
      ? "The ontology request timed out." : error.message });
  } finally {
    clearTimeout(timeout);
  }
};
