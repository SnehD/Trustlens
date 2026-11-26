"""Generate narration WAVs with Piper (local neural TTS, no network) and a timeline.json with exact timings.
Usage: python media/src/tts.py
"""
import json, os, wave
import numpy as np
from piper import PiperVoice, SynthesisConfig

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
VO = os.path.join(ROOT, "media", "voiceover")
os.makedirs(VO, exist_ok=True)
NARR = os.path.join(ROOT, "media", "src", "narration.json")
nar = json.load(open(NARR, encoding="utf-8"))
voice = PiperVoice.load(os.path.join(ROOT, ".tools", "piper", "en_US-lessac-high.onnx"))
cfg = SynthesisConfig(length_scale=1.06, noise_scale=0.6, noise_w_scale=0.7)
SR = voice.config.sample_rate
GAP, SCENE_GAP = 0.7, 1.4

timeline, t, chunks = [], 0.0, []
for sc in nar["scenes"]:
    for li, ln in enumerate(sc["lines"]):
        path = os.path.join(VO, f"{ln['id']}.wav")
        spoken = ln.get("say", ln["text"])
        sig = path + ".txt"
        if not os.path.exists(path) or not os.path.exists(sig) or open(sig, encoding="utf-8").read() != spoken:
            with wave.open(path, "wb") as w:
                voice.synthesize_wav(spoken, w, syn_config=cfg)
            open(sig, "w", encoding="utf-8").write(spoken)
        with wave.open(path) as w:
            a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
        dur = len(a) / SR
        pause = ln.get("pause_after", SCENE_GAP if li == len(sc["lines"]) - 1 else GAP)
        timeline.append({"id": ln["id"], "scene": sc["id"], "action": ln["action"], "text": ln["text"], "start": round(t, 3),
                         "end": round(t + dur, 3), "duration": round(dur, 3), "pause_after": pause})
        chunks += [a, np.zeros(int(pause * SR), dtype=np.int16)]
        t += dur + pause
full = np.concatenate(chunks)
with wave.open(os.path.join(VO, "narration.wav"), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(full.tobytes())
json.dump({"sample_rate": SR, "total": round(len(full) / SR, 3), "lines": timeline}, open(os.path.join(VO, "timeline.json"), "w"), indent=1)
print("total narration seconds:", round(len(full) / SR, 2))
for sc in nar["scenes"]:
    ls = [x for x in timeline if x["scene"] == sc["id"]]
    print(sc["id"], sc["name"], round(ls[-1]["end"] + ls[-1]["pause_after"] - ls[0]["start"], 1), "s")
