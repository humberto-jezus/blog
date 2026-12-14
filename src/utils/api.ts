import { BlogPost, PageContent } from '../types';

const TOKEN_STORAGE_KEY = 'admin_session_token';
const POSTS_CACHE_KEY = 'blog_cache_posts_v1';
const PAGES_CACHE_KEY = 'blog_cache_pages_v1';
const CACHE_TTL_MS = 60_000;

interface CacheEntry<T> {
  data: T;
  ts: number;
}

let postsMemCache: CacheEntry<BlogPost[]> | null = null;
let postsInFlight: Promise<BlogPost[]> | null = null;
const postDetailMemCache = new Map<string, CacheEntry<BlogPost | null>>();
const pageMemCache = new Map<string, CacheEntry<PageContent | null>>();
const pageInFlight = new Map<string, Promise<PageContent | null>>();

function readSessionCache<T>(key: string): CacheEntry<T> | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.ts !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeSessionCache<T>(key: string, data: T): void {
  try {
    sessionStorage.setItem(key, JSON.stringify({ data, ts: Date.now() }));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function getCachedPosts(): BlogPost[] | null {
  if (postsMemCache) return postsMemCache.data;
  const stored = readSessionCache<BlogPost[]>(POSTS_CACHE_KEY);
  if (stored) {
    postsMemCache = stored;
    return stored.data;
  }
  return null;
}

export function getCachedPageById(id: string): PageContent | null | undefined {
  const mem = pageMemCache.get(id);
  if (mem) return mem.data;
  const stored = readSessionCache<Record<string, PageContent>>(PAGES_CACHE_KEY);
  if (stored && Object.prototype.hasOwnProperty.call(stored.data, id)) {
    const val = stored.data[id] ?? null;
    pageMemCache.set(id, { data: val, ts: stored.ts });
    return val;
  }
  return undefined;
}

export function invalidateBlogCache(): void {
  postsMemCache = null;
  postsInFlight = null;
  postDetailMemCache.clear();
  pageMemCache.clear();
  pageInFlight.clear();
  try {
    sessionStorage.removeItem(POSTS_CACHE_KEY);
    sessionStorage.removeItem(PAGES_CACHE_KEY);
  } catch {
    // ignore
  }
}

function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchPosts(language?: 'pt' | 'en', forceRefresh = false): Promise<BlogPost[]> {
  if (language) {
    const res = await fetch(`/api/posts?language=${encodeURIComponent(language)}`);
    if (!res.ok) throw new Error('Falha ao carregar artigos.');
    return res.json();
  }

  if (!forceRefresh) {
    const cached = postsMemCache || readSessionCache<BlogPost[]>(POSTS_CACHE_KEY);
    if (cached) {
      postsMemCache = cached;
      if (Date.now() - cached.ts < CACHE_TTL_MS) {
        return cached.data;
      }
    }
  }

  if (postsInFlight) return postsInFlight;

  postsInFlight = fetch('/api/posts?summary=1')
    .then(async (res) => {
      if (!res.ok) throw new Error('Falha ao carregar artigos.');
      const data = (await res.json()) as BlogPost[];
      postsMemCache = { data, ts: Date.now() };
      writeSessionCache(POSTS_CACHE_KEY, data);
      return data;
    })
    .finally(() => {
      postsInFlight = null;
    });

  return postsInFlight;
}

export async function fetchPostById(id: string): Promise<BlogPost | null> {
  const mem = postDetailMemCache.get(id);
  if (mem && Date.now() - mem.ts < CACHE_TTL_MS) {
    return mem.data;
  }
  const res = await fetch(`/api/posts/${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error('Falha ao carregar o artigo.');
  }
  const post = (await res.json()) as BlogPost;
  postDetailMemCache.set(id, { data: post, ts: Date.now() });
  return post;
}

export interface SavePostPayload {
  title: string;
  excerpt: string;
  content: string;
  category: string;
  imageUrl: string;
  date: string;
  readTime: string;
  author: string;
  authorPhotoUrl?: string;
  language: 'pt' | 'en';
}

export async function createPost(payload: SavePostPayload): Promise<BlogPost> {
  const res = await fetch('/api/posts', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao publicar o artigo.');
  }
  invalidateBlogCache();
  return data;
}

export async function updatePost(id: string, payload: SavePostPayload): Promise<BlogPost> {
  const res = await fetch(`/api/posts/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao atualizar o artigo.');
  }
  invalidateBlogCache();
  return data;
}

export async function deletePost(id: string): Promise<void> {
  const res = await fetch(`/api/posts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Falha ao excluir o artigo.');
  }
  invalidateBlogCache();
}

export async function fetchPages(): Promise<PageContent[]> {
  const res = await fetch('/api/pages');
  if (!res.ok) {
    throw new Error('Falha ao carregar páginas.');
  }
  return res.json();
}

export async function fetchPageById(id: string, forceRefresh = false): Promise<PageContent | null> {
  if (!forceRefresh) {
    const mem = pageMemCache.get(id);
    if (mem && Date.now() - mem.ts < CACHE_TTL_MS) {
      return mem.data;
    }
    const stored = readSessionCache<Record<string, PageContent>>(PAGES_CACHE_KEY);
    if (stored && Object.prototype.hasOwnProperty.call(stored.data, id)) {
      const val = stored.data[id] ?? null;
      pageMemCache.set(id, { data: val, ts: stored.ts });
      if (Date.now() - stored.ts < CACHE_TTL_MS) {
        return val;
      }
    }
  }

  const inflight = pageInFlight.get(id);
  if (inflight) return inflight;

  const req = fetch(`/api/pages/${encodeURIComponent(id)}`)
    .then(async (res) => {
      if (res.status === 404) return null;
      if (!res.ok) {
        throw new Error('Falha ao carregar a página.');
      }
      const page = (await res.json()) as PageContent;
      pageMemCache.set(id, { data: page, ts: Date.now() });
      const existing = readSessionCache<Record<string, PageContent>>(PAGES_CACHE_KEY)?.data ?? {};
      writeSessionCache(PAGES_CACHE_KEY, { ...existing, [id]: page });
      return page;
    })
    .finally(() => {
      pageInFlight.delete(id);
    });

  pageInFlight.set(id, req);
  return req;
}

export interface SavePagePayload {
  title: string;
  subtitle?: string;
  content: string;
  showInNav?: boolean;
  homeConfig?: PageContent['homeConfig'];
  aboutConfig?: PageContent['aboutConfig'];
  sections?: PageContent['sections'];
}

export async function createPage(payload: SavePagePayload & { id: string }): Promise<PageContent> {
  const res = await fetch('/api/pages', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao criar a página.');
  }
  invalidateBlogCache();
  return data;
}

export async function updatePage(id: string, payload: SavePagePayload): Promise<PageContent> {
  const res = await fetch(`/api/pages/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao salvar a página.');
  }
  invalidateBlogCache();
  return data;
}

export async function deletePage(id: string): Promise<void> {
  const res = await fetch(`/api/pages/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Falha ao excluir a página.');
  }
  invalidateBlogCache();
}
