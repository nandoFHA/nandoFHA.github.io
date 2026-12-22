import router from '@adonisjs/core/services/router'
import { createClient } from 'redis'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

const redis = createClient({ url: process.env.REDIS_URL || 'redis://redis:6379', disableOfflineQueue: true })
redis.on('error', error => console.error(error.message))
await redis.connect()
const script = readFileSync(new URL('transition.lua', import.meta.url), 'utf8')
const token = randomUUID()
const origin = 'http://127.0.0.1:3333'
router.use([() => import('@adonisjs/core/bodyparser_middleware')])
router.get('/health', async () => ({ redis: await redis.ping() }))

async function transition(id, action, stage = 0) {
  const result = await redis.eval(script, {
    keys: ['rx:' + id], arguments: [action, String(stage), String(Date.now())]
  })
  return result ? JSON.parse(result) : null
}

router.post('/rx/new', async () => {
  const id = randomUUID()
  return { id, ...await transition(id, 'create') }
})

router.group(() => {
  router.get('/', async ({params, response}) => {
    return await transition(params.id, 'read') ?? response.notFound()
  })

  router.post('/webhook', async ({params, request, response}) => {
    if (request.header('x-demo-token') !== token) return response.unauthorized()
    const stage = request.input('stage')
    if (![0,1,2,3].includes(stage)) return response.badRequest()
    return await transition(params.id, 'webhook', stage) ?? response.notFound()
  })

  router.post('/partner/:action', async ({params, response}) => {
    if (!['advance','duplicate','late','lost'].includes(params.action)) return response.badRequest()
    const state = await transition(params.id, params.action)
    if (!state) return response.notFound()
    if (params.action === 'lost') return state
    const delivery = await fetch(origin + '/rx/' + params.id + '/webhook', {
      method: 'POST',
      headers: {'content-type':'application/json', 'x-demo-token':token},
      body: JSON.stringify({stage: params.action === 'late' ? 0 : state.partner}),
      signal: AbortSignal.timeout(3000)
    })
    if (!delivery.ok) return response.badGateway()
    return delivery.json()
  })

  router.post('/poll', async ({params, response}) => {
    return await transition(params.id, 'poll') ?? response.notFound()
  })
}).prefix('/rx/:id').where('id', /^[a-f0-9-]{36}$/)
