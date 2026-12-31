import { ALL_FORMATS, BlobSource, Input, type InputAudioTrack, type InputVideoTrack } from 'mediabunny';

export function openMedia(file: Blob): Input {
  return new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
}

export interface OpenedVideo {
  video: InputVideoTrack;
  audio: InputAudioTrack | null;
  start: number;
  duration: number;
}

export async function openVideo(input: Input): Promise<OpenedVideo> {
  const video = await input.getPrimaryVideoTrack();
  if (!video) throw new Error('No video track in this file.');
  if (!(await video.canDecode())) {
    throw new Error(`This browser cannot decode ${await video.getCodecParameterString()}.`);
  }
  // Newer iPhones add a spatial audio track that browsers cannot read, so take the first readable one.
  let audio: InputAudioTrack | null = null;
  for (const track of await input.getAudioTracks()) {
    if (await track.canDecode()) { audio = track; break; }
  }
  const start = await video.getFirstTimestamp();
  return { video, audio, start, duration: (await video.computeDuration()) - start };
}
