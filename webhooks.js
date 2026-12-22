const el = id => document.getElementById(id);
const tabs = [...document.querySelectorAll('[role="tab"]')];
function selectTab(index) {
  if (index === 1) draw();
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


const seconds = ms => (ms / 1000).toLocaleString("pt-BR") + " s";
const deliveries = new Map();
const processed = new Set();
let elapsed = 0;
let duplicates = 0;
let serial = 0;

function rowIn(table, fields) {
  const row = document.createElement("tr");
  for (const field of fields) row.insertCell().textContent = field;
  el(table).append(row);
  return row;
}
function settings() {
  return {base:Number(el("base").value)*1000, cap:Number(el("cap").value)*1000,
    limit:Number(el("limit").value), policy:el("policy").value};
}

// Jitter reproduzível para comparar clientes com a mesma política.
function interval(config, retry, client) {
  const exponential = Math.min(config.cap,config.base * 2 ** (retry-1));
  if (config.policy === "fixed") return Math.min(config.base,config.cap);
  if (config.policy === "exp") return exponential;
  const seed = Math.sin(client * 97 + retry * 13) * 10000;
  return Math.floor((seed - Math.floor(seed)) * (exponential + 1));
}
function draw() {
  if (!el("send").checkValidity()) {
    el("chartInfo").textContent = "Revise os limites na aba Envio e retry.";
    el("intervals").replaceChildren();
    el("chart").replaceChildren();
    return;
  }
  const config = settings();
  const client = Number(el("client").value);
  const n = config.limit - 1;
  const series = ["fixed","exp","jitter"].map(policy =>
    Array.from({length:n},(_,i)=>interval({...config,policy},i+1,client)));
  el("chartInfo").textContent = n ? "Base " + seconds(config.base) + " · Teto " + seconds(config.cap) +
    " · " + n + " novas tentativas possíveis." : "Uma tentativa total significa que não há retries.";
  el("intervals").replaceChildren();
  for (let i=0;i<n;i++) rowIn("intervals",[i+1,...series.map(values=>seconds(values[i]))]);
  rowIn("intervals",["Total",...series.map(values=>seconds(values.reduce((a,b)=>a+b,0)))]);
  const svg = el("chart");
  svg.replaceChildren();
  const max = Math.max(1000,...series[1]);
  const x = i => n === 1 ? 290 : 76 + 444*i/Math.max(n-1,1);
  const y = v => 172-142*v/max;
  function shape(tag, attrs, label="") {
    const item = document.createElementNS("http://www.w3.org/2000/svg",tag);
    for (const [key,value] of Object.entries(attrs)) item.setAttribute(key,value);
    item.textContent = label;
    svg.append(item);
  }
  for (const v of [0,max/2,max]) {
    shape("path",{d:"M65 "+y(v)+"H540",stroke:"#42424f"});
    shape("text",{x:55,y:y(v)+6,fill:"#ddd","text-anchor":"end"},seconds(v));
  }
  for(let i=0;i<n;i++) shape("text",{x:x(i),y:199,fill:"#ddd","text-anchor":"middle"},"R"+(i+1));
  if (!n) return;
  series.forEach((values,k) => {
    const color = ["#aff9cd","#ff987b","#baaaff"][k];
    shape("polyline",{points:values.map((v,i)=>x(i)+","+y(v)).join(" "),fill:"none",stroke:color,
      "stroke-width":3,"stroke-dasharray":["0","9 5","3 4"][k]});
    values.forEach((v,i) => {
      const cx=x(i),cy=y(v);
      if (!k) shape("circle",{cx,cy,r:8,fill:color});
      if (k===1) shape("rect",{x:cx-5,y:cy-5,width:10,height:10,fill:color});
      if (k===2) shape("path",{d:"M"+cx+" "+(cy-7)+"l7 13h-14Z",fill:color});
    });
  });
}
el("client").onchange = draw;

const encoder = new TextEncoder();
const keys = new Map();
function getKey(version) {
  if (!keys.has(version)) {
    keys.set(version,crypto.subtle.importKey("raw",encoder.encode("webhook-demo-"+version),
      {name:"HMAC",hash:"SHA-256"},false,["sign","verify"]));
  }
  return keys.get(version);
}
async function sign(body, version) {
  return crypto.subtle.sign("HMAC",await getKey(version),encoder.encode(body));
}
// O receptor autentica os bytes antes de consultar a chave de idempotência.
async function receive(packet, seen) {
  for (const version of packet.accepted) {
    const valid = await crypto.subtle.verify("HMAC",await getKey(version),packet.signature,encoder.encode(packet.body));
    if (!valid) continue;
    const {delivery_id,event_type} = JSON.parse(packet.body);
    if (!delivery_id || !event_type) return 400;
    if (seen.has(delivery_id)) return "duplicate";
    seen.add(delivery_id);
    return 200;
  }
  return 401;
}
const demoSeen = new Set();
let lastPacket;
async function testSignature(repeat) {
  if (!repeat) {
    const mode = el("test").value;
    const version = ["grace","expired"].includes(mode) ? "previous" : mode === "wrong" ? "invalid" : "current";
    const event = {delivery_id:"test-"+(demoSeen.size+1),event_type:"invoice.paid",amount_cents:5900};
    const original = JSON.stringify(event,null,2);
    const signature = await sign(original,version);
    const body = mode === "tamper" ? JSON.stringify({...event,amount_cents:9000},null,2) : original;
    lastPacket = {body,signature,accepted:mode === "grace" ? ["current","previous"] : ["current"]};
    el("signed").textContent = original;
    el("received").textContent = body;
    el("signature").textContent = Array.from(new Uint8Array(signature),b=>b.toString(16).padStart(2,"0")).join("");
  }
  const status = await receive(lastPacket,demoSeen);
  el("authResult").textContent = (status === 401 ? "401 · Assinatura rejeitada" :
    status === "duplicate" ? "200 · Duplicata ignorada" : "200 · Assinatura válida, evento aplicado") +
    " · Efeitos na bancada: " + demoSeen.size;
  el("again").disabled = false;
}

async function attempt(delivery, scenario, step) {
  if (scenario === "down" || (scenario === "temporary" && step === 1)) return 503;
  if (scenario === "rate" && step === 1) return 429;
  if (scenario === "timeout") return "timeout";
  const body = JSON.stringify(delivery.payload);
  const signature = await sign(body,scenario === "auth" ? "invalid" : "current");
  const status = await receive({body,signature,accepted:["current"]},processed);
  if (scenario === "lost" && step === 1 && status === 200) return "lost";
  return status;
}
async function deliver(delivery, scenario) {
  const {config,id,client} = delivery;
  let wait = 0;
  for (let step=1;step<=config.limit;step++) {
    elapsed += wait;
    delivery.attempts++;
    const status = await attempt(delivery,scenario,step);
    const success = status === 200 || status === "duplicate";
    const permanent = status === 400 || status === 401;
    const retry = !success && !permanent && step < config.limit;
    if (status === "duplicate") duplicates++;
    delivery.response = status === "lost" ? "Timeout após processar" :
      status === "duplicate" ? "200 · Duplicata ignorada" :
      status === 429 ? "429 · Retry-After: 8 s" : String(status);
    delivery.state = success ? "Confirmada" : permanent ? "Revisão" : retry ? "Retry" : "DLQ";
    const next = retry ? Math.max(status === 429 ? 8000 : 0,interval(config,step,client)) : 0;
    const row = rowIn("history",[id,delivery.attempts,seconds(wait),seconds(elapsed),
      delivery.response,retry ? "Retry em " + seconds(next) : delivery.state]);
    row.lastElementChild.className = success ? "ok" : "warn";
    const history = el("history");
    history.prepend(row);
    if (history.rows.length > 100) history.lastElementChild.remove();
    if (!retry) return;
    wait = next;
  }
}

function action(cell, label, description, fn) {
  const button = document.createElement("button");
  button.textContent = label;
  button.setAttribute("aria-label",label + " " + description);
  button.onclick = fn;
  cell.append(button);
}
function render(batch) {
  const rows = [...deliveries.values()];
  const pending = rows.filter(d=>d.state!=="Confirmada");
  const confirmed = rows.length - pending.length;
  const retries = rows.reduce((count,d)=>count + d.attempts - 1,0);
  const rate = (confirmed/rows.length).toLocaleString("pt-BR",{style:"percent",maximumFractionDigits:1});
  [rows.length,confirmed,rate,retries,pending.filter(d=>d.state==="DLQ").length,duplicates,seconds(elapsed)]
    .forEach((value,i)=>el("m"+i).textContent = value);
  const last = batch[batch.length-1];
  el("notice").textContent = (batch.length === 1 ? last.id + " · " + last.response + " · " + last.state :
    batch.length + " entregas · " + batch.filter(d=>d.state==="Confirmada").length + " confirmadas") +
    " · Efeitos aplicados na sessão: " + processed.size + " · Em revisão: " + pending.filter(d=>d.state==="Revisão").length;
  el("trail").hidden = false;
  el("empty").hidden = !!pending.length;
  el("pending").hidden = !pending.length;
  el("inspection").hidden = true;
  el("queue").replaceChildren();
  for (const item of pending) {
    const row = rowIn("queue",["",item.id,item.payload.partner,item.attempts,item.response,item.state,""]);
    const check = document.createElement("input");
    check.type = "checkbox";
    check.value = item.id;
    check.setAttribute("aria-label","Selecionar " + item.id);
    row.cells[0].append(check);
    action(row.cells[6],"Inspecionar",item.id,()=>{
      el("payload").textContent = JSON.stringify(item.payload,null,2);
      el("inspection").hidden = false;
      el("inspection").open = true;
      el("inspection").querySelector("summary").focus();
    });
    action(row.cells[6],"Reenviar",item.id,()=>replay([item]));
  }
  updateSelection();
}
function updateSelection() {
  const checked = el("queue").querySelectorAll(":checked").length;
  el("replay").disabled = !checked;
  el("replay").textContent = "Reprocessar seleção (" + checked + ")";
  el("all").textContent = checked === el("queue").rows.length ? "Desmarcar todas" : "Selecionar todas";
}
el("queue").onchange = updateSelection;
el("all").onclick = () => {
  const boxes = [...el("queue").querySelectorAll("input")];
  const select = !boxes.every(box=>box.checked);
  boxes.forEach(box=>box.checked = select);
  updateSelection();
};

let busy = false;
async function execute(task) {
  if (busy) return;
  busy = true;
  try {
    if (!globalThis.crypto?.subtle) throw Error("Web Crypto");
    await task();
  } catch (error) {
    el("notice").textContent = "Não foi possível concluir a operação. Verifique se o navegador oferece Web Crypto em HTTPS ou localhost.";
    console.error(error);
  } finally {
    busy = false;
  }
}
async function send(size, seed = false) {
  if (!seed && !el("send").reportValidity()) return;
  const config = seed ? {limit:3,base:2000,cap:30000,policy:"exp"} : settings();
  const scenario = el("scenario").value;
  const partner = el("partner").value;
  const event = el("event").value;
  const batch = [];
  for (let i=0;i<size;i++) {
    const n = ++serial;
    const id = "dlv_" + (8000+n);
    const mode = seed ? ["down","timeout","down"][i] : scenario;
    const payload = {delivery_id:id,event_id:"evt_"+(1000+n),
      partner:seed ? el("partner").options[i].value : partner,
      event_type:mode === "bad" ? null : event,reference:"REF-"+n};
    const delivery = {id,payload,event,config,attempts:0,client:i+1};
    await deliver(delivery,mode);
    deliveries.set(id,delivery);
    batch.push(delivery);
  }
  render(batch);
}
function replay(batch) {
  execute(async()=>{
    const mode = el("fix").value;
    for (const delivery of batch) {
      delivery.payload.event_type = delivery.event;
      await deliver(delivery,mode);
    }
    render(batch);
    el("seed").focus();
  });
}
el("send").onsubmit = event => {event.preventDefault(); execute(()=>send(1));};
el("batch").onclick = () => execute(()=>send(3));
el("seed").onclick = () => execute(()=>send(3,true));
el("replay").onclick = () => replay([...el("queue").querySelectorAll(":checked")].map(box=>deliveries.get(box.value)));
el("verify").onclick = () => execute(()=>testSignature(false));
el("again").onclick = () => execute(()=>testSignature(true));
el("test").onchange = () => {
  el("again").disabled = true;
  el("authResult").textContent = "";
  for (const id of ["signed","received","signature"]) el(id).textContent = "—";
};
el("restart").onclick = () => {
  if (busy) return;
  deliveries.clear();
  processed.clear();
  demoSeen.clear();
  lastPacket = null;
  elapsed = duplicates = serial = 0;
  el("send").reset();
  el("test").selectedIndex = el("fix").selectedIndex = el("client").selectedIndex = 0;
  el("test").onchange();
  el("history").replaceChildren();
  el("queue").replaceChildren();
  el("trail").hidden = el("pending").hidden = el("inspection").hidden = true;
  el("empty").hidden = false;
  el("notice").textContent = "Nenhuma entrega nesta sessão.";
  [0,0,"—",0,0,0,"0 s"].forEach((value,i)=>el("m"+i).textContent = value);
};
