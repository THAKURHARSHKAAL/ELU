// Each provider turns an OAuth login into { externalId, username, url, followers, reactions, tokens }.
// "reactions" = likes + comments on the latest 25 posts, so every platform is measured the same way.
import { config } from './config.js';

const RECENT = 25;
const GRAPH = 'https://graph.facebook.com/v23.0';
const sum = (list, fn) => (list || []).reduce((n, x) => n + (Number(fn(x)) || 0), 0);
const redirectUri = (p) => `${config.baseUrl}/connect/${p}/callback`;

export class ConnectError extends Error {}

async function api(url, { params, form, token } = {}) {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
  const res = await fetch(u, {
    method: form ? 'POST' : 'GET',
    body: form ? new URLSearchParams(form) : undefined,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const detail = data.error?.message || data.error_message || data.error_description || data.error;
    // Never include the URL: it can hold tokens.
    throw new Error(`${u.hostname} answered ${res.status}: ${detail || 'unknown error'}`);
  }
  return data;
}

const instagram = {
  authUrl: (state) => ['https://www.instagram.com/oauth/authorize', {
    client_id: config.keys.instagram.id, redirect_uri: redirectUri('instagram'),
    response_type: 'code', scope: 'instagram_business_basic', state,
  }],
  async exchange(code) {
    const { id, secret } = config.keys.instagram;
    const raw = await api('https://api.instagram.com/oauth/access_token', {
      form: { client_id: id, client_secret: secret, grant_type: 'authorization_code', redirect_uri: redirectUri('instagram'), code },
    });
    const short = raw.data?.[0] || raw;
    const long = await api('https://graph.instagram.com/access_token', {
      params: { grant_type: 'ig_exchange_token', client_secret: secret, access_token: short.access_token },
    });
    return { access: long.access_token, renewedAt: Date.now() };
  },
  async stats(tokens) {
    // Long-lived tokens last 60 days; renew weekly.
    if (Date.now() - tokens.renewedAt > 7 * 864e5) {
      const r = await api('https://graph.instagram.com/refresh_access_token', {
        params: { grant_type: 'ig_refresh_token', access_token: tokens.access },
      });
      tokens = { access: r.access_token, renewedAt: Date.now() };
    }
    const me = await api('https://graph.instagram.com/me', {
      params: { fields: 'user_id,username,followers_count', access_token: tokens.access },
    });
    const media = await api('https://graph.instagram.com/me/media', {
      params: { fields: 'like_count,comments_count', limit: RECENT, access_token: tokens.access },
    });
    return {
      externalId: String(me.user_id), username: me.username, url: `https://www.instagram.com/${me.username}/`,
      followers: me.followers_count || 0,
      reactions: sum(media.data, (m) => (m.like_count || 0) + (m.comments_count || 0)), tokens,
    };
  },
};

const facebook = {
  authUrl: (state) => ['https://www.facebook.com/v23.0/dialog/oauth', {
    client_id: config.keys.facebook.id, redirect_uri: redirectUri('facebook'),
    response_type: 'code', scope: 'pages_show_list,pages_read_engagement', state,
  }],
  async exchange(code) {
    const { id, secret } = config.keys.facebook;
    const short = await api(`${GRAPH}/oauth/access_token`, {
      params: { client_id: id, client_secret: secret, redirect_uri: redirectUri('facebook'), code },
    });
    const long = await api(`${GRAPH}/oauth/access_token`, {
      params: { grant_type: 'fb_exchange_token', client_id: id, client_secret: secret, fb_exchange_token: short.access_token },
    });
    const pages = await api(`${GRAPH}/me/accounts`, {
      params: { fields: 'id,followers_count,access_token', limit: 100, access_token: long.access_token },
    });
    const top = (pages.data || []).sort((a, b) => (b.followers_count || 0) - (a.followers_count || 0))[0];
    if (!top) throw new ConnectError('Facebook only shares follower counts for Pages. Create a Page, or pick one when Facebook asks, then try again.');
    return { access: top.access_token, pageId: top.id };
  },
  async stats(tokens) {
    const page = await api(`${GRAPH}/${tokens.pageId}`, {
      params: { fields: 'id,name,link,followers_count', access_token: tokens.access },
    });
    const posts = await api(`${GRAPH}/${tokens.pageId}/posts`, {
      params: { fields: 'reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)', limit: RECENT, access_token: tokens.access },
    });
    return {
      externalId: page.id, username: page.name, url: page.link || `https://www.facebook.com/${page.id}`,
      followers: page.followers_count || 0,
      reactions: sum(posts.data, (p) => (p.reactions?.summary?.total_count || 0) + (p.comments?.summary?.total_count || 0)),
      tokens,
    };
  },
};

const youtube = {
  authUrl: (state) => ['https://accounts.google.com/o/oauth2/v2/auth', {
    client_id: config.keys.youtube.id, redirect_uri: redirectUri('youtube'), response_type: 'code',
    scope: 'https://www.googleapis.com/auth/youtube.readonly', access_type: 'offline', prompt: 'consent', state,
  }],
  async exchange(code) {
    const { id, secret } = config.keys.youtube;
    const t = await api('https://oauth2.googleapis.com/token', {
      form: { client_id: id, client_secret: secret, grant_type: 'authorization_code', redirect_uri: redirectUri('youtube'), code },
    });
    return { access: t.access_token, refresh: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000 };
  },
  async stats(tokens) {
    if (tokens.expiresAt < Date.now() + 60_000) {
      const { id, secret } = config.keys.youtube;
      const t = await api('https://oauth2.googleapis.com/token', {
        form: { client_id: id, client_secret: secret, grant_type: 'refresh_token', refresh_token: tokens.refresh },
      });
      tokens = { ...tokens, access: t.access_token, expiresAt: Date.now() + t.expires_in * 1000 };
    }
    const yt = (path, params) => api(`https://www.googleapis.com/youtube/v3/${path}`, { params, token: tokens.access });
    const ch = (await yt('channels', { part: 'snippet,statistics,contentDetails', mine: 'true' })).items?.[0];
    if (!ch) throw new ConnectError('That Google account has no YouTube channel.');
    if (ch.statistics.hiddenSubscriberCount) throw new ConnectError('Your subscriber count is hidden. Make it public in YouTube Studio, then try again.');
    let reactions = 0;
    if (Number(ch.statistics.videoCount) > 0) {
      const uploads = await yt('playlistItems', { part: 'contentDetails', playlistId: ch.contentDetails.relatedPlaylists.uploads, maxResults: RECENT });
      const ids = (uploads.items || []).map((i) => i.contentDetails.videoId).join(',');
      if (ids) {
        const videos = await yt('videos', { part: 'statistics', id: ids });
        reactions = sum(videos.items, (v) => Number(v.statistics.likeCount || 0) + Number(v.statistics.commentCount || 0));
      }
    }
    return {
      externalId: ch.id, username: ch.snippet.title, url: `https://www.youtube.com/channel/${ch.id}`,
      followers: Number(ch.statistics.subscriberCount) || 0, reactions, tokens,
    };
  },
};

export const providers = { instagram, facebook, youtube };
export function authUrl(platform, state) {
  const [base, params] = providers[platform].authUrl(state);
  return `${base}?${new URLSearchParams(params)}`;
}
