const el = id => document.getElementById(id);
const tabs = [...document.querySelectorAll('[role="tab"]')];
function selectTab(index) {
  tabs.forEach((tab, i) => {
    tab.tabIndex = i === index ? 0 : -1;
    tab.setAttribute("aria-selected", String(i === index));
    el(tab.getAttribute("aria-controls")).hidden = i !== index;
  });
  tabs[index].focus();
}
tabs.forEach((tab, i) => {
  tab.onclick = () => selectTab(i);
  tab.onkeydown = event => {
    const next = {ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:tabs.length-1}[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab((next + tabs.length) % tabs.length);
  };
});
document.querySelectorAll("[data-open]").forEach(button => {
  button.onclick = () => selectTab(Number(button.dataset.open));
});

// Valores em centavos. Os totais de controle são independentes das linhas.
const base = [
  {id:"SP01", name:"Medicamentos", settled:5000000, paid:5000000, payment:"02/06/2026"},
  {id:"SP02", name:"Equipamentos", settled:13000000, paid:8000000, payment:"03/06/2026"},
  {id:"SP03", name:"Serviços laboratoriais", settled:4200000, paid:4200000, payment:"04/06/2026"},
  {id:"SP04", name:"Transporte", settled:2000000, paid:1800000, payment:"05/06/2026"}
];
const revised = [
  base[0], {...base[1], paid:12500000}, {...base[2], paid:3900000}, base[3],
  {id:"SP05", name:"Insumos hospitalares", settled:3200000, paid:3200000, payment:"09/06/2026"}
];
const batches = [
  {id:"2026-06-09", count:4, settled:24200000, paid:19000000, rows:base},
  {id:"2026-06-10", count:5, settled:27400000, paid:26400000, rows:revised},
  {id:"2026-06-11", count:5, settled:27400000, paid:26600000,
    rows:revised.map(row => row.id === "SP04" ? {...row, paid:2000000} : row)}
];
const date = batch => batch.id.split("-").reverse().join("/");
const brl = new Intl.NumberFormat("pt-BR",{style:"currency", currency:"BRL"});
const money = value => brl.format(value / 100);
const pct = value => value.toLocaleString("pt-BR",{maximumFractionDigits:2}) + "%";
const applied = new Set();
let active, previous, current, offline, attempts;

function addRow(body, fields, tone = "") {
  const row = document.createElement("tr");
  for (const field of fields) row.insertCell().textContent = field;
  row.lastElementChild.className = tone;
  body.append(row);
}
function record(batch, decision) {
  const runs = el("runs");
  addRow(runs,[++attempts,date(batch),decision,current.size]);
  runs.prepend(runs.lastElementChild);
  if (runs.rows.length > 100) runs.lastElementChild.remove();
  el("feedback").textContent = decision + " · " + current.size + " registros ativos.";
}

function ingest(batch) {
  if (applied.has(batch.id)) {
    record(batch,"Lote já aplicado · nenhuma inclusão");
    return;
  }
  const next = new Map(batch.rows.map(row => [row.id,row]));
  let settled = 0, paid = 0;
  for (const row of next.values()) {
    settled += row.settled;
    paid += row.paid;
  }
  if (next.size !== batch.rows.length || next.size !== batch.count ||
      settled !== batch.settled || paid !== batch.paid) {
    record(batch,"Lote rejeitado · divergência nos controles");
    return;
  }

  previous = current;
  current = next;
  active = batch;
  applied.add(batch.id);
  offline = false;
  const changes = document.createDocumentFragment();
  for (const row of current.values()) {
    const old = previous.get(row.id);
    if (old && old.paid === row.paid && old.payment === row.payment) continue;
    addRow(changes,[row.id + " · " + row.name,row.payment,date(batch),
      old ? money(old.paid) : "—",money(row.paid),
      old ? "Retificação" : previous.size ? "Inclusão" : "Base inicial"]);
  }
  el("audit").prepend(changes);
  record(batch,"Lote validado e aplicado");
}

function compare() {
  const threshold = Number(el("threshold").value);
  el("percent").textContent = pct(threshold);
  el("threshold").setAttribute("aria-valuetext",pct(threshold));
  el("period").textContent = date(batches[batches.indexOf(active)-1]) + " → " + date(active) +
    " · Comparação das duas últimas extrações válidas.";
  const table = el("comparison");
  table.replaceChildren();
  let added = 0, changed = 0, alerts = 0;
  for (const row of current.values()) {
    const old = previous.get(row.id);
    const delta = row.paid - (old?.paid ?? 0);
    const variation = old?.paid ? delta * 100 / old.paid : null;
    const alert = variation !== null && Math.abs(variation) >= threshold;
    if (!old) added++;
    else if (delta) changed++;
    if (alert) alerts++;
    const label = !old ? "Novo" : !delta ? "Sem mudança" : alert ? "Alerta de variação" : "Alterado";
    addRow(table,[row.name,old ? money(old.paid) : "—",money(row.paid),
      (delta > 0 ? "+" : "") + money(delta), variation === null ? "—" : pct(variation),label],
      alert ? "warn" : !old ? "good" : "");
  }
  el("changes").textContent = "Novos: " + added + " · Alterados: " + changed + " · Alertas: " + alerts;
}

function render() {
  el("availability").textContent = offline ? "Fonte indisponível" : "Fonte simulada disponível";
  el("availability").className = offline ? "warn" : "good";
  el("freshness").textContent = "Última base válida: " + date(active) +
    (offline ? " · 1 dia de defasagem" : "");
  el("fail").disabled = offline || active === batches[2];
  el("recover").disabled = !offline;
  el("check").textContent = "Totais conferidos";
  el("check").className = "good";
  el("total").textContent = current.size;
  el("settled").textContent = money(active.settled);
  el("paid").textContent = money(active.paid);
  el("pending").textContent = money(active.settled - active.paid);
  const ratio = active.paid * 100 / active.settled;
  el("ratio").textContent = pct(ratio) + " do liquidado já pago";
  el("fill").style.width = ratio + "%";
  el("reference").textContent = "A contagem e as somas coincidem com os controles do lote. O saldo a pagar é a diferença entre o liquidado e o pago.";
  const ledger = el("ledger");
  ledger.replaceChildren();
  for (const row of current.values()) {
    addRow(ledger,[row.id,row.name,money(row.settled),money(row.paid),money(row.settled-row.paid)]);
  }
  el("example").textContent = "Equipamentos · O pagamento de " + base[1].payment +
    " passou de " + money(base[1].paid) + " para " + money(revised[1].paid) +
    " na extração de " + date(batches[1]) + ". A data de pagamento permaneceu a mesma.";
  compare();
}

function reset() {
  current = new Map();
  attempts = 0;
  applied.clear();
  el("threshold").value = "25";
  el("runs").replaceChildren();
  el("audit").replaceChildren();
  ingest(batches[0]);
  ingest(batches[1]);
  render();
}
el("threshold").oninput = compare;
el("repeat").onclick = () => ingest(active);
el("fail").onclick = () => {
  offline = true;
  record(batches[2],"Coleta falhou · mantida a base de " + date(active));
  render();
  el("recover").focus();
};
el("recover").onclick = () => {
  ingest(batches[2]);
  render();
  el("repeat").focus();
};
el("reset").onclick = reset;
reset();
