"""단어 발음 MP3 만들기 (Piper TTS, Ryan high 음성 · CC BY-NC-SA 4.0, RyanSpeech).
   사용: <piper가 설치된 python> tools/make_audio.py <ryan-high .onnx 경로>
   결과: src/vocab_audio.js  (한 개의 MP3를 base64로 넣고, 단어마다 [시작초, 길이초])"""
import sys, re, wave, io, json, base64, subprocess, tempfile, os
from pathlib import Path
from piper import PiperVoice

root = Path(__file__).resolve().parent.parent
data = (root / 'src/data.js').read_text(encoding='utf-8')
raw = data[data.index('const VOCAB_RAW = `') + 19: data.index('`;', data.index('const VOCAB_RAW'))]
words = [l.split('|')[0].strip() for l in raw.strip().split('\n') if l.strip()]
voice = PiperVoice.load(sys.argv[1])
rate = voice.config.sample_rate
GAP = int(rate * 0.30)

def synth(text):
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as w:
        voice.synthesize_wav(text, w)
    buf.seek(0)
    with wave.open(buf) as r:
        return r.readframes(r.getnframes())

def trim(pcm, thr=350):
    import array
    a = array.array('h', pcm); n = len(a)
    s = next((i for i in range(n) if abs(a[i]) > thr), 0)
    e = next((i for i in range(n - 1, -1, -1) if abs(a[i]) > thr), n - 1)
    s = max(0, s - int(rate * 0.03)); e = min(n, e + int(rate * 0.08))   # 앞 30ms, 뒤 80ms 여유
    return a[s:e].tobytes()

pcm = bytearray(); at = {}
for i, w in enumerate(words):
    seg = trim(synth(w + '.'))
    start = len(pcm) // 2
    pcm += seg
    at[w] = [round(start / rate, 3), round(len(seg) / 2 / rate, 3)]
    pcm += b'\x00\x00' * GAP
    if i % 50 == 0: print(i, w, at[w], flush=True)

with tempfile.TemporaryDirectory() as td:
    wav = os.path.join(td, 'all.wav'); mp3 = os.path.join(td, 'all.mp3')
    with wave.open(wav, 'wb') as o:
        o.setnchannels(1); o.setsampwidth(2); o.setframerate(rate); o.writeframes(bytes(pcm))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-ar', '22050', '-codec:a', 'libmp3lame', '-b:a', '40k', mp3], check=True)
    b = Path(mp3).read_bytes()

out = ('/* 단어 발음 (자동 생성: tools/make_audio.py). 음성: Piper "Ryan (high)" — RyanSpeech, CC BY-NC-SA 4.0 */\n'
       'const VOCAB_AUDIO = { src: "data:audio/mpeg;base64,' + base64.b64encode(b).decode() + '",\n'
       '  at: ' + json.dumps(at, separators=(',', ':')) + ' };\n')
(root / 'src/vocab_audio.js').write_text(out, encoding='utf-8')
print('words', len(words), 'mp3 KB', len(b) // 1024, 'seconds', round(len(pcm) / 2 / rate, 1))
