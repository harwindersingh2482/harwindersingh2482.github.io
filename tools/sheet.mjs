// node tools/sheet.mjs out.png cols width file...
import sharp from 'sharp';
const [out, cols, width, ...files] = process.argv.slice(2);
const w = +width, tiles = await Promise.all(files.map((f) => sharp(f).resize(w).flatten({ background: '#e5a91f' }).png().toBuffer({ resolveWithObject: true })));
const h = Math.max(...tiles.map((t) => t.info.height)), c = +cols, rows = Math.ceil(files.length / c);
await sharp({ create: { width: c * w + (c - 1) * 6, height: rows * h + (rows - 1) * 6, channels: 3, background: '#888' } })
  .composite(tiles.map((t, i) => ({ input: t.data, left: (i % c) * (w + 6), top: Math.floor(i / c) * (h + 6) }))).png().toFile(out);
