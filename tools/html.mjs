// Writes index.html from one content list, so that the repeated picture markup stays consistent.
import { readFileSync, writeFileSync } from 'node:fs';
const LIVE = readFileSync('src/policy.ts', 'utf8').match(/LIVE_QUERY =\s*'([^']+)'/)[1];
const WIDE = '(min-width: 640px) and (orientation: landscape)';
/** where the site is online: link previews and search engines need the full address */
const SITE = 'https://harwindersingh2482.github.io';
// real logos: one vector sheet (tools/logos.mjs), every mark is a window on its cell. The name always stands beside it as text.
const SHEET = JSON.parse(readFileSync('src/logos.json', 'utf8'));
const logo = (id) => {
  if (!SHEET.at[id]) throw new Error(`no logo called ${id}`);
  const [x, y] = SHEET.at[id];
  return `<i class="logo" style="--x:${x};--y:${y}" aria-hidden="true"></i>`;
};
const caps = (...ids) => `<p class="caps" aria-hidden="true">${ids.map((id) => `<span class="cap">${logo(id)}</span>`).join('')}</p>`;
const still = (id, alt) => `<picture class="still">
          <source media="${WIDE}" srcset="/src/assets/stills/${id}-wide-1100.webp 1100w, /src/assets/stills/${id}-wide.webp 1800w" sizes="100vw">
          <img src="/src/assets/stills/${id}-tall.webp" srcset="/src/assets/stills/${id}-tall-720.webp 720w, /src/assets/stills/${id}-tall.webp 1200w" sizes="100vw" width="1200" height="1200" alt="${alt}" loading="lazy" decoding="async">
        </picture>`;
const work = [
  { id: 'syllorbit', art: 'mic', side: 'right', title: 'Syllorbit writes down what you say.',
    text: 'A desktop app for Windows and macOS with dictation, meeting recording, searchable transcripts and AI summaries. Speech is turned into text on your own computer. Version 1.4.0 is out.',
    built: 'Electron, React, TypeScript, Python, faster-whisper, CTranslate2', link: ['https://harvionyx.com/syllorbit', 'Open Syllorbit'],
    alt: 'A studio microphone next to a small printer with a long strip of typed notes. In front: keys with the Syllorbit, Electron, React, TypeScript and Python logos.' },
  { id: 'interview-calls', art: 'phone', side: 'left', title: 'An AI caller that confirms job interviews.',
    text: 'I built it at Auto Workforces. It speaks several languages and cuts down the calling and follow-up that the HR team used to do by hand every day.',
    built: '', alt: 'A red desk telephone with its black handset lifted off the cradle.' },
  { id: 'channelops', art: 'console', side: 'right', title: 'ChannelOps AI compares up to six channels.',
    text: 'It collects public YouTube numbers, scores how each channel performs, writes structured reports and answers questions about the results.',
    built: 'Python, FastAPI, Streamlit, Groq, YouTube Data API', link: ['https://github.com/harwindersingh2482/channelops-ai', 'See the code'],
    alt: 'A mixing console with six faders and six glowing meters. In front: keys with the YouTube, Python, FastAPI, Streamlit and Groq logos.' },
  { id: 'vyntravio', art: 'film', side: 'left', title: 'Vyntravio puts videos and podcasts together.',
    text: 'A Windows prototype that creates the speech, lines it up with the transcript and renders the finished video.',
    built: 'Electron, Python, React, Remotion, FFmpeg', alt: 'A film editing table with two steel reels and a small screen. In front: keys with the Vyntravio, Electron, React, Python, Remotion and FFmpeg logos.' },
  { id: 'harvionyx', art: 'web', side: 'right', title: 'Harvionyx, built layer by layer.',
    text: 'The website of my studio, from the pages to the forms, the dashboard login, the automated tests and the deployment from GitHub.',
    built: 'React, TypeScript, TanStack Start, Three.js, Tailwind CSS, Cloudflare Workers', link: ['https://harvionyx.com', 'Visit harvionyx.com'],
    alt: 'Four standing plates in a row: the Harvionyx homepage, a form, a padlock and a board of passed tests. In front: keys with the logos of Harvionyx, React, TypeScript, TanStack, Three.js, Tailwind CSS and Cloudflare Workers.' },
];
const ext = (href) => `href="${href}" target="_blank" rel="noopener"`;
const chapter = (w) => `
      <article class="chapter" data-side="${w.side}">
        <span class="anchor" id="${w.id}"></span>
        ${still(w.art, w.alt)}
        <div class="chapter__text">
          <h2>${w.title}</h2>
          <p>${w.text}</p>
          ${w.built ? `<p class="built">Built with ${w.built}.</p>` : ''}
          ${w.link ? `<a class="key key--bone" ${ext(w.link[0])}>${w.link[1]}</a>` : ''}
        </div>
      </article>`;
// [heading, keys with a real logo, everything else]
const skills = [
  ['AI and language models', [['openai', 'OpenAI'], ['claude', 'Claude'], ['groq', 'Groq'], ['langchain', 'LangChain'], ['langgraph', 'LangGraph'], ['mcp', 'MCP'], ['chroma', 'Chroma']],
    'Model Context Protocol, tool calling, multi-agent workflows, prompt and context engineering, structured outputs, retrieval (RAG), vector search with Chroma and FAISS, model routing'],
  ['Software', [['python', 'Python'], ['fastapi', 'FastAPI'], ['javascript', 'JavaScript'], ['typescript', 'TypeScript'], ['react', 'React'], ['electron', 'Electron'], ['postgresql', 'PostgreSQL'], ['redis', 'Redis'], ['supabase', 'Supabase'], ['pydantic', 'Pydantic']],
    'REST APIs, webhooks, SQL, async processing, caching, retries, idempotency'],
  ['Voice and media', [['openai', 'Whisper'], ['ffmpeg', 'FFmpeg'], ['remotion', 'Remotion']],
    'faster-whisper, CTranslate2, speech recognition, voice agents, local inference, audio processing, video automation'],
  ['Cloud and delivery', [['aws', 'AWS'], ['workers', 'Cloudflare Workers'], ['render', 'Render'], ['vercel', 'Vercel'], ['docker', 'Docker'], ['kubernetes', 'Kubernetes'], ['git', 'Git'], ['actions', 'GitHub Actions'], ['prometheus', 'Prometheus'], ['grafana', 'Grafana'], ['jwt', 'JWT'], ['oauth', 'OAuth']],
    'EC2 and S3, CI/CD, unit, integration and regression testing'],
  ['Automation and reporting', [['n8n', 'n8n'], ['make', 'Make'], ['zapier', 'Zapier'], ['zoho', 'Zoho&nbsp;CRM'], ['hubspot', 'HubSpot'], ['apollo', 'Apollo.io'], ['recruitly', 'Recruitly'], ['trello', 'Trello'], ['notion', 'Notion'], ['powerbi', 'Power&nbsp;BI'], ['excel', 'Excel'], ['sheets', 'Google Sheets']],
    'CRM and ATS integrations, custom triggers, dashboards'],
];
const board = (keys) => `<ul class="board" style="--n:${keys.length > 7 ? keys.length / 2 : keys.length}" data-spare="${(4 - (keys.length % 4)) % 4}">${keys.map(([id, name], i) => `<li class="cap" style="--i:${i}">${logo(id)}<b>${name}</b></li>`).join('')}</ul>`;
const certs = [
  ['Anthropic Academy', ['Building with the Claude API', 'Claude Code in Action', 'Claude 101'], 'anthropic'],
  ['IBM', ['Project Management Fundamentals', 'Data Analysis with Python'], 'ibm'],
  ['Zapier', ['Triggering Zaps with Webhooks', 'Formatter by Zapier', 'Timing your Zaps', 'Troubleshooting your Zaps'], 'zapier'],
  ['HubSpot', ['Digital Marketing'], 'hubspot'],
  ['McKinsey &amp; Company', ['McKinsey Forward Program']],
  ['CloudDevOpsHub', ['Master of Top 10 AWS Services']],
  ['Outskill', ['Generative AI Mastermind']],
];
const person = { '@context': 'https://schema.org', '@type': 'Person', name: 'Harwinder Singh', jobTitle: 'AI Automation & Cloud Engineer',
  email: 'mailto:harwindersingh2482@gmail.com', address: { '@type': 'PostalAddress', addressLocality: 'Hoshiarpur', addressRegion: 'Punjab', addressCountry: 'IN' },
  alumniOf: 'Guru Nanak Dev University', knowsLanguage: ['en', 'pa', 'hi'], url: `${SITE}/`, sameAs: ['https://github.com/harwindersingh2482', 'https://linkedin.com/in/harwindersingh2482', 'https://harvionyx.com'] };

writeFileSync('index.html', `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Harwinder Singh, AI Automation and Cloud Engineer</title>
    <meta name="description" content="Harwinder Singh builds AI software that listens, calls, reports and edits: Syllorbit, voice agents, ChannelOps AI, Vyntravio and harvionyx.com.">
    <meta name="theme-color" content="#e5a91f">
    <meta property="og:type" content="profile">
    <meta property="og:title" content="Harwinder Singh, AI Automation and Cloud Engineer">
    <meta property="og:description" content="AI software that listens, calls, reports and edits.">
    <link rel="canonical" href="${SITE}/">
    <meta property="og:url" content="${SITE}/">
    <meta property="og:image" content="${SITE}/social.jpg">
    <meta property="og:image:alt" content="Harwinder Singh, portrait above a small keyboard of tool logos">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <link rel="preload" href="/src/assets/fonts/mona-sans.woff2" as="font" type="font/woff2" crossorigin>
    <script>try{var n=navigator.connection;if(matchMedia('${LIVE}').matches&&!(n&&n.saveData))document.documentElement.classList.add('live')}catch(e){}</script>
    <script type="application/ld+json">${JSON.stringify(person)}</script>
  </head>
  <body>
    <a class="skip" href="#syllorbit">Skip to my work</a>
    <nav class="bar" aria-label="Main">
      <a class="bar__name" href="#top">Harwinder Singh</a>
      <ul>
        <li><a href="#syllorbit">Work</a></li>
        <li><a href="#experience">Experience</a></li>
        <li><a href="#skills">Skills</a></li>
        <li><a href="#contact">Contact</a></li>
      </ul>
    </nav>
    <main id="top">
      <section class="story" aria-label="Work">
        <div class="stage" data-scene="off">
          <picture class="poster">
            <source media="${LIVE}" srcset="/src/assets/stills/poster-1560.webp 1560w, /src/assets/stills/poster-2340.webp 2340w, /src/assets/stills/poster-3120.webp 3120w" sizes="260vh">
            <source media="${WIDE}" srcset="/src/assets/stills/hero-wide-1100.webp 1100w, /src/assets/stills/hero-wide.webp 1800w" sizes="100vw">
            <img src="/src/assets/stills/hero-tall.webp" srcset="/src/assets/stills/hero-tall-720.webp 720w, /src/assets/stills/hero-tall.webp 1200w" sizes="100vw" alt="Portrait of Harwinder Singh in a black frame above twelve keys with the logos of Claude, OpenAI, LangChain, n8n, Zapier, GitHub, Python, TypeScript, React, Docker, AWS and Cloudflare Workers." fetchpriority="high">
          </picture>
          <canvas aria-hidden="true"></canvas>
        </div>
      <header class="chapter chapter--hero" data-side="left">
        <div class="chapter__text">
          <h1>Harwinder Singh</h1>
          <p class="lead">I build AI software that listens, calls, reports and edits, so people don’t have to do it by hand.</p>
          <p class="actions"><a class="key" href="mailto:harwindersingh2482@gmail.com">Email me</a><a class="key key--bone" ${ext('https://linkedin.com/in/harwindersingh2482')}>LinkedIn</a></p>
        </div>
      </header>${work.map(chapter).join('')}
      <div class="chapter chapter--loop" data-side="centre">
        ${still('loop', 'All five machines and the portrait in a ring, joined by one closed red cable.')}
        <div class="chapter__text">
          <h2>I build the whole loop.</h2>
          <p>The model calls, the interface, the tests and the deployment.</p>
        </div>
      </div>
      </section>

      <section class="about" aria-labelledby="about-title">
        <picture class="about__photo">
          <img src="/src/assets/photos/shirt.webp" srcset="/src/assets/photos/shirt-800.webp 800w, /src/assets/photos/shirt.webp 1254w" sizes="(min-width: 900px) min(100vh, 62vw), 100vw" width="1254" height="1254" alt="Harwinder Singh leaning against a dark wall with folded arms." loading="lazy" decoding="async">
        </picture>
        <div class="about__text">
          <h2 id="about-title">I started by automating spreadsheets. Now I build AI systems.</h2>
          <p>I’m an AI automation and cloud engineer from Hoshiarpur in Punjab, India. Since 2022 I have worked remotely for teams in the UK and Canada.</p>
          <p>I studied computer applications at Guru Nanak Dev University in Amritsar. Much of my work goes into the parts you don’t see: reliability, testing and deployment.</p>
          <p>I speak English, Punjabi and Hindi.</p>
        </div>
      </section>

      <section class="experience" id="experience" aria-labelledby="experience-title">
        <h2 id="experience-title">Experience</h2>
        <div class="job">
          <div class="job__where"><h3>Auto Workforces Inc.</h3><p>January 2024 to today<br>Remote, Canada</p></div>
          <ol class="job__roles">
            <li>
              <h4>AI Automation &amp; Cloud Engineer</h4><p class="when">Since June 2025</p>
              <p>I design and deploy AI automation with Claude, OpenAI and Groq inside everyday business workflows, including the AI interview caller.</p>
              ${caps('claude', 'openai', 'groq', 'zoho')}
              <p class="result"><strong>85%</strong><span>less onboarding time, as reported after I automated the Zoho CRM migration and onboarding</span></p>
            </li>
            <li>
              <h4>Automation Systems &amp; Cloud Support Engineer</h4><p class="when">August 2024 to June 2025</p>
              <p>I redesigned workflows, wrote Python scripts that took over repetitive data entry, and built reporting dashboards in Power BI and Excel.</p>
              ${caps('python', 'powerbi', 'excel')}
            </li>
            <li>
              <h4>IT Systems &amp; Automation Support Engineer</h4><p class="when">January to August 2024</p>
              <p>I connected HubSpot, Apollo.io and Zapier through their APIs, with custom triggers and validation, and tracked down integration failures.</p>
              ${caps('hubspot', 'apollo', 'zapier')}
            </li>
          </ol>
        </div>
        <div class="job">
          <div class="job__where"><h3>The Knowledge Academy</h3><p>October 2022 to December 2023<br>Remote, UK</p></div>
          <ol class="job__roles">
            <li>
              <h4>Systems Automation &amp; Technical Operations Engineer</h4>
              <p>I standardised reporting across more than 20 international regions, automated scheduling in Google Sheets and Excel, and kept track of the availability of over 300 trainers.</p>
              ${caps('sheets', 'excel')}
            </li>
          </ol>
        </div>
      </section>

      <section class="skills" id="skills" aria-labelledby="skills-title">
        <h2 id="skills-title">What I work with</h2>
        <dl>${skills.map(([k, keys, v]) => `
          <div><dt>${k}</dt><dd>${board(keys)}<p>${v}.</p></dd></div>`).join('')}
        </dl>
        <h2 class="skills__second">Education and courses</h2>
        <ul class="certs">
          ${certs.map(([k, v, id]) => `
          <li>${id ? `<span class="cap" aria-hidden="true">${logo(id)}</span>` : ''}<h3>${k}</h3>${v.map((c) => `<p>${c}</p>`).join('')}</li>`).join('').trim()}
          <li><h3>Guru Nanak Dev University</h3><p>Bachelor of Computer Applications, 2019&nbsp;to&nbsp;2022</p></li>
        </ul>
      </section>

      <section class="contact" id="contact" aria-labelledby="contact-title">
        <div class="contact__text">
          <h2 id="contact-title">What does your team still do by hand?</h2>
          <p class="lead">Tell me about it. A few sentences are enough to start.</p>
          <p class="actions"><a class="key" href="mailto:harwindersingh2482@gmail.com">Email me</a><a class="key key--bone" ${ext('https://linkedin.com/in/harwindersingh2482')}>LinkedIn</a><a class="key key--bone" ${ext('https://github.com/harwindersingh2482')}>GitHub</a></p>
          <p class="address"><a href="mailto:harwindersingh2482@gmail.com">harwindersingh2482@gmail.com</a></p>
        </div>
        <picture class="contact__photo">
          <img src="/src/assets/photos/mic.webp" srcset="/src/assets/photos/mic-640.webp 640w, /src/assets/photos/mic.webp 956w" sizes="(min-width: 900px) 42vw, 100vw" width="956" height="1045" alt="Harwinder Singh sitting behind a studio microphone." loading="lazy" decoding="async">
        </picture>
      </section>
    </main>
    <footer><p>© <span data-year>2027</span> Harwinder Singh</p><p>The machines on this page were modelled in Blender. All logos belong to their owners.</p></footer>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`);
console.log('index.html written');
