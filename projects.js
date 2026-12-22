// Os cards e as tecnologias ficam no HTML. Aqui ficam apenas os textos dos modais.
const descriptions = {
  "imports": "Criei um serviço que recebe um CSV e processa o lote em segundo plano. Cada lote tem um ID que impede uma segunda gravação caso o Kafka entregue o evento novamente. A simulação abaixo usa as contagens do CSV fictício do MVP.",
  "events": "O que acontece quando uma loja recebe o mesmo evento duas vezes ou recebe uma atualização atrasada? Este experimento local usa um histórico de IDs e a ordem das etapas para proteger o status do pedido.",
  "payments": "Compare o valor previsto e o recebido por pedido. Fiz este verificador para explorar um problema de automação financeira. Edite os valores fictícios em centavos para encontrar divergências."
};
