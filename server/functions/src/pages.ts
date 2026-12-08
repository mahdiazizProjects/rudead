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
</style></head><body><main><div style="font-weight:700">Keeper</div>${body}
<small>Keeper is not an emergency service. If you think someone is in danger, call 911 or ask local police for a wellness check.</small></main></body></html>`;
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
