import { createRng, pickFrom } from '../../utils/random.js';

const ART = {
  account: ['amber', 'shade', 'fern', 'juno', 'opal'],
  workshop: ['rook', 'sprout', 'ember', 'tally', 'pip', 'mott', 'lark'],
  showcase: ['amber', 'ember', 'rook', 'tally', 'brio', 'cue', 'wick'],
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function safeHttpUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

export function selectEmailCast(family, seed) {
  const rng = createRng(`cast:${family}:${seed}`);
  const roll = rng();
  const count = roll < 0.5 ? 2 : roll < 0.75 ? 3 : 4;
  const unusualIndex = rng() < 0.25 ? Math.floor(rng() * count) : -1;
  const unusualSize = rng() < 0.5 ? 'large' : 'small';
  const pool = [...(ART[family] || ART.workshop)];
  const figures = Array.from({ length: count }, (_, index) => {
    const name = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    const size = index === unusualIndex ? unusualSize : 'normal';
    const width = size === 'large' ? 132 : size === 'small' ? 30 : (index % 2 ? 68 : 78);
    return { name, size, width, height: Math.round(width * 364 / 156) };
  });
  return { figures, align: pickFrom(rng, ['left', 'center', 'right']), valign: pickFrom(rng, ['top', 'middle', 'bottom']) };
}

export function renderEmail({ subject, preheader, title, paragraphs = [], details = [], action,
  secondaryAction, family = 'workshop', seed = '', appBaseUrl = process.env.APP_BASE_URL }) {
  const safeSubject = String(subject ?? '').replace(/[\r\n]+/g, ' ').trim();
  const rng = createRng(`${family}:${seed}`);
  const cast = selectEmailCast(family, seed);
  const artOnRight = rng() >= 0.5;
  const backgroundIndex = 1 + Math.floor(rng() * 8);
  const base = safeHttpUrl(appBaseUrl);
  const assetUrl = (name) => base ? `${base.replace(/\/$/, '')}/email-art/${name}.png` : null;
  const backgroundUrl = assetUrl(`background-${backgroundIndex}`);
  const backgroundStyle = backgroundUrl
    ? `background-color:#ffffff;background-image:url('${escapeHtml(backgroundUrl)}');background-position:center top;background-repeat:repeat-y;`
    : 'background-color:#ffffff;';
  const backgroundAttribute = backgroundUrl ? ` background="${escapeHtml(backgroundUrl)}"` : '';
  const [leftFigure, rightFigure] = artOnRight ? [cast.figures[1], cast.figures[0]] : cast.figures;
  const leftCast = [leftFigure];
  const rightCast = [rightFigure];
  cast.figures.slice(2).forEach((figure, index) => (index === (artOnRight ? 0 : 1) ? leftCast : rightCast).push(figure));
  const sideWidth = (figures) => Math.max(...figures.map((figure) => figure.width)) + 8;
  // Real table rows survive clients that remove CSS positioning and negative
  // margins. Every figure has its own row, so a pair cannot collapse together.
  const sideArt = (figures, side) => {
    const delayed = (side === 'right') === artOnRight;
    return base ? `<td class="email-art" width="${sideWidth(figures)}" valign="${delayed ? 'bottom' : 'top'}" style="width:${sideWidth(figures)}px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${delayed ? '<tr><td height="32" style="height:32px;font-size:0;line-height:0;">&nbsp;</td></tr>' : ''}${figures.map((figure, index) => `<tr><td align="${index % 2 ? 'right' : 'left'}" style="padding-bottom:${index < figures.length - 1 ? 12 : 0}px;"><img src="${escapeHtml(assetUrl(figure.name))}" width="${figure.width}" height="${figure.height}" alt="" style="display:block;border:0;width:${figure.width}px;height:${figure.height}px;"></td></tr>`).join('')}</table></td>` : '';
  };
  const contentWidth = base ? 540 - sideWidth(leftCast) - sideWidth(rightCast) : 540;
  const main = `<td class="email-content" width="${contentWidth}" valign="top" style="width:${contentWidth}px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
      <tr><td bgcolor="#000000" style="background-color:#000000;border-radius:16px;padding:0 0 4px 4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#ffffff" style="border:1px solid #000000;border-radius:16px;background-color:#ffffff;padding:24px 22px;">
        <h1 style="font-family:Arial,Helvetica,sans-serif;font-size:21px;line-height:27px;margin:0 0 18px;font-weight:700;color:#000000;">${escapeHtml(title)}</h1>
        ${paragraphs.map((p) => `<p style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:23px;margin:0 0 14px;color:#111111;">${escapeHtml(p)}</p>`).join('')}
        ${details.length ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:21px;color:#111111;">${details.filter(([, value]) => value != null && value !== '').map(([label, value]) => `<tr><td valign="top" style="font-weight:700;padding:2px 10px 2px 0;">${escapeHtml(label)}</td><td valign="top" style="padding:2px 0;">${escapeHtml(value)}</td></tr>`).join('')}</table>` : ''}
      </td></tr></table></td></tr>
      ${action && safeHttpUrl(action.url) ? `<tr><td style="height:28px;font-size:0;line-height:0;">&nbsp;</td></tr><tr><td bgcolor="#000000" style="background-color:#000000;border-radius:14px;padding:0 0 4px 4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#ffffff" style="border:1px solid #000000;border-radius:14px;background-color:#ffffff;">
        <a href="${escapeHtml(safeHttpUrl(action.url))}" style="display:block;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:22px;color:#000000;text-decoration:none;padding:14px 18px;">${escapeHtml(action.label)} <span style="float:right;font-size:22px;line-height:18px;">&rarr;</span></a>
      </td></tr></table></td></tr><tr><td style="padding-top:16px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#555555;word-break:break-all;">If the button does not work, open:<br><a href="${escapeHtml(safeHttpUrl(action.url))}" style="color:#222222;">${escapeHtml(safeHttpUrl(action.url))}</a></td></tr>` : ''}
      ${secondaryAction && safeHttpUrl(secondaryAction.url) ? `<tr><td style="padding-top:14px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;"><a href="${escapeHtml(safeHttpUrl(secondaryAction.url))}" style="color:#111111;">${escapeHtml(secondaryAction.label)}</a></td></tr>` : ''}
    </table></td>`;
  const columns = sideArt(leftCast, 'left') + main + sideArt(rightCast, 'right');
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(safeSubject)}</title>
    <style>@media only screen and (max-width:520px){.email-art{display:none!important}.email-content{display:block!important;width:100%!important}.email-padding{padding:24px 18px!important}}</style></head>
    <body style="margin:0;padding:0;background:#eeeeee;"><div style="display:none;font-size:1px;color:#eeeeee;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escapeHtml(preheader || '')}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eeeeee;"><tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;">
        <tr><td style="background:#000000;color:#ffffff;padding:20px 30px;font-family:Arial,Helvetica,sans-serif;font-size:22px;line-height:26px;">Machine Theater Collective</td></tr>
        <tr><td class="email-padding"${backgroundAttribute} style="${backgroundStyle}padding:36px 30px 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${columns}</tr></table></td></tr>
        <tr><td style="background:#000000;color:#ffffff;padding:24px 30px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;text-align:center;">Machine Theater Collective</td></tr>
      </table></td></tr></table></body></html>`;
  const text = [title, ...paragraphs, ...details.filter(([, value]) => value != null && value !== '').map(([label, value]) => `${label}: ${value}`),
    action && safeHttpUrl(action.url) ? `${action.label}: ${safeHttpUrl(action.url)}` : null,
    secondaryAction && safeHttpUrl(secondaryAction.url) ? `${secondaryAction.label}: ${safeHttpUrl(secondaryAction.url)}` : null].filter(Boolean).join('\n\n');
  return { subject: safeSubject, html, text };
}
