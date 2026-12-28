export function html(path: string, base: string, index: boolean) {
  const home = path === "/",
    how = path === "/how-it-works",
    pub = home || how;
  const title =
    (home
      ? "Qalandaria Park cleanup demo"
      : how
        ? "Qalandaria Park waste prevention and follow-up"
        : "Demo workspace") + " | SaafRahe";
  const desc = home
    ? "Explore SaafRahe’s neighborhood waste collection simulation in Karachi. Report a pile, check a pickup and see why waste might return."
    : "Follow a fictional SaafRahe case at Qalandaria Park from the first report to disposal checks, neighborhood monitoring and 90-day follow-up.";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="robots" content="${index ? "index,follow" : "noindex,nofollow"}">${pub ? `<meta name="description" content="${desc}"><link rel="canonical" href="${base + path}"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><meta property="og:type" content="website"><meta property="og:url" content="${base + path}"><meta property="og:image" content="${base}/assets/park.svg">` : ""}<link rel="icon" href="/assets/logo.svg"><link rel="stylesheet" href="/assets/style.css"></head><body>
<div class="notice">Simulation • No real pickup dispatched</div>
<header><nav><a class="brand" href="/"><img width="42" height="42" src="/assets/logo.svg" alt="">SaafRahe</a><a class="wide" href="/how-it-works">How it works</a><a class="wide" href="/check">Check a pickup</a><a class="outline" href="/app">Demo sign in →</a></nav></header>
${
  pub
    ? `<main><section class="hero"><div><small>● &nbsp; NORTH NAZIMABAD, KARACHI</small>
<h1>${home ? "Making cleanliness<br><em>last.</em>" : "From first report<br><em>to day ninety.</em>"}</h1>
<p>${home ? "When garbage returns to Qalandaria Park, what went wrong? Follow a pickup, verify the receipt and see whether the park and the next street stay clean." : "Explore Karachi neighborhood waste collection through a fictional case. No installation, payment or home access required."}</p>
<div class="row"><a class="btn" href="/report">Report garbage &nbsp; →</a><a class="outline" href="/check">Check a pickup</a></div></div>
<img class="scene" src="/assets/park.svg" alt="Illustrated collection truck beside the palms and entrance of Qalandaria Park"></section>
<section class="guide"><div class="row spread"><h2>${home ? "Beyond the pickup" : "How it works"}</h2><a href="${home ? "/how-it-works" : "/app"}">${home ? "See how it works" : "Open demo"} →</a></div>
<div class="grid">${[
        [
          "Report a pile",
          "Choose a public landmark. Neighbors can add observations by phone through a coordinator.",
        ],
        [
          "Check the collection",
          "Compare the crew and vehicle. A separate auditor checks the receiving facility’s register.",
        ],
        [
          "See what returns",
          "Compare the park and nearby street after 24 hours and on days 7, 30 and 90. Record what changed and test it again.",
        ],
      ]
        .map(
          ([a, b], i) =>
            `<article><small>0${i + 1} &nbsp; ━━━</small><h3>${a}</h3><p>${b}</p></article>`,
        )
        .join("")}</div></section>
${how ? `<section class="card"><h2>When a pile comes back</h2><p>Observe both locations. Compare collection times with route records and consider other explanations. An independent reviewer checks the proposal. A coordinator can record a change and track new visits against earlier ones.</p><h2>When collection stops</h2><p>Reports and observations continue in monitoring mode. A simulated collection needs an available partner, an accepting destination, valid coverage and a funded monthly scenario. A missed check stays unknown.</p><h2>Stay safe at the door</h2><p>Darwaza band rakhein. Pehle pickup verify karein. A badge or code cannot establish identity. If anything differs, keep your door closed. Do not hand over waste or money. Ask a coordinator for an assisted check or a private concern review.</p><p>Suspected hazardous waste? Keep your distance. Do not handle it. Only a specialist review can guide next steps.</p><h2>What would a pilot need?</h2><p>Written collection authority, worker and vehicle approvals, an agreed neighborhood schedule, specialist referrals and a receiving facility agreement with independent ticket access. None are provided by this simulation.</p></section>` : ""}</main>`
    : '<main id="root">Loading workspace…</main><script type="module" src="/assets/app.js"></script>'
}
<footer>SaafRahe · Qalandaria Park cleanup demo · All people, partners, records and outcomes are fictional. No official authorization, bookings or payments.</footer></body></html>`;
}
