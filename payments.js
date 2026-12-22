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
el("review").onclick = () => selectTab(3);
el("edit").onclick = () => selectTab(1);

const examples = [
  "pedido;valor\nA01;59,00\nA02;120,00\nA03;35,00\nA04;46,50\nA05;75,00\nA06;90,00\nA07;65,00\nA08;154,90",
  "pedido;valor\nA02;100,00\nA01;59,00\nA03;36,00\nA04;46,48\nA06;90,00\nA06;90,00\nA08;154,90\nA07;65,00\nX09;12,50"
];
const currency = new Intl.NumberFormat("pt-BR", {style:"currency", currency:"BRL"});
const money = cents => currency.format(cents / 100);
const optionalMoney = cents => cents === null ? "—" : money(cents);
let batch = 0;
let tolerance = 0;
let entries = [];
let issues = [];
let balance = 0;
let dirty = false;

function parse(text, source) {
  if (new TextEncoder().encode(text).length > 100000) throw Error(source + " excede 100 KB.");
  const lines = text.split(/\r\n?|\n/);
  if (lines.shift().trim().toLowerCase() !== "pedido;valor") {
    throw Error(source + " precisa do cabeçalho pedido;valor.");
  }
  const rows = [];
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    const fields = line.split(";").map(field => field.trim());
    const [id, value] = fields;
    if (fields.length !== 2 || !/^[a-z0-9][a-z0-9_-]{0,39}$/i.test(id) ||
        !/^\d{1,9}([,.]\d{1,2})?$/.test(value)) {
      throw Error(source + ", linha " + (i+2) + " inválida. Exemplo válido: A01;59,90.");
    }
    const [units, fraction = ""] = value.split(/[,.]/);
    rows.push({id:id.toUpperCase(), cents:Number(units)*100 + Number(fraction.padEnd(2,"0"))});
  });
  if (rows.length > 1000) throw Error(source + " excede 1.000 registros.");
  return rows;
}

function joinBases(orders, payments) {
  const byId = new Map();
  for (const {id,cents} of orders) {
    if (byId.has(id)) throw Error("Pedido repetido na previsão: " + id);
    byId.set(id, {id, expected:cents, received:null, credits:0});
  }
  for (const {id,cents} of payments) {
    const row = byId.get(id) ?? {id, expected:null, received:null, credits:0};
    row.received = (row.received ?? 0) + cents;
    row.credits++;
    byId.set(id,row);
  }
  if (!byId.size) throw Error("Inclua pelo menos um registro em uma das bases.");
  return [...byId.values()];
}

function classify(row) {
  if (row.expected === null) return row.credits > 1 ? "Sem pedido · possível duplicidade" : "Sem pedido";
  if (row.received === null) return "Não recebido";
  if (row.credits > 1) return "Possível duplicidade";
  if (row.delta === 0) return "Exato";
  if (Math.abs(row.delta) <= tolerance) return "Dentro da tolerância";
  return row.delta < 0 ? "Parcial" : "Excedente";
}

function appendRow(body, values) {
  const tr = document.createElement("tr");
  for (const value of values) tr.insertCell().textContent = value;
  body.append(tr);
  return tr;
}
function audit(action) {
  const log = el("log");
  const tr = appendRow(log, [new Date().toLocaleTimeString("pt-BR"), batch, action,
    money(tolerance), entries.length, issues.length, money(balance)]);
  log.prepend(tr);
  if (log.rows.length > 100) log.lastElementChild.remove();
}
function renderTable(id, rows) {
  const fragment = document.createDocumentFragment();
  for (const r of rows) {
    const tr = appendRow(fragment, [r.id,optionalMoney(r.expected),optionalMoney(r.received),
      money(r.delta),r.credits,r.status]);
    tr.lastElementChild.className = r.ok ? "ok" : "warn";
  }
  el(id).replaceChildren(fragment);
  el(id).parentElement.parentElement.hidden = !rows.length;
}
function render(action) {
  let expected = 0, received = 0, exact = 0;
  issues = [];
  for (const row of entries) {
    expected += row.expected ?? 0;
    received += row.received ?? 0;
    row.delta = (row.received ?? 0) - (row.expected ?? 0);
    row.status = classify(row);
    row.ok = row.status === "Exato" || row.status === "Dentro da tolerância";
    if (row.status === "Exato") exact++;
    if (!row.ok) issues.push(row);
  }
  balance = received - expected;
  const matched = entries.length - issues.length;
  el("expected").textContent = money(expected);
  el("received").textContent = money(received);
  el("delta").textContent = money(balance);
  el("rate").textContent = (matched / entries.length).toLocaleString("pt-BR",{style:"percent", maximumFractionDigits:2});
  el("matched").textContent = matched + " de " + entries.length + " IDs conciliados";
  el("bar").replaceChildren();
  el("legend").replaceChildren();
  for (const [label,n,color] of [["Exatos",exact,"var(--mint)"],["Tolerados",matched-exact,"#b7aaff"],["Pendentes",issues.length,"var(--hot)"]]) {
    if (n) {
      const part = document.createElement("div");
      part.style.flex = n;
      part.style.background = color;
      el("bar").append(part);
    }
    const item = document.createElement("span");
    const dot = document.createElement("i");
    dot.style.background = color;
    item.append(dot,label + " · " + n);
    el("legend").append(item);
  }
  el("count").textContent = issues.length;
  el("batch").textContent = "Lote " + batch + " / Tolerância " + money(tolerance);
  el("export").disabled = !issues.length;
  el("empty").hidden = !!issues.length;
  renderTable("all",entries);
  renderTable("issues",issues);
  audit(action);
  notice(action + " · Pendências: " + issues.length);
}

function notice(message) {
  el("notice").textContent = message + (dirty ? " · Alterações pendentes na importação. Os resultados ainda são do lote anterior." : "");
}
function markEdited() {
  dirty = true;
  el("error").textContent = "";
  notice("Bases editadas");
}

function processBatch(action) {
  if (!el("tol").reportValidity()) return;
  try {
    const next = joinBases(parse(el("data0").value,"Previsão"), parse(el("data1").value,"Extrato"));
    entries = next;
  } catch (error) {
    el("error").textContent = error.message;
    audit("Importação recusada · lote mantido");
    return;
  }
  batch++;
  dirty = false;
  el("error").textContent = "";
  tolerance = Number(el("tol").value);
  render(action);
}

function restore() {
  examples.forEach((text,i) => { el("data"+i).value = text; });
  el("tol").value = "0";
  processBatch("Exemplo carregado");
}
el("restore").onclick = restore;
el("run").onclick = () => {
  const previous = batch;
  processBatch("Bases conciliadas");
  if (batch !== previous) selectTab(2);
};
el("settings").onsubmit = event => {
  event.preventDefault();
  tolerance = Number(el("tol").value);
  render("Tolerância aplicada");
};

for (const i of [0,1]) {
  const input = el("file"+i);
  const data = el("data"+i);
  data.oninput = markEdited;
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    const controls = document.querySelectorAll(".inputs input,.inputs textarea,#run,#restore");
    controls.forEach(control => control.disabled = true);
    try {
      if (file.size > 100000) throw Error("O arquivo excede 100 KB.");
      const text = await file.text();
      parse(text,i ? "Extrato" : "Previsão");
      data.value = text;
      markEdited();
    } catch (error) {
      el("error").textContent = error.message + " A base anterior foi mantida.";
      audit("Arquivo recusado");
    } finally {
      input.value = "";
      controls.forEach(control => control.disabled = false);
    }
  };
}

el("export").onclick = () => {
  if (!issues.length) return;
  const lines = ["pedido;previsto_centavos;recebido_centavos;diferenca_centavos;creditos;resultado;tolerancia_centavos"];
  for (const row of issues) {
    lines.push([row.id,row.expected,row.received,row.delta,row.credits,row.status,tolerance].join(";"));
  }
  const blob = new Blob(["\uFEFF",lines.join("\r\n")],{type:"text/csv;charset=utf-8"});
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "divergencias-lote-" + batch + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),1000);
  audit("Exportação solicitada");
  notice("CSV gerado · Registros: " + issues.length);
};
restore();
