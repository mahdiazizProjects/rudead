// Email copy. Emergency wording stays plain and practical; Scripture is only a quiet footer.
import { PhoneContext } from "./ladder";

export interface Email {
  subject: string;
  text: string;
  html: string;
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "'" })[c]!);
}

const FOOTER_VERSE = "“Bear one another’s burdens.” Galatians 6:2 (WEB)";
const NOT_EMERGENCY =
  "Brother's Keeper is not an emergency service. If you think someone is in danger, call 911 or ask local police for a wellness check.";

function layout(title: string, bodyHtml: string, faith: boolean, stop?: { url: string; personName: string }): string {
  const stopLine = stop
    ? `<br><a href="${esc(stop.url)}" style="color:#5B6475">Stop being ${esc(stop.personName)}'s keeper</a>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#FBF7F0;font-family:Inter,Arial,sans-serif;color:#1D2433">
<div style="max-width:520px;margin:0 auto;padding:24px 20px">
<div style="font-weight:700;font-size:16px;margin-bottom:16px">Brother's Keeper</div>
<h1 style="font-size:24px;line-height:1.2;margin:0 0 12px">${esc(title)}</h1>
${bodyHtml}
<p style="font-size:12px;color:#5B6475;border-top:1px solid #E6DED0;padding-top:12px;margin-top:24px">
${faith ? esc(FOOTER_VERSE) + "<br>" : ""}${esc(NOT_EMERGENCY)}${stopLine}</p>
</div></body></html>`;
}

function stopText(stopUrl: string, personName: string): string {
  return `\n\nStop being ${personName}'s keeper: ${stopUrl}`;
}

function button(href: string, label: string, color = "#1D2433"): string {
  return `<a href="${esc(href)}" style="display:block;text-align:center;background:${color};color:#fff;text-decoration:none;font-weight:600;padding:14px;border-radius:26px;margin:10px 0">${esc(label)}</a>`;
}

function hoursText(ms: number): string {
  const h = Math.max(1, Math.round(ms / 3600000));
  return h === 1 ? "1 hour" : `${h} hours`;
}

export function contextLine(name: string, ctx: PhoneContext, lastSeenText: string): string {
  switch (ctx) {
    case "untouched-online":
      return `${name}'s phone is on, but nobody has used it since ${lastSeenText}, and ${name} hasn't answered our check-ins.`;
    case "battery-died":
      return `${name}'s phone went offline with almost no battery, so this may just be a flat battery. Last used ${lastSeenText}.`;
    case "phone-off":
      return `${name}'s phone went offline with battery left: it may be off, broken or out of signal. Last used ${lastSeenText}.`;
    default:
      return `${name} was last active ${lastSeenText}.`;
  }
}

export function keeperAsk(opts: {
  personName: string;
  keeperName: string;
  quietMs: number;
  ctx: PhoneContext;
  lastSeenText: string;
  respondUrl: string;
  urgent: boolean;
  otherKeepers: string[];
  faith: boolean;
  lead?: string;
  stopUrl: string;
}): Email {
  const p = opts.personName;
  const subject = opts.urgent ? `Please check on ${p} now` : `Can you check on ${p}?`;
  const lead = opts.lead ?? (opts.urgent
    ? `${p} still hasn't answered after ${hoursText(opts.quietMs)} of quiet. Please try to reach them now.`
    : `${p} has been quiet for ${hoursText(opts.quietMs)}. Could you call or text them? It's probably nothing, but you're the person they picked.`);
  const others = opts.otherKeepers.length
    ? `${opts.otherKeepers.join(" and ")} got this message too; whoever reaches ${p} first closes it for everyone.`
    : "";
  const ctx = contextLine(p, opts.ctx, opts.lastSeenText);
  const html = layout(
    subject,
    `<p style="font-size:15px;line-height:1.5">Hi ${esc(opts.keeperName)},</p>
<p style="font-size:15px;line-height:1.5">${esc(lead)}</p>
<p style="font-size:14px;line-height:1.5;background:#0B1020;color:#F6F1E7;border-radius:14px;padding:14px">${esc(ctx)}</p>
${button(opts.respondUrl, `I reached ${p}, all good`, "#2F7D55")}
${button(opts.respondUrl + "?a=unreachable", "I couldn't reach them")}
<p style="font-size:13px;color:#5B6475">${esc(others)}</p>`,
    opts.faith,
    { url: opts.stopUrl, personName: p },
  );
  const text = `${lead}\n\n${ctx}\n\nI reached them: ${opts.respondUrl}\nI couldn't reach them: ${opts.respondUrl}?a=unreachable\n\n${others}\n\n${NOT_EMERGENCY}${stopText(opts.stopUrl, p)}`;
  return { subject, text, html };
}

export function allClear(opts: { personName: string; keeperName: string; by: string; faith: boolean; stopUrl: string }): Email {
  const subject = `${opts.personName} is OK`;
  const line = `${opts.by}. Thank you for looking out for them.`;
  return {
    subject,
    text: `Hi ${opts.keeperName},\n\n${line}${stopText(opts.stopUrl, opts.personName)}`,
    html: layout(
      subject,
      `<p style="font-size:15px;line-height:1.5">Hi ${esc(opts.keeperName)},</p><p style="font-size:15px;line-height:1.5">${esc(line)}</p>`,
      opts.faith,
      { url: opts.stopUrl, personName: opts.personName },
    ),
  };
}

export function hardDay(opts: { personName: string; keeperName: string; faith: boolean; stopUrl: string }): Email {
  const subject = `${opts.personName} is having a hard day`;
  const line = `${opts.personName} checked in as OK, but said it's a hard day. A call, a message or a prayer would mean a lot. No emergency.`;
  return {
    subject,
    text: `Hi ${opts.keeperName},\n\n${line}${stopText(opts.stopUrl, opts.personName)}`,
    html: layout(
      subject,
      `<p style="font-size:15px;line-height:1.5">Hi ${esc(opts.keeperName)},</p><p style="font-size:15px;line-height:1.5">${esc(line)}</p>`,
      opts.faith,
      { url: opts.stopUrl, personName: opts.personName },
    ),
  };
}

export function invite(opts: { personName: string; keeperName: string; acceptUrl: string; faith: boolean }): Email {
  const p = opts.personName;
  const subject = `${p} asked you to be their keeper`;
  const body = `${p} lives on their own and chose you as someone to check on them if they ever go quiet. If their phone shows no use for a long time, we'll ask you to call or text them. You'll never see what they do on their phone.`;
  return {
    subject,
    text: `Hi ${opts.keeperName},\n\n${body}\n\nSay yes: ${opts.acceptUrl}`,
    html: layout(
      subject,
      `<p style="font-size:15px;line-height:1.5">Hi ${esc(opts.keeperName)},</p><p style="font-size:15px;line-height:1.5">${esc(body)}</p>${button(opts.acceptUrl, "Yes, I'll look out for " + p, "#C47A12")}`,
      opts.faith,
    ),
  };
}

export function personCheck(opts: { personName: string; okUrl: string; faith: boolean }): Email {
  const subject = `You good, ${opts.personName}?`;
  const line = "We haven't seen you use your phone in a while. One tap lets your circle know you're OK.";
  return {
    subject,
    text: `${line}\n\nI'm OK: ${opts.okUrl}`,
    html: layout(subject, `<p style="font-size:15px;line-height:1.5">${esc(line)}</p>${button(opts.okUrl, "I'm OK", "#C47A12")}`, opts.faith),
  };
}

export function deleteRequest(opts: { personName: string; confirmUrl: string }): Email {
  const subject = "Confirm deleting your Brother's Keeper account";
  const line = `Someone asked to delete the Brother's Keeper account for ${opts.personName}. If it was you, open the link below within 24 hours to delete your account, your keepers and all check-ins. If it wasn't you, ignore this email and nothing changes.`;
  return {
    subject,
    text: `${line}\n\nDelete my account: ${opts.confirmUrl}`,
    html: layout(subject, `<p style="font-size:15px;line-height:1.5">${esc(line)}</p>${button(opts.confirmUrl, "Delete my account", "#B4533F")}`, false),
  };
}
