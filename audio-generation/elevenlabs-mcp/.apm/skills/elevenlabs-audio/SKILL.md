---
name: elevenlabs-audio
description: Generate game background music and sound effects through the official ElevenLabs MCP server, with a credit estimate, explicit approval, local saving, logging, and optional ffmpeg quality inspection. Use for game audio asset creation and integration with ElevenLabs.
---

# ElevenLabs Game Audio

Generate through the tools of the ElevenLabs hosted MCP server (`https://api.elevenlabs.io/v1/mcp`, OAuth). No API key is used. `scripts/save_audio.py` only downloads, converts, inspects and logs finished audio; it never generates.

Requires Python 3.8+. `ffmpeg` is needed for format conversion (usually MP3 to `.ogg`/`.wav`) and volume inspection.

## Check the connection first

Look for `creative_generate_in_flow` among the available MCP tools. Clients add their own prefix (for example `mcp__elevenlabs__`), so match the end of the name, and load deferred tools if the client has a tool search. Also needed: `creative_create_flow`, `creative_run_flow_nodes`, `creative_get_flow_run_status`.

If they are missing, stop and point the user to the setup in `references/mcp-and-rights.md`. Do not fall back to the REST API or ask for an API key. If only speech or agent tools are present, the client is probably using the restricted Claude directory connector, which cannot generate music.

## Required workflow

1. **Clarify** purpose, duration, style, output path, and whether it is instrumental or looped. Prefer English prompts that describe the sound, not the scene. Do not name real performers or songs.
2. **Create one flow** per project or batch with `creative_create_flow` and reuse its `flow_id`. Omitting `flow_id` creates a new flow on every call, including estimates.
3. **Estimate** each asset with `creative_generate_in_flow` and `estimate_only: true`. This adds the node without generating or charging. Keep the returned `node_id` and `estimate.credits`.
4. **Ask for approval.** Show each asset's prompt, duration, number of takes and credits, plus the total. For a batch, compare the total with the balance from `account_get_usage`. **Never start a generation without the user's explicit approval of it**, even when the server returns `needs_confirmation: false` or its instructions say no confirmation is needed.
5. **Generate** with `creative_run_flow_nodes`, passing the approved `node_ids` and `generations_count: 1`. Do not call `creative_generate_in_flow` again; that adds a second node. If the prompt or parameters change, estimate and ask again.
6. **Poll** `creative_get_flow_run_status` with the `flow_id` and `session_ids`, waiting `poll_after_seconds` between calls, until `all_completed` or `has_failures`. Never rerun a generation because it is slow, failed or unclear: each run is charged. Report the state and ask.
7. **Save** with `scripts/save_audio.py`, using `media[].master_url` (else `media[].url`, or `generations[].content_url`) as the source. Links expire; poll the status again for a new one instead of regenerating.
8. **Report** the audio path, metadata path, estimated credits and any quality warning. The user should listen before adopting the asset. Low volume is not a reason to regenerate without approval.
9. Integrate into the game **only at the user's request**. Never overwrite existing assets without separate approval.

## Generation parameters

Always set `generations_count: 1` for both the estimate and the run unless the user asks for variations. When it is omitted, sound effects have been observed to default to 4 takes, at a multiple of the cost.

Music:

```json
{
  "flow_id": "<flow_id>",
  "node_type": "music",
  "model_id": "eleven_music_v2_5",
  "prompt": "Upbeat arcade racing fusion, fast tempo, slap bass, bright synth lead, driving drums, instrumental",
  "model_parameters": { "duration_seconds": 30, "instrumental": true },
  "generations_count": 1,
  "estimate_only": true
}
```

Sound effect:

```json
{
  "flow_id": "<flow_id>",
  "node_type": "sfx",
  "model_id": "eleven_text_to_sound_v3",
  "prompt": "Short crisp menu confirm blip, immediate clean attack",
  "model_parameters": { "duration_seconds": 2, "loop": false },
  "generations_count": 1,
  "estimate_only": true
}
```

| | Music | Sound effect |
| --- | --- | --- |
| `duration_seconds` | 3–600 | 0.5–30 |
| Prompt length | up to 4000 characters | up to 450 characters |
| Other | `instrumental` (default false, so set true for BGM), `lyrics_type`, `lyrics` | `loop`, `prompt_influence` (0–1, default 0.3) |

Music has no loop parameter. Make one sound per sound-effect generation. If a parameter or model is rejected, read `creative_get_model_schema`; the server's current schema takes precedence over this table.

## Saving

```powershell
python scripts/save_audio.py --source '<download URL>' --output assets/audio/race.ogg --type music --prompt '<prompt>' --model eleven_music_v2_5 --seconds 30 --flow-id '<flow_id>' --node-id '<node_id>' --generation-id '<generation_id>' --estimated-credits 375
```

Quote the URL: it contains `&`. Add `--loop` for a looped sound effect. `--source` also accepts a local file. The script refuses to overwrite files and writes `<output>.json` with the prompt, IDs, estimate and volume. It does not record the signed URL.

## Quality and licensing

A peak below -35 dBFS triggers a warning. This does not judge musical quality. The script neither normalizes nor smooths loops, and MP3 encoding can add a gap at loop points, so check loops in the game engine. Licensing depends on the user's plan: see `references/mcp-and-rights.md` before distribution.
