// يولّد أيقونات التطبيق من شعار أثر: node scripts/icons.mjs
import sharp from "sharp";
const mark = (s) => `<g transform="translate(${(1 - s) * 50} ${(1 - s) * 50 + 2}) scale(${s})"><path d="M18 68Q50 98 82 68" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><circle cx="30" cy="51" r="5.5" fill="#fff"/><circle cx="50" cy="39" r="7.5" fill="#fff"/><circle cx="72" cy="21" r="9.5" fill="#C9A24B"/></g>`;
const bg = `<defs><radialGradient id="g" cx="78%" cy="0%" r="120%"><stop offset="0" stop-color="#2452A0"/><stop offset=".34" stop-color="#143266"/><stop offset=".72" stop-color="#0A1A33"/><stop offset="1" stop-color="#070C16"/></radialGradient><radialGradient id="s" cx="30%" cy="8%" r="50%"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="100" height="100" fill="url(#g)"/><rect width="100" height="100" fill="url(#s)"/>`;
const svg = (scale, round) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${round ? `<clipPath id="c"><rect width="100" height="100" rx="22"/></clipPath><g clip-path="url(#c)">${bg}</g>` : bg}${mark(scale)}</svg>`);
const out = [["icon-32.png", 32, 0.86, true], ["icon-180.png", 180, 0.72, false], ["icon-192.png", 192, 0.72, false], ["icon-512.png", 512, 0.72, false], ["icon-512-maskable.png", 512, 0.56, false]];
for (const [n, size, s, r] of out) await sharp(svg(s, r)).resize(size, size).png().toFile(`public/icons/${n}`);
console.log("done");
