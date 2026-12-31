import { VideoSampleSink, type InputVideoTrack, type VideoSample } from 'mediabunny';
import type { Fit } from '../core/geometry';
import type { Size } from '../core/model';
import { openMedia } from './open';

/**
 * iPhone HDR clips use HLG. Safari 26 draws their raw values onto a canvas as if they were
 * ordinary colours, and labels the frame as SDR, so the result looks grey and washed out.
 * Other browsers convert the colours first. Converting twice would be just as wrong, so
 * `checkHlg` decodes this tiny HLG clip, half pure red and half grey, and looks at what comes out.
 */
const HLG_TEST_CLIP =
  'AAAAHGZ0eXBpc29tAAACAGlzb21pc28ybXA0MQAAA6Ztb292AAAAbG12aGQAAAAAAAAAAAAAAAAAAAPoAAAAhgABAAABAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAC9XRyYWsAAABcdGtoZAAAAAMAAAAAAAAAAAAAAAEAAAAAAAAAhgAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAABQAAAAPAAAAAAACRlZHRzAAAAHGVsc3QAAAAAAAAAAQAAAIYAAAQAAAEAAAAAAm1tZGlhAAAAIG1kaGQAAAAAAAAAAAAAAAAAADwAAAAIAFXEAAAAAAAtaGRscgAAAAAAAAAAdmlkZQAAAAAAAAAAAAAAAFZpZGVvSGFuZGxlcgAAAAIYbWluZgAAABR2bWhkAAAAAQAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAB2HN0YmwAAAEQc3RzZAAAAAAAAAABAAABAGh2YzEAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAABQADwAEgAAABIAAAAAAAAAAEMTGF2YyBsaWJ4MjY1AAAAAAAAAAAAAAAAAAAAAAAAAAAY//8AAAB5aHZjQwECIAAAAJAAAAAAADzwAPz9+voAAA8DoAABABhAAQwB//8CIAAAAwCQAAADAAADADyVmAmhAAEALEIBAQIgAAADAJAAAAMAAAMAPKAKCA8TZZWaSTK5qEiQSCAAAAMAIAAAAwPBogABAAdEAcFytGJAAAAACmZpZWwBAAAAABNjb2xybmNseAAJABIACQAAAAAUYnRydAAAAAAAACWAAAAAAAAAABhzdHRzAAAAAAAAAAEAAAAEAAACAAAAABRzdHNzAAAAAAAAAAEAAAABAAAAEHNkdHAAAAAAIBAQGAAAADBjdHRzAAAAAAAAAAQAAAABAAAEAAAAAAEAAAgAAAAAAQAABAAAAAABAAAAAAAAABxzdHNjAAAAAAAAAAEAAAABAAAABAAAAAEAAAAkc3RzegAAAAAAAAAAAAAABAAAAE4AAAAcAAAAGwAAABsAAAAUc3RjbwAAAAAAAAABAAAD0gAAAD11ZHRhAAAANW1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAACGlsc3QAAAAIZnJlZQAAAKhtZGF0AAAABk4BkwESgAAAAEAoAa8ISF8g8PnuyLf/k9n9HFLJ6v5/K6lCL924hzpLofVOGdAqheSoZtgGh4bii36TDfWaPoCKgIcAAO0RwAa0AAAAGAIB0BlfhDGEBGmo+p3+9AxXSdNjf4cmIAAAABcCAeBEl+GEhGmojGiAkyv1fGEEdAB3QAAAABcAAeAk//osKSMtQIqllDfJPGWEzACPgA==';

export interface HlgCheck {
  /** True if the browser already turns HLG into normal colours when drawing. */
  browserConverts: boolean;
  /** How far each channel of a neutral grey is off. Safari's rounding adds a faint green. */
  tint: [number, number, number];
}

async function measureHlg(): Promise<HlgCheck> {
  const bytes = Uint8Array.from(atob(HLG_TEST_CLIP), (c) => c.charCodeAt(0));
  const input = openMedia(new Blob([bytes], { type: 'video/mp4' }));
  try {
    const track = await input.getPrimaryVideoTrack();
    const sample = track && (await new VideoSampleSink(track).getSample(0));
    if (!sample) throw new Error('The HDR colour check could not be decoded.');
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('This browser could not create a canvas.');
    sample.draw(context, 0, 0, 320, 240);
    sample.close();
    const [red = 0, green = 0] = context.getImageData(80, 120, 1, 1).data;
    const [r = 0, g = 0, b = 0] = context.getImageData(240, 120, 1, 1).data;
    const grey = 0.2627 * r + 0.678 * g + 0.0593 * b;
    return {
      // Converted red has almost no green in it. Raw HLG red has about a third.
      browserConverts: green < red * 0.2,
      tint: [(r - grey) / 255, (g - grey) / 255, (b - grey) / 255],
    };
  } finally {
    input.dispose();
  }
}

let hlgCheck: Promise<HlgCheck> | null = null;
export function checkHlg(): Promise<HlgCheck> {
  hlgCheck ??= measureHlg().catch((error: unknown) => { hlgCheck = null; throw error; });
  return hlgCheck;
}

const VERTEX = `#version 300 es
out vec2 at;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  at = vec2(corner.x, 1.0 - corner.y);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/** HLG and BT.2020 to sRGB, following BT.2100 with a 1000 nit screen and white at 203 nits (BT.2408). */
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at;
uniform sampler2D picture;
uniform vec3 tint;
out vec4 color;

vec3 hlgToScene(vec3 v) {
  vec3 low = v * v / 3.0;
  vec3 high = (exp((v - 0.55991073) / 0.17883277) + 0.28466892) / 12.0;
  return mix(low, high, step(0.5, v));
}
vec3 toSrgb(vec3 v) {
  return mix(12.92 * v, 1.055 * pow(v, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, v));
}
void main() {
  vec3 scene = hlgToScene(clamp(texture(picture, at).rgb - tint, 0.0, 1.0));
  float luma = dot(scene, vec3(0.2627, 0.6780, 0.0593));
  vec3 light = scene * pow(max(luma, 1e-6), 0.2) * (1000.0 / 203.0);
  light = max(mat3(
     1.6605, -0.1246, -0.0182,
    -0.5876,  1.1329, -0.1006,
    -0.0728, -0.0083,  1.1187) * light, 0.0);
  // Leave normal brightness alone and ease only the highlights into range, keeping their hue.
  float peak = max(light.r, max(light.g, light.b));
  if (peak > 0.8) light *= (0.8 + 0.2 * (1.0 - exp(-(peak - 0.8) / 0.2))) / peak;
  color = vec4(toSrgb(light), 1.0);
}`;

export interface FramePainter {
  /** A picture the size of its frame, holding the last frame painted. */
  readonly canvas: HTMLCanvasElement;
  paint(sample: VideoSample, fit: Fit): void;
  dispose(): void;
}

/**
 * Safari 26 ignores the source rectangle when drawing a video frame and squashes the whole
 * picture in. Drawing the full picture larger and letting the canvas cut it off works everywhere.
 */
function drawFitted(context: CanvasRenderingContext2D, sample: VideoSample, fit: Fit): void {
  context.save();
  context.transform(...fit.matrix);
  sample.draw(context, 0, 0, fit.width, fit.height);
  context.restore();
}

function makeCanvas(size: Size): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('This browser could not create a canvas.');
  context.imageSmoothingQuality = 'high';
  return [canvas, context];
}

export function createPlainPainter(size: Size): FramePainter {
  const [canvas, context] = makeCanvas(size);
  return {
    canvas,
    paint(sample, fit) { drawFitted(context, sample, fit); },
    dispose() { canvas.width = canvas.height = 0; },
  };
}

export function createHlgPainter(size: Size, tint: HlgCheck['tint']): FramePainter {
  const [raw, rawContext] = makeCanvas(size);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('This browser could not set up HDR conversion.');

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('This browser could not set up HDR conversion.');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`HDR conversion failed to start: ${gl.getProgramInfoLog(program)}`);
  }
  gl.useProgram(program);
  gl.uniform3f(gl.getUniformLocation(program, 'tint'), ...tint);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);

  return {
    canvas,
    paint(sample, fit) {
      drawFitted(rawContext, sample, fit);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, raw);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (gl.isContextLost()) throw new Error('The browser stopped the HDR conversion. Close other tabs and try again.');
    },
    dispose() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      raw.width = raw.height = 0;
    },
  };
}

/** Picks the right way to draw a clip's colours in this browser. */
export async function createPainter(video: InputVideoTrack, size: Size): Promise<{ painter: FramePainter; colour: string }> {
  // 'hlg' is missing from TypeScript's list of transfer names.
  const transfer: string | null | undefined = (await video.getColorSpace()).transfer;
  if (transfer === 'hlg') {
    const { browserConverts, tint } = await checkHlg();
    return browserConverts
      ? { painter: createPlainPainter(size), colour: 'HLG, converted by the browser' }
      : { painter: createHlgPainter(size, tint), colour: 'HLG, converted by the app' };
  }
  const hdr = await video.hasHighDynamicRange();
  return { painter: createPlainPainter(size), colour: hdr ? 'HDR of another type, not converted' : 'SDR' };
}
