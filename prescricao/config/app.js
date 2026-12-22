import { Secret } from '@adonisjs/core/helpers'
import { defineConfig } from '@adonisjs/core/http'
import { randomUUID } from 'node:crypto'

export const appKey = new Secret(randomUUID())
export const http = defineConfig({ generateRequestId: true })
