// Renders the Google Play store graphics: node store/make.js (needs Playwright + Chromium)
const { chromium } = require('playwright');
const path = require('path');
const out = (f) => path.join(__dirname, f);
const C = { night:'#0B1020', surface:'#141B2E', line:'#222B45', amber:'#FFB547', coral:'#FF8A6B', flame:'#FFF1CF', sage:'#7FD6A4', text:'#F6F1E7', muted:'#B7C0D2', quiet:'#9AA6BD', brass:'#C88B35', iron:'#6C7898', cap:'#232C48', onAmber:'#1A1206' };

function lantern(b = 1, w = 280) {
  const lerp = (a, c, t) => { const h = (x) => parseInt(x, 16); const ca = [1,3,5].map(i=>h(a.slice(i,i+2))), cc=[1,3,5].map(i=>h(c.slice(i,i+2))); return '#' + ca.map((v,i)=>Math.round(cc[i]+(v-cc[i])*t).toString(16).padStart(2,'0')).join(''); };
  const f = lerp(C.amber, C.coral, b);
  const tip = 74 + 26 * (1 - b), base = 134, h = base - tip;
  const P = (x, y) => `${x} ${y}`;
  return `<svg style="overflow:visible" width="${w}" height="${w*1.5}" viewBox="0 0 140 210" xmlns="http://www.w3.org/2000/svg">
  <defs><radialGradient id="g${w}" cx="70" cy="100" r="${120*(0.6+0.4*b)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${f}" stop-opacity="${0.55*(0.25+0.75*b)}"/><stop offset="1" stop-color="${f}" stop-opacity="0"/></radialGradient></defs>
  <circle cx="70" cy="100" r="120" fill="url(#g${w})"/>
  <circle cx="70" cy="12" r="9" fill="none" stroke="${C.iron}" stroke-width="3"/>
  <path d="M44 42 L96 42 L88 24 L52 24 Z" fill="${C.cap}"/>
  <rect x="36" y="42" width="68" height="118" rx="16" fill="${f}" fill-opacity="${0.08+0.14*b}" stroke="${C.brass}" stroke-width="3"/>
  <path d="M${P(70,base-h)} C${P(86,base-h*0.6)} ${P(92,base-h*0.33)} ${P(82,base-4)} C${P(77,base+4)} ${P(63,base+4)} ${P(58,base-4)} C${P(48,base-h*0.33)} ${P(54,base-h*0.6)} ${P(70,base-h)} Z" fill="${f}"/>
  <circle cx="70" cy="${base-8}" r="${6*(0.5+0.5*b)}" fill="${C.flame}"/>
  <rect x="30" y="160" width="80" height="16" rx="6" fill="${C.cap}"/></svg>`;
}

const base = `*{box-sizing:border-box;margin:0;padding:0}body{background:${C.night};color:${C.text};font-family:Roboto,"Noto Sans",Arial,sans-serif}`;
const card = (inner) => `<div style="background:${C.surface};border:2px solid ${C.line};border-radius:28px;padding:34px 36px">${inner}</div>`;
const btn = (t, primary) => `<div style="flex:1;text-align:center;padding:34px 0;border-radius:999px;font-size:40px;font-weight:600;${primary?`background:${C.amber};color:${C.onAmber}`:`border:3px solid ${C.line};color:${C.text}`}">${t}</div>`;

function phone(caption, screen) {
  return `<html><head><style>${base}</style></head><body style="width:1080px;height:1920px;overflow:hidden;background:radial-gradient(circle at 50% 30%,#1a2240,${C.night} 70%)">
  <div style="padding:90px 80px 0;text-align:center;font-size:70px;font-weight:700;line-height:1.15">${caption}</div>
  <div style="margin:70px auto 0;width:860px;height:1560px;border-radius:70px;background:${C.night};border:14px solid #2a3350;overflow:hidden;padding:60px 52px">${screen}</div></body></html>`;
}

const home = phone('Your lantern stays lit<br>on its own', `
  <div style="display:flex;justify-content:space-between;align-items:center"><div><div style="color:${C.quiet};font-size:34px">Hi, Sam</div><div style="font-size:52px;font-weight:600">Brother's Keeper</div></div><div style="color:${C.sage};font-size:30px">● Auto check-ins on</div></div>
  <div style="display:flex;justify-content:center;margin:40px 0 10px">${lantern(1, 330)}</div>
  <div style="text-align:center;font-size:62px;font-weight:600">Your lantern is lit</div>
  <div style="text-align:center;color:${C.muted};font-size:34px;margin:18px 0 30px">Last seen 2 h ago · checks in on its own</div>
  <div style="height:16px;border-radius:8px;background:${C.surface}"><div style="width:88%;height:100%;border-radius:8px;background:${C.amber}"></div></div>
  <div style="display:flex;gap:28px;margin:44px 0 36px">${btn("I'm OK",1)}${btn('Hard day')}</div>
  ${card(`<div style="color:${C.amber};font-size:28px;letter-spacing:2px">MORNING MERCY</div><div style="font-size:40px;margin:14px 0">“Yahweh is your keeper.”</div><div style="color:${C.quiet};font-size:30px">Psalm 121:5 (WEB)</div>`)}`);

const setup = phone('If you go quiet,<br>the people you choose will know', `
  <div style="color:${C.amber};font-size:34px;font-weight:600;letter-spacing:1px;margin-top:40px">ARE YOU DEAD? WE HOPE NOT.</div>
  <div style="font-size:72px;font-weight:600;line-height:1.15;margin:30px 0 50px">If you go quiet, the people you choose will know.</div>
  <div style="display:flex;justify-content:center;margin-bottom:40px">${lantern(0.9, 260)}</div>
  ${card(`<div style="font-size:42px;font-weight:600">“Am I my brother’s keeper?”</div><div style="color:${C.muted};font-size:32px;margin-top:14px">Genesis 4:9. The answer is yes, and we keep each other.</div>`)}
  <div style="color:${C.quiet};font-size:32px;margin-top:40px">Your keepers see only “OK” or “quiet for 20 h”. Never your apps, messages or location.</div>`);

const row = (name, status, color, b) => `<div style="display:flex;align-items:center;gap:30px;padding:26px 0;border-bottom:2px solid ${C.line}">${lantern(b, 70)}<div style="flex:1"><div style="font-size:42px;font-weight:600">${name}</div><div style="color:${color};font-size:32px">${status}</div></div></div>`;
const street = phone('Look after each other,<br>not each other’s phones', `
  <div style="font-size:64px;font-weight:600;margin-top:20px">Lantern street</div>
  <div style="color:${C.muted};font-size:34px;margin:18px 0 40px">You look after each other. You see whose light is on, never what they do.</div>
  ${card(`<div style="font-size:40px;font-weight:600;margin-bottom:10px">You're keeping</div>${row('Dad','OK',C.sage,1)}${row('Maria','Quiet for 14 h',C.amber,0.4)}`)}
  <div style="height:36px"></div>
  ${card(`<div style="font-size:40px;font-weight:600;margin-bottom:10px">Your keepers</div>${row('Jordan','Said yes',C.sage,1)}${row('Pastor Lee','Invited',C.quiet,0.8)}`)}
  <div style="color:${C.quiet};font-size:30px;margin-top:36px">“Two are better than one, because they have a good reward for their labor.” Ecclesiastes 4:9 (WEB)</div>`);

const step = (n, t, d) => `<div style="display:flex;gap:30px;margin-bottom:46px"><div style="flex:none;width:80px;height:80px;border-radius:40px;background:${C.surface};border:3px solid ${C.brass};color:${C.amber};font-size:40px;font-weight:700;display:flex;align-items:center;justify-content:center">${n}</div><div><div style="font-size:44px;font-weight:600">${t}</div><div style="color:${C.muted};font-size:32px;margin-top:8px">${d}</div></div></div>`;
const how = phone('Grace, not guilt', `
  <div style="font-size:60px;font-weight:600;margin:20px 0 50px">How it works</div>
  ${step(1,'Your phone checks in for you','Using your phone keeps the lantern lit. No buttons to remember.')}
  ${step(2,'Quiet too long? We ask you first','A gentle nudge, then a louder one. Sleep hours never count.')}
  ${step(3,'Then we ask your keepers','They get a plain email asking them to call or text you.')}
  ${step(4,'One tap and everyone relaxes','“I’m OK” tells all your keepers at once.')}
  ${card(`<div style="font-size:36px">Hard day? Tap <b style="color:${C.amber}">Hard day</b> and your keepers reach out. In danger, call 911. Thinking about suicide, call or text 988.</div>`)}`);

const icon = `<html><head><style>${base}</style></head><body style="width:512px;height:512px;overflow:hidden;background:radial-gradient(circle at 50% 50%,#1a2240,${C.night} 75%);display:flex;align-items:center;justify-content:center">${lantern(1, 300)}</body></html>`;
const feature = `<html><head><style>${base}</style></head><body style="width:1024px;height:500px;overflow:hidden;background:radial-gradient(circle at 78% 50%,#2a2440,${C.night} 60%);display:flex;align-items:center;padding:0 70px">
  <div style="flex:1"><div style="font-size:30px;color:${C.amber};letter-spacing:2px;font-weight:600">AM I MY BROTHER'S KEEPER?</div><div style="font-size:76px;font-weight:700;line-height:1.05;margin:16px 0">Brother's Keeper</div><div style="font-size:34px;color:${C.muted}">If you go quiet, the people you choose will know.</div></div>
  <div>${lantern(1, 250)}</div></body></html>`;

(async () => {
  const b = await chromium.launch();
  const shot = async (html, w, h, f) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); await p.setContent(html); await p.screenshot({ path: out(f) }); await p.close(); };
  await shot(icon, 512, 512, 'icon-512.png');
  await shot(feature, 1024, 500, 'feature-1024x500.png');
  await shot(setup, 1080, 1920, 'phone-1-welcome.png');
  await shot(home, 1080, 1920, 'phone-2-lantern.png');
  await shot(street, 1080, 1920, 'phone-3-street.png');
  await shot(how, 1080, 1920, 'phone-4-how.png');
  await b.close();
})();
