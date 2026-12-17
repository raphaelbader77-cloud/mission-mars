import film from "../../content/cinematics.json";
import { art, btn, esc } from "./ui-kit.js";

export const welcomeFrame = film.intro.length - 1;
export const milestones = film.milestones;

export function cinematic(state, frame, milestone, replaying) {
  const scene = milestone ? milestones[milestone] : film.intro[frame];
  const welcome = !milestone && frame === welcomeFrame;
  const last = welcome || milestone;
  const next = replaying && last ? "Return" : milestone ? "Continue transmission" : welcome ? "Open workstation" : "Next";
  return `<section class="film framed eng-film" aria-label="Flight transmission">
    <div class="film-image ${welcome ? "nova-link" : ""}"><img src="${art(scene.art)}" width="512" height="288" alt="${esc(scene.alt)}"></div>
    <div class="film-copy"><p id="frame-title" tabindex="-1">${esc(scene.text.replace("{count}", state.completed))}</p>
    <div class="film-controls"><div class="buttons">${!milestone && frame ? btn("film-back","Back","secondary") : ""}${btn("film-next",next,"primary")}${!milestone && !welcome ? btn("film-skip","Skip Intro","linkbutton") : ""}</div>
    <label>Music <input class="score-volume" aria-label="Music volume" type="range" min="0" max="100" value="${state.volume}"></label></div></div></section>`;
}

// One quiet, looping four-chord progression. Closing the context stops every voice.
let audio, master;
export function score(playing, volume, finale = false) {
  if (!playing || !volume || !window.AudioContext) {
    audio?.close().catch(() => {});
    audio = master = null;
    return;
  }
  if (!audio) {
    try {
      audio = new AudioContext();
      master = audio.createGain();
      master.gain.value = 0;
      master.connect(audio.destination);
      const chords = [[98, 87.31, 110, 98], [146.83, 130.81, 164.81, 146.83], [246.94, 220, 261.63, 196]];
      // A rising upper line and sustained bass over the original theme for the last transmission.
      if (finale) chords.push([49,43.655,55,49],[293.66,349.23,440,392],[392,440,523.25,587.33]);
      // Build one seamless 32-second control signal shared in length by all voices.
      for (const notes of chords) {
        const osc = audio.createOscillator();
        const pitch = audio.createBuffer(1, 3200, 8000);
        const values = pitch.getChannelData(0);
        notes.forEach((hz, i) => values.fill(hz, i * 800, (i + 1) * 800));
        const control = audio.createBufferSource();
        control.buffer = pitch;
        control.loop = true;
        control.playbackRate.value = 0.0125;
        osc.frequency.value = 0;
        control.connect(osc.frequency);
        if (finale) {
          const swell = audio.createGain();
          swell.gain.value = 0.16;
          swell.gain.linearRampToValueAtTime(0.72, audio.currentTime + 12);
          osc.connect(swell).connect(master);
        } else osc.connect(master);
        osc.start();
        control.start();
      }
    } catch {
      score(false, 0);
      return;
    }
  }
  audio.resume().catch(() => {});
  master.gain.setTargetAtTime(volume / 100 * 0.024, audio.currentTime, 0.08);
}
