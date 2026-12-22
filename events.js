const el = id => document.getElementById(id);
const tabs = [...document.querySelectorAll('[role="tab"]')];
const stages = ["criado", "pago", "enviado", "entregue"];
const transitions = {criado: ["pago"], pago: ["enviado"], enviado: ["entregue"], entregue: []};
let serial = 1000;
let active = 0;

function newOrder() {
  return {
    id: "PED-" + ++serial, state: "criado", seen: new Set(), attempts: new Map(),
    step: 0, dlq: null, message: "Aguardando o primeiro evento.", last: null
  };
}
const orders = Array.from({length: 4}, newOrder);

function log(order, event, attempt, decision, before) {
  const row = document.createElement("tr");
  const fields = [new Date().toLocaleTimeString("pt-BR"), order.id, event.id,
    event.status, attempt, decision, before + " → " + order.state];
  for (const field of fields) row.insertCell().textContent = field;
  const history = el("history");
  history.prepend(row);
  if (history.rows.length > 100) history.lastElementChild.remove();
  el("count").textContent = history.rows.length;
  el("empty").hidden = true;
}

// A chave só entra em seen se o consumidor concluir a transição.
function consume(event, failure = false) {
  const order = orders[active];
  const before = order.state;
  const attempt = (order.attempts.get(event.id) || 0) + 1;
  order.attempts.set(event.id, attempt);
  let decision;
  if (order.seen.has(event.id)) {
    decision = "Duplicado ignorado";
  } else if (!transitions[before].includes(event.status)) {
    decision = stages.indexOf(event.status) < stages.indexOf(before)
      ? "Evento atrasado ignorado" : "Transição inválida";
  } else if (failure) {
    if (attempt >= 3) {
      order.dlq = event;
      decision = "Tentativas esgotadas · enviado à DLQ";
    } else {
      decision = "Falha temporária · nova tentativa pendente";
    }
  } else {
    order.state = event.status;
    order.seen.add(event.id);
    decision = order.dlq ? "Recuperado da DLQ" : "Evento aplicado";
    order.dlq = null;
  }
  order.last = event;
  order.message = decision + " · " + event.id + " · tentativa " + attempt;
  log(order, event, attempt, decision, before);
  return decision;
}

function render() {
  const order = orders[active];
  el("tracker").hidden = el("receipt").hidden = !order;
  if (!order) return;
  el("order").textContent = order.id + " / " + order.state;
  const current = stages.indexOf(order.state);
  document.querySelectorAll("#tracker li").forEach((item, i) => {
    item.classList.toggle("done", i < current);
    if (i === current) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  });
  el("result").textContent = order.message;
  el("metrics").textContent = "Mudanças aplicadas: " + order.seen.size;
  el("payload").hidden = !order.last;
  el("payload").textContent = order.last ? JSON.stringify({order_id: order.id, ...order.last}, null, 2) : "";
  if (active === 0) {
    el("advance").textContent = ["Confirmar pagamento", "Confirmar envio", "Confirmar entrega", "Pedido entregue"][current];
    el("advance").disabled = current === 3;
    el("skip").hidden = current >= 2;
  } else if (active === 2) {
    el("early").textContent = ["Receber envio antecipado", "Confirmar pagamento", "Reenviar o mesmo envio", "Envio confirmado"][order.step];
    el("early").disabled = order.step === 3;
    el("late").disabled = order.step !== 3;
  } else if (active === 3) {
    const tries = order.attempts.get("pay-01") || 0;
    el("failure").disabled = tries > 0;
    el("retry").disabled = !!order.dlq || current > 0;
    el("retry").textContent = current ? "Pagamento confirmado" : order.dlq ? "Limite atingido" :
      tries ? "Tentar novamente (" + (tries + 1) + "/3)" : "Processar pagamento";
    el("replay").disabled = !order.dlq;
    el("queue").textContent = "DLQ: " + (order.dlq ? "1 evento · " + order.dlq.id : "vazia");
  }
}

function selectTab(index) {
  active = index;
  tabs.forEach((tab, i) => {
    tab.tabIndex = i === index ? 0 : -1;
    tab.setAttribute("aria-selected", String(i === index));
    el(tab.getAttribute("aria-controls")).hidden = i !== index;
  });
  tabs[index].focus();
  render();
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

const payment = {id:"pay-01", status:"pago"};
const shipment = {id:"ship-02", status:"enviado"};
const delivery = {id:"delivery-03", status:"entregue"};
el("reset").onclick = () => {
  orders[active] = newOrder();
  render();
};
el("advance").onclick = () => {
  consume([payment, shipment, delivery][stages.indexOf(orders[active].state)]);
  render();
};
el("skip").onclick = () => { consume(delivery); render(); };
el("duplicate").onclick = () => {
  const first = consume(payment);
  consume(payment);
  orders[active].message = first + " → " + orders[active].message;
  render();
};
el("early").onclick = () => {
  const order = orders[active];
  consume([shipment, payment, shipment][order.step++]);
  render();
};
el("late").onclick = () => { consume({id:"pay-04", status:"pago"}); render(); };
el("retry").onclick = () => {
  const attempts = orders[active].attempts.get(payment.id) || 0;
  consume(payment, attempts < Number(el("failure").value));
  render();
};
el("replay").onclick = () => { consume(orders[active].dlq); render(); };
render();
