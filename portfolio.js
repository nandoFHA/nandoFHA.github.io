const gallery = document.querySelector("#gallery");
const filter = document.querySelector("#tech");
const dialog = document.querySelector("dialog");
const experiment = document.querySelector("#experiment");
const onPages = location.hostname === "nandofha.github.io";
const demoOrigin = "https://nandofha-demos.onrender.com/";
const technologies = new Set(projects.flatMap(project => project.tech));
for (const tech of [...technologies].sort()) filter.add(new Option(tech, tech));

function showProjects() {
  gallery.replaceChildren();
  projects.forEach((project, index) => {
    if (filter.value && !project.tech.includes(filter.value)) return;
    const card = document.createElement(project.page ? "a" : "button");
    card.className = "project";
    card.innerHTML = '<canvas class="cover" aria-hidden="true"></canvas><small></small><b></b><span class="tags"></span>';
    illustrate(card.querySelector("canvas"), index);
    card.querySelector("small").textContent = project.kind;
    card.querySelector("b").textContent = project.title + " ↗";
    card.querySelector(".tags").textContent = project.tech.join(" · ");
    if (project.page && onPages) {
      card.href = new URL(project.page, demoOrigin);
      const group = document.createElement("div");
      const fallback = document.createElement("a");
      fallback.className = "fallback";
      fallback.href = project.page;
      fallback.textContent = "Simular no navegador";
      fallback.setAttribute("aria-label", "Simular no navegador — " + project.title);
      group.append(card, fallback);
      gallery.append(group);
      return;
    }
    if (project.page) card.href = project.page;
    else card.onclick = () => openProject(project);
    gallery.append(card);
  });
  const note = document.querySelector("#hosting-note");
  if (note) note.hidden = !onPages || !gallery.querySelector(".fallback");
}
filter.onchange = showProjects;
showProjects();

function openProject(project) {
  dialog.querySelector("#kind").textContent = project.kind;
  dialog.querySelector("h3").textContent = project.title;
  dialog.querySelector("p").textContent = project.description;
  experiment.replaceChildren();
  const demos = {imports: importDemo, events: orderDemo, payments: paymentDemo};
  if (project.demo) demos[project.demo]();
  if (project.url) {
    const link = document.createElement("a");
    link.className = "primary";
    link.href = project.url;
    link.textContent = "Ver projeto ↗";
    experiment.append(link);
  }
  dialog.showModal();
  dialog.scrollTop = 0;
}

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

function orderDemo() {
  experiment.innerHTML = `
    <label>Evento JSON
      <select>
        <option>{"id":1,"status":"pago"}</option>
        <option>{"id":2,"status":"enviado"}</option>
        <option>{"id":3,"status":"entregue"}</option>
      </select>
    </label>
    <button class="primary">Enviar evento</button> <button class="reset">Reiniciar</button>
    <output>Pedido criado</output><ol></ol>`;
  const seen = new Set();
  const stages = ["criado", "pago", "enviado", "entregue"];
  let stage = 0;
  experiment.querySelector(".reset").onclick = orderDemo;
  experiment.querySelector(".primary").onclick = () => {
    const event = JSON.parse(experiment.querySelector("select").value);
    const next = stages.indexOf(event.status);
    let outcome = "Atualização aceita";
    if (seen.has(event.id)) outcome = "Evento duplicado ignorado";
    else if (next < stage) outcome = "Evento atrasado ignorado";
    else stage = next;
    seen.add(event.id);
    const log = document.createElement("li");
    log.textContent = event.status + " · " + outcome;
    experiment.querySelector("ol").prepend(log);
    experiment.querySelector("output").textContent = "Pedido " + stages[stage];
  };
}

function paymentDemo() {
  experiment.innerHTML = `
    <label>Pedido, previsto, recebido
      <textarea rows="4" spellcheck="false">A01,5900,5900
A02,12000,10000
A03,3500,3600</textarea>
    </label>
    <button class="primary">Conferir valores</button><output></output>`;
  experiment.querySelector("button").onclick = () => {
    const lines = experiment.querySelector("textarea").value.trim().split(/\r?\n/);
    const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
    const results = lines.map((line, index) => {
      const values = line.split(",").map(value => value.trim());
      const [id, expected, paid] = values;
      if (!id || values.length !== 3 || !values.slice(1).every(value => /^\d{1,12}$/.test(value))) {
        return "Revise a linha " + (index + 1);
      }
      const delta = Number(paid) - Number(expected);
      if (!delta) return id + " · Conferido";
      return id + (delta > 0 ? " · Sobra de " : " · Falta de ") + currency.format(Math.abs(delta)/100);
    });
    experiment.querySelector("output").innerText = results.join("\n");
  };
}
