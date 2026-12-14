import { callApi, type ApiConfig } from './api.js'
import {
  PROTOCOL_VERSION,
  RPC,
  SERVER_INFO,
  SUPPORTED_PROTOCOL_VERSIONS,
  isNotification,
  rpcError,
  rpcResult,
  toolResult,
  type JsonRpcRequest,
} from './protocol.js'
import { findTool, listTools } from './tools.js'

export const INSTRUCTIONS = [
  'Nylon publishes to social accounts and reports what each network did with the post.',
  'Start with list_profiles to find the profile ids to address, and list_networks for the limits and options of the',
  'networks they are on. Prefer validate_post before create_post when a caption is long or media-heavy: it is the',
  'same call without publishing. create_post publishes synchronously and returns a target per profile: read each',
  "target's status and error rather than assuming the whole post succeeded. Nothing published can be unpublished;",
  'cancel_post only stops a post that has not sent yet.',
].join(' ')

/**
 * Answers one JSON-RPC message. Returns `null` for notifications, which get no
 * response. Transport-agnostic: the stdio entry point and the tests both call it.
 */
export const handleMessage = async (config: ApiConfig, rpc: JsonRpcRequest) => {
  const id = rpc.id ?? null

  try {
    switch (rpc.method) {
      case 'initialize': {
        const requested = rpc.params?.protocolVersion
        return rpcResult(id, {
          protocolVersion: typeof requested === 'string' && SUPPORTED_PROTOCOL_VERSIONS.includes(requested)
            ? requested
            : PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions: INSTRUCTIONS,
        })
      }

      case 'ping':
        return rpcResult(id, {})

      case 'tools/list':
        return rpcResult(id, { tools: listTools(config) })

      case 'tools/call': {
        const tool = findTool(rpc.params?.name, config)
        if (!tool) return rpcError(id, RPC.methodNotFound, `Unknown tool: ${String(rpc.params?.name)}`)

        /**
         * A call that never reached the API is a client problem, so bad
         * arguments are a JSON-RPC error. What the API itself refuses is a
         * tool result with `isError`, so the model reads the error code.
         */
        const args = tool.input.safeParse(rpc.params?.arguments ?? {})
        if (!args.success) {
          return rpcError(id, RPC.invalidParams, `Invalid arguments for ${tool.name}.`, {
            issues: args.error.issues.map((issue) => ({
              field: issue.path.join('.') || undefined,
              message: issue.message,
            })),
          })
        }

        const response = await callApi(config, tool.request(args.data as Record<string, unknown>))
        return rpcResult(id, toolResult(response.body, { isError: !response.ok }))
      }

      default:
        // Covers `notifications/*`, and `resources/list` or `prompts/list` from
        // clients that ask regardless of the declared capabilities.
        if (isNotification(rpc)) return null
        return rpcError(id, RPC.methodNotFound, `Method not found: ${String(rpc.method)}`)
    }
  }
  catch (error) {
    return rpcError(id, RPC.internalError, error instanceof Error ? error.message : 'The request could not be completed.')
  }
}

/** One line of input, which may be a single message or a batch. */
export const handleLine = async (config: ApiConfig, line: string) => {
  let payload: unknown
  try {
    payload = JSON.parse(line)
  }
  catch {
    return rpcError(null, RPC.parseError, 'The message is not valid JSON.')
  }

  const batch = Array.isArray(payload) ? payload : [payload]
  if (!batch.length || batch.some((entry) => !entry || typeof entry !== 'object')) {
    return rpcError(null, RPC.invalidRequest, 'Expected a JSON-RPC 2.0 request object.')
  }

  const responses = (await Promise.all(batch.map((entry) => handleMessage(config, entry as JsonRpcRequest))))
    .filter((response) => response !== null)

  if (!responses.length) return null
  return Array.isArray(payload) ? responses : responses[0]
}
