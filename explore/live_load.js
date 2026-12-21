/* The shipped layout is only a seed; never display it as live data. */
(function () {
  "use strict";
  const etat = document.getElementById("etat");
  let worker = null;
  const échouer = (message) => {
    if (worker) { worker.terminate(); worker = null; }
    console.error("Digital Reference loading failed:", message);
    etat.replaceChildren(document.createTextNode(
      "The current Digital Reference could not be loaded. " + message + " "));
    etat.classList.add("erreur");
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "Retry";
    retry.addEventListener("click", charger);
    etat.appendChild(retry);
  };
  function charger() {
    etat.classList.remove("erreur");
    etat.textContent = "Loading the current Digital Reference from tibonto/dr…";
    try {
      worker = new Worker("live_worker.js");
      worker.onerror = (event) => {
        event.preventDefault();
        échouer(event.message || "The ontology worker could not start.");
      };
      worker.onmessage = (event) => {
        if (event.data.error) { échouer(event.data.error); return; }
        window.DR_SCENE = event.data.scene;
        worker.terminate();
        worker = null;
        etat.textContent = "Opening the current Digital Reference…";
        const script = document.createElement("script");
        script.src = "explore.js";
        script.onerror = () => échouer("The graph viewer could not be loaded.");
        document.body.appendChild(script);
      };
      if (!window.DR_LAYOUT) throw new Error("The graph layout could not be loaded.");
      worker.postMessage(window.DR_LAYOUT);
    } catch (error) {
      échouer(error.message);
    }
  }
  charger();
})();
