// Small server-rendered pages that keepers open from their email. No app needed.
import { esc } from "./messages";

function page(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>
body{margin:0;background:#FBF7F0;color:#1D2433;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{max-width:480px;margin:0 auto;padding:28px 20px}
h1{font-size:26px;line-height:1.2;margin:8px 0 12px}
p{font-size:16px;line-height:1.5}
.btn{display:block;width:100%;box-sizing:border-box;text-align:center;border:0;border-radius:26px;padding:15px;font-size:16px;font-weight:600;margin:10px 0;cursor:pointer;text-decoration:none}
.go{background:#2F7D55;color:#fff}.dark{background:#1D2433;color:#fff}.quiet{background:transparent;color:#8A5A12}
small{color:#5B6475;font-size:13px;line-height:1.5;display:block;margin-top:24px}
</style></head><body><main><div style="font-weight:700">Brother's Keeper</div>${body}
<small>Brother's Keeper is not an emergency service. If you think someone is in danger, call 911 or ask local police for a wellness check.</small></main></body></html>`;
}

export function invitePage(personName: string, postUrl: string): string {
  return page(
    `Be ${personName}'s keeper`,
    `<h1>Will you look out for ${esc(personName)}?</h1>
<p>If ${esc(personName)}'s phone shows no use for a long time and they don't answer our check-ins, we'll email you and ask you to call or text them. You'll only ever see whether they're OK, never what they do.</p>
<form method="post" action="${esc(postUrl)}"><button class="btn go" name="a" value="accept">Yes, I'll look out for ${esc(personName)}</button>
<button class="btn quiet" name="a" value="decline">No thanks</button></form>`,
  );
}

export function respondPage(personName: string, postUrl: string, contextLine: string, open: boolean, preset?: string): string {
  if (!open) {
    return page("All settled", `<h1>${esc(personName)} is OK</h1><p>Someone already reached them, or they checked in. Thank you for caring.</p>`);
  }
  const unreachable = preset === "unreachable";
  return page(
    `Check on ${personName}`,
    `<h1>${unreachable ? `Couldn't reach ${esc(personName)}?` : `Could you check on ${esc(personName)}?`}</h1>
<p>${esc(contextLine)}</p>
<form method="post" action="${esc(postUrl)}">
<button class="btn go" name="a" value="resolved">I reached ${esc(personName)}, all good</button>
<button class="btn ${unreachable ? "dark" : "quiet"}" name="a" value="unreachable">I couldn't reach them</button></form>
${unreachable ? `<p>If you're worried, try another way to reach them, or ask someone nearby to knock on their door. If you think they may be in danger, call 911.</p>` : ""}`,
  );
}

export function donePage(title: string, line: string): string {
  return page(title, `<h1>${esc(title)}</h1><p>${esc(line)}</p>`);
}

/** For a keeper who already said yes, or who came from a "Stop being X's keeper" link. */
export function keeperStatusPage(personName: string, postUrl: string): string {
  return page(
    `${personName}'s keeper`,
    `<h1>You're one of ${esc(personName)}'s keepers</h1>
<p>We only email you if ${esc(personName)} goes quiet for a long time, or tells us it's a hard day. If you'd rather not be asked any more, you can stop here. We'll tell ${esc(personName)} in the app that you stepped back, so they can choose someone else.</p>
<form method="post" action="${esc(postUrl)}"><button class="btn dark" name="a" value="stop">Stop being ${esc(personName)}'s keeper</button></form>`,
  );
}

export function deleteRequestPage(postUrl: string, sent: boolean): string {
  if (sent) {
    return page(
      "Check your email",
      `<h1>Check your email</h1><p>If that address has a Brother's Keeper account, we've sent it a link to confirm the deletion. The link works for 24 hours.</p>`,
    );
  }
  return page(
    "Delete your Brother's Keeper account",
    `<h1>Delete your Brother's Keeper account</h1>
<p>The quickest way is in the app: Settings, then "Delete my account and data". If you no longer have the app, enter the email you signed up with and we'll send you a link to confirm.</p>
<p>Deleting removes your name, email, settings, your keepers' names and emails, and all check-in times from our server straight away. Nothing is kept.</p>
<form method="post" action="${esc(postUrl)}">
<input name="email" type="email" required autocomplete="email" placeholder="you@example.com" style="width:100%;box-sizing:border-box;padding:14px;border:1px solid #D9CFBE;border-radius:14px;font-size:16px;margin:8px 0">
<button class="btn dark">Email me a confirmation link</button></form>`,
  );
}

export function deleteConfirmPage(personName: string, postUrl: string): string {
  return page(
    "Delete your Brother's Keeper account",
    `<h1>Delete ${esc(personName)}'s account?</h1>
<p>Your account, your keepers and all check-ins are deleted from our server. This can't be undone. Your keepers will stop getting emails about you.</p>
<form method="post" action="${esc(postUrl)}"><button class="btn" style="background:#B4533F;color:#fff" name="a" value="delete">Delete everything</button></form>`,
  );
}

export function privacyPage(contactEmail: string, updated: string): string {
  const li = (s: string) => `<li style="margin:6px 0;line-height:1.5">${s}</li>`;
  return page(
    "Brother's Keeper privacy policy",
    `<h1>Privacy policy</h1>
<p><em>Last updated ${esc(updated)}</em></p>
<p>Brother's Keeper helps people who live alone stay looked after. If your phone goes unused for a long time and you don't answer our check-ins, we email the people you chose (your keepers). We collect as little as we can to do that.</p>
<h2 style="font-size:19px">What we collect</h2>
<ul style="padding-left:20px">
${li("<b>You:</b> your name, your email, your time zone, your sleep hours, any \"away\" dates and whether Scripture is turned on.")}
${li("<b>Your keepers:</b> the names and emails you enter, and whether they said yes.")}
${li("<b>Check-ins:</b> the time your phone was last unlocked or you tapped \"I'm OK\", the time your phone last reached our server, its battery level and whether it was charging, and any \"Hard day\" or \"Need help\" taps.")}
${li("<b>A push token</b> from Google so our server can wake the app.")}
</ul>
<h2 style="font-size:19px">What we never collect</h2>
<p>Your location, contacts, messages, photos, which apps you use or what you do on your phone. Brother's Keeper asks for no special permissions.</p>
<h2 style="font-size:19px">How we use it</h2>
<p>Only to run the check-in: to notice when you've gone quiet, ask you first, email your keepers in stages and tell them when you're OK. Your keepers only ever see that you're OK or how long you've been quiet. We don't sell your data, show ads, or share it with anyone except the services below, which process it for us.</p>
<ul style="padding-left:20px">
${li("Cloudflare (Workers and D1) runs our server and stores your data.")}
${li("Brevo sends our emails.")}
${li("Google Firebase Cloud Messaging delivers the quiet wake-ups and notifications to your phone.")}
</ul>
<h2 style="font-size:19px">Keeping and deleting</h2>
<p>We keep your data while you have an account. Delete it any time in the app (Settings, then "Delete my account and data") or on our <a href="delete">account deletion page</a>. Deletion is immediate and complete. If you're someone's keeper, every email has a link to stop.</p>
<h2 style="font-size:19px">Children</h2>
<p>Brother's Keeper is not meant for children under 13.</p>
<h2 style="font-size:19px">Contact</h2>
<p>Questions: <a href="mailto:${esc(contactEmail)}">${esc(contactEmail)}</a></p>`,
  );
}
