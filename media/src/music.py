"""Generate an original, copyright-free ambient music bed (soft pad + gentle pulse) with numpy.
Usage: python media/src/music.py <seconds> [out.wav]
Everything is synthesized from sine waves here, so there are no third-party samples or licences involved.
"""
import sys, wave, os
import numpy as np

SR = 44100
dur = float(sys.argv[1]) if len(sys.argv) > 1 else 300.0
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "..", "assets", "music-bed.wav")
t = np.arange(int(dur * SR)) / SR

def note(f): return 440.0 * 2 ** ((f - 69) / 12)
chords = [(57, 60, 64), (53, 57, 60), (48, 52, 55), (55, 59, 62)]  # Am F C G
bar = 6.0
sig = np.zeros_like(t)
rng = np.random.default_rng(7)
for bi in range(int(dur // bar) + 1):
    s, e = int(bi * bar * SR), min(int((bi + 1) * bar * SR + 1.5 * SR), len(t))
    if s >= len(t): break
    tt = t[s:e] - bi * bar
    env = np.minimum(1, tt / 1.8) * np.exp(-np.maximum(0, tt - bar) * 2.2)
    chord = chords[bi % 4]
    for n in chord:
        for det, amp in ((0.0, 1.0), (0.12, 0.6), (-0.1, 0.6)):
            f = note(n - 12) * (1 + det / 100)
            sig[s:e] += amp * env * (np.sin(2 * np.pi * f * tt) + 0.25 * np.sin(2 * np.pi * 2 * f * tt))
    # soft arpeggio pulse on beats
    for k in range(12):
        n = chord[k % 3] + 12
        t0 = k * 0.5
        m = (tt >= t0)
        te = np.where(m, tt - t0, 0)
        sig[s:e] += m * 0.18 * np.exp(-te * 3.5) * np.sin(2 * np.pi * note(n) * te) * np.minimum(1, te * 80)
# slow filter-ish movement + master fades
sig *= 0.6 + 0.4 * np.sin(2 * np.pi * t / 24.0 + 1.0) ** 2
sig /= np.max(np.abs(sig)) + 1e-9
fade = int(3 * SR)
sig[:fade] *= np.linspace(0, 1, fade); sig[-fade:] *= np.linspace(1, 0, fade)
pcm = (sig * 0.8 * 32767).astype(np.int16)
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
with wave.open(out, "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print("wrote", os.path.abspath(out), round(dur, 1), "s")
