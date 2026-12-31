import { canEncodeAudio, canEncodeVideo, type Input } from 'mediabunny';
import { openMedia } from './export';
import { SLIDE } from './geometry';

export interface Run {
  number: number;
  lines: string[];
  shares: string[];
  checks: string[];
}

const KEY = 'poster-export-test';

/** Kept between visits, because iOS may unload the page while Photos or Instagram is open. */
export function loadRuns(): Run[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? (saved as Run[]) : [];
  } catch {
    return [];
  }
}

export function saveRuns(runs: Run[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(runs)); } catch { /* The report still shows on screen. */ }
}

const megabytes = (bytes: number) => `${(bytes / 1_000_000).toFixed(2)} MB`;

/** Describes a video by reading the file itself, not by trusting its name. */
export async function describeVideo(file: File): Promise<string> {
  const input = openMedia(file);
  try {
    return await describeInput(file, input);
  } finally {
    input.dispose();
  }
}

async function describeInput(file: File, input: Input): Promise<string> {
  const parts = [file.type || 'no type', megabytes(file.size)];
  const video = await input.getPrimaryVideoTrack();
  if (video) {
    const color = await video.getColorSpace();
    const stats = await video.computePacketStats();
    const seconds = (await video.computeDuration()) - (await video.getFirstTimestamp());
    parts.push(
      `${await video.getCodecParameterString()}`,
      `${await video.getDisplayWidth()}×${await video.getDisplayHeight()} rotation ${await video.getRotation()}`,
      `${seconds.toFixed(3)} s at ${stats.averagePacketRate.toFixed(2)} fps`,
      `colour ${color.primaries ?? '?'}/${color.transfer ?? '?'}/${color.matrix ?? '?'} ${color.fullRange ? 'full' : 'limited'} range`,
      (await video.hasHighDynamicRange()) ? 'HDR' : 'SDR',
    );
  } else {
    parts.push('no video track');
  }
  const tracks = await input.getAudioTracks();
  if (tracks.length === 0) parts.push('no audio');
  for (const track of tracks) {
    const readable = (await track.canDecode()) ? '' : ' (unreadable here)';
    const seconds = (await track.computeDuration()) - (await track.getFirstTimestamp());
    parts.push(
      `audio ${await track.getCodecParameterString() ?? 'unknown'} ${await track.getSampleRate()} Hz ` +
      `${await track.getNumberOfChannels()} ch ${seconds.toFixed(3)} s from ${(await track.getFirstTimestamp()).toFixed(3)}${readable}`,
    );
  }
  return parts.join(', ');
}

export function describeSharing(video: File, photo: File): string {
  const test = (files: File[]) => {
    if (typeof navigator.canShare !== 'function') return 'no';
    return navigator.canShare({ files }) ? 'yes' : 'no';
  };
  return `Can share: both ${test([video, photo])}, video ${test([video])}, photo ${test([photo])}`;
}

export async function describeDevice(): Promise<string[]> {
  const h264 = 'VideoEncoder' in window && (await canEncodeVideo('avc', SLIDE));
  const aac = 'AudioEncoder' in window && (await canEncodeAudio('aac'));
  const app = matchMedia('(display-mode: standalone)').matches ? 'Home Screen app' : 'browser tab';
  return [
    navigator.userAgent,
    `${app}, secure ${isSecureContext}, H.264 encoder ${h264 ? 'yes' : 'no'}, AAC encoder ${aac ? 'yes' : 'no'}`,
  ];
}

export function formatReport(device: string[], runs: Run[]): string {
  const blocks = runs.map((run) => [
    `Export ${run.number}`,
    ...run.lines,
    ...run.shares,
    `Ticked: ${run.checks.length ? run.checks.join(', ') : 'nothing yet'}`,
  ].join('\n'));
  return ['POSTer export test', ...device, '', blocks.join('\n\n') || 'No exports yet.'].join('\n');
}
