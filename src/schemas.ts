import { z } from 'zod'

/**
 * Argument schemas for the post tools.
 *
 * These mirror the request bodies of `POST /v1/posts` and `PATCH /v1/posts/{id}`.
 * They exist so a model gets a precise JSON Schema in `tools/list` and so a
 * malformed call is caught before it leaves the machine. The API validates
 * everything again and is the authority: what it refuses comes back to the
 * model as a tool result it can act on.
 */

/** Every network the API publishes to. */
export const NETWORKS = [
  'facebook',
  'instagram',
  'x',
  'linkedin',
  'pinterest',
  'bluesky',
  'threads',
  'tiktok',
  'youtube',
  'google_business',
  'mastodon',
  'discord',
  'telegram',
  'slack',
  'dribbble',
  'kick',
  'twitch',
  'whop',
  'devto',
  'wordpress',
  'tumblr',
  'custom',
] as const

export const networkEnum = z.enum(NETWORKS)

const isoDate = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
  message: 'Must be an ISO 8601 date-time, for example 2026-03-01T09:00:00Z.',
})

const mediaSchema = z.union([
  z.string().min(1),
  z.object({
    url: z.string().min(1),
    alt: z.string().max(1000).nullish(),
    thumbnail_url: z.string().nullish(),
    mime_type: z.string().nullish(),
  }),
])

const linkSchema = z.union([
  z.string().min(1),
  z.object({
    url: z.string().min(1),
    title: z.string().nullish(),
    description: z.string().nullish(),
    image_url: z.string().nullish(),
  }),
])

const postTypeSchema = z.enum(['post', 'reel', 'story'])

/**
 * Per-network overrides. The content keys are typed; anything else is passed
 * through as a network option. `list_networks` documents what each one reads.
 */
const networkOverrideSchema = z.looseObject({
  text: z.string().nullish(),
  title: z.string().nullish(),
  media: z.array(mediaSchema).nullish(),
  thread: z.array(z.string()).nullish(),
  post_type: postTypeSchema.nullish(),
})

/**
 * The content fields, defined once. Defaults are added only by the create
 * schema: on update, a key must be present only when the caller sent it,
 * because the API replaces content based on which keys arrive.
 */
const postFields = {
  text: z.string().max(20_000)
    .describe('The caption. Per-network limits are enforced; see list_networks.'),
  media: z.array(mediaSchema).max(35)
    .describe('Images or videos, as public URLs or objects with url, alt, thumbnail_url and mime_type. '
      + 'A data: URI works too and is stored by Nylon, which is how to publish an image you have as bytes '
      + 'rather than as a link. Order is preserved, and each file is probed for type and size before '
      + 'publishing. Anything over a network\'s byte limit is compressed automatically.'),
  link: linkSchema.nullish()
    .describe('A URL to attach, as a string or an object overriding the preview title, description and image.'),
  post_type: postTypeSchema
    .describe('post, reel or story. Which ones exist differs per network; see list_networks.'),
  title: z.string().max(300).nullish()
    .describe('Used by the networks that have a title separate from the caption, such as YouTube and Pinterest.'),
  thread: z.array(z.string()).max(50).nullish()
    .describe('An explicit thread, one entry per part. Overrides auto_thread on networks that support threading.'),
  auto_thread: z.boolean()
    .describe('Split an over-long caption into a thread rather than rejecting it. On by default.'),
  scheduled_at: isoDate.nullish()
    .describe('When to publish, ISO 8601. Omit to publish immediately. A time in the past is treated as now.'),
  publish_now: z.boolean()
    .describe('Publish immediately even when scheduled_at is set.'),
  idempotency_key: z.string().min(8).max(255).nullish()
    .describe('Replaying a call with a key that was already used returns the original post instead of publishing '
      + 'again. Send one whenever a retry is possible.'),
  networks: z.record(z.string(), networkOverrideSchema)
    .describe('Per-network overrides keyed by network, for example '
      + '{"instagram": {"post_type": "reel"}, "pinterest": {"board_id": "..."}}. Content keys override the base '
      + 'post; anything else is passed to the network as an option. list_networks lists what each one reads.'),
}

export const createPostSchema = z.object({
  profile_ids: z.array(z.string().min(1)).min(1, 'Address the post to at least one profile.')
    .describe('Ids of the connected profiles to publish to, from list_profiles.'),
  text: postFields.text.optional().default(''),
  media: postFields.media.optional().default([]),
  link: postFields.link,
  post_type: postFields.post_type.optional().default('post'),
  title: postFields.title,
  thread: postFields.thread,
  auto_thread: postFields.auto_thread.optional().default(true),
  scheduled_at: postFields.scheduled_at,
  publish_now: postFields.publish_now.optional(),
  idempotency_key: postFields.idempotency_key,
  networks: postFields.networks.optional().default({}),
})

/** Every field optional and nothing defaulted, so a key is present only if the caller sent it. */
export const updatePostSchema = z.object({
  profile_ids: z.array(z.string().min(1)).min(1).optional()
    .describe('Replaces the addressed profiles. Targets that already published are kept.'),
  text: postFields.text.optional(),
  media: postFields.media.optional(),
  link: postFields.link,
  post_type: postFields.post_type.optional(),
  title: postFields.title,
  thread: postFields.thread,
  auto_thread: postFields.auto_thread.optional(),
  scheduled_at: postFields.scheduled_at,
  publish_now: postFields.publish_now.optional(),
  networks: postFields.networks.optional(),
})
