<p align="center">
  <a href="https://www.nylon.dev"><img src="https://www.nylon.dev/icon.svg" alt="Nylon" width="88" /></a>
</p>

<h1 align="center">@nylon-dev/mcp</h1>

<p align="center">
  <b>Let your agent post to every social network.</b><br />
  Claude, Cursor, VS Code or your own agent publishes, schedules and checks posts on Instagram, TikTok, LinkedIn, X, YouTube, Threads, Bluesky and more, and answers the inbox, with one API key through <a href="https://www.nylon.dev">Nylon</a>.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@nylon-dev/mcp"><img src="https://img.shields.io/npm/v/@nylon-dev/mcp?style=flat-square&color=111114&label=npm" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/@nylon-dev/mcp"><img src="https://img.shields.io/npm/dm/@nylon-dev/mcp?style=flat-square&color=111114" alt="npm downloads" /></a>
  <a href="https://modelcontextprotocol.io"><img src="https://img.shields.io/badge/MCP-Streamable%20HTTP%20%2B%20stdio-111114?style=flat-square" alt="MCP" /></a>
  <a href="#-tools"><img src="https://img.shields.io/badge/tools-19-111114?style=flat-square" alt="19 tools" /></a>
  <a href="#licence"><img src="https://img.shields.io/badge/licence-MIT-111114?style=flat-square" alt="MIT" /></a>
</p>

<p align="center">
  <a href="https://cursor.com/en/install-mcp?name=nylon&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsIkBueWxvbi1kZXYvbWNwIl0sImVudiI6eyJOWUxPTl9BUElfS0VZIjoieW91ci1hcGkta2V5In19"><img src="https://img.shields.io/badge/Add%20to-Cursor-111114?style=for-the-badge" alt="Add to Cursor" /></a>
  <a href="https://vscode.dev/redirect/mcp/install?name=nylon&inputs=%5B%7B%22type%22%3A%22promptString%22%2C%22id%22%3A%22nylon-key%22%2C%22description%22%3A%22Nylon%20API%20key%20(nylon_live_...)%22%2C%22password%22%3Atrue%7D%5D&config=%7B%22type%22%3A%22stdio%22%2C%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22%40nylon-dev%2Fmcp%22%5D%2C%22env%22%3A%7B%22NYLON_API_KEY%22%3A%22%24%7Binput%3Anylon-key%7D%22%7D%7D"><img src="https://img.shields.io/badge/Install%20in-VS%20Code-0078D4?style=for-the-badge" alt="Install in VS Code" /></a>
  <a href="#-connect-your-client"><img src="https://img.shields.io/badge/Add%20to-Claude-D97757?style=for-the-badge" alt="Add to Claude" /></a>
</p>

<p align="center">
  <a href="https://www.app.nylon.dev/api">Get an API key</a> ·
  <a href="https://docs.nylon.dev/mcp/get-started">Docs</a> ·
  <a href="https://www.nylon.dev">nylon.dev</a>
</p>

<br />

## ⚡ 30-second start

**Remote, no install.** Point any MCP client at the hosted server with your API key:

```
https://mcp.nylon.dev
Authorization: Bearer nylon_live_...
```

**Local, over stdio.** This package runs the same tools on your machine, for clients that only start local servers:

```bash
NYLON_API_KEY=nylon_live_... npx -y @nylon-dev/mcp
```

Then ask your agent:

> Post "We just shipped dark mode 🌙" with this screenshot to our LinkedIn and X, and tell me if any network refused it.

<br />

## ✨ What your agent can now do

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>Publish everywhere at once</h3>
      One call addresses every connected profile. Nylon knows each network's limits, threads a long caption on X and Bluesky, and returns a result per network with the post link or the reason it failed.
    </td>
    <td width="33%" valign="top">
      <h3>Check before it posts</h3>
      <code>validate_post</code> is the same call without publishing. <code>list_networks</code> gives the character limits, media rules and options of every network as data, so the agent writes a post that fits instead of learning from a rejection.
    </td>
    <td width="33%" valign="top">
      <h3>Schedule, fix and answer</h3>
      Schedule for later, edit or cancel before it goes out, retry only the networks that failed, and read and answer the inbox, all with the same key your backend uses.
    </td>
  </tr>
</table>

Every tool is one call to Nylon's public REST API with your key, so it gets the same validation, rate limits, errors and request log as your own code. The server keeps no state and stores nothing.

<br />

## 🔌 Connect your client

Every client needs a **Nylon API key** (`nylon_live_...`) from the [API page](https://www.app.nylon.dev/api) of the Nylon app. Give agents their own key, so you can revoke it without touching your backend.

<details open>
<summary><b>Claude Code</b></summary>

```bash
# remote
claude mcp add --transport http nylon https://mcp.nylon.dev \
  --header "Authorization: Bearer nylon_live_..."

# or local, over stdio
claude mcp add nylon --env NYLON_API_KEY=nylon_live_... -- npx -y @nylon-dev/mcp
```

Or install the plugin, which adds the Nylon skill too: `/plugin marketplace add Ocoya/nylon-agent`, then `/plugin install nylon@nylon`.
</details>

<details>
<summary><b>Claude Desktop</b></summary>

Edit `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "nylon": {
      "command": "npx",
      "args": ["-y", "@nylon-dev/mcp"],
      "env": { "NYLON_API_KEY": "nylon_live_..." }
    }
  }
}
```
</details>

<details>
<summary><b>Cursor</b></summary>

Click **Add to Cursor** above and paste your key, or add this to `~/.cursor/mcp.json` (or `.cursor/mcp.json` in a project):

```json
{
  "mcpServers": {
    "nylon": {
      "url": "https://mcp.nylon.dev",
      "headers": { "Authorization": "Bearer nylon_live_..." }
    }
  }
}
```

Windsurf (`~/.codeium/windsurf/mcp_config.json`) and Cline (`cline_mcp_settings.json`) take the stdio block from Claude Desktop.
</details>

<details>
<summary><b>VS Code (GitHub Copilot agent mode)</b></summary>

Click **Install in VS Code** above, or add `.vscode/mcp.json`:

```json
{
  "inputs": [
    { "type": "promptString", "id": "nylon-key", "description": "Nylon API key", "password": true }
  ],
  "servers": {
    "nylon": {
      "type": "http",
      "url": "https://mcp.nylon.dev",
      "headers": { "Authorization": "Bearer ${input:nylon-key}" }
    }
  }
}
```
</details>

<details>
<summary><b>Gemini CLI, Codex, Zed and others</b></summary>

- **Remote:** `https://mcp.nylon.dev` (Streamable HTTP, JSON answers, no session) with `Authorization: Bearer <api-key>`.
- **stdio:** command `npx`, args `["-y", "@nylon-dev/mcp"]`, env `NYLON_API_KEY`.
- **Gemini CLI extension:** `gemini extensions install https://github.com/Ocoya/nylon-agent`
</details>

<br />

## 🧠 Add the Nylon skill

The tools say what they do; the skill says how to use them well: find profile ids first, read the network rules, validate long or media-heavy posts, check every network's result, never post twice, and confirm before anything public. Install it next to the server:

```bash
npx skills add Ocoya/nylon-agent
```

The same repository, [Ocoya/nylon-agent](https://github.com/Ocoya/nylon-agent), is also a Claude Code plugin, a Cursor plugin and a Gemini CLI extension that bundle the skill with the hosted server.

<br />

## 💡 Things to ask your agent

| You say | What the agent does |
|---|---|
| *"Post our launch video to TikTok, Instagram Reels and YouTube Shorts at 9am tomorrow."* | `list_profiles` → `list_networks` → `validate_post` → `create_post` with `scheduled_at` and `post_type: "reel"` |
| *"Which posts failed this week, and why?"* | `list_posts` with `status: ["failed", "partially_published"]` → `get_post` → the error per network |
| *"Retry the LinkedIn part of yesterday's post."* | `get_post` → `retry_post` with that target only (networks that already published are never sent again) |
| *"Turn this blog post into an X thread and a LinkedIn post."* | `list_networks` (limits) → `create_post` with per-network `networks.x.thread` and `networks.linkedin.text` |
| *"Connect our new Bluesky account."* | `create_connection` → hands you the link to approve it |
| *"Answer the unread DMs about pricing."* | `list_conversations` with `unread: true` → `list_messages` → `reply_to_conversation` → `mark_read` |

<br />

## 🧰 Tools

| Tool | What it does | Endpoint |
|---|---|---|
| `list_profiles` | Connected accounts with network, handle and status. Start here: posts address profile ids. | `GET /v1/profiles` |
| `get_profile` | One profile. | `GET /v1/profiles/{id}` |
| `list_profile_boards` | A Pinterest profile's boards, for `networks.pinterest.board_id`. | `GET /v1/profiles/{id}/boards` |
| `disconnect_profile` | Disconnects a profile and deletes its credentials. | `DELETE /v1/profiles/{id}` |
| `list_networks` | Limits, media rules, post types and options per network. | `GET /v1/networks` |
| `validate_post` | A dry run of `create_post`: per-network validity and the thread a caption becomes. | `POST /v1/validate` |
| `create_post` | Publishes now or schedules, to every addressed profile, with a result per network. | `POST /v1/posts` |
| `list_posts` | Posts, newest first, by status, network, profile or date. | `GET /v1/posts` |
| `get_post` | One post with every network's post id, link and error. | `GET /v1/posts/{id}` |
| `update_post` | Edits a scheduled post, or sends it now with `publish_now`. | `PATCH /v1/posts/{id}` |
| `cancel_post` | Stops a scheduled post. | `DELETE /v1/posts/{id}` |
| `retry_post` | Republishes only the networks that failed. | `POST /v1/posts/{id}/retry` |
| `list_conversations` | Inbox threads, most recent first; `unread` for what needs an answer. | `GET /v1/inbox/conversations` |
| `get_conversation` | One thread. | `GET /v1/inbox/conversations/{id}` |
| `list_messages` | A thread's messages. | `GET /v1/inbox/conversations/{id}/messages` |
| `reply_to_conversation` | Replies as the connected account. | `POST /v1/inbox/conversations/{id}/messages` |
| `mark_read` | Clears a thread's unread count. | `POST /v1/inbox/conversations/{id}/read` |
| `list_connections` | Which networks can be connected now. | `GET /v1/connections` |
| `create_connection` | A link a person opens to connect an account. | `POST /v1/connections` |

Media in posts are public URLs that Nylon fetches. `upload_media` (`POST /v1/media`, copies a file into Nylon's storage) is off by default because it needs media hosting on your Nylon account; turn it on with `NYLON_ENABLE_MEDIA_UPLOAD=1`.

Left out on purpose: webhook management, and importing connections with raw access tokens, so a token never passes through a model.

Full reference: **[docs.nylon.dev/mcp/tools](https://docs.nylon.dev/mcp/tools)**. Prefer code? The same operations are a [REST API](https://docs.nylon.dev/api-reference) and a typed client with a CLI, [`@nylon-dev/sdk`](https://www.npmjs.com/package/@nylon-dev/sdk).

<br />

## 🛡️ How failures come back

| What happened | What the agent gets |
|---|---|
| Nylon refused the call (too long for X, account needs reconnecting, no key) | A tool result with `isError: true` and the API's `{ "error": { "code", "message", "details" } }`, so the model reads it and fixes the post |
| The arguments don't match the tool's schema | JSON-RPC error `-32602` with the fields at fault |
| A network refused a post after publishing started | Not an error: the post's `targets` carry each network's `status` and `error` |

Nothing published can be unpublished, and a reply cannot be unsent. `cancel_post` only stops a post that has not gone out.

<br />

## ⚙️ Options

| Env | Flag | Default |
|---|---|---|
| `NYLON_API_KEY` | `--api-key` | required |
| `NYLON_API_URL` | `--api-url` | `https://api.nylon.dev` |
| `NYLON_ENABLE_MEDIA_UPLOAD` | `--enable-media-upload` | off (`upload_media` hidden) |

`--list-tools` prints the tool names, `--version` the version. Logs go to stderr. Needs Node.js 18 or newer.

<br />

## ❓ FAQ

<details>
<summary><b>Remote or local, which one?</b></summary>

Remote (`https://mcp.nylon.dev`) needs no Node.js and nothing to update. Use this package for clients that only run stdio servers, or to keep the traffic on your machine. Both expose the same tools and call the same API.
</details>

<details>
<summary><b>Which networks?</b></summary>

Facebook, Instagram, X, LinkedIn, Pinterest, Bluesky, Threads, TikTok, YouTube, Google Business, Mastodon, Discord, Telegram, Slack, Dribbble, Kick, Twitch, Whop, DEV, WordPress, Tumblr and your own endpoint. `list_networks` is always the current list.
</details>

<details>
<summary><b>Do I need my own developer apps on each network?</b></summary>

No. Nylon runs the OAuth apps, so you connect accounts with `create_connection` and post. You can bring your own app credentials in the dashboard if you prefer.
</details>

<details>
<summary><b>What can a key reach?</b></summary>

The profiles of the organization it belongs to, nothing else. Every call shows in your [request log](https://www.app.nylon.dev/logs), and deleting the key ends the agent's access at once.
</details>

<br />

## 🆘 Support

- Docs: [docs.nylon.dev/mcp/get-started](https://docs.nylon.dev/mcp/get-started)
- Email: [support@nylon.dev](mailto:support@nylon.dev)
- Website: [nylon.dev](https://www.nylon.dev)

<a id="licence"></a>

<br />

## Licence

MIT © [Nylon](https://www.nylon.dev)
