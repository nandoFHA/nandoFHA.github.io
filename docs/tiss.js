const api = document.documentElement.dataset.mode === 'api'
const messages = {
  pending: 'Aguardando validação',
  invalid: 'Valor inválido · informe um inteiro positivo',
  rejected: 'Operadora recusou o código · use DEMO01',
  accepted: 'Aceita pela operadora'
}

function sample() {
  const guides = ['120', '0', '90', '150'].map((valor, index) => ({
    numero: String(101 + index), valor, codigo: index === 2 ? 'DEMO99' : 'DEMO01', status: 'pending'
  }))
  return { id: crypto.randomUUID(), guides, history: [] }
}

function serialize(guides) {
  const doc = document.implementation.createDocument(null, 'lote')
  for (const row of guides) {
    const guide = doc.createElement('guia')
    for (const key of ['numero', 'valor', 'codigo']) guide.setAttribute(key, row[key])
    doc.documentElement.appendChild(guide)
  }
  return new XMLSerializer().serializeToString(doc).replaceAll('><', '>\n<')
}

function envelope(content) {
  return `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
${content}
  </soap:Body>
</soap:Envelope>`
}

function simulate(batch, selected) {
  const valid = selected.filter(row => Number(row.valor) > 0)
  const results = {}
  for (const row of selected) {
    if (!Number(row.valor)) results[row.numero] = 'invalid'
    else results[row.numero] = row.codigo === 'DEMO01' ? 'accepted' : 'rejected'
  }
  const guides = batch.guides.map(guide => {
    const change = selected.find(row => row.numero === guide.numero)
    return change ? {...change, status: results[guide.numero]} : guide
  })
  const response = valid.map(row => `<guia numero="${row.numero}" status="${results[row.numero]}"/>`)
  const attempt = {
    results,
    sent: valid.length ? envelope(serialize(valid)) : '',
    received: valid.length ? envelope(['<retorno>', ...response, '</retorno>'].join('\n')) : ''
  }
  return {...batch, guides, history:[attempt, ...batch.history]}
}

async function request(path, body) {
  const response = await fetch('/tiss/' + path, {
    method:body || path === 'new' ? 'POST' : 'GET',
    headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)
  })
  if (response.status === 404 && !body && path !== 'new') return request('new')
  if (!response.ok) throw new Error('Falha na operação')
  return response.json()
}

Vue.createApp({
  setup() {
    const {ref, computed} = Vue
    const batch = ref({id:'', guides:[], history:[]})
    const draft = ref([])
    const busy = ref(false)
    const error = ref('')
    const accepted = computed(() => batch.value.guides.filter(g => g.status === 'accepted').length)
    const summary = computed(() => {
      if (busy.value) return 'Processando lote…'
      if (!batch.value.history.length) return 'Faça o primeiro envio para identificar as pendências.'
      if (accepted.value === draft.value.length) return 'Lote concluído · todas as guias foram aceitas.'
      return `${accepted.value} de ${draft.value.length} aceitas. Apenas guias editadas serão reprocessadas.`
    })

    function changed(row) {
      const saved = batch.value.guides.find(g => g.numero === row.numero)
      return saved.codigo !== row.codigo || saved.valor !== row.valor
    }
    const selected = computed(() => draft.value.filter(row =>
      row.status === 'pending' || (row.status !== 'accepted' && changed(row))))
    const xml = computed(() => serialize(selected.value))

    function fix() {
      for (const row of draft.value) {
        if (row.status === 'accepted') continue
        if (!/^[0-9]{1,5}$/.test(row.valor) || !Number(row.valor)) row.valor = '120'
        row.codigo = 'DEMO01'
      }
    }

    async function update(create, restore = false) {
      if (busy.value) return
      error.value = ''
      if (!create && selected.value.some(row => !/^[0-9]{0,5}$/.test(row.valor))) {
        error.value = 'Use apenas dígitos no valor, em reais inteiros.'
        return
      }
      busy.value = true
      try {
        const saved = restore && sessionStorage.getItem('fh.tiss')
        if (saved && api) batch.value = await request(saved)
        else if (saved) batch.value = JSON.parse(saved)
        else if (create) batch.value = api ? await request('new') : sample()
        else if (api) {
          batch.value = await request(batch.value.id, {revision: batch.value.history.length, xml: xml.value})
        } else batch.value = simulate(batch.value, selected.value)
        draft.value = batch.value.guides.map(guide => ({...guide}))
        sessionStorage.setItem('fh.tiss', api ? batch.value.id : JSON.stringify(batch.value))
      } catch {
        error.value = 'Falha ao atualizar o lote. Recarregue a página ou abra um novo lote.'
      } finally {
        busy.value = false
      }
    }
    update(true, true)
    return {api, batch, draft, busy, error, selected, summary, xml, accepted, changed, fix, messages,
            start: () => update(true), submit: () => update(false)}
  }
}).mount('#app')
