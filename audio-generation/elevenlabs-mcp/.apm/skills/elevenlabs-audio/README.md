# elevenlabs-audio — Agent Skill

Generates game music and sound effects through the official ElevenLabs hosted MCP server.

1. Install with APM: `apm install walnutsv6/1011conai-apm-project/audio-generation/elevenlabs-mcp --target <target>`. This also registers the MCP server `https://api.elevenlabs.io/v1/mcp`.
2. Restart the agent session and sign in to ElevenLabs with OAuth (`/mcp` in Claude Code, `codex mcp login elevenlabs` for Codex). No API key is needed.
3. Ask the agent for a sound. It shows a credit estimate and waits for approval before generating.

Manual setup and claude.ai notes: `references/mcp-and-rights.md`.

`scripts/save_audio.py` (Python >=3.8, stdlib only) downloads the finished audio, converts it with FFmpeg when needed, checks its volume and writes `<output>.json`. It never generates audio.

## Migrating from 0.1.0

The package moved from `audio-generation/elevenlabs-api` to `audio-generation/elevenlabs-mcp`. Replace the old dependency in your `apm.yml` and reinstall.

`scripts/audio.py` and `ELEVENLABS_API_KEY` are no longer used. Generation now needs an agent connected to the MCP server and can no longer run as a standalone command.
