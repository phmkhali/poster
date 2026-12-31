import { AudioBufferSink, type InputAudioTrack } from 'mediabunny';

/**
 * Decodes one slide's worth of sound into a single buffer of exactly `duration` seconds.
 *
 * Every decoded chunk is written at its own timestamp, measured from the first video frame.
 * Joining chunks end to end instead would lose any gap or offset in the original and
 * put the sound out of sync.
 */
export async function decodeSlideAudio(
  track: InputAudioTrack,
  videoStart: number,
  duration: number,
): Promise<AudioBuffer> {
  const sampleRate = await track.getSampleRate();
  const channels = await track.getNumberOfChannels();
  const length = Math.round(duration * sampleRate);
  const mix = new AudioBuffer({ length, numberOfChannels: channels, sampleRate });

  const sink = new AudioBufferSink(track);
  for await (const { buffer, timestamp } of sink.buffers(videoStart, videoStart + duration)) {
    const start = Math.round((timestamp - videoStart) * sampleRate);
    const skip = Math.max(0, -start);
    const at = Math.max(0, start);
    const count = Math.min(buffer.length - skip, length - at);
    if (count <= 0) continue;
    for (let c = 0; c < channels; c++) {
      const from = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1));
      mix.copyToChannel(from.subarray(skip, skip + count), c, at);
    }
  }

  const standard = channels <= 2 && (sampleRate === 44100 || sampleRate === 48000);
  if (standard) return mix;

  // Surround or unusual sample rates: convert once, over the whole buffer, to avoid clicks.
  const offline = new OfflineAudioContext(2, Math.round(duration * 48000), 48000);
  const node = offline.createBufferSource();
  node.buffer = mix;
  node.connect(offline.destination);
  node.start();
  return offline.startRendering();
}
