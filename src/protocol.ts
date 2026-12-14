/**
 * The MCP wire format, by hand.
 *
 * The server is stateless and its whole surface is `initialize`, `tools/list`,
 * `tools/call` and `ping`. A few dozen lines of JSON-RPC are less code than
 * adapting a framework to it, and they keep the package to one dependency.
 */

import { VERSION } from './api.js'

export const PROTOCOL_VERSION = '2025-06-18'

/**
 * Versions we answer `initialize` with. A client that asks for one of these
 * gets it back; anything else gets our latest, as the spec asks, and the
 * client decides whether it can live with that.
 */
export const SUPPORTED_PROTOCOL_VERSIONS = [PROTOCOL_VERSION, '2025-03-26', '2024-11-05']

export const SERVER_INFO = {
  name: 'nylon',
  title: 'Nylon',
  version: VERSION,
}

export type JsonRpcId = string | number | null

export type JsonRpcRequest = {
  jsonrpc?: string
  id?: JsonRpcId
  method?: string
  params?: Record<string, unknown>
}

/** JSON-RPC 2.0 reserved codes. Tool failures do not use these; see `toolResult`. */
export const RPC = {
  parseError: -32700,
  invalidRequest: -32600,
  methodNotFound: -32601,
  invalidParams: -32602,
  internalError: -32603,
} as const

export const rpcResult = (id: JsonRpcId, result: unknown) => ({ jsonrpc: '2.0' as const, id, result })

export const rpcError = (id: JsonRpcId, code: number, message: string, data?: unknown) => ({
  jsonrpc: '2.0' as const,
  id: id ?? null,
  error: { code, message, ...(data ? { data } : {}) },
})

/**
 * A tool that ran and failed is a *result*, not a JSON-RPC error.
 *
 * That is the difference between "your client is broken" and "that post was
 * too long for LinkedIn". A JSON-RPC error unwinds the call and the agent
 * typically gives up; an `isError` result is handed to the model, which reads
 * the API's error code and can fix the post.
 */
export const toolResult = (payload: unknown, options: { isError?: boolean } = {}) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }],
  ...(payload && typeof payload === 'object' && !Array.isArray(payload)
    ? { structuredContent: payload as Record<string, unknown> }
    : {}),
  ...(options.isError ? { isError: true } : {}),
})

export const isNotification = (request: JsonRpcRequest) => request.id === undefined || request.id === null
