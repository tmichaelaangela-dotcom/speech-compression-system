const audioFileInput = document.getElementById('audioFile');
const compressBtn = document.getElementById('compressBtn');
const originalAudio = document.getElementById('originalAudio');
const compressedAudio = document.getElementById('compressedAudio');
const originalSize = document.getElementById('originalSize');
const compressedSize = document.getElementById('compressedSize');

let audioBuffer = null;
let originalBlob = null;

// Load audio file
audioFileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    originalBlob = file;
    originalSize.textContent = `Original Size: ${(file.size / 1024).toFixed(2)} KB`;

    const arrayBuffer = await file.arrayBuffer();
    const audioContext = new AudioContext();
    audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

    // Set original audio source
    const originalUrl = URL.createObjectURL(file);
    originalAudio.src = originalUrl;
});

// Compress audio (simple downsampling to 16kHz mono)
compressBtn.addEventListener('click', async () => {
    if (!audioBuffer) {
        alert('Please upload an audio file first.');
        return;
    }

    const audioContext = new AudioContext();
    const offlineContext = new OfflineAudioContext(1, audioBuffer.duration * 16000, 16000); // Mono, 16kHz

    const source = offlineContext.createBufferSource();
    source.buffer = audioBuffer;

    // Convert to mono if stereo
    const monoBuffer = offlineContext.createBuffer(1, audioBuffer.length, audioBuffer.sampleRate);
    for (let i = 0; i < audioBuffer.numberOfChannels; i++) {
        const channelData = audioBuffer.getChannelData(i);
        const monoData = monoBuffer.getChannelData(0);
        for (let j = 0; j < channelData.length; j++) {
            monoData[j] += channelData[j] / audioBuffer.numberOfChannels;
        }
    }

    source.buffer = monoBuffer;
    source.connect(offlineContext.destination);
    source.start();

    const renderedBuffer = await offlineContext.startRendering();

    // Convert to WAV blob (basic WAV export)
    const wavBlob = bufferToWave(renderedBuffer, renderedBuffer.length);
    compressedSize.textContent = `Compressed Size: ${(wavBlob.size / 1024).toFixed(2)} KB`;

    // Set compressed audio source
    const compressedUrl = URL.createObjectURL(wavBlob);
    compressedAudio.src = compressedUrl;
});

// Function to convert AudioBuffer to WAV Blob
function bufferToWave(abuffer, len) {
    const numOfChan = abuffer.numberOfChannels;
    const length = len * numOfChan * 2 + 44;
    const buffer = new ArrayBuffer(length);
    const view = new DataView(buffer);
    const channels = [];
    let offset = 0;
    let pos = 0;

    // Write WAV header
    const setUint16 = (data) => {
        view.setUint16(pos, data, true);
        pos += 2;
    };
    const setUint32 = (data) => {
        view.setUint32(pos, data, true);
        pos += 4;
    };

    setUint32(0x52494646); // "RIFF"
    setUint32(length - 8); // file length - 8
    setUint32(0x57415645); // "WAVE"

    setUint32(0x666d7420); // "fmt " chunk
    setUint32(16); // length = 16
    setUint16(1); // PCM (uncompressed)
    setUint16(numOfChan);
    setUint32(abuffer.sampleRate);
    setUint32(abuffer.sampleRate * 2 * numOfChan); // avg. bytes/sec
    setUint16(numOfChan * 2); // block-align
    setUint16(16); // 16-bit

    setUint32(0x64617461); // "data" - chunk
    setUint32(length - pos - 4); // chunk length

    // Write interleaved data
    for (let i = 0; i < abuffer.numberOfChannels; i++) {
        channels.push(abuffer.getChannelData(i));
    }

    while (pos < length) {
        for (let i = 0; i < numOfChan; i++) {
            const sample = Math.max(-1, Math.min(1, channels[i][offset])); // clamp
            view.setInt16(pos, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
            pos += 2;
        }
        offset++;
    }

    return new Blob([buffer], { type: 'audio/wav' });
}