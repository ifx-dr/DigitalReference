document.addEventListener("DOMContentLoaded", () => {
    const frame = document.querySelector("iframe[data-lazy-src]");
    if (!frame) return;

    const load = () => {
        frame.src = frame.dataset.lazySrc;
        frame.removeAttribute("data-lazy-src");
    };
    if (!("IntersectionObserver" in window)) {
        load();
        return;
    }

    const observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        load();
    }, { rootMargin: "300px 0px" });
    observer.observe(frame);
});
