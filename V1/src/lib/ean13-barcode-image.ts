import bwipjs from "bwip-js/node";
import sharp from "sharp";

/** Uniform-height bars (no extended EAN guards): `includetext` would trigger mixed bar heights in BWIPP. */
const BAR_SCALE = 3;
const BAR_HEIGHT = 14;
const INNER_W = 300;
const PAD_SIDE = 20;
const PAD_TOP = 72;
const TEXT_GAP = 14;
const TEXT_SIZE = 17;
const PAD_BOTTOM = 88;
const BORDER_W = 1;

function escapeXmlText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * EAN-13 label: uniform bar height, centered monospace digits, white field, thin black border (reference layout).
 */
export async function renderEan13LabelPng(ean: string): Promise<Buffer> {
  let barBuf = await bwipjs.toBuffer({
    bcid: "ean13",
    text: ean,
    scale: BAR_SCALE,
    height: BAR_HEIGHT,
    includetext: false,
    backgroundcolor: "ffffff",
  });

  const maxBarW = INNER_W - 2 * PAD_SIDE;
  let barMeta = await sharp(barBuf).metadata();
  let barW = barMeta.width ?? 0;
  const barH = barMeta.height ?? 0;
  if (barW > maxBarW && barW > 0) {
    barBuf = await sharp(barBuf).resize({ width: maxBarW }).png().toBuffer();
    barMeta = await sharp(barBuf).metadata();
    barW = barMeta.width ?? maxBarW;
  }

  const textRowH = TEXT_SIZE + 10;
  const innerH = PAD_TOP + barH + TEXT_GAP + textRowH + PAD_BOTTOM;
  const outerW = INNER_W + 2 * BORDER_W;
  const outerH = innerH + 2 * BORDER_W;

  const barLeft = Math.max(PAD_SIDE, Math.floor((INNER_W - barW) / 2));

  const textSvg = Buffer.from(
    `<svg width="${INNER_W}" height="${textRowH}" xmlns="http://www.w3.org/2000/svg">
      <text x="50%" y="2" dominant-baseline="hanging" text-anchor="middle"
        font-family="Consolas, &quot;Courier New&quot;, ui-monospace, monospace" font-size="${TEXT_SIZE}"
        font-variant-numeric="tabular-nums" fill="#0f172a" letter-spacing="0.14em">${escapeXmlText(ean)}</text>
    </svg>`,
    "utf8",
  );
  const textPng = await sharp(textSvg).png().toBuffer();

  const inner = await sharp({
    create: {
      width: INNER_W,
      height: innerH,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  })
    .composite([
      { input: barBuf, left: barLeft, top: PAD_TOP },
      {
        input: textPng,
        left: 0,
        top: PAD_TOP + barH + TEXT_GAP,
      },
    ])
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: outerW,
      height: outerH,
      channels: 3,
      background: { r: 0, g: 0, b: 0 },
    },
  })
    .composite([{ input: inner, left: BORDER_W, top: BORDER_W }])
    .png()
    .toBuffer();
}
