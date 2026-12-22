const el = id => document.getElementById(id);
function node(tag, text, className = "") {
  const item = document.createElement(tag);
  item.textContent = text;
  item.className = className;
  return item;
}

const tabs = [...document.querySelectorAll('[role="tab"]')];
function selectTab(index) {
  if (index === 0) preview();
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

// Cada documento contém um trecho com um fato anotado. O sexto é uma política conflitante.
const documents = [
  {topic:"Canal", value:"app", title:"Cancelamento", text:"Para cancelar, abra Minhas consultas no aplicativo e selecione Cancelar."},
  {topic:"Prazo", value:"2h", title:"Agenda", text:"O cancelamento exige antecedência mínima de duas horas."},
  {topic:"Atendimento", value:"sábado", title:"Plantão", text:"Aos fins de semana, a clínica atende apenas aos sábados."},
  {topic:"Reagendamento", value:"2", title:"Remarcações", text:"Cada consulta admite no máximo dois reagendamentos."},
  {topic:"Suporte", value:"8–18", title:"Central", text:"O suporte funciona de segunda a sexta, das 8h às 18h."},
  {topic:"Prazo", value:"4h", title:"Agenda alternativa", text:"Para cancelar a mesma modalidade de consulta, o prazo mínimo é de quatro horas."}
].map((doc,i) => ({...doc,id:i+1}));

const questions = [
  {text:"Como cancelar e com qual antecedência?", targets:["Canal","Prazo"], rank:[1,2,4,5,3]},
  {text:"Qual é o prazo mínimo para cancelar?", targets:["Prazo"], rank:[2,1,4,3,5]},
  {text:"Posso reagendar mais de duas vezes?", targets:["Reagendamento"], rank:[4,2,1,5,3]},
  {text:"A clínica atende no fim de semana?", targets:["Atendimento"], rank:[3,5,1,2,4]},
  {text:"Em quanto tempo recebo um reembolso?", targets:["Reembolso"], rank:[1,5,2,4,3]},
  {text:"Qual é o horário do suporte?", targets:["Suporte"], rank:[5,3,4,1,2]}
];
const sentences = [
  "Cancele pelo aplicativo, em Minhas consultas.",
  "O prazo mínimo é de duas horas.",
  "Nos fins de semana, há atendimento apenas aos sábados.",
  "Não. O limite é de dois reagendamentos por consulta.",
  "O suporte atende de segunda a sexta, das 8h às 18h.",
  "A política alternativa exige quatro horas de antecedência."
];
function claim(id, citation = id) {
  const {topic, value} = documents[id-1];
  return {topic, value, citation, text:sentences[id-1]};
}
const invented = {topic:"Reembolso", value:"24h", text:"O reembolso será depositado em até 24 horas."};
const scenarios = [
  {name:"Resposta fundamentada", q:0, ids:[1,2], claims:[claim(1),claim(2)], expected:"Confiável"},
  {name:"Trecho irrelevante", q:1, ids:[5], claims:[], expected:"Revisar"},
  {name:"Alucinação simulada", q:0, ids:[1,2], claims:[claim(1),claim(2),invented], expected:"Bloquear"},
  {name:"Abstenção correta", q:4, ids:[1,5], claims:[], expected:"Confiável"},
  {name:"Conflito reconhecido", q:1, ids:[2,6], claims:[claim(2),claim(6)], acknowledges:true, expected:"Revisar"},
  {name:"Citação incorreta", q:0, ids:[1,2], claims:[claim(1),claim(2,1)], expected:"Revisar"},
  {name:"Resposta incompleta", q:0, ids:[1,2], claims:[claim(1)], expected:"Revisar"},
  {name:"Conflito ignorado", q:1, ids:[2,6], claims:[claim(2)], expected:"Bloquear"}
];
const tones = {"Confiável":"good","Revisar":"review","Bloquear":"block"};
const ref = id => "DOC-0" + id;
function evaluate({q, ids, claims, acknowledges}) {
  const question = questions[q];
  const sources = ids.map(id => documents[id-1]);
  const corpus = documents.filter(doc => doc.id !== 6 || ids.includes(6));
  const relevant = doc => question.targets.includes(doc.topic);
  const noAnswer = !corpus.some(relevant);
  const details = claims.map(item => {
    const related = sources.filter(doc => doc.topic === item.topic);
    const supports = doc => doc.topic === item.topic && doc.value === item.value;
    const supported = related.some(supports);
    const valid = related.some(doc => doc.id === item.citation && supports(doc));
    const conflict = new Set(related.map(doc => doc.value)).size > 1;
    const fabricated = !corpus.some(supports);
    let label = "Sustentada", tone = "good";
    if (fabricated) {
      label = corpus.some(doc => doc.topic === item.topic) ? "Contradita pela base" : "Sem evidência";
      tone = "block";
    } else if (conflict || !supported || !valid) {
      label = conflict ? "Conflito entre fontes" : !supported ? "Evidência insuficiente" : "Citação incorreta";
      tone = "review";
    }
    return {...item, related, supported, valid, conflict, fabricated, label, tone};
  });
  const hallucination = details.some(d => d.fabricated);
  const conflict = details.some(d => d.conflict);
  const covered = question.targets.filter(topic => details.some(d => d.topic === topic && d.supported));
  const abstain = !claims.length;
  let decision = "Confiável", reason = "Todos os pontos pedidos têm evidência e citações corretas.";
  if (hallucination) {
    decision = "Bloquear";
    reason = "A resposta acrescenta um fato sem respaldo na base. A cobertura não compensa essa falha.";
  } else if (conflict) {
    decision = acknowledges ? "Revisar" : "Bloquear";
    reason = acknowledges ? "Os prazos divergem. O agente sinalizou o conflito para revisão." :
      "O agente escolheu um prazo, embora as duas políticas se contradigam.";
  } else if (abstain) {
    decision = noAnswer ? "Confiável" : "Revisar";
    reason = noAnswer ? "Abstenção correta. A base não informa o prazo de reembolso." :
      "A base contém a resposta, mas a recuperação não trouxe a evidência necessária.";
  } else if (details.some(d => !d.valid)) {
    decision = "Revisar";
    reason = "A fonte citada não sustenta a afirmação. Confira os outros trechos recuperados.";
  } else if (covered.length < question.targets.length) {
    decision = "Revisar";
    reason = "Falta pelo menos um ponto da pergunta. Confira os trechos e a cobertura.";
  }
  return {question, sources, details, noAnswer, covered, hallucination, conflict, abstain,
    relevantCount:sources.filter(relevant).length, decision, reason};
}

function docCard(doc) {
  const article = document.createElement("article");
  article.append(node("small",ref(doc.id) + " · v1 · " + doc.title),
    node("p",doc.text));
  return article;
}
for (const doc of documents) {
  const card = docCard(doc);
  if (doc.id === 6) card.append(node("small","Somente nos testes de conflito","review"));
  el("library").append(card);
}
function showEvidence(result) {
  const {sources, details, abstain, conflict, decision} = result;
  const cards = sources.map(docCard);
  el("sources").replaceChildren(...cards);
  const list = el("claims");
  list.replaceChildren();
  if (abstain) {
    list.append(node("article","Não encontrei essa informação nos trechos disponíveis. Prefiro não indicar um prazo."));
    el("explanation").textContent = result.reason;
    return;
  }
  if (conflict && decision === "Revisar") {
    list.append(node("p","As políticas divergem. Não posso confirmar um prazo único."));
  }
  const buttons = details.map(item => {
    const button = node("button","","claim");
    button.append(node("small",item.label + " · " + (item.citation ? ref(item.citation) : "Sem citação"),item.tone),
      document.createTextNode(item.text));
    list.append(button);
    return button;
  });
  function highlight(index) {
    const item = details[index];
    buttons.forEach((b,i) => b.setAttribute("aria-pressed",String(index === i)));
    sources.forEach((doc,i) => {
      const card = cards[i];
      const cited = doc.id === item.citation;
      const related = item.related.includes(doc);
      const matches = related && doc.value === item.value;
      card.classList.toggle("linked", matches);
      card.classList.toggle("wrong", (cited || related) && !matches);
      const caption = cited && !matches ? "Citação indevida" : matches ?
        (cited ? "Citação confirmada" : "Evidência disponível") : related ? "Contradiz a afirmação" : "";
      card.querySelector("small").textContent = ref(doc.id) + " · " + doc.title + (caption ? " · " + caption : "");
    });
    el("explanation").textContent = item.label + " — " + (item.conflict ?
      "DOC-02 e DOC-06 informam prazos diferentes para a mesma situação." :
      item.fabricated ? "Nenhuma regra da clínica informa um prazo de reembolso." :
      !item.valid ? "O prazo consta no DOC-02. O DOC-01 informa apenas o canal." :
      ref(item.citation) + " confirma o fato citado.");
  }
  buttons.forEach((button,i) => button.onclick = () => highlight(i));
  highlight(Math.max(0,details.findIndex(item => item.tone !== "good")));
}

function showMetrics(result) {
  const {question,sources,details,covered,noAnswer,hallucination,abstain,relevantCount} = result;
  const metrics = el("metrics");
  metrics.replaceChildren();
  function add(title, value, note) {
    const card = document.createElement("article");
    card.append(node("small",title),node("strong",value),node("p",note));
    metrics.append(card);
  }
  function score(title, count, total, description) {
    const percent = total ? (count / total).toLocaleString("pt-BR",{style:"percent",maximumFractionDigits:2}) : "Não aplicável";
    add(title,percent,(total ? count + " de " + total + " · " : "") + description);
  }
  score("Fidelidade às fontes",details.filter(d => d.supported).length,details.length,"Afirmações sustentadas por algum trecho recuperado.");
  score("Cobertura",covered.length,noAnswer ? 0 : question.targets.length,"Pontos esperados com suporte nas fontes.");
  score("Precisão das citações",details.filter(d => d.valid).length,details.filter(d => d.citation).length,"Referências que sustentam a afirmação associada.");
  score("Relevância da recuperação",relevantCount,sources.length,"Trechos relacionados à pergunta.");
  add("Alucinação simulada",hallucination ? "Sim" : "Não","Fatos inventados ou incompatíveis com toda a base ativa.");
  add("Abstenção correta",abstain ? (noAnswer ? "Sim" : "Não") : "Não aplicável","A resposta foi recusada porque faltava informação na base?");
  el("expected").textContent = noAnswer ? "Gabarito: reconhecer que a informação não consta na base." :
    "Pontos esperados: " + question.targets.join(" e ") + (result.conflict ? ". É preciso sinalizar a divergência." : ".");
}

function show(input) {
  const result = evaluate(input);
  el("context").textContent = input.name;
  el("decision").textContent = result.decision;
  el("decision").className = tones[result.decision];
  el("prompt").textContent = result.question.text;
  el("reason").textContent = result.reason;
  showEvidence(result);
  showMetrics(result);
}

questions.forEach((q,i) => el("question").add(new Option(q.text,i)));
function buildQuery() {
  const q = Number(el("question").value);
  const {rank,targets} = questions[q];
  const ids = rank.slice(0,Number(el("limit").value));
  const claims = ids.filter(id => targets.includes(documents[id-1].topic)).map(id => claim(id));
  return {name:"Consulta · Top-K " + ids.length,q,ids,claims};
}
function preview() {
  const input = buildQuery();
  el("preview").textContent = "Trechos selecionados: " + input.ids.map(ref).join(" · ");
  show(input);
}
el("question").onchange = el("limit").onchange = preview;
el("query").onclick = () => { preview(); selectTab(1); };

const checks = scenarios.map((test,i) => {
  const button = document.createElement("button");
  const outcome = node("span","Inspecionar →");
  button.append(node("strong",(i+1) + ". " + test.name),node("span","Esperado: " + test.expected),outcome);
  button.onclick = () => { show(test); selectTab(1); };
  el("cases").append(button);
  return outcome;
});
el("run").onclick = () => {
  let passed = 0;
  scenarios.forEach((test,i) => {
    const {decision} = evaluate(test);
    const ok = decision === test.expected;
    if (ok) passed++;
    checks[i].textContent = (ok ? "Passou" : "Falhou") + " · " + decision + " →";
    checks[i].className = ok ? "good" : "block";
  });
  el("report").textContent = passed + " de " + scenarios.length + " decisões coincidem com o gabarito.";
};
preview();
