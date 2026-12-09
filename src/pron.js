/* 발음 재생: 미리 녹음한 단어 발음(VOCAB_AUDIO)을 Web Audio로 정확히 잘라 재생.
   녹음이 없는 말(문장·한국어 뜻)은 기기 음성을 쓰되, 장난용 음성은 빼고 자연스러운 음성을 고른다. */
const Pron = (() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, buf = null, loading = null, cur = null;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}   /* 아이폰 무음 스위치가 켜져도 들리게 */
  const has = w => typeof VOCAB_AUDIO !== 'undefined' && !!VOCAB_AUDIO.at[w];
  function unlock(){ if (!AC) return; if (!ctx) ctx = new AC(); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); }   /* 탭할 때 바로 부른다 */
  function load(){
    if (buf) return Promise.resolve(buf);
    if (!loading) loading = (async () => {
      unlock(); const bin = atob(VOCAB_AUDIO.src.split(',')[1]); const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      buf = await new Promise((res, rej) => ctx.decodeAudioData(u8.buffer, res, rej)); return buf;
    })().catch(e => { loading = null; throw e; });
    return loading;
  }
  function stop(){ try { if (cur) { cur.onended = null; cur.stop(); } } catch (e) {} cur = null; }
  /* 단어 재생. 끝나면 done(). 녹음이 없거나 실패하면 false → 기기 음성으로 */
  async function play(word, done){
    if (!has(word) || !AC) return false;
    unlock();
    try {
      await load(); stop();
      const [t, d] = VOCAB_AUDIO.at[word], s = ctx.createBufferSource();
      s.buffer = buf; s.connect(ctx.destination);
      let fired = false; const fin = () => { if (!fired) { fired = true; if (done) done(); } };
      s.onended = fin; setTimeout(fin, (d + 1.5) * 1000);
      s.start(0, t, d); cur = s; return true;
    } catch (e) { return false; }
  }
  /* 기기 음성: 자연스러운 음성 우선, 장난용(Albert, Bubbles, Zarvox 등) 제외 */
  const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|deranged|hysterical|pipe organ|junior|ralph|fred|kathy|grandma|grandpa|rocko|shelley|flo|eddy|reed|sandy/i;
  const GOOD = [/premium|enhanced|neural|natural|online/i, /siri/i, /samantha|ava|allison|susan|zoe|nicky|evan|tom|aaron|alex|joelle|noelle/i, /google us english|google english/i, /aria|jenny|guy|michelle/i];
  const KO_GOOD = [/premium|enhanced|neural|natural|online/i, /yuna|sora|jian|minsu|suhyun|google 한국/i];
  function bestVoice(lang){
    const synth = window.speechSynthesis; if (!synth) return null;
    const vs = synth.getVoices().filter(v => v.lang.replace('_', '-').toLowerCase().startsWith(lang) && !NOVELTY.test(v.name));
    if (!vs.length) return null;
    const pref = lang === 'ko' ? KO_GOOD : GOOD, us = lang === 'en' ? vs.filter(v => /us/i.test(v.lang)) : vs, pool = us.length ? us : vs;
    for (const re of pref) { const v = pool.find(x => re.test(x.name)); if (v) return v; }
    return pool.find(v => v.localService) || pool[0];
  }
  return { has, play, stop, unlock, load, bestVoice };
})();
