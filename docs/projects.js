// Para incluir um projeto, adicione um objeto. demo e url são opcionais.
const projects = [
  {
    title: "Conferência de lotes TISS",
    kind: "Testar aplicação · Faturamento",
    tech: ["Python", "FastAPI", "XML", "SOAP", "PostgreSQL"],
    page: "tiss.html"
  },
  {
    title: "Status da prescrição digital",
    kind: "Testar aplicação · Integrações clínicas",
    tech: ["Node.js", "AdonisJS", "Redis", "Webhooks", "REST"],
    page: "prescricao.html"
  },
  {
    title: "Agenda de teleconsultas",
    kind: "Testar aplicação · Atendimento",
    tech: ["PHP", "Laravel", "Vue.js", "Vuetify", "PostgreSQL"],
    page: "agenda.html"
  },
  {
    title: "Importação de beneficiários",
    kind: "MVP · Saúde digital",
    tech: ["Python", "FastAPI", "Kafka", "PostgreSQL", "OpenTelemetry", "Jaeger", "Docker"],
    description: "Criei um serviço que recebe um CSV e processa o lote em segundo plano. Cada lote tem um ID que impede uma segunda gravação caso o Kafka entregue o evento novamente. A simulação abaixo usa as contagens do CSV fictício do MVP.",
    demo: "imports"
  },
  {
    title: "Eventos de um pedido",
    kind: "Experimento · Comércio eletrônico",
    tech: ["JavaScript", "JSON"],
    description: "O que acontece quando uma loja recebe o mesmo evento duas vezes ou recebe uma atualização atrasada? Este experimento local usa um histórico de IDs e a ordem das etapas para proteger o status do pedido.",
    demo: "events"
  },
  {
    title: "Conciliação de pagamentos",
    kind: "Experimento · Operações financeiras",
    tech: ["JavaScript", "CSV"],
    description: "Compare o valor previsto e o recebido por pedido. Fiz este verificador para explorar um problema de automação financeira. Edite os valores fictícios em centavos para encontrar divergências.",
    demo: "payments"
  }
];
