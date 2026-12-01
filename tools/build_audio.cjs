const { execFile } = require("node:child_process");
const { mkdir, readFile, stat } = require("node:fs/promises");
const path = require("node:path");
const { promisify } = require("node:util");
const vm = require("node:vm");

const run = promisify(execFile);
const root = path.resolve(__dirname, "..");
const spoken = new Map([["b.c.", "B C"], ["i.e.", "I E"], ["p.m.", "P M"]]);

async function build() {
  const context = vm.createContext({ window: {} });
  for (const file of ["vocabulary.js", "common-words.js", "similar-words.js"]) {
    const script = await readFile(path.join(root, file), "utf8");
    vm.runInContext(script, context, { filename: file });
  }

  const { CET4_WORDS, CET4_COMMON_WORDS, similarWords } = context.window;
  const words = [...new Set([
    ...CET4_WORDS.map(entry => entry.word.toLowerCase()),
    ...CET4_COMMON_WORDS.map(entry => entry.word.toLowerCase()),
    ...similarWords.supplementalSpellings
  ])];
  if (words.some(word => !/^[a-z0-9][a-z0-9.-]*$/.test(word))) {
    throw new Error("An audio spelling needs path and FFmpeg escaping");
  }

  await mkdir(path.join(root, "audio"), { recursive: true });
  const batchSize = 16;
  let next = 0;
  let completed = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < words.length) {
      const batch = words.slice(next, next + batchSize);
      next += batchSize;
      const args = ["-nostdin", "-v", "error", "-y", "-filter_complex_threads", "1"];
      const filters = batch.map((word, index) =>
        "flite=text=" + (spoken.get(word) ?? word) + ":voice=slt[a" + index + "]");
      args.push("-filter_complex", filters.join(";"));

      const files = batch.map(word => "audio/w-" + encodeURIComponent(word) + ".mp3");
      for (const [index, file] of files.entries()) {
        args.push("-map", "[a" + index + "]", "-c:a", "libmp3lame", "-b:a", "40k",
          "-ar", "24000", "-map_metadata", "-1", file);
      }
      await run("ffmpeg", args, { cwd: root, windowsHide: true });
      for (const file of files) {
        if ((await stat(path.join(root, file))).size < 500) {
          throw new Error("Missing or incomplete clip: " + file);
        }
      }
      completed += files.length;
      if (completed % 512 === 0 || completed === words.length) {
        console.log("Generated " + completed + " of " + words.length + " MP3 clips");
      }
    }
  }));
}

build().catch(error => {
  console.error(error.stderr || error.message);
  process.exitCode = 1;
});
