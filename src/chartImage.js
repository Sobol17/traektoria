function wrapText(context, text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (line && context.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  return [...lines, line];
}

export async function copyChartImage(chart, { title, caption, legend, theme }) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    throw new Error('Image clipboard is unavailable');
  }

  const scale = 2;
  const plot = chart.renderToCanvas({ pixelRatio: scale, backgroundColor: '#ffffff' });
  const padding = 22;
  const width = Math.ceil(plot.width / scale) + padding * 2;
  const innerWidth = width - padding * 2;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  const titleFont = '600 22px ' + theme.font;
  const labelFont = '14px ' + theme.font;
  context.font = titleFont;
  const titleLines = wrapText(context, title, innerWidth);
  context.font = labelFont;
  const captionLines = wrapText(context, caption, innerWidth);
  let x = padding;
  let y = padding + titleLines.length * 28;
  const labels = legend.map(item => {
    const itemWidth = Math.min(innerWidth, 27 + context.measureText(item.label).width);
    if (x + itemWidth > width - padding) {
      x = padding;
      y += 22;
    }
    const label = { ...item, x, y };
    x += itemWidth + 18;
    return label;
  });
  const plotTop = y + (labels.length ? 28 : 8);
  const captionTop = plotTop + plot.height / scale + 8;
  canvas.width = width * scale;
  canvas.height = Math.ceil(captionTop + captionLines.length * 20 + padding) * scale;
  context.scale(scale, scale);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, canvas.height / scale);
  context.textBaseline = 'top';
  context.fillStyle = theme.ink;
  context.font = titleFont;
  titleLines.forEach((line, i) => context.fillText(line, padding, padding + 28 * i, innerWidth));
  context.font = labelFont;
  for (const item of labels) {
    context.strokeStyle = item.color;
    context.lineWidth = 2;
    context.setLineDash({ dashed: [5, 3], dotted: [2, 3] }[item.style] ?? []);
    context.beginPath();
    context.moveTo(item.x, item.y + 8);
    context.lineTo(item.x + 19, item.y + 8);
    context.stroke();
    context.fillText(item.label, item.x + 27, item.y, width - padding - item.x - 27);
  }
  context.drawImage(plot, padding, plotTop, plot.width / scale, plot.height / scale);
  context.fillStyle = theme.muted;
  context.textAlign = 'center';
  captionLines.forEach((line, i) => context.fillText(line, width / 2, captionTop + 20 * i, innerWidth));

  // Pass the PNG promise directly to write while the click still grants clipboard access.
  const png = new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG encoding failed')), 'image/png');
  });
  await Promise.all([navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]), png]);
}
