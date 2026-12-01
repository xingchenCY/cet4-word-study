(() => {
  const synth = window.speechSynthesis;
  let speaking = null;

  if (synth) synth.getVoices();

  function play(word, onError) {
    if (!synth || !window.SpeechSynthesisUtterance) {
      onError();
      return;
    }

    if (speaking) {
      speaking = null;
      synth.cancel();
    }
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = "en-US";
    utterance.rate = 0.9;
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

  window.wordAudio = { play };
})();
