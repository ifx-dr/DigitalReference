// Home page: a slowly turning preview of the Digital Reference graph, which leads to the Explore page.
// It draws explore/preview.js (the places and colours of the classes of the Explore page, 1/20 of its graph),
// loaded once the preview is about to be seen.
document.addEventListener("DOMContentLoaded", function () {
    const preview = document.getElementById('explorePreview');
    const canvas = preview.querySelector('canvas');
    const context = canvas.getContext('2d');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const TURN_PER_MS = 2 * Math.PI / 80000;
    const TILT = 0.35;
    const EYE_DISTANCE = 3.2;
    // Radius of the graph, as a share of the smaller side of the preview
    const GRAPH_SIZE = 0.44;
    const FRAME_MS = 33;
    let graph = null;
    let loading = false;
    let visible = false;
    let angle = 0;
    let frame = 0;
    let lastTime = 0;

    canvas.addEventListener('click', () => { window.location.href = 'explore.html'; });

    new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        if (visible && !graph && !loading) load();
        start();
    }, { rootMargin: '200px' }).observe(preview);

    document.addEventListener('visibilitychange', start);
    new ResizeObserver(resize).observe(canvas);

    // A script rather than fetch(), which browsers refuse to a page opened from the disk (file://)
    function load() {
        loading = true;
        const script = document.createElement('script');
        script.src = 'explore/preview.js';
        script.onload = () => {
            loading = false;
            if (!window.DR_PREVIEW) return;
            graph = prepare(window.DR_PREVIEW);
            delete window.DR_PREVIEW;
            resize();
            start();
        };
        script.onerror = () => {
            loading = false;
            script.remove();
            console.error('Graph preview: explore/preview.js could not be loaded');
        };
        document.head.appendChild(script);
    }

    // Positions in a sphere of radius 1, nodes and links grouped by colour so that each colour is drawn at once,
    // and where to write the name of each lobe.
    // preview.nodes: [x, y, z, radius, colour number, number of the first lobe or -1]; preview.links: pairs of node numbers
    function prepare(preview) {
        const nodes = preview.nodes;
        let cx = 0, cy = 0, cz = 0;
        for (const node of nodes) { cx += node[0]; cy += node[1]; cz += node[2]; }
        cx /= nodes.length; cy /= nodes.length; cz /= nodes.length;
        // The few classes far from the others do not make the rest smaller
        const distances = nodes.map((node) => Math.hypot(node[0] - cx, node[1] - cy, node[2] - cz)).sort((a, b) => a - b);
        const radius = distances[Math.floor(distances.length * 0.98)] || 1;

        const points = new Float32Array(nodes.length * 3);
        const nodesByColour = new Map();
        const membersByLobe = new Map();
        nodes.forEach((node, i) => {
            points[3 * i] = (node[0] - cx) / radius;
            points[3 * i + 1] = (node[1] - cy) / radius;
            points[3 * i + 2] = (node[2] - cz) / radius;
            const colour = preview.colours[node[4]];
            if (!nodesByColour.has(colour)) nodesByColour.set(colour, []);
            nodesByColour.get(colour).push(i);
            // A class has the colour of its first lobe
            if (node[5] < 0) return;
            const lobe = preview.lobes[node[5]];
            if (!membersByLobe.has(lobe)) membersByLobe.set(lobe, []);
            membersByLobe.get(lobe).push(i);
        });
        const lobes = Array.from(membersByLobe, ([name, members]) => labelPosition(name, members, points));

        const linksByColour = new Map();
        for (let k = 0; k < preview.links.length; k += 2) {
            const a = preview.links[k], b = preview.links[k + 1];
            const colour = preview.colours[nodes[a][4]];
            if (!linksByColour.has(colour)) linksByColour.set(colour, []);
            linksByColour.get(colour).push(a, b);
        }

        return {
            points,
            sizes: nodes.map((node) => node[3] / radius),
            nodesByColour,
            linksByColour,
            lobes,
            screen: new Float32Array(nodes.length * 3),
        };
    }

    // The name of a lobe goes where its classes are the densest, not at their average,
    // which lies between its clusters and too often in the middle of the graph
    function labelPosition(name, members, points) {
        const NEAR = 0.25;
        const near = (i, j) => Math.hypot(points[3 * i] - points[3 * j], points[3 * i + 1] - points[3 * j + 1],
            points[3 * i + 2] - points[3 * j + 2]) < NEAR;
        let core = members[0], mostNeighbours = -1;
        for (const i of members) {
            let neighbours = 0;
            for (const j of members) if (near(i, j)) neighbours++;
            if (neighbours > mostNeighbours) { mostNeighbours = neighbours; core = i; }
        }
        const label = { name, x: 0, y: 0, z: 0, alpha: undefined };
        let count = 0;
        for (const j of members) {
            if (!near(core, j)) continue;
            label.x += points[3 * j]; label.y += points[3 * j + 1]; label.z += points[3 * j + 2];
            count++;
        }
        label.x /= count; label.y /= count; label.z /= count;
        return label;
    }

    function resize() {
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(canvas.clientWidth * ratio);
        canvas.height = Math.round(canvas.clientHeight * ratio);
        if (graph) draw();
    }

    function start() {
        if (!frame && graph && visible && !document.hidden) {
            lastTime = 0;
            frame = requestAnimationFrame(tick);
        }
    }

    function tick(time) {
        frame = 0;
        if (!visible || document.hidden) return;
        if (!lastTime || time - lastTime >= FRAME_MS) {
            if (lastTime) angle += (time - lastTime) * TURN_PER_MS;
            lastTime = time;
            draw();
        }
        if (!reducedMotion.matches) frame = requestAnimationFrame(tick);
    }

    // Turns around the vertical axis, seen slightly from above and in perspective
    function project(x, y, z, out, i) {
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const x1 = x * cos + z * sin;
        const z1 = z * cos - x * sin;
        const y2 = y * Math.cos(TILT) - z1 * Math.sin(TILT);
        const z2 = y * Math.sin(TILT) + z1 * Math.cos(TILT);
        const perspective = EYE_DISTANCE / (EYE_DISTANCE - z2);
        const scale = Math.min(canvas.width, canvas.height) * GRAPH_SIZE * perspective;
        out[i] = canvas.width / 2 + x1 * scale;
        out[i + 1] = canvas.height * 0.46 - y2 * scale;
        out[i + 2] = perspective;
    }

    function draw() {
        const { points, sizes, screen } = graph;
        const ratio = canvas.width / Math.max(1, canvas.clientWidth);
        const unit = Math.min(canvas.width, canvas.height) * GRAPH_SIZE;
        for (let i = 0; i < points.length; i += 3) project(points[i], points[i + 1], points[i + 2], screen, i);

        context.clearRect(0, 0, canvas.width, canvas.height);
        context.lineWidth = 0.7 * ratio;
        context.globalAlpha = 0.18;
        for (const [colour, ends] of graph.linksByColour) {
            context.strokeStyle = colour;
            context.beginPath();
            for (let k = 0; k < ends.length; k += 2) {
                context.moveTo(screen[3 * ends[k]], screen[3 * ends[k] + 1]);
                context.lineTo(screen[3 * ends[k + 1]], screen[3 * ends[k + 1] + 1]);
            }
            context.stroke();
        }

        context.globalAlpha = 0.9;
        for (const [colour, members] of graph.nodesByColour) {
            context.fillStyle = colour;
            context.beginPath();
            for (const i of members) {
                const x = screen[3 * i], y = screen[3 * i + 1];
                const r = Math.max(0.8 * ratio, sizes[i] * unit * screen[3 * i + 2]);
                context.moveTo(x + r, y);
                context.arc(x, y, r, 0, 2 * Math.PI);
            }
            context.fill();
        }

        // The lobe names, nearest first: a name that would cover a nearer one fades out,
        // and the names at the back are fainter
        const fontSize = Math.round(Math.max(11, Math.min(15, canvas.clientWidth / 60)) * ratio);
        context.font = 'bold ' + fontSize + 'px "Glacial Indifference Bol", sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.lineJoin = 'round';
        context.lineWidth = 4 * ratio;
        context.strokeStyle = '#ffffff';
        context.fillStyle = '#292928';
        const position = new Float32Array(3);
        const labels = graph.lobes.map((lobe) => {
            project(lobe.x, lobe.y, lobe.z, position, 0);
            return { lobe, x: position[0], y: position[1], depth: position[2] };
        }).sort((a, b) => b.depth - a.depth);
        const taken = [];
        // Without animation (reduced motion) there are no next frames to fade in
        const fade = reducedMotion.matches ? 1 : 0.15;
        for (const label of labels) {
            const halfWidth = context.measureText(label.lobe.name).width / 2 + 3 * ratio;
            const halfHeight = fontSize * 0.6;
            const free = !taken.some((box) => Math.abs(box.x - label.x) < box.halfWidth + halfWidth
                && Math.abs(box.y - label.y) < halfHeight * 2);
            if (free) taken.push({ x: label.x, y: label.y, halfWidth });
            const target = free ? Math.max(0.35, Math.min(1, (label.depth - 0.75) * 1.6)) : 0;
            const lobe = label.lobe;
            lobe.alpha = lobe.alpha === undefined ? target : lobe.alpha + (target - lobe.alpha) * fade;
            if (lobe.alpha < 0.02) continue;
            context.globalAlpha = lobe.alpha;
            context.strokeText(lobe.name, label.x, label.y);
            context.fillText(lobe.name, label.x, label.y);
        }
        context.globalAlpha = 1;
    }
});

// Home page: the WebVOWL view, embedded below the preview so that its familiar "explosion" of classes stays
// on the main page while the new Explore view is discussed.
document.addEventListener("DOMContentLoaded", function () {
    const mainIframe = document.getElementById('mainIframe');
    if (!mainIframe) return;
    const frameWrapper = mainIframe.parentElement;
    const frameSection = frameWrapper.parentElement;
    const fullScreenBtn = document.getElementById('fullScreenBtn');
    const closeBtn = document.getElementById('closeBtn');
    const srcUrl = "https://service.tib.eu/webvowl/#iri=https://raw.githubusercontent.com/tibonto/dr/master/DigitalReference.ttl";
    let frameObserver;

    function loadVisualization() {
        if (frameObserver) frameObserver.disconnect();
        if (!mainIframe.src) {
            mainIframe.src = srcUrl;
        }
    }

    if ('IntersectionObserver' in window) {
        frameObserver = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) loadVisualization();
        }, { rootMargin: '1000px 0px' });
        frameObserver.observe(frameWrapper);
    } else {
        setTimeout(loadVisualization, 2000);
    }

    // The existing iframe is enlarged instead of loading a second WebVOWL, so the graph keeps its state.
    // Where element full screen is not available (e.g. iPhone), the .is-fullscreen overlay is used alone.
    function openFullScreen() {
        mainIframe.loading = 'eager';
        loadVisualization();
        // Keeps the page height while the frame is out of the page flow, otherwise the scroll position jumps
        frameSection.style.minHeight = frameSection.offsetHeight + 'px';
        frameWrapper.classList.add('is-fullscreen');
        document.documentElement.classList.add('webvowl-fullscreen-open');
        if (document.fullscreenEnabled) {
            frameWrapper.requestFullscreen().catch(() => {});
        }
        closeBtn.focus({ preventScroll: true });
    }

    function closeFullScreen() {
        if (document.fullscreenElement) {
            // The resulting fullscreenchange event closes the overlay
            document.exitFullscreen().catch(() => {});
            return;
        }
        frameWrapper.classList.remove('is-fullscreen');
        frameSection.style.minHeight = '';
        document.documentElement.classList.remove('webvowl-fullscreen-open');
        fullScreenBtn.focus({ preventScroll: true });
    }

    fullScreenBtn.addEventListener('click', openFullScreen);
    closeBtn.addEventListener('click', closeFullScreen);

    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement && frameWrapper.classList.contains('is-fullscreen')) {
            closeFullScreen();
        }
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && frameWrapper.classList.contains('is-fullscreen')) {
            closeFullScreen();
        }
    });
});