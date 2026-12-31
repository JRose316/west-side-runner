// Google's "encoded polyline" format, with 6 decimals
export function decode(text) {
  const points = []; let i = 0, lat = 0, lon = 0;
  const number = () => { let shift = 0, value = 0, byte; do { byte = text.charCodeAt(i++) - 63; value |= (byte & 31) << shift; shift += 5; } while (byte >= 32); return value & 1 ? ~(value >> 1) : value >> 1; };
  while (i < text.length) { lat += number(); lon += number(); points.push([lat / 1e6, lon / 1e6]); }
  return points;
}

export function encode(points) {
  let text = "", lat = 0, lon = 0;
  const add = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { text += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } text += String.fromCharCode(v + 63); };
  for (const [a, b] of points) { const y = Math.round(a * 1e6), x = Math.round(b * 1e6); add(y - lat); add(x - lon); lat = y; lon = x; }
  return text;
}
