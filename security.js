const byId = id => document.getElementById(id);
const tabs = [...document.querySelectorAll('[role="tab"]')];
function selectTab(index) {
  tabs.forEach((tab, i) => {
    tab.setAttribute("aria-selected", String(i === index));
    tab.tabIndex = i === index ? 0 : -1;
    byId(tab.getAttribute("aria-controls")).hidden = i !== index;
  });
  tabs[index].focus();
}
tabs.forEach((tab, i) => {
  tab.onclick = () => selectTab(i);
  tab.onkeydown = event => {
    const target = {ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1}[event.key];
    if (target === undefined) return;
    event.preventDefault();
    selectTab((target + tabs.length) % tabs.length);
  };
});

const records = byId("records");
const role = byId("role");
const pretty = data => JSON.stringify(data, null, 2);
function audit(endpoint, status, safePayload = {}, actor = role.value) {
  const row = document.createElement("tr");
  const values = [new Date().toISOString(), crypto.randomUUID(), endpoint, status, actor, JSON.stringify(safePayload)];
  for (const value of values) row.insertCell().textContent = value;
  records.prepend(row);
  if (records.rows.length > 100) records.lastElementChild.remove();
  byId("empty").hidden = true;
  byId("total").textContent = records.rows.length;
}

const captcha = byId("captcha");
let used = 0;
let until = 0;
captcha.onchange = () => {
  audit("/bot/verify", captcha.checked ? 200 : 403, {approved: captcha.checked});
  byId("result").textContent = captcha.checked ? "200 OK · reCAPTCHA aprovado" : "403 Forbidden · reCAPTCHA recusado";
};
byId("reset").onclick = () => {
  used = until = 0;
  byId("calls").replaceChildren();
  byId("result").textContent = "Limite reiniciado";
  audit("/limit/reset", 200);
};
byId("burst").onclick = () => {
  if (Date.now() >= until) {
    used = 0;
    until = Date.now() + 10000;
  }
  const calls = byId("calls");
  calls.replaceChildren();
  for (let i = 0; i < 5; i++) {
    let status = "403 Forbidden";
    if (captcha.checked) {
      status = used < 3 ? "200 OK" : "429 Too Many Requests";
      used = Math.min(3, used + 1);
    }
    const item = document.createElement("li");
    item.textContent = status + " · X-RateLimit-Remaining: " + (3 - used);
    calls.append(item);
    audit("/consultas", Number(status.slice(0, 3)), {remaining: 3 - used, captcha: captcha.checked});
  }
  byId("result").textContent = "Última resposta · " + calls.lastElementChild.textContent;
};

let expiresAt, timer, issuer;
function endCode(reason, status) {
  clearInterval(timer);
  byId("use").disabled = true;
  byId("otp").textContent = "••••••";
  byId("timer").textContent = "";
  byId("otpStatus").textContent = reason;
  audit("/otp/verify", status, {result: reason}, issuer);
}
function tick() {
  const seconds = Math.ceil((expiresAt - Date.now()) / 1000);
  if (seconds <= 0) endCode("OTP expirado", 410);
  else byId("timer").textContent = seconds + " s restantes";
  return seconds > 0;
}
byId("use").onclick = () => {
  if (tick()) endCode("Código usado e invalidado", 200);
};
byId("generate").onclick = async () => {
  const button = byId("generate");
  button.disabled = true;
  const actor = role.value;
  try {
    const token = crypto.randomUUID();
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    const hash = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
    clearInterval(timer);
    issuer = actor;
    byId("token").textContent = token;
    byId("digest").textContent = hash;
    byId("otp").textContent = Array.from(crypto.getRandomValues(new Uint8Array(6)), n => n % 10).join("");
    expiresAt = Date.now() + 30000;
    byId("use").disabled = false;
    byId("otpStatus").textContent = "OTP gerado. Gerar outro substitui o código atual.";
    tick();
    timer = setInterval(tick, 250);
    audit("/otp/issue", 201, {ttl: 30, algorithm: "SHA-256"}, actor);
  } catch {
    byId("otpStatus").textContent = "Verifique se o navegador oferece Web Crypto em HTTPS ou localhost.";
    audit("/otp/issue", 503, {}, actor);
  } finally {
    button.disabled = false;
  }
};

const patient = {cpf: "000.000.000-00", email: "ana@example.org", telefone: "(11) 90000-0000", prontuario: "PR-012345"};
byId("before").textContent = pretty(patient);
function sanitize(data) {
  return {
    cpf: "***.***.***-" + data.cpf.slice(-2),
    email: data.email[0] + "***@***",
    telefone: "(**) *****-**" + data.telefone.slice(-2),
    prontuario: "PR-****" + data.prontuario.slice(-2)
  };
}
byId("mask").onclick = () => {
  const masked = sanitize(patient);
  byId("after").textContent = pretty(masked);
  audit("/pacientes", 200, masked);
};

const permissions = {
  "/me": ["paciente", "operador", "admin"],
  "/equipe/agenda": ["operador", "admin"],
  "/admin/logs": ["admin"]
};
const route = byId("route");
for (const field of [role, route]) {
  field.onchange = () => {
    byId("decision").textContent = "Seleção alterada. Teste o acesso.";
    audit("/rbac/config", 200, {endpoint: route.value});
  };
}
byId("access").onclick = () => {
  const allowed = permissions[route.value].includes(role.value);
  byId("decision").textContent = role.value + " → GET " + route.value + (allowed ? " · 200 OK" : " · 403 Forbidden");
  audit(route.value, allowed ? 200 : 403);
};
