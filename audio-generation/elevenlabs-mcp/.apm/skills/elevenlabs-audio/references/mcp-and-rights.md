# MCP setup and usage constraints (checked 2026-12-26)

## Server

- Official hosted server: `https://api.elevenlabs.io/v1/mcp` (HTTP, OAuth, no API key). Docs: https://elevenlabs.io/docs/eleven-api/resources/mcp-server
- The local `elevenlabs-mcp` package (https://github.com/elevenlabs/elevenlabs-mcp) is deprecated and archived. Do not use it.

## Setup

Installing this package with APM registers the server as `elevenlabs`. Sign in once afterwards. To register it manually:

| Client | Register | Sign in |
| --- | --- | --- |
| Claude Code | `claude mcp add --transport http elevenlabs https://api.elevenlabs.io/v1/mcp` | `/mcp` in a session |
| Codex | `codex mcp add elevenlabs --url https://api.elevenlabs.io/v1/mcp` | `codex mcp login elevenlabs` |
| claude.ai / Claude apps | Settings > Connectors > Add custom connector, with the URL above | During setup |

On claude.ai, use a **custom connector**. ElevenLabs documents the version in the Claude connector directory as restricted: it cannot generate images, video or music. A custom connector on claude.ai can also be available in Claude Code; if so, a second registration is unnecessary.

The user must complete the OAuth sign-in and choose the workspace. Generations spend that workspace's credits.

## Cost

- `estimate_only` is the source for cost; do not calculate it from fixed rates.
- Observed estimates on 2026-12-26, including a 50% MCP launch discount: music 10 s = 125 credits; one 2 s sound effect = 10 credits; a sound effect without `generations_count` or duration = 4 takes, 100 credits. These are not contract terms and will change.
- Each run is charged, so repeating a pending or unclear run can charge twice.

## Rights

- Music terms: https://elevenlabs.io/music-terms
- Media rights for music depend on the plan and on the game's revenue or studio category. Do not promise commercial rights; the user must confirm their plan before publishing.
- Sound effects and music have different terms. Check them separately before commercial release.
