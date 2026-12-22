const api = document.documentElement.dataset.mode === 'api'
const stages = ['Criada', 'Assinada', 'Enviada', 'Visualizada']
const actions = ['Enviar assinatura →', 'Confirmar envio →', 'Confirmar visualização →', 'Fluxo concluído']
const messages = {
  created: 'Prescrição fictícia criada',
  webhook: 'Webhook aplicado',
  duplicate: 'Webhook repetido ignorado',
  late: 'Evento atrasado ignorado',
  lost: 'Parceiro avançou sem notificar',
  poll: 'Status recuperado por consulta',
  unchanged: 'Status já sincronizado'
}

function emptyState() {
  return { id: '', current: 0, partner: 0, seen: {}, history: [] }
}

function simulate(previous, action) {
  const state = action === 'new' ? emptyState() : previous
  let outcome = action
  if (action === 'new') {
    state.id = crypto.randomUUID()
    outcome = 'created'
  }
  if (action === 'advance' || action === 'lost') state.partner++
  const stage = action === 'late' ? 0 : state.partner
  if (['advance','late','duplicate'].includes(action)) {
    const key = 'event-' + stage
    if (state.seen[key]) outcome = 'duplicate'
    else if (stage < state.current) outcome = 'late'
    else outcome = 'webhook'
    state.seen[key] = true
  }
  if (outcome === 'webhook' || outcome === 'poll') state.current = stage
  state.history.unshift({ at: Date.now(), stage, outcome })
  state.history = state.history.slice(0, 30)
  return state
}

async function send(id, action) {
  const suffix = action === 'poll' ? 'poll' : 'partner/' + action
  const url = action === 'new' ? '/rx/new' : '/rx/' + id + '/' + suffix
  const response = await fetch(url, {method:'POST'})
  if (!response.ok) throw new Error('Falha na integração')
  return { id, ...await response.json() }
}

Vue.createApp({
  setup() {
    const state = Vue.ref(emptyState())
    const busy = Vue.ref(false)
    const error = Vue.ref('')
    const pending = Vue.computed(() => state.value.current !== state.value.partner)
    let timer
    async function act(action) {
      if (busy.value) return
      busy.value = true
      error.value = ''
      clearTimeout(timer)
      try {
        state.value = api ? await send(state.value.id, action) : simulate(state.value, action)
        if (pending.value) timer = setTimeout(() => act('poll'), 10000)
        document.querySelector('ul')?.scrollTo(0, 0)
      } catch {
        error.value = 'Não foi possível atualizar o status. Tente novamente ou inicie uma nova prescrição.'
      } finally {
        busy.value = false
      }
    }
    act('new')
    return { api, stages, messages, actions, state, pending, busy, error, act }
  }
}).mount('#app')
