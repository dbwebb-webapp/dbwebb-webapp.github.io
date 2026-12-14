// Adds the weekly lecture videos from the course's YouTube playlist to the kmom pages.
//
// Reads the playlist's RSS feed and picks the videos titled
// "[webapp] genomgång kmomNN ..." or "[webapp] föreläsning kmomNN ...". Each video is
// embedded once, in a "Veckans genomgång" / "Veckans föreläsning" section placed before
// "Läsanvisningar" (kmom10: before "Uppstart"). Running it again changes nothing unless a
// new video has appeared.
//
// The playlist id is read from the PLAYLIST_ID environment variable (a repository variable
// in GitHub Actions). The title prefix can be changed with TITLE_PREFIX (default "webapp").
//
// Usage: node scripts/add-youtube-videos.mjs [--feed feed.xml] [--report added.json]
//
// With --report the added videos are also written to a JSON file (with the same heading and
// intro text that went on the page), which scripts/post-to-discord.mjs uses to announce them.
import { readFile, writeFile } from 'node:fs/promises';

const PLAYLIST_ID = process.env.PLAYLIST_ID;
const PREFIX = process.env.TITLE_PREFIX ?? 'webapp';
const DOCS = new URL('../src/content/docs/kmom/', import.meta.url);

// The intro uses the presenters from the title ("... kmom01 med Emil (och Mattias)"),
// falling back to the usual line-up when the title doesn't say.
const TYPES = {
  'genomgång': {
    heading: 'Veckans genomgång',
    intro: (who = 'Emil') => `${who} går igenom veckans material och uppgifter i videon nedan.`,
  },
  'föreläsning': {
    heading: 'Veckans föreläsning',
    intro: (who = 'Emil') => `${who} håller veckans föreläsning, här kan du se inspelningen.`,
  },
};
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TITLE = new RegExp(`^\\[${escapeRe(PREFIX)}\\]\\s*(genomgång|föreläsning)\\s*kmom\\s*(\\d{1,2})\\b(?:.*?\\bmed\\s+(.+?))?\\s*$`, 'i');
const IMPORT = "import { YouTube } from 'astro-embed';";
const UNDERLINE = '---------------------------------';

const decode = (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e]));

// The presenters end up in the MDX text, so drop anything MDX could read as markup or code
// ({ } < > [ ] backticks and so on). Names, spaces, commas, "&" and parentheses are kept.
const cleanWho = (s) => s.replace(/[^\p{L}\p{N}\s,&()'.-]/gu, '').replace(/\s+/g, ' ').trim() || undefined;

async function readFeed() {
  const i = process.argv.indexOf('--feed');
  if (i !== -1) return readFile(process.argv[i + 1], 'utf8');
  if (!PLAYLIST_ID) throw new Error('PLAYLIST_ID is not set (repository variable YOUTUBE_PLAYLIST_ID)');
  if (!/^[\w-]+$/.test(PLAYLIST_ID)) throw new Error('PLAYLIST_ID looks wrong');
  const res = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${PLAYLIST_ID}`);
  if (!res.ok) throw new Error(`Feed request failed: ${res.status}`);
  return res.text();
}

function parseVideos(xml) {
  const videos = [];
  for (const [, entry] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const id = entry.match(/<yt:videoId>(.*?)<\/yt:videoId>/)?.[1];
    const title = decode(entry.match(/<title>(.*?)<\/title>/)?.[1] ?? '');
    const published = entry.match(/<published>(.*?)<\/published>/)?.[1] ?? '';
    const m = title.match(TITLE);
    if (id && /^[\w-]{11}$/.test(id) && m) videos.push({ id, published, type: m[1].toLowerCase(), kmom: m[2].padStart(2, '0'), who: m[3] && cleanWho(m[3]) });
  }
  // Oldest first, so several videos for one kmom end up in the order they were published.
  return videos.sort((a, b) => a.published.localeCompare(b.published));
}

const embed = (id) => `<YouTube posterQuality="max" id="${id}" />`;

// Headings on these pages are underlined: "Title" followed by a line of dashes.
const isHeadingAt = (lines, i) => i + 1 < lines.length && /^-{10,}$/.test(lines[i + 1]) && lines[i].trim() !== '';
const findHeading = (lines, title, from = 0) => {
  for (let i = from; i < lines.length - 1; i++) if (isHeadingAt(lines, i) && lines[i].trim() === title) return i;
  return -1;
};

function addVideo(text, { id, type, who }) {
  const { heading, intro } = TYPES[type];
  const lines = text.split('\n');

  // Section already there: add the embed after its last video.
  const sec = findHeading(lines, heading);
  if (sec !== -1) {
    let end = lines.length;
    for (let i = sec + 2; i < lines.length - 1; i++) if (isHeadingAt(lines, i)) { end = i; break; }
    let last = sec;
    for (let i = sec; i < end; i++) if (lines[i].startsWith('<YouTube')) last = i;
    lines.splice(last + 1, 0, '', embed(id));
    return lines.join('\n');
  }

  // New section before "Läsanvisningar" (kmom10 has none: before "Uppstart").
  let anchor = findHeading(lines, 'Läsanvisningar');
  if (anchor === -1) anchor = findHeading(lines, 'Uppstart');
  // The genomgång (Tuesday) always comes before the föreläsning (Wednesday).
  const lecture = type === 'genomgång' ? findHeading(lines, TYPES['föreläsning'].heading) : -1;
  if (lecture !== -1) anchor = lecture;
  if (anchor === -1) throw new Error('Found no place to add the section');
  lines.splice(anchor, 0, heading, UNDERLINE, '', intro(who), '', embed(id), '', '');
  return lines.join('\n');
}

function ensureImport(text) {
  if (text.includes(IMPORT)) return text;
  const end = text.indexOf('\n---', 4);
  return text.slice(0, end + 4) + `\n\n${IMPORT}\n` + text.slice(end + 4);
}

const videos = parseVideos(await readFeed());
let added = 0;
const addedVideos = [];
for (const video of videos) {
  const file = new URL(`kmom${video.kmom}.mdx`, DOCS);
  let text;
  try { text = await readFile(file, 'utf8'); } catch { console.warn(`No page kmom${video.kmom}, skipping ${video.id}`); continue; }
  if (text.includes(`id="${video.id}"`)) continue;
  await writeFile(file, ensureImport(addVideo(text, video)));
  console.log(`kmom${video.kmom}: added ${video.type} ${video.id}`);
  added++;
  const { heading, intro } = TYPES[video.type];
  addedVideos.push({ id: video.id, kmom: video.kmom, type: video.type, heading, text: intro(video.who) });
}

const reportAt = process.argv.indexOf('--report');
if (reportAt !== -1) await writeFile(process.argv[reportAt + 1], JSON.stringify(addedVideos, null, 2));

console.log(added ? `${added} video(s) added` : 'No new videos');
