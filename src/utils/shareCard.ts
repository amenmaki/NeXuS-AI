/**
 * Renders a sleek shareable NeXuS Session Card (PNG) on an offscreen Canvas
 * supporting either a text AI answer or a generated image + prompt.
 */

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length >= maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line) {
    const remaining = words.join(' ').length > lines.join(' ').length + line.length + 1;
    lines.push(remaining && lines.length === maxLines - 1 ? `${line.slice(0, -1)}…` : line);
  }
  return lines;
}

export async function exportNexusShareCard(options: {
  title?: string;
  bodyText: string;
  imageDataUrl?: string;
  subtitle?: string;
}): Promise<boolean> {
  try {
    const w = 1200;
    const h = options.imageDataUrl ? 840 : 680;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    // Deep obsidian lapis gradient background
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#070b18');
    bg.addColorStop(0.5, '#0f1b38');
    bg.addColorStop(1, '#090d1a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle gilded border frame
    ctx.strokeStyle = 'rgba(245, 196, 81, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 28, w - 56, h - 56);

    // Soft lapis glow orb
    const orb = ctx.createRadialGradient(w - 180, 120, 20, w - 180, 120, 320);
    orb.addColorStop(0, 'rgba(34, 211, 238, 0.25)');
    orb.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = orb;
    ctx.fillRect(0, 0, w, h);

    // Header Branding
    ctx.fillStyle = '#f5c451';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText('NeXuS', 68, 92);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(options.subtitle || 'OMNI AI STUDIO · SESSION CARD', 200, 90);

    // Divider line
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(68, 122);
    ctx.lineTo(w - 68, 122);
    ctx.stroke();

    let textStartY = 178;

    if (options.imageDataUrl) {
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('image load failed'));
          img.src = options.imageDataUrl!;
        });
        const boxW = w - 136;
        const boxH = 440;
        const scale = Math.min(boxW / img.width, boxH / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        const dx = (w - dw) / 2;
        const dy = 152 + (boxH - dh) / 2;
        ctx.drawImage(img, dx, dy, dw, dh);
        textStartY = 640;
      } catch {
        textStartY = 178;
      }
    }

    if (options.title) {
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText(options.title.slice(0, 68), 68, textStartY);
      textStartY += 44;
    }

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '24px Georgia, serif';
    const maxLines = options.imageDataUrl ? 4 : 11;
    const lines = wrapCanvasText(ctx, options.bodyText, w - 136, maxLines);
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, 68, textStartY + idx * 36);
    });

    // Footer stamp
    ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
    ctx.font = '500 16px monospace';
    ctx.fillText(`Generated ${new Date().toLocaleDateString()} · Protected by NeXuS Shield`, 68, h - 56);

    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `nexus-card-${Date.now()}.png`;
    a.click();
    return true;
  } catch {
    return false;
  }
}
