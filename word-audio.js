(() => {
  const pronunciationRate = 0.8;
  const player = new Audio();
  const preloaded = new Set();
  player.defaultPlaybackRate = pronunciationRate;
  player.playbackRate = pronunciationRate;
  const synth = window.speechSynthesis;
  let speaking = null;
  let latestClick = 0;

  if (synth) synth.getVoices();

  function preload(word, variant) {
    const folder = variant ? "audio/variants/" : "audio/";
    const url = folder + "w-" + encodeURIComponent(word.toLowerCase()) + ".mp3?v=4";
    if (preloaded.has(url) || typeof fetch !== "function") return;
    preloaded.add(url);
    fetch(url, { cache: "force-cache" }).then(response => {
      if (!response.ok) throw new Error("Audio unavailable");
      return response.arrayBuffer();
    }).catch(() => preloaded.delete(url));
  }

  function playWithDeviceVoice(word, onError) {
    if (!synth || !window.SpeechSynthesisUtterance) {
      onError();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = "en-US";
    utterance.rate = pronunciationRate;
    const localEnglish = synth.getVoices().filter(voice => voice.localService && /^en(?:-|$)/i.test(voice.lang));
    const voice = localEnglish.find(voice => voice.lang === "en-US") || localEnglish[0];
    if (voice) utterance.voice = voice;
    utterance.onend = () => {
      if (speaking === utterance) speaking = null;
    };
    utterance.onerror = () => {
      if (speaking !== utterance) return;
      speaking = null;
      onError();
    };
    speaking = utterance;
    synth.speak(utterance);
  }

  function play(word, onError, variant) {
    const click = ++latestClick;
    if (speaking) {
      speaking = null;
      synth.cancel();
    }

    const folder = variant ? "audio/variants/" : "audio/";
    player.src = folder + "w-" + encodeURIComponent(word.toLowerCase()) + ".mp3?v=4";
    player.play().catch(() => {
      if (click !== latestClick) return;
      if (variant) onError();
      else playWithDeviceVoice(word, onError);
    });
  }

  window.wordAudio = { play, preload };
})();
