// Decode one sheet at a time on mobile. Only the occupied pixels are retained.
function packSoldier(img, book, canvas) {
  const [dx, dy, w, h] = book.crop;
  canvas.width = 6 * w;
  canvas.height = Math.ceil(book.rects.length / 6) * h;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < book.rects.length; i++) {
    const [x, y, fw, fh] = book.rects[i];
    const sx = x + fw / 2 + dx,
      sy = y + fh / 2 + dy;
    if (sx < x || sy < y || sx + w > x + fw || sy + h > y + fh) throw Error('Invalid pose bounds');
    ctx.drawImage(img, sx, sy, w, h, (i % 6) * w, Math.floor(i / 6) * h, w, h);
  }
  return canvas;
}
