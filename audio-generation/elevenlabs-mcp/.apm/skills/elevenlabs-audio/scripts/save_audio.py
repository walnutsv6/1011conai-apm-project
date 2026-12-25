#!/usr/bin/env python3
"""Save audio generated through the ElevenLabs MCP server into a project.

Downloads a finished generation, converts it if needed, measures its volume and
writes a metadata JSON next to it. Never calls a generation API and needs no API
key, so it is free to rerun. Python standard library + optional ffmpeg.
"""
import argparse
import datetime as dt
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request

CODECS = {'.mp3': ['-c:a', 'libmp3lame', '-q:a', '2'],
          '.ogg': ['-c:a', 'libvorbis', '-q:a', '5'],
          '.wav': ['-c:a', 'pcm_s16le']}


def parser():
    p = argparse.ArgumentParser(description='Save and inspect audio generated through the ElevenLabs MCP server')
    p.add_argument('--source', required=True, help='HTTPS download URL from the MCP run status, or a local audio file')
    p.add_argument('--output', required=True, help='Destination filename (.mp3, .ogg or .wav)')
    p.add_argument('--type', required=True, choices=['music', 'sfx'])
    p.add_argument('--prompt', required=True, help='Prompt used for the generation (recorded only)')
    p.add_argument('--model', help='model_id used')
    p.add_argument('--seconds', type=float, help='Requested duration')
    p.add_argument('--loop', action='store_true', help='Record that a loop was requested')
    p.add_argument('--flow-id')
    p.add_argument('--node-id')
    p.add_argument('--generation-id')
    p.add_argument('--estimated-credits', type=float, help='credits returned by estimate_only')
    p.add_argument('--ffmpeg', default='ffmpeg', help='Path to ffmpeg executable')
    p.add_argument('--no-analysis', action='store_true')
    return p


def detect_format(path):
    with open(path, 'rb') as f:
        head = f.read(12)
    if head[:3] == b'ID3' or (len(head) > 1 and head[0] == 0xFF and head[1] & 0xE0 == 0xE0):
        return '.mp3'
    if head[:4] == b'OggS':
        return '.ogg'
    if head[:4] == b'RIFF' and head[8:12] == b'WAVE':
        return '.wav'
    return None


def fetch(source, dest):
    if '://' not in source:
        shutil.copyfile(source, dest)
        return
    if not source.lower().startswith('https://'):
        raise ValueError('Only https:// URLs are accepted')
    try:
        with urllib.request.urlopen(source, timeout=300) as response, open(dest, 'wb') as f:
            shutil.copyfileobj(response, f)
    except urllib.error.HTTPError as err:
        raise RuntimeError(f'Download failed with HTTP {err.code}. The link may have expired: get a new one with '
                           'creative_get_flow_run_status. Do not generate again.') from err


def analyse(a, path):
    if a.no_analysis or not shutil.which(a.ffmpeg):
        return {'status': 'skipped', 'reason': 'ffmpeg missing or disabled'}
    # volumedetect works on decoded PCM and reports max/mean dBFS.
    cmd = [a.ffmpeg, '-hide_banner', '-nostdin', '-i', str(path), '-af', 'volumedetect', '-f', 'null', '-']
    result = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=120)
    mean = re.search(r'mean_volume:\s*(-?[\d.]+) dB', result.stderr)
    peak = re.search(r'max_volume:\s*(-?[\d.]+) dB', result.stderr)
    info = {'status': 'ok' if result.returncode == 0 and peak else 'analysis_failed',
            'mean_dbfs': float(mean.group(1)) if mean else None,
            'max_dbfs': float(peak.group(1)) if peak else None}
    info['possibly_silent'] = info['max_dbfs'] is not None and info['max_dbfs'] < -35
    if info['status'] != 'ok':
        info['error'] = result.stderr[-500:]
    return info


def save(a):
    out = Path(a.output).expanduser().resolve()
    ext = out.suffix.lower()
    if ext not in CODECS:
        raise ValueError('Output must end with .mp3, .ogg or .wav')
    meta_path = out.with_suffix(out.suffix + '.json')
    for path in (out, meta_path):
        if path.exists():
            raise ValueError('Refusing to overwrite existing file: ' + str(path))
    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / 'source'
        fetch(a.source, raw)
        source_format = detect_format(raw)
        if source_format is None:
            raise RuntimeError('Source is not MP3, OGG or WAV audio')
        ready = raw
        if source_format != ext:
            if not shutil.which(a.ffmpeg):
                raise RuntimeError(f'ffmpeg is required to convert {source_format} to {ext}')
            ready = Path(tmp) / ('converted' + ext)
            subprocess.run([a.ffmpeg, '-nostdin', '-hide_banner', '-loglevel', 'error', '-i', str(raw), '-vn']
                           + CODECS[ext] + [str(ready)], check=True, timeout=180)
        quality = analyse(a, ready)
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ready, out)
    # The signed download URL is deliberately not recorded.
    meta = {'saved_utc': dt.datetime.now(dt.timezone.utc).isoformat(), 'provider': 'elevenlabs-mcp',
            'type': a.type, 'model': a.model, 'prompt': a.prompt, 'duration_requested_seconds': a.seconds,
            'loop_requested': a.loop, 'flow_id': a.flow_id, 'node_id': a.node_id,
            'generation_id': a.generation_id, 'estimated_credits': a.estimated_credits,
            'source_format': source_format, 'output': out.name, 'output_bytes': out.stat().st_size,
            'analysis': quality,
            'quality_status': 'review_required' if quality.get('possibly_silent') else 'listen_required'}
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({'saved': str(out), 'metadata': str(meta_path), 'quality': quality}, ensure_ascii=False, indent=2))
    if quality.get('possibly_silent'):
        print('WARNING: low peak volume; listen before use. Do not regenerate automatically.', file=sys.stderr)
    return 0


if __name__ == '__main__':
    try:
        sys.exit(save(parser().parse_args()))
    except (ValueError, RuntimeError, subprocess.SubprocessError, OSError) as exc:
        print(f'ERROR: {exc}', file=sys.stderr)
        sys.exit(1)
