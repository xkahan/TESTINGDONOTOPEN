// Elementos de UI
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('file-input');
const fileInfo = document.getElementById('file-info');
const fileNameDisplay = document.getElementById('file-name-display');
const btnProcess = document.getElementById('btn-process');
const btnPlay = document.getElementById('btn-play');
const modeBtns = document.querySelectorAll('.mode-btn');
const statusText = document.getElementById('status-text');
const speedRange = document.getElementById('speed-range');
const speedVal = document.getElementById('speed-val');

// Variables Globales
window.audioContext = new (window.AudioContext || window.webkitAudioContext)();
window.audioBuffer = null;
window.audioMap = [];
window.selectedDifficulty = 'normal';
window.fallSpeed = 1.5;
window.currentFileName = '';
window.savedSongs = [];

// ─────────────────────────────────────────────
// CONFIG
const HOP_SIZE = 512;
const SAMPLE_RATE = 44100;
const HOP_SEC = HOP_SIZE / SAMPLE_RATE;

// ─────────────────────────────────────────────
// BPM DINÁMICO
function detectDynamicBPM(onset) {
    const peaks = [];

    ```
for (let i = 1; i < onset.length - 1; i++) {
    if (onset[i] > onset[i - 1] && onset[i] > onset[i + 1]) {
        peaks.push(i * HOP_SEC);
    }
}

const intervals = [];
for (let i = 1; i < peaks.length; i++) {
    intervals.push(peaks[i] - peaks[i - 1]);
}

const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
const bpm = 60 / avg;

return bpm;
```

}

// ─────────────────────────────────────────────
// MOTOR PRINCIPAL
async function detectBeats(buffer, difficulty) {

    ```
const data = buffer.getChannelData(0);
const N = Math.floor(data.length / HOP_SIZE);
const songDuration = buffer.duration;

const kRMS = new Float32Array(N);
const sRMS = new Float32Array(N);
const hRMS = new Float32Array(N);
const onset = new Float32Array(N);

// ANALISIS RMS
for (let i = 0; i < N; i++) {
    let sum = 0;
    const start = i * HOP_SIZE;

    for (let j = 0; j < HOP_SIZE; j++) {
        const v = data[start + j] || 0;
        sum += v * v;
    }

    const rms = Math.sqrt(sum / HOP_SIZE);
    onset[i] = rms;
}

// SUAVIZADO
const onsetSmooth = new Float32Array(N);
for (let i = 1; i < N - 1; i++) {
    onsetSmooth[i] = (
        onset[i - 1] +
        onset[i] +
        onset[i + 1]
    ) / 3;
}

// BPM dinámico
const dynamicBPM = detectDynamicBPM(onsetSmooth);

// Detectar drops
const drops = [];

for (let i = 20; i < N; i++) {
    const prev = onsetSmooth[i - 20];
    const curr = onsetSmooth[i];

    if (curr > prev * 1.8) {
        drops.push(i * HOP_SEC);
    }
}

// Detectar silencios
const sorted = Float32Array.from(onsetSmooth).sort();
const p50 = sorted[Math.floor(N * 0.5)];

const silences = [];

for (let i = 0; i < N; i++) {
    if (onsetSmooth[i] < p50 * 0.25) {
        silences.push(i * HOP_SEC);
    }
}

// SUBDIVISION SEGUN DIFICULTAD
const SUBDIV = {
    facil: 4,
    normal: 8,
    dificil: 12,
    inhumano: 16
}[difficulty] || 8;

const beatDur = 60 / dynamicBPM;
const stepDur = beatDur / SUBDIV;

const map = [];

for (let t = 0; t < songDuration; t += stepDur) {

    const nearSilence = silences.some(s => Math.abs(s - t) < 0.15);
    if (nearSilence) continue;

    let bestT = t;
    let bestVal = 0;

    const center = Math.round(t / HOP_SEC);

    for (let offset = -5; offset <= 5; offset++) {
        const i = center + offset;
        if (i < 0 || i >= N) continue;

        if (onsetSmooth[i] > bestVal) {
            bestVal = onsetSmooth[i];
            bestT = i * HOP_SEC;
        }
    }

    if (bestVal < p50 * 1.4) continue;

    const col = Math.floor(Math.random() * 4);

    map.push({
        time: bestT,
        col,
        active: true,
        scored: false
    });

    const isDrop = drops.some(d => Math.abs(d - bestT) < 0.4);

    if (isDrop && Math.random() < 0.35) {
        map.push({
            time: bestT,
            col: (col + 2) % 4,
            active: true,
            scored: false
        });
    }
}

return map.sort((a, b) => a.time - b.time);
```

}

// ─────────────────────────────────────────────
async function analyzeAudio(buffer, difficulty) {
    return await detectBeats(buffer, difficulty);
}

