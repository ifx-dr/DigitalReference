const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "lazy-webvowl.js"), "utf8");

function setup(withObserver) {
    const frame = {
        dataset: { lazySrc: "webvowl/index.html" },
        removeAttribute(name) { assert.equal(name, "data-lazy-src"); delete this.dataset.lazySrc; },
    };
    let ready;
    let observer;
    class Observer {
        constructor(callback) { this.callback = callback; observer = this; }
        observe(element) { assert.equal(element, frame); }
        disconnect() { this.disconnected = true; }
    }
    const window = withObserver ? { IntersectionObserver: Observer } : {};
    const document = {
        addEventListener(event, callback) { assert.equal(event, "DOMContentLoaded"); ready = callback; },
        querySelector() { return frame; },
    };
    vm.runInNewContext(source, { window, document, IntersectionObserver: Observer });
    ready();
    return { frame, observer };
}

test("loads the graph only when the iframe approaches the viewport", () => {
    const { frame, observer } = setup(true);
    observer.callback([{ isIntersecting: false }]);
    assert.equal(frame.src, undefined);
    observer.callback([{ isIntersecting: true }]);
    assert.equal(frame.src, "webvowl/index.html");
    assert.equal(frame.dataset.lazySrc, undefined);
    assert.equal(observer.disconnected, true);
});

test("loads the graph immediately when IntersectionObserver is unavailable", () => {
    const { frame } = setup(false);
    assert.equal(frame.src, "webvowl/index.html");
});
