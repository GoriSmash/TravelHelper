// Pack a whole trip into a link so it can be opened on another device.
// The data rides in the URL fragment (after #), which browsers never send to
// the web server, so the trip doesn't pass through GitHub or anywhere else.

const PREFIX_DEFLATE = 'z';
const PREFIX_PLAIN = 'j';

function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const canCompress = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

export async function encodeTrip(trip) {
  const { id, ...rest } = trip; // the receiving device assigns its own id
  const bytes = new TextEncoder().encode(JSON.stringify(rest));
  if (canCompress()) return PREFIX_DEFLATE + toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw')));
  return PREFIX_PLAIN + toBase64Url(bytes);
}

export async function decodeTrip(code) {
  const kind = code[0];
  let bytes = fromBase64Url(code.slice(1));
  if (kind === PREFIX_DEFLATE) {
    if (!canCompress()) throw new Error('This browser is too old to open trip links. Update it, or import an exported file instead.');
    bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
  } else if (kind !== PREFIX_PLAIN) {
    throw new Error('This trip link is not valid.');
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export async function tripLink(trip) {
  return `${location.origin}${location.pathname}#/import/${await encodeTrip(trip)}`;
}
