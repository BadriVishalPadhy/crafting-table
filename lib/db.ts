import { neon } from "@neondatabase/serverless";

/**
 * Postgres (Neon) when DATABASE_URL is set; in-memory otherwise (dev only, resets on restart).
 * Tables: users, projects (files as JSON), messages (chat per project), publishes, quota (atomic counters for spend guards).
 */

export interface User {
  id: string;           // "gh_<githubId>"
  login: string;
  name: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export type Files = Record<string, string>; // "/App.tsx" -> code

export interface Project {
  id: string;
  ownerId: string;
  name: string;
  files: Files;
  publishedSlug: string | null;
  spentCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  projectId: string;
  role: "user" | "assistant";
  content: string;       // user text, or the assistant's short summary of what it changed
  createdAt: string;
}

export interface Publish {
  slug: string;
  projectId: string;
  ownerId: string;
  name: string;
  files: Files;
  publishedAt: string;
}

export interface Store {
  upsertUser(u: User): Promise<void>;
  getUser(id: string): Promise<User | null>;

  createProject(p: Project): Promise<void>;
  getProject(id: string): Promise<Project | null>;
  listProjects(ownerId: string): Promise<Project[]>;
  updateProject(id: string, patch: Partial<Pick<Project, "name" | "files" | "publishedSlug" | "spentCents" | "updatedAt">>): Promise<void>;
  deleteProject(id: string): Promise<void>;
  countProjectsSince(ownerId: string, since: Date): Promise<number>;

  addMessage(m: Message): Promise<void>;
  listMessages(projectId: string, limit?: number): Promise<Message[]>;

  upsertPublish(p: Publish): Promise<void>;
  getPublish(slug: string): Promise<Publish | null>;
  listRecentPublishes(limit?: number): Promise<Pick<Publish, "slug" | "name" | "publishedAt">[]>;

  /**
   * Atomically add `delta` to a counter row, but only if the result stays within `max`.
   * Returns false (and changes nothing) when a limit would be exceeded. One statement, so
   * concurrent requests cannot all slip under a cap. Rows expire; `expiresAt` is set on create.
   */
  bumpQuota(key: string, delta: { n: number; cents: number }, max: { n: number; cents: number }, expiresAt: Date): Promise<boolean>;
}

/* ------------------------------ in-memory ------------------------------ */

function memoryStore(): Store {
  console.warn("[db] DATABASE_URL not set: using in-memory store (dev only)");
  const users = new Map<string, User>();
  const projects = new Map<string, Project>();
  const messages: Message[] = [];
  const publishes = new Map<string, Publish>();
  const quota = new Map<string, { n: number; cents: number; exp: number }>();
  return {
    async upsertUser(u) { users.set(u.id, u); },
    async getUser(id) { return users.get(id) ?? null; },
    async createProject(p) { projects.set(p.id, p); },
    async getProject(id) { return projects.get(id) ?? null; },
    async listProjects(owner) { return [...projects.values()].filter((p) => p.ownerId === owner).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)); },
    async updateProject(id, patch) { const p = projects.get(id); if (p) projects.set(id, { ...p, ...patch }); },
    async deleteProject(id) { projects.delete(id); },
    async countProjectsSince(owner, since) { return [...projects.values()].filter((p) => p.ownerId === owner && new Date(p.createdAt) >= since).length; },
    async addMessage(m) { messages.push(m); },
    async listMessages(pid, limit = 50) { return messages.filter((m) => m.projectId === pid).slice(-limit); },
    async upsertPublish(p) { publishes.set(p.slug, p); },
    async getPublish(slug) { return publishes.get(slug) ?? null; },
    async listRecentPublishes(limit = 6) {
      return [...publishes.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, limit).map(({ slug, name, publishedAt }) => ({ slug, name, publishedAt }));
    },
    async bumpQuota(key, delta, max, expiresAt) {
      const now = Date.now();
      for (const [k, v] of quota) if (v.exp < now) quota.delete(k);
      const cur = quota.get(key) ?? { n: 0, cents: 0, exp: expiresAt.getTime() };
      const n = cur.n + delta.n, cents = cur.cents + delta.cents;
      if (n > max.n || cents > max.cents) return false;
      quota.set(key, { n, cents, exp: cur.exp });
      return true;
    },
  };
}

/* -------------------------------- neon --------------------------------- */

function neonStore(url: string): Store {
  const sql = neon(url);
  let ready: Promise<void> | null = null;
  const ensure = () => (ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS users (id text PRIMARY KEY, login text NOT NULL, name text, avatar_url text, created_at timestamptz NOT NULL)`;
    await sql`CREATE TABLE IF NOT EXISTS projects (id text PRIMARY KEY, owner_id text NOT NULL, name text NOT NULL, files jsonb NOT NULL, published_slug text, spent_cents int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL, updated_at timestamptz NOT NULL)`;
    await sql`CREATE INDEX IF NOT EXISTS projects_owner_idx ON projects (owner_id, updated_at DESC)`;
    await sql`CREATE TABLE IF NOT EXISTS messages (id text PRIMARY KEY, project_id text NOT NULL, role text NOT NULL, content text NOT NULL, created_at timestamptz NOT NULL)`;
    await sql`CREATE INDEX IF NOT EXISTS messages_project_idx ON messages (project_id, created_at)`;
    await sql`CREATE TABLE IF NOT EXISTS publishes (slug text PRIMARY KEY, project_id text NOT NULL, owner_id text NOT NULL, name text NOT NULL, files jsonb NOT NULL, published_at timestamptz NOT NULL)`;
    await sql`CREATE TABLE IF NOT EXISTS quota (key text PRIMARY KEY, n int NOT NULL DEFAULT 0, cents int NOT NULL DEFAULT 0, expires_at timestamptz NOT NULL)`;
  })());

  const user = (r: Record<string, unknown>): User => ({
    id: r.id as string, login: r.login as string, name: (r.name as string) ?? null,
    avatarUrl: (r.avatar_url as string) ?? null, createdAt: new Date(r.created_at as string).toISOString(),
  });
  const project = (r: Record<string, unknown>): Project => ({
    id: r.id as string, ownerId: r.owner_id as string, name: r.name as string, files: r.files as Files,
    publishedSlug: (r.published_slug as string) ?? null, spentCents: r.spent_cents as number,
    createdAt: new Date(r.created_at as string).toISOString(), updatedAt: new Date(r.updated_at as string).toISOString(),
  });

  return {
    async upsertUser(u) {
      await ensure();
      await sql`INSERT INTO users VALUES (${u.id}, ${u.login}, ${u.name}, ${u.avatarUrl}, ${u.createdAt})
                ON CONFLICT (id) DO UPDATE SET login = EXCLUDED.login, name = EXCLUDED.name, avatar_url = EXCLUDED.avatar_url`;
    },
    async getUser(id) { await ensure(); const r = await sql`SELECT * FROM users WHERE id = ${id}`; return r[0] ? user(r[0]) : null; },
    async createProject(p) {
      await ensure();
      await sql`INSERT INTO projects VALUES (${p.id}, ${p.ownerId}, ${p.name}, ${JSON.stringify(p.files)}::jsonb, ${p.publishedSlug}, ${p.spentCents}, ${p.createdAt}, ${p.updatedAt})`;
    },
    async getProject(id) { await ensure(); const r = await sql`SELECT * FROM projects WHERE id = ${id}`; return r[0] ? project(r[0]) : null; },
    async listProjects(owner) { await ensure(); return (await sql`SELECT * FROM projects WHERE owner_id = ${owner} ORDER BY updated_at DESC LIMIT 100`).map(project); },
    async updateProject(id, patch) {
      await ensure();
      const cur = await this.getProject(id);
      if (!cur) return;
      const n = { ...cur, ...patch };
      await sql`UPDATE projects SET name = ${n.name}, files = ${JSON.stringify(n.files)}::jsonb, published_slug = ${n.publishedSlug}, spent_cents = ${n.spentCents}, updated_at = ${n.updatedAt} WHERE id = ${id}`;
    },
    async deleteProject(id) { await ensure(); await sql`DELETE FROM projects WHERE id = ${id}`; await sql`DELETE FROM messages WHERE project_id = ${id}`; },
    async countProjectsSince(owner, since) {
      await ensure();
      const r = await sql`SELECT count(*)::int AS n FROM projects WHERE owner_id = ${owner} AND created_at >= ${since.toISOString()}`;
      return r[0].n as number;
    },
    async addMessage(m) { await ensure(); await sql`INSERT INTO messages VALUES (${m.id}, ${m.projectId}, ${m.role}, ${m.content}, ${m.createdAt})`; },
    async listMessages(pid, limit = 50) {
      await ensure();
      const rows = await sql`SELECT * FROM messages WHERE project_id = ${pid} ORDER BY created_at DESC LIMIT ${limit}`;
      return rows.reverse().map((r) => ({ id: r.id as string, projectId: r.project_id as string, role: r.role as Message["role"], content: r.content as string, createdAt: new Date(r.created_at as string).toISOString() }));
    },
    async upsertPublish(p) {
      await ensure();
      await sql`INSERT INTO publishes VALUES (${p.slug}, ${p.projectId}, ${p.ownerId}, ${p.name}, ${JSON.stringify(p.files)}::jsonb, ${p.publishedAt})
                ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, files = EXCLUDED.files, published_at = EXCLUDED.published_at`;
    },
    async getPublish(slug) {
      await ensure();
      const r = await sql`SELECT * FROM publishes WHERE slug = ${slug}`;
      if (!r[0]) return null;
      const p = r[0];
      return { slug: p.slug as string, projectId: p.project_id as string, ownerId: p.owner_id as string, name: p.name as string, files: p.files as Files, publishedAt: new Date(p.published_at as string).toISOString() };
    },
    async listRecentPublishes(limit = 6) {
      await ensure();
      const rows = await sql`SELECT slug, name, published_at FROM publishes ORDER BY published_at DESC LIMIT ${limit}`;
      return rows.map((r) => ({ slug: r.slug as string, name: r.name as string, publishedAt: new Date(r.published_at as string).toISOString() }));
    },
    async bumpQuota(key, delta, max, expiresAt) {
      await ensure();
      // Upsert with the limit in the WHERE clause: Postgres takes a row lock, so two concurrent
      // callers serialize and the second one sees the first one's increment.
      const rows = await sql`INSERT INTO quota (key, n, cents, expires_at) VALUES (${key}, ${delta.n}, ${delta.cents}, ${expiresAt.toISOString()})
                             ON CONFLICT (key) DO UPDATE SET n = quota.n + ${delta.n}, cents = quota.cents + ${delta.cents}
                             WHERE quota.n + ${delta.n} <= ${max.n} AND quota.cents + ${delta.cents} <= ${max.cents}
                             RETURNING n`;
      if (Math.random() < 0.02) await sql`DELETE FROM quota WHERE expires_at < now()`;
      return rows.length > 0;
    },
  };
}

const g = globalThis as unknown as { __store?: Store };
export function db(): Store {
  g.__store ??= process.env.DATABASE_URL ? neonStore(process.env.DATABASE_URL) : memoryStore();
  return g.__store;
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
}
