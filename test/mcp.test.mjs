import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'

const CLI = fileURLToPath(new URL('../dist/index.js', import.meta.url))

/** Runs the built server over stdio, sends each message, and collects one response per request. */
const session = (messages, env = {}) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [CLI], {
    env: { PATH: process.env.PATH, ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  let out = ''
  child.stdout.on('data', (chunk) => { out += chunk })
  child.on('error', reject)
  child.on('close', () => {
    const responses = out.trim().split('\n').filter(Boolean).map((line) => JSON.parse(line))
    resolve(responses.sort((a, b) => (a.id ?? 0) - (b.id ?? 0)))
  })
  for (const message of messages) child.stdin.write(`${JSON.stringify(message)}\n`)
  child.stdin.end()
})

/** A stand-in for the Nylon API that records what it was asked. */
const stubApi = async (handler) => {
  const calls = []
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => { body += chunk })
    req.on('end', () => {
      calls.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: body ? JSON.parse(body) : undefined })
      const { status, json } = handler(req)
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(json))
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { calls, url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }
}

test('initialize and tools/list work without an API key', async () => {
  const [init, list] = await session([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
  ])

  assert.equal(init.result.protocolVersion, '2025-03-26')
  assert.equal(init.result.serverInfo.name, 'nylon')
  const names = list.result.tools.map((tool) => tool.name)
  assert.ok(names.includes('create_post'))
  assert.ok(names.includes('list_profiles'))
  assert.equal(names.length, 19)
  assert.ok(!names.includes('upload_media'), 'upload_media is opt-in')
  const create = list.result.tools.find((tool) => tool.name === 'create_post')
  assert.deepEqual(create.inputSchema.required, ['profile_ids'])
})

test('a tool call without a key is an isError result, not a crash', async () => {
  const [call] = await session([
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_profiles', arguments: {} } },
  ])
  assert.equal(call.result.isError, true)
  assert.equal(call.result.structuredContent.error.code, 'unauthorized')
})

test('bad arguments are a JSON-RPC invalid params error', async () => {
  const [call] = await session([
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'create_post', arguments: { profile_ids: [] } } },
  ], { NYLON_API_KEY: 'nylon_live_test' })
  assert.equal(call.error.code, -32602)
})

test('tools call the REST API with the key, the right path and a comma-joined query', async () => {
  const api = await stubApi(() => ({ status: 200, json: { data: [] } }))
  try {
    const [list, create, get] = await session([
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_profiles', arguments: { network: ['x', 'linkedin'], limit: 5 } } },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'create_post', arguments: { profile_ids: ['p1'], text: 'hi' } } },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_post', arguments: { post_id: '../admin' } } },
    ], { NYLON_API_KEY: 'nylon_live_test', NYLON_API_URL: api.url })

    assert.equal(list.result.isError, undefined)
    assert.equal(create.result.isError, undefined)
    assert.equal(get.result.isError, undefined)

    const byPath = Object.fromEntries(api.calls.map((call) => [call.url.split('?')[0], call]))
    assert.equal(byPath['/v1/profiles'].url, '/v1/profiles?network=x%2Clinkedin&limit=5')
    assert.equal(byPath['/v1/profiles'].auth, 'Bearer nylon_live_test')
    assert.equal(byPath['/v1/posts'].method, 'POST')
    assert.deepEqual(byPath['/v1/posts'].body.profile_ids, ['p1'])
    assert.equal(byPath['/v1/posts'].body.auto_thread, true)
    assert.ok(byPath['/v1/posts/..%2Fadmin'], 'ids are encoded as one path segment')
  }
  finally {
    api.close()
  }
})

test('an API refusal comes back as an isError result carrying the API error', async () => {
  const api = await stubApi(() => ({ status: 422, json: { error: { code: 'invalid_request', message: 'Too long for X.' } } }))
  try {
    const [call] = await session([
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'validate_post', arguments: { profile_ids: ['p1'], text: 'x' } } },
    ], { NYLON_API_KEY: 'nylon_live_test', NYLON_API_URL: api.url })
    assert.equal(call.result.isError, true)
    assert.equal(call.result.structuredContent.error.code, 'invalid_request')
  }
  finally {
    api.close()
  }
})

test('unknown methods and tools are reported, and ping answers', async () => {
  const [unknownMethod, unknownTool, ping] = await session([
    { jsonrpc: '2.0', id: 1, method: 'resources/list' },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'nope' } },
    { jsonrpc: '2.0', id: 3, method: 'ping' },
  ])
  assert.equal(unknownMethod.error.code, -32601)
  assert.equal(unknownTool.error.code, -32601)
  assert.deepEqual(ping.result, {})
})

test('a base URL given with /v1 is not doubled, and a 401 says where the key comes from', async () => {
  const api = await stubApi(() => ({ status: 401, json: { error: { code: 'unauthorized', message: 'A valid Nylon API key is required.' } } }))
  try {
    const [call] = await session([
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_networks', arguments: {} } },
    ], { NYLON_API_KEY: 'nylon_live_wrong', NYLON_API_URL: `${api.url}/v1/` })
    assert.equal(api.calls[0].url, '/v1/networks')
    assert.equal(call.result.isError, true)
    assert.match(call.result.structuredContent.error.message, /NYLON_API_KEY/)
  }
  finally {
    api.close()
  }
})

test('--api-key and --api-url flags override the environment', async () => {
  const api = await stubApi(() => ({ status: 200, json: { data: [] } }))
  try {
    const child = spawn(process.execPath, [CLI, '--api-key', 'nylon_live_flag', `--api-url=${api.url}`], { stdio: ['pipe', 'pipe', 'pipe'] })
    const done = new Promise((resolve) => child.on('close', resolve))
    child.stdin.end(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_connections', arguments: {} } })}\n`)
    await done
    assert.equal(api.calls[0].auth, 'Bearer nylon_live_flag')
  }
  finally {
    api.close()
  }
})

test('an unreachable API is a clear connection_error result', async () => {
  const [call] = await session([
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_profiles', arguments: {} } },
  ], { NYLON_API_KEY: 'nylon_live_test', NYLON_API_URL: 'http://127.0.0.1:9' })
  assert.equal(call.result.isError, true)
  assert.equal(call.result.structuredContent.error.code, 'connection_error')
})

test('upload_media is offered only with NYLON_ENABLE_MEDIA_UPLOAD', async () => {
  const [hidden] = await session([
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'upload_media', arguments: { url: 'https://example.com/a.jpg' } } },
  ], { NYLON_API_KEY: 'nylon_live_test' })
  assert.equal(hidden.error.code, -32601)

  const [list] = await session([{ jsonrpc: '2.0', id: 1, method: 'tools/list' }], { NYLON_ENABLE_MEDIA_UPLOAD: '1' })
  const names = list.result.tools.map((tool) => tool.name)
  assert.equal(names.length, 20)
  assert.ok(names.includes('upload_media'))
})
