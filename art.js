const hero = document.querySelector("#architecture");
const motion = document.querySelector("#motion");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let visible = false;
let paused = false;
function syncMotion() {
  motion.hidden = reduced.matches;
  motion.textContent = paused ? "Animar" : "Pausar";
  hero.classList.toggle("playing", visible && !document.hidden && !paused && !reduced.matches);
}
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.target === hero) {
        visible = entry.isIntersecting && entry.intersectionRatio > 0;
        syncMotion();
      } else if (entry.isIntersecting) {
        if (!reduced.matches) entry.target.classList.add("enter");
        observer.unobserve(entry.target);
      }
    }
  }, {threshold: [0, 0.01]});
  observer.observe(hero);
  document.querySelectorAll(".project, .job").forEach((block, i) => {
    block.style.setProperty("--delay", (i % 3) * 55 + "ms");
    observer.observe(block);
  });
  motion.onclick = () => { paused = !paused; syncMotion(); };
  reduced.addEventListener("change", syncMotion);
  document.addEventListener("visibilitychange", syncMotion);
  syncMotion();
}
