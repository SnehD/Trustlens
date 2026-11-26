"""Assemble the final TrustLens demo MP4 from the recorded app video, narration, music and subtitles.
Usage: python media/src/assemble.py
Outputs: media/video/TrustLens_Demo.mp4, media/subtitles/trustlens.srt, TrustLens_Demo.mp4 + trustlens.srt copies in repo root.
"""
import json, os, re, shutil, subprocess, sys
import imageio_ffmpeg

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FF = imageio_ffmpeg.get_ffmpeg_exe()
V = os.path.join(ROOT, "media", "video")
cap = json.load(open(os.path.join(V, "capture.json")))
tl = json.load(open(os.path.join(ROOT, "media", "voiceover", "timeline.json")))
raw = os.path.join(V, "raw", cap["video"])
OFF = cap["narration_offset_seconds"]
TARGET = 290.0  # 4:50; the submission limit is strictly under 5:00
narr_end = OFF + tl["total"]
hold = max(0.0, min(TARGET - narr_end, 12.0))  # extend the closing card to land near 4:50
TOTAL = round(narr_end + hold, 2)
assert TOTAL < 297, f"video too long: {TOTAL}"

def ts(x):
    ms = int(round(x * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"

def chunks(text, limit=84):
    words, out, cur = text.split(), [], ""
    sentences = re.split(r"(?<=[.?!])\s+", text)
    for s in sentences:
        if len(cur) + len(s) + 1 <= limit: cur = (cur + " " + s).strip()
        else:
            if cur: out.append(cur)
            cur = s
    if cur: out.append(cur)
    final = []
    for c in out:  # break any chunk still too long at a comma / word boundary
        while len(c) > limit * 1.25:
            cut = c.rfind(",", 0, limit + 10); cut = cut if cut > 30 else c.rfind(" ", 0, limit)
            final.append(c[:cut + 1].strip()); c = c[cut + 1:].strip()
        final.append(c)
    return final

def two_lines(t):
    if len(t) <= 42: return t
    mid = len(t) // 2; cut = min([i for i, ch in enumerate(t) if ch == " "], key=lambda i: abs(i - mid))
    return t[:cut] + "\n" + t[cut + 1:]

srt, n = [], 1
for ln in tl["lines"]:
    parts = chunks(ln["text"]); weights = [len(p) for p in parts]; tot = sum(weights); t0 = ln["start"] + OFF
    for p, w in zip(parts, weights):
        d = ln["duration"] * w / tot
        srt.append(f"{n}\n{ts(t0)} --> {ts(t0 + d - 0.05)}\n{two_lines(p)}\n"); t0 += d; n += 1
sub_dir = os.path.join(ROOT, "media", "subtitles"); os.makedirs(sub_dir, exist_ok=True)
srt_path = os.path.join(sub_dir, "trustlens.srt")
open(srt_path, "w", encoding="utf-8").write("\n".join(srt))

# audio: narration (delayed) + music bed ducked under narration, loudness normalised
vo = os.path.join(ROOT, "media", "voiceover", "narration.wav")
music = os.path.join(ROOT, "media", "assets", "music-bed.wav")
if not os.path.exists(music): subprocess.run([sys.executable, os.path.join(ROOT, "media", "src", "music.py"), "300"], check=True)
delay = int(OFF * 1000)
fc = (
    f"[1:a]adelay={delay}:all=1,apad=whole_dur={TOTAL},asplit=2[vo][vosc];"
    f"[2:a]volume=0.55,atrim=0:{TOTAL},afade=t=in:st=0:d=3,afade=t=out:st={TOTAL-4}:d=4[mu];"
    f"[mu][vosc]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=600[duck];"
    f"[vo]volume=1.0[v2];[v2][duck]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-16:TP=-1.5:LRA=9,atrim=0:{TOTAL}[aout]"
)
sub_style = "FontName=Segoe UI Semibold,FontSize=11,PrimaryColour=&HFFFFFF&,OutlineColour=&H2A1510&,BackColour=&HC02A1510&,BorderStyle=3,Outline=2,Shadow=0,MarginV=26,Alignment=2"
vf = f"fps=30,scale=1920:1080:flags=lanczos,tpad=stop_mode=clone:stop_duration={hold + 1:.2f},subtitles=trustlens.srt:force_style='{sub_style}',format=yuv420p"
out = os.path.join(V, "TrustLens_Demo.mp4")
cmd = [FF, "-y", "-hide_banner", "-loglevel", "error", "-i", raw, "-i", vo, "-i", music, "-filter_complex", f"[0:v]{vf}[vout];{fc}",
       "-map", "[vout]", "-map", "[aout]", "-t", str(TOTAL), "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-profile:v", "high", "-pix_fmt", "yuv420p",
       "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", out]
print("assembling, total", TOTAL, "s (narration offset", OFF, ", closing hold", round(hold, 1), ")")
r = subprocess.run(cmd, cwd=sub_dir, capture_output=True, text=True)
print(r.stderr[-1500:] or "ffmpeg ok")
if r.returncode: sys.exit(r.returncode)
shutil.copy(srt_path, os.path.join(ROOT, "subtitles.srt"))
shutil.copy(out, os.path.join(ROOT, "TrustLens_Demo.mp4"))
shutil.copy(vo, os.path.join(ROOT, "Narration.wav"))
print("done:", out, round(os.path.getsize(out) / 1e6, 1), "MB")
