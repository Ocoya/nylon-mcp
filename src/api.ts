/**
 * The only thing this package talks to: Nylon's public REST API.
 *
 * Every tool is one HTTP request with the caller's API key, so the MCP server
 * has exactly the access the key has and nothing more. There is no state, no
 * cache and no credential other than the key.
 */

export const VERSION = '0.1.0'

/** The public API. Paths below carry `/v1`, so a base given with `/v1` has it removed. */
export const DEFAULT_API_URL = 'https://api.nylon.dev'

export const API_KEYS_URL = 'https://www.app.nylon.dev/api'

export const normalizeBaseUrl = (url: string) => url.trim().replace(/\/+$/, '').replace(/\/v1$/, '')

export type ApiConfig = {
  apiKey?: string
  baseUrl: string
  /** Milliseconds for ordinary calls. */
  timeout: number
  /** Milliseconds for calls that publish, which are synchronous and can take minutes. */
  publishTimeout: number
  userAgent: string
  fetch: typeof globalThis.fetch
  /** Offer `upload_media`. Off by default: it needs media hosting on the Nylon account. */
  enableMediaUpload: boolean
}

export type ApiRequest = {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  path: string
  query?: string
  body?: unknown
  /** Use the publish timeout. */
  slow?: boolean
}

export type ApiResponse = {
  ok: boolean
  status: number
  body: unknown
}

const truthy = (value: string | undefined) => /^(1|true|yes|on)$/i.test(value?.trim() ?? '')

export const createConfig = (options: { apiKey?: string; apiUrl?: string; enableMediaUpload?: string } = {}): ApiConfig => ({
  apiKey: options.apiKey?.trim() || undefined,
  baseUrl: normalizeBaseUrl(options.apiUrl?.trim() || DEFAULT_API_URL),
  timeout: 60_000,
  publishTimeout: 300_000,
  userAgent: `nylon-mcp/${VERSION}`,
  fetch: globalThis.fetch.bind(globalThis),
  enableMediaUpload: truthy(options.enableMediaUpload),
})

const missingKey = (): ApiResponse => ({
  ok: false,
  status: 401,
  body: {
    error: {
      code: 'unauthorized',
      message: 'No Nylon API key. Set NYLON_API_KEY in this MCP server\'s environment (or pass --api-key). '
        + `Create a key at ${API_KEYS_URL}.`,
    },
  },
})

/** fetch hides the useful part (DNS, refused, TLS) in `cause`. */
const describe = (caught: unknown) => {
  const error = caught as { message?: string; cause?: { code?: string; message?: string } }
  const cause = error?.cause?.code ?? error?.cause?.message
  return [error?.message ?? 'unknown error', cause].filter(Boolean).join(': ')
}

/**
 * One call to the API, with every failure reduced to an error body in the
 * API's own shape, so the model always reads `{ error: { code, message } }`.
 */
export const callApi = async (config: ApiConfig, request: ApiRequest): Promise<ApiResponse> => {
  if (!config.apiKey) return missingKey()

  const url = `${config.baseUrl}${request.path}${request.query ? `?${request.query}` : ''}`
  const timeout = request.slow ? config.publishTimeout : config.timeout
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)

  try {
    const response = await config.fetch(url, {
      method: request.method,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        Accept: 'application/json',
        'User-Agent': config.userAgent,
        ...(request.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
    })

    const text = await response.text()
    let body: unknown = null

    if (text) {
      try {
        body = JSON.parse(text)
      }
      catch {
        body = {
          error: {
            code: 'internal_error',
            message: `Nylon returned a response that was not JSON (status ${response.status}).`,
          },
        }
        return { ok: false, status: response.status, body }
      }
    }

    // The API's own 401 says the key is wrong; say where the key comes from too.
    if (response.status === 401) {
      const error = (body as { error?: { message?: string } } | null)?.error
      if (error?.message) {
        error.message = `${error.message} The key this MCP server sends comes from NYLON_API_KEY (or --api-key). `
          + `Check it, or create a new one at ${API_KEYS_URL}.`
      }
    }

    return { ok: response.ok, status: response.status, body }
  }
  catch (caught) {
    const aborted = (caught as { name?: string })?.name === 'AbortError'
    return {
      ok: false,
      status: 0,
      body: {
        error: aborted
          ? { code: 'timeout', message: `Nylon did not answer within ${timeout}ms. A publish may still have gone out: check get_post before retrying.` }
          : { code: 'connection_error', message: `Could not reach the Nylon API at ${config.baseUrl}: ${describe(caught)}` },
      },
    }
  }
  finally {
    clearTimeout(timer)
  }
}
