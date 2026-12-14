function cross(a, b, c) {
  return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
}

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function perspectivePlan(corners, {ratio = null, maxSide = 1700} = {}) {
  if (corners.length !== 4 || corners.some(point => point.length !== 2 || !point.every(Number.isFinite))) {
    throw new Error('请按左上、右上、右下、左下顺序点满四角。');
  }
  if (corners.some((point, index) => cross(point, corners[(index + 1) % 4], corners[(index + 2) % 4]) <= 12)) {
    throw new Error('四点需要按顺时针围成完整纸面。请重新点选四角。');
  }
  const [a, b, c, d] = corners;
  const [dx1, dy1] = [b[0] - c[0], b[1] - c[1]];
  const [dx2, dy2] = [d[0] - c[0], d[1] - c[1]];
  const sx = a[0] - b[0] + c[0] - d[0], sy = a[1] - b[1] + c[1] - d[1];
  const denominator = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / denominator;
  const h = (dx1 * sy - sx * dy1) / denominator;
  if (Math.min(1 + g, 1 + h, 1 + g + h) < 1e-4) throw new Error('照片纸面倾斜过大，请重新选择四角。');
  const matrix = [
    b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0],
    b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1],
    g, h,
  ];
  let width = (distance(a, b) + distance(d, c)) / 2;
  let height = (distance(a, d) + distance(b, c)) / 2;
  if (Number.isFinite(ratio) && ratio >= .2 && ratio <= 5) {
    const area = width * height;
    width = Math.sqrt(area * ratio);
    height = area / width;
  }
  if (Math.min(width, height) < 12) throw new Error('所选四角范围太小，请框住整张图纸。');
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return {matrix, width: Math.max(2, Math.round(width * scale)), height: Math.max(2, Math.round(height * scale))};
}

export function mapPerspective(matrix, u, v) {
  const [a, b, c, d, e, f, g, h] = matrix;
  const divisor = g * u + h * v + 1;
  return [(a * u + b * v + c) / divisor, (d * u + e * v + f) / divisor];
}

export function rectifyRgba({data, width: sourceWidth, height: sourceHeight}, {matrix, width, height}) {
  const output = new Uint8ClampedArray(width * height * 4);
  const [a, b, c, d, e, f, g, h] = matrix;
  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const kx = b * v + c, ky = e * v + f, kd = h * v + 1;
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1), divisor = g * u + kd;
      const fx = Math.max(0, Math.min(sourceWidth - 1, (a * u + kx) / divisor));
      const fy = Math.max(0, Math.min(sourceHeight - 1, (d * u + ky) / divisor));
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const x1 = Math.min(x0 + 1, sourceWidth - 1), y1 = Math.min(y0 + 1, sourceHeight - 1);
      const dx = fx - x0, dy = fy - y0;
      const i0 = 4 * (y0 * sourceWidth + x0), i1 = 4 * (y0 * sourceWidth + x1);
      const i2 = 4 * (y1 * sourceWidth + x0), i3 = 4 * (y1 * sourceWidth + x1);
      const dest = 4 * (y * width + x);
      for (let channel = 0; channel < 4; channel++) {
        const top = data[i0 + channel] * (1 - dx) + data[i1 + channel] * dx;
        const bottom = data[i2 + channel] * (1 - dx) + data[i3 + channel] * dx;
        output[dest + channel] = top * (1 - dy) + bottom * dy;
      }
    }
  }
  return output;
}
