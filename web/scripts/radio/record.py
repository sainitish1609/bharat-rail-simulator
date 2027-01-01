# Records the walkie-talkie lines of src/game/simulation/radioLines.js with Kokoro-82M (Apache-2.0). Dry and close to the
# microphone: the game adds the radio's narrow band and clicks. Run by hand, only when a line changes:
#   node -e "import('./src/game/simulation/radioLines.js').then(m=>console.log(JSON.stringify(m.RADIO_LINES)))" > lines.json
#   python scripts/radio/record.py lines.json public/assets/audio/radio
import json, os, subprocess, sys
import numpy as np
from kokoro import KPipeline
lines, out = json.load(open(sys.argv[1])), sys.argv[2]
os.makedirs(out, exist_ok=True)
pipe = KPipeline(lang_code='h', repo_id='hexgrad/Kokoro-82M')
for k, l in lines.items():
    f = os.path.join(out, k + '.mp3')
    if os.path.exists(f): continue
    a = np.concatenate([np.asarray(r.audio) for r in pipe(l['hi'], voice=l['voice'], speed=1.02)])
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', '24000', '-ac', '1', '-i', '-', '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '40k', f],
                   input=np.asarray(a, dtype=np.float32).tobytes(), check=True)
