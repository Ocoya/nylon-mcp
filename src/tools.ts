import { z } from 'zod'
import type { ApiRequest } from './api.js'
import { createPostSchema, networkEnum, updatePostSchema } from './schemas.js'

/**
 * The tool catalogue.
 *
 * Every tool is one call to Nylon's public REST API and takes that endpoint's
 * arguments under the same names. Nothing is reimplemented here: validation,
 * rate limits, errors and the request log all belong to the API, so an agent
 * and a backend work against one contract.
 */

export type Tool = {
  name: string
  title: string
  description: string
  input: z.ZodType
  annotations: Record<string, boolean>
  /** Turns validated arguments into the HTTP request the endpoint expects. */
  request: (args: Record<string, unknown>) => ApiRequest
}

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
/** Reaches a social network, so the result depends on something Nylon does not own. */
const publishes = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
const destructive = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }

const pagination = {
  limit: z.number().int().min(1).max(100).optional().describe('Page size. Defaults to 25, maximum 100.'),
  offset: z.number().int().min(0).optional().describe('Rows to skip. Defaults to 0.'),
}

/** Query strings from arguments that arrive as numbers, arrays and booleans. Arrays are comma-joined, as the API expects. */
const toQuery = (args: Record<string, unknown>, keys: string[]) => {
  const query = new URLSearchParams()

  for (const key of keys) {
    const value = args[key]
    if (value === undefined || value === null || value === '') continue
    query.set(key, Array.isArray(value) ? value.join(',') : String(value))
  }

  return query.toString()
}

/** An id as one path segment, so an argument can never address a different route. */
const seg = (value: unknown) => encodeURIComponent(String(value))

/** Drops the argument that addressed the resource, leaving the request body. */
const withoutKeys = (args: Record<string, unknown>, keys: string[]) => (
  Object.fromEntries(Object.entries(args).filter(([key]) => !keys.includes(key)))
)

export const TOOLS: Tool[] = [
  {
    name: 'list_profiles',
    title: 'List connected profiles',
    description: 'List the social accounts connected to this Nylon account, with their network, handle and status. '
      + 'Call this first: every publishing tool addresses profiles by the ids returned here.',
    input: z.object({
      network: z.array(networkEnum).optional().describe('Only these networks.'),
      q: z.string().optional().describe('Case-insensitive search over profile name and handle.'),
      ...pagination,
    }),
    annotations: readOnly,
    request: (args) => ({ method: 'GET', path: '/v1/profiles', query: toQuery(args, ['network', 'q', 'limit', 'offset']) }),
  },
  {
    name: 'get_profile',
    title: 'Get a profile',
    description: 'Retrieve one connected profile by id.',
    input: z.object({
      profile_id: z.string().min(1).describe('Profile id from list_profiles.'),
    }),
    annotations: readOnly,
    request: (args) => ({ method: 'GET', path: `/v1/profiles/${seg(args.profile_id)}` }),
  },
  {
    name: 'list_profile_boards',
    title: 'List Pinterest boards',
    description: 'List the boards a Pinterest profile can pin to. A Pinterest post requires one of these ids as '
      + 'networks.pinterest.board_id, and there is no other way to discover it.',
    input: z.object({
      profile_id: z.string().min(1).describe('Id of a Pinterest profile.'),
    }),
    annotations: readOnly,
    request: (args) => ({ method: 'GET', path: `/v1/profiles/${seg(args.profile_id)}/boards` }),
  },
  {
    name: 'disconnect_profile',
    title: 'Disconnect a profile',
    description: 'Disconnect a profile and destroy its stored credentials. Reconnecting needs the account owner to '
      + 'authorise Nylon again, so confirm with the user before calling this.',
    input: z.object({
      profile_id: z.string().min(1).describe('Profile id from list_profiles.'),
    }),
    annotations: destructive,
    request: (args) => ({ method: 'DELETE', path: `/v1/profiles/${seg(args.profile_id)}` }),
  },
  {
    name: 'list_networks',
    title: 'List network capabilities',
    description: 'The publishing rules for every network Nylon supports: character limits, media counts and sizes, '
      + 'post types, and the per-network options each one reads. Read this before composing a post rather than '
      + 'discovering a limit from a rejection.',
    input: z.object({
      network: networkEnum.optional().describe('Return one network instead of all of them.'),
    }),
    annotations: readOnly,
    request: (args) => ({ method: 'GET', path: '/v1/networks', query: toQuery(args, ['network']) }),
  },
  {
    name: 'validate_post',
    title: 'Validate a post',
    description: 'A dry run of create_post. Takes the same arguments, publishes nothing, and returns per-target '
      + 'validity plus the thread the caption would be split into. Use it whenever a post is uncertain.',
    input: createPostSchema,
    annotations: readOnly,
    request: (args) => ({ method: 'POST', path: '/v1/validate', body: args }),
  },
  {
    name: 'create_post',
    title: 'Create a post',
    description: 'Publish or schedule one payload across every profile you address. Publishing is synchronous: the '
      + 'result carries the network post ids, permalinks and per-target errors. Omit scheduled_at to publish now. '
      + 'Pass idempotency_key when retrying a call whose response you did not see, so a post cannot go out twice.',
    input: createPostSchema,
    annotations: publishes,
    request: (args) => ({ method: 'POST', path: '/v1/posts', body: args, slow: true }),
  },
  {
    name: 'list_posts',
    title: 'List posts',
    description: 'Page through posts, newest first, filtered by status, network, profile or date.',
    input: z.object({
      status: z.array(z.string()).optional().describe('Only these statuses, e.g. scheduled, published, failed.'),
      network: z.array(networkEnum).optional().describe('Only posts with a target on these networks.'),
      profile_id: z.string().optional().describe('Only posts addressed to this profile.'),
      from: z.string().optional().describe('ISO 8601 lower bound on the send time.'),
      to: z.string().optional().describe('ISO 8601 upper bound on the send time.'),
      ...pagination,
    }),
    annotations: readOnly,
    request: (args) => ({
      method: 'GET',
      path: '/v1/posts',
      query: toQuery(args, ['status', 'network', 'profile_id', 'from', 'to', 'limit', 'offset']),
    }),
  },
  {
    name: 'get_post',
    title: 'Get a post',
    description: 'Retrieve one post and the state of each of its targets, including the network post id, permalink '
      + 'and any publishing error.',
    input: z.object({
      post_id: z.string().min(1).describe('Post id from create_post or list_posts.'),
    }),
    annotations: readOnly,
    request: (args) => ({ method: 'GET', path: `/v1/posts/${seg(args.post_id)}` }),
  },
  {
    name: 'update_post',
    title: 'Update a scheduled post',
    description: 'Edit a post that has not gone out yet. Content fields are replaced, not merged: sending text alone '
      + 'means that is the text now, and media or a link you omit alongside it is cleared. Fields you do not send '
      + 'at all are left as they are. Pass publish_now to send a scheduled post immediately.',
    input: updatePostSchema.extend({
      post_id: z.string().min(1).describe('Post id of a scheduled post.'),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    request: (args) => ({
      method: 'PATCH',
      path: `/v1/posts/${seg(args.post_id)}`,
      body: withoutKeys(args, ['post_id']),
      // publish_now sends the post while the call waits.
      slow: true,
    }),
  },
  {
    name: 'cancel_post',
    title: 'Cancel a scheduled post',
    description: 'Stop a post before it sends. Targets that already published stay published; there is no unpublish.',
    input: z.object({
      post_id: z.string().min(1).describe('Post id of a scheduled post.'),
    }),
    annotations: destructive,
    request: (args) => ({ method: 'DELETE', path: `/v1/posts/${seg(args.post_id)}` }),
  },
  {
    name: 'retry_post',
    title: 'Retry failed targets',
    description: 'Republish the targets of a post that did not go out. Targets that already published are never '
      + 'included, whatever you ask for, so this cannot double-post. A post that has not been attempted yet is '
      + 'refused; use update_post with publish_now to send a scheduled post early.',
    input: z.object({
      post_id: z.string().min(1).describe('Post id with at least one failed target.'),
      target_ids: z.array(z.string()).optional().describe('Retry only these targets. Defaults to every failed one.'),
    }),
    annotations: publishes,
    request: (args) => ({
      method: 'POST',
      path: `/v1/posts/${seg(args.post_id)}/retry`,
      body: withoutKeys(args, ['post_id']),
      slow: true,
    }),
  },
  {
    name: 'upload_media',
    title: 'Upload media',
    description: 'Copy a file into Nylon\'s own storage and get back a URL to use in create_post. Use this when '
      + 'the image you have is behind a signed or expiring link, or when a post is scheduled for later: a '
      + 'scheduled post is fetched at its send time, not now. An image you already host publicly needs no upload: '
      + 'pass its URL to create_post directly. Needs media hosting on the Nylon account.',
    input: z.object({
      url: z.string().min(1).describe('A publicly reachable URL for Nylon to copy.'),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    request: (args) => ({ method: 'POST', path: '/v1/media', body: args, slow: true }),
  },
  {
    name: 'list_conversations',
    title: 'List inbox conversations',
    description: 'Conversations across the connected accounts, most recent first. '
      + 'Use unread=true to see only what nobody has answered.',
    input: z.object({
      network: z.array(networkEnum).optional().describe('Only these networks.'),
      kind: z.array(z.enum(['dm', 'comment', 'mention'])).optional()
        .describe('dm for direct messages, comment for comment threads.'),
      status: z.enum(['open', 'closed']).optional(),
      profile_id: z.string().optional().describe('Only conversations on this connected account.'),
      unread: z.boolean().optional().describe('Only conversations with unread messages.'),
      limit: z.number().int().min(1).max(100).optional(),
      cursor: z.string().optional().describe('From a previous response\'s meta.pagination.next_cursor.'),
    }),
    annotations: readOnly,
    request: (args) => ({
      method: 'GET',
      path: '/v1/inbox/conversations',
      query: toQuery(args, ['network', 'kind', 'status', 'profile_id', 'unread', 'limit', 'cursor']),
    }),
  },
  {
    name: 'get_conversation',
    title: 'Get a conversation',
    description: 'One thread, with who it is with and how much is unread.',
    input: z.object({ conversation_id: z.string().min(1) }),
    annotations: readOnly,
    request: (args) => ({ method: 'GET', path: `/v1/inbox/conversations/${seg(args.conversation_id)}` }),
  },
  {
    name: 'list_messages',
    title: 'Read a conversation',
    description: 'The messages in a thread, newest first. Reading does not mark anything read: use mark_read '
      + 'once the thread is actually dealt with, so two agents working one queue do not clear each other\'s work.',
    input: z.object({
      conversation_id: z.string().min(1),
      limit: z.number().int().min(1).max(100).optional(),
      cursor: z.string().optional(),
    }),
    annotations: readOnly,
    request: (args) => ({
      method: 'GET',
      path: `/v1/inbox/conversations/${seg(args.conversation_id)}/messages`,
      query: toQuery(args, ['limit', 'cursor']),
    }),
  },
  {
    name: 'reply_to_conversation',
    title: 'Reply in a conversation',
    description: 'Sends a reply as the connected account, immediately. In a group or channel the reply is visible '
      + 'to everyone in that chat. Read the thread first: this cannot be unsent.',
    input: z.object({
      conversation_id: z.string().min(1),
      text: z.string().min(1).max(10_000).describe('What to send.'),
    }),
    annotations: publishes,
    request: (args) => ({
      method: 'POST',
      path: `/v1/inbox/conversations/${seg(args.conversation_id)}/messages`,
      body: withoutKeys(args, ['conversation_id']),
      slow: true,
    }),
  },
  {
    name: 'mark_read',
    title: 'Mark a conversation read',
    description: 'Clears the unread count on a thread. Do this when it has actually been dealt with, not when it '
      + 'has been looked at.',
    input: z.object({ conversation_id: z.string().min(1) }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    request: (args) => ({ method: 'POST', path: `/v1/inbox/conversations/${seg(args.conversation_id)}/read` }),
  },
  {
    name: 'list_connections',
    title: 'List connectable networks',
    description: 'Which networks this Nylon account can connect right now, and where each connection starts. '
      + 'A network that is not available needs app credentials adding in Nylon first.',
    input: z.object({}),
    annotations: readOnly,
    request: () => ({ method: 'GET', path: '/v1/connections' }),
  },
  {
    name: 'create_connection',
    title: 'Start a connection',
    description: 'Get the URL to send a person to so they can connect an account. Nylon runs the OAuth apps, so an '
      + 'account cannot be connected server-to-server: return this URL to the user and let them approve it.',
    input: z.object({
      network: networkEnum.describe('The network to connect.'),
      redirect_url: z.string().url().optional().describe('Where to send the person once the connection is made.'),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    request: (args) => ({ method: 'POST', path: '/v1/connections', body: args }),
  },
  /**
   * `POST /v1/connections/import` is deliberately not here. It takes a raw
   * access token, and a tool that takes one invites a model to carry a live
   * credential through its context and into a transcript. Webhook management
   * is left out too: where your servers listen belongs in your code.
   */
]

/**
 * `upload_media` copies a file into Nylon's storage, which is off unless media
 * hosting is enabled for the account. It is offered only when
 * NYLON_ENABLE_MEDIA_UPLOAD is set, so an agent is never shown a tool that can
 * only answer `unsupported`.
 */
export const OPT_IN_TOOLS = new Set(['upload_media'])

export const availableTools = (options: { enableMediaUpload?: boolean } = {}) => (
  options.enableMediaUpload ? TOOLS : TOOLS.filter((tool) => !OPT_IN_TOOLS.has(tool.name))
)

export const findTool = (name: unknown, options: { enableMediaUpload?: boolean } = {}) => (
  typeof name === 'string' ? availableTools(options).find((tool) => tool.name === name) : undefined
)

/**
 * `tools/list`, as the protocol wants it.
 *
 * No `outputSchema` is advertised: results are the API's responses, which grow
 * fields, and a client given a schema may reject a result with a new one.
 */
export const listTools = (options: { enableMediaUpload?: boolean } = {}) => availableTools(options).map((tool) => {
  const { $schema: _schema, ...inputSchema } = z.toJSONSchema(tool.input, {
    io: 'input',
    target: 'draft-7',
    unrepresentable: 'any',
  }) as Record<string, unknown>

  return {
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema,
    annotations: { title: tool.title, ...tool.annotations },
  }
})
