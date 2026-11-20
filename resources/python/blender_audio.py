# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — her ses biçimini (MP3, OGG, FLAC, Opus, WAV…) 16 bit PCM WAV'a çevirir. Blender'ın aud modülü (FFmpeg) ile.
# Kullanım: blender -b --factory-startup -P blender_audio.py -- IN OUT.wav
import sys

import aud

argv = sys.argv[sys.argv.index("--") + 1:]
src, out = argv[0], argv[1]
snd = aud.Sound(src)
rate, ch = snd.specs
snd.write(out, rate=int(rate), channels=aud.CHANNELS_STEREO if ch >= 2 else aud.CHANNELS_MONO, format=aud.FORMAT_S16, container=aud.CONTAINER_WAV, codec=aud.CODEC_PCM)
print("[FORGE] wav: %s (%d Hz, %d kanal)" % (out, int(rate), int(ch)), flush=True)
