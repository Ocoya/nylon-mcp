#!/usr/bin/env node
/*
  @nylon-dev/mcp: Nylon's MCP server for clients that run servers over stdio
  (Claude Desktop, Claude Code, Cursor, Windsurf, Cline, Zed…).

  A thin client over Nylon's public REST API. Each tool is one HTTP call with
  your API key, so the server can do exactly what the key can and nothing
  more. It keeps no state and stores nothing.

  stdout carries protocol messages only; everything else goes to stderr.
*/

import { createInterface } from 'node:readline'
import { API_KEYS_URL, DEFAULT_API_URL, VERSION, createConfig } from './api.js'
import { handleLine } from './server.js'
import { availableTools } from './tools.js'

const HELP = `Nylon MCP server (stdio) ${VERSION}

Usage:
  NYLON_API_KEY=<key> npx -y @nylon-dev/mcp

Options:
  --api-key <key>   Nylon API key (or set NYLON_API_KEY)
  --api-url <url>   API base URL (or set NYLON_API_URL). Default ${DEFAULT_API_URL}
  --list-tools      Print the tool names and exit
  --enable-media-upload
                    Offer upload_media (or set NYLON_ENABLE_MEDIA_UPLOAD=1). Needs media
                    hosting on your Nylon account
  --version         Print the version
  --help            Print this help

Create an API key: ${API_KEYS_URL}
Docs: https://docs.nylon.dev/mcp/get-started
`

const args = process.argv.slice(2)

const argValue = (name: string) => {
  const index = args.indexOf(name)
  if (index >= 0) return args[index + 1]
  const inline = args.find((arg) => arg.startsWith(`${name}=`))
  return inline ? inline.slice(name.length + 1) : undefined
}

const log = (message: string) => process.stderr.write(`[nylon-mcp] ${message}\n`)

if (args.includes('--help') || args.includes('-h')) {
  process.stdout.write(HELP)
  process.exit(0)
}

if (args.includes('--version') || args.includes('-v')) {
  process.stdout.write(`${VERSION}\n`)
  process.exit(0)
}

const config = createConfig({
  apiKey: argValue('--api-key') ?? process.env.NYLON_API_KEY,
  apiUrl: argValue('--api-url') ?? process.env.NYLON_API_URL,
  enableMediaUpload: args.includes('--enable-media-upload') ? 'true' : process.env.NYLON_ENABLE_MEDIA_UPLOAD,
})

if (args.includes('--list-tools')) {
  process.stdout.write(`${availableTools(config).map((tool) => tool.name).join('\n')}\n`)
  process.exit(0)
}

if (!config.apiKey) {
  log(`NYLON_API_KEY is not set. Tools are listed, but every call answers unauthorized. Create a key at ${API_KEYS_URL}`)
}

const pending = new Set<Promise<void>>()
const input = createInterface({ input: process.stdin, crlfDelay: Infinity })

input.on('line', (line) => {
  if (!line.trim()) return

  // Calls run concurrently, so a slow publish does not hold up a ping.
  const task: Promise<void> = handleLine(config, line)
    .then((response) => {
      if (response !== null) process.stdout.write(`${JSON.stringify(response)}\n`)
    })
    .catch((error) => { log(error instanceof Error ? error.message : String(error)) })
    .finally(() => { pending.delete(task) })

  pending.add(task)
})

input.on('close', async () => {
  await Promise.all(pending)
  process.exit(0)
})
