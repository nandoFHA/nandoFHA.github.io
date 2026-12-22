import { defineConfig } from '@adonisjs/core/bodyparser'
export default defineConfig({ allowedMethods: ['POST'], json: {types: ['application/json'], limit: '4kb'} })
