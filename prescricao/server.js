import 'reflect-metadata'
import { Ignitor, prettyPrintError } from '@adonisjs/core'

new Ignitor(new URL('./', import.meta.url))
  .httpServer()
  .start()
  .catch(error => {
    process.exitCode = 1
    prettyPrintError(error)
  })
