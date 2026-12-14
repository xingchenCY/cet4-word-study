"""Generate the site's dictionary-based US English IPA and MP3s.

Requires cmudict, numpy, onnxruntime and lameenc. Pass a Kokoro v1.0 ONNX
model, its config.json, and the matching voices-v1.0.bin voice archive.
"""

import argparse
from concurrent.futures import ProcessPoolExecutor
import json
import os
from pathlib import Path
import re
import tempfile
import time

import lameenc
import numpy as np
import onnxruntime as ort

from pronunciation_rows import build_row


ROOT = Path(__file__).resolve().parents[1]
VOICE = "af_heart"
SAMPLE_RATE = 24_000


def load_model(model_path, config_path, voices_path):
    global model, vocab, voice
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    model = ort.InferenceSession(model_path, options, providers=["CPUExecutionProvider"])
    vocab = json.loads(Path(config_path).read_text(encoding="utf-8"))["vocab"]
    with np.load(voices_path) as archive:
        voice = archive[VOICE]


def generate_clip(item):
    output, phonemes = item
    ids = [vocab[symbol] for symbol in phonemes]
    samples = model.run(None, {
        "tokens": np.array([[0, *ids, 0]], dtype=np.int64),
        "style": voice[len(ids) - 1],
        "speed": np.ones(1, dtype=np.float32),
    })[0].reshape(-1)
    if not np.isfinite(samples).all():
        raise ValueError(f"Invalid samples for {output.name}")
    peak = float(np.max(np.abs(samples)))
    if peak < 0.01:
        raise ValueError(f"Silent clip for {output.name}")
    active = np.flatnonzero(np.abs(samples) > peak * 0.012)
    samples = samples[max(0, active[0] - 384):active[-1] + 1_800]
    pcm = (samples * (0.86 * 32_767 / peak)).astype("<i2")
    encoder = lameenc.Encoder()
    encoder.set_bit_rate(40)
    encoder.set_in_sample_rate(SAMPLE_RATE)
    encoder.set_channels(1)
    encoder.set_quality(2)
    encoded = encoder.encode(pcm.tobytes()) + encoder.flush()
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=output.parent, prefix=output.stem + ".", suffix=".tmp", delete=False) as file:
            temporary = Path(file.name)
            file.write(encoded)
        for attempt in range(5):
            try:
                os.replace(temporary, output)
                break
            except PermissionError:
                if attempt == 4:
                    raise
                time.sleep(0.1 * (attempt + 1))
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model")
    parser.add_argument("config")
    parser.add_argument("voices")
    parser.add_argument("--jobs", type=int, default=4)
    args = parser.parse_args()
    pronunciations = {}
    clips = []
    audio = ROOT / "audio"
    variants = audio / "variants"
    variants.mkdir(exist_ok=True)
    for clip in sorted(audio.glob("w-*.mp3")):
        word = clip.stem[2:]
        if not re.fullmatch(r"[a-z0-9][a-z0-9.-]*", word):
            raise ValueError(f"Unexpected spelling {word!r}")
        rows = build_row(word)
        pronunciations[word] = [[row["ipa"], row["label"]] if "label" in row else [row["ipa"]] for row in rows]
        for index, row in enumerate(rows):
            output = variants / clip.name if index else clip
            clips.append((output, row["phonemes"]))
    print(f"Generating {len(clips)} clips for {len(pronunciations)} spellings", flush=True)
    with ProcessPoolExecutor(max_workers=args.jobs, initializer=load_model,
                             initargs=(args.model, args.config, args.voices)) as executor:
        for number, _ in enumerate(executor.map(generate_clip, clips, chunksize=12), 1):
            if number % 256 == 0 or number == len(clips):
                print(f"{number}/{len(clips)} clips", flush=True)
    data = json.dumps(pronunciations, ensure_ascii=False, separators=(",", ":"))
    (ROOT / "pronunciations.js").write_text("window.CET4_PRONUNCIATIONS = " + data + ";\n", encoding="utf-8")


if __name__ == "__main__":
    main()
