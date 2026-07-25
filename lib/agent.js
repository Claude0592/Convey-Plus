const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_STATE = {
  schedule: { enabled: true, time: '09:00', timezone: 'America/New_York' },
  campaign: {
    audience: 'Busy families and local professionals',
    tone: 'Warm, trustworthy, and clear',
    callToAction: 'Book your delivery today',
    brandColor: '#ff5a36'
  },
  history: []
};

function loadState(file) {
  try { return { ...DEFAULT_STATE, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; }
  catch { return structuredClone(DEFAULT_STATE); }
}

function saveState(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(state, null, 2));
}

function statusFromEnv(env) {
  return {
    openai: Boolean(env.OPENAI_API_KEY),
    facebook: Boolean(env.FACEBOOK_PAGE_ID && env.FACEBOOK_PAGE_TOKEN && env.PUBLIC_BASE_URL),
    tiktok: Boolean(env.TIKTOK_ACCESS_TOKEN && env.PUBLIC_BASE_URL)
  };
}

function nextRun(schedule, now = new Date()) {
  if (!schedule.enabled) return null;
  const [hour, minute] = schedule.time.split(':').map(Number);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: schedule.timezone, hour: '2-digit', minute: '2-digit', hour12: false
  }).formatToParts(now);
  const localMinutes = Number(parts.find(p => p.type === 'hour').value) * 60 +
    Number(parts.find(p => p.type === 'minute').value);
  let delta = hour * 60 + minute - localMinutes;
  if (delta <= 0) delta += 24 * 60;
  return new Date(now.getTime() + delta * 60_000).toISOString();
}

async function openai(pathname, body, env) {
  const response = await fetch(`https://api.openai.com/v1/${pathname}`, {
    method: 'POST', headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`OpenAI request failed (${response.status})`);
  return response.json();
}

async function generatePost(campaign, env) {
  if (!env.OPENAI_API_KEY) {
    return {
      caption: 'Your day is already full — let ConveyPlus handle the delivery. Fast, dependable, and right when you need it. Book your delivery today. #ConveyPlus #DeliveredWithCare',
      imageUrl: '/demo-flyer.svg', demo: true
    };
  }
  const prompt = `Write one concise social caption for ConveyPlus, a local delivery service. Audience: ${campaign.audience}. Tone: ${campaign.tone}. CTA: ${campaign.callToAction}. Include at most 3 useful hashtags. Return only the caption.`;
  const text = await openai('responses', { model: env.OPENAI_TEXT_MODEL || 'gpt-4.1-mini', input: prompt }, env);
  const caption = text.output_text || text.output?.flatMap(o => o.content || []).find(c => c.text)?.text;
  const image = await openai('images/generations', {
    model: env.OPENAI_IMAGE_MODEL || 'gpt-image-1', size: '1024x1024',
    prompt: `Premium square social flyer for ConveyPlus local delivery. Clean editorial layout, energetic courier and package, brand color ${campaign.brandColor}, ample negative space. Include only the exact headline "DELIVERY, HANDLED." and small text "CONVEYPLUS". No logos, no extra text.`
  }, env);
  const data = image.data?.[0];
  return { caption, imageUrl: data.url || `data:image/png;base64,${data.b64_json}`, demo: false };
}

async function publishFacebook(post, env) {
  const body = new URLSearchParams({ url: post.imageUrl, caption: post.caption, access_token: env.FACEBOOK_PAGE_TOKEN });
  const response = await fetch(`https://graph.facebook.com/v23.0/${env.FACEBOOK_PAGE_ID}/photos`, { method: 'POST', body });
  if (!response.ok) throw new Error(`Facebook publish failed (${response.status})`);
  return response.json();
}

async function publishTikTok(post, env) {
  const response = await fetch('https://open.tiktokapis.com/v2/post/publish/content/init/', {
    method: 'POST', headers: { Authorization: `Bearer ${env.TIKTOK_ACCESS_TOKEN}`, 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify({ post_info: { title: post.caption, privacy_level: 'PUBLIC_TO_EVERYONE', disable_comment: false }, source_info: { source: 'PULL_FROM_URL', photo_cover_index: 0, photo_images: [post.imageUrl] }, post_mode: 'DIRECT_POST', media_type: 'PHOTO' })
  });
  if (!response.ok) throw new Error(`TikTok publish failed (${response.status})`);
  return response.json();
}

module.exports = { DEFAULT_STATE, loadState, saveState, statusFromEnv, nextRun, generatePost, publishFacebook, publishTikTok };
