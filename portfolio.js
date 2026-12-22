const gallery = document.querySelector("#gallery");
const filter = document.querySelector("#tech");
const dialog = document.querySelector("dialog");
const experiment = document.querySelector("#experiment");
const cards = [...gallery.querySelectorAll(".project")].map(card => ({
  card, tags: [...card.querySelectorAll(".tags span")].map(tag => tag.textContent)
}));
const technologies = new Set(cards.flatMap(item => item.tags));
for (const tech of [...technologies].sort()) filter.add(new Option(tech, tech));

function showProjects() {
  let count = 0;
  for (const {card, tags} of cards) {
    card.hidden = !!filter.value && !tags.includes(filter.value);
    if (!card.hidden) count++;
  }
  document.querySelector("#count").textContent = count + (count === 1 ? " projeto" : " projetos");
}
filter.onchange = showProjects;
showProjects();
gallery.addEventListener("click", event => {
  const button = event.target.closest("[data-demo]");
  if (!button) return;
  const card = button.closest("article");
  const demo = button.dataset.demo;
  dialog.querySelector("#kind").textContent = card.querySelector("small").textContent;
  dialog.querySelector("h3").textContent = card.querySelector("h3").textContent;
  dialog.querySelector("p").textContent = descriptions[demo];
  const demos = {imports: importDemo};
  demos[demo]();
  dialog.showModal();
  dialog.scrollTop = 0;
});

function importDemo() {
  experiment.innerHTML = `
    <label>Cenário
      <select>
        <option value="retry_duplicate">Falha, retry e evento duplicado</option>
        <option value="normal">Processamento normal</option>
        <option value="retry">Falha e retry</option>
        <option value="duplicate">Evento duplicado</option>
      </select>
    </label>
    <button class="primary">Executar simulação</button>
    <ol></ol><output></output>
    <details><summary>Rodar o MVP com Docker Compose</summary>
      <p>Na raiz do repositório, execute os comandos abaixo. O script imprime o link do trace no Jaeger.</p>
      <pre>docker compose up -d --build --wait
docker compose exec -T api python examples/demo.py</pre>
    </details>`;
  const run = experiment.querySelector("button");
  const select = experiment.querySelector("select");
  const timeline = experiment.querySelector("ol");
  const output = experiment.querySelector("output");
  run.onclick = async () => {
    run.disabled = select.disabled = true;
    timeline.replaceChildren();
    output.textContent = "Processando…";
    const retry = select.value.includes("retry");
    const duplicate = select.value.includes("duplicate");
    const steps = ["FastAPI recebe o CSV.", "Kafka entrega o evento ao worker."];
    if (retry) steps.push("Falha temporária na tentativa 1.", "O worker tenta novamente.");
    steps.push("PostgreSQL grava 3 registros.");
    if (duplicate) steps.push("O worker reconhece o ID do lote e ignora a segunda entrega.");
    for (const text of steps) {
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        await new Promise(resolve => setTimeout(resolve, 360));
      }
      const step = document.createElement("li");
      step.textContent = text;
      timeline.append(step);
    }
    output.textContent = `${retry ? "2 tentativas" : "1 tentativa"}, 3 aceitos, 1 inválido, 1 linha duplicada e ${duplicate ? "1 evento duplicado ignorado" : "0 eventos duplicados"}.`;
    run.disabled = select.disabled = false;
  };
}
