// Сховище на Postgres (Supabase): одна таблиця trainer_docs (coll, id, data jsonb).
// Той самий інтерфейс, що й store-appwrite.js: get/list/create/update/remove.
export const DDL = `
create table if not exists public.trainer_docs (
  coll text not null, id text not null, data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), primary key (coll, id));
create index if not exists trainer_docs_tid on public.trainer_docs (coll, (data->>'tid'));
create index if not exists trainer_docs_day on public.trainer_docs (coll, (data->>'day'));
create index if not exists trainer_docs_client on public.trainer_docs (coll, (data->>'client_id'));
create index if not exists trainer_docs_session on public.trainer_docs (coll, (data->>'session_id'));
alter table public.trainer_docs enable row level security;`;

const fld = (f) => { if (!/^[a-z_]+$/.test(f)) throw new Error("bad field " + f); return f; };
const idOut = (s) => (/^\d+$/.test(s) ? Number(s) : s);
const out = (r) => (r ? { ...r.data, id: idOut(r.id), created_at: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at } : null);
const strip = (data) => { const o = { ...data }; delete o.id; delete o.created_at; return o; };

export function pgStore(sql) {
  const q = (text, params = []) => sql.unsafe(text, params);
  return {
    async ensureSchema() { await q(DDL); },
    async get(c, id) { const r = await q("select id, data, created_at from public.trainer_docs where coll=$1 and id=$2", [c, String(id)]); return out(r[0]); },
    async list(c, filters = []) {
      const params = [c]; const w = ["coll=$1"];
      for (const [f0, op, v] of filters) {
        const f = fld(f0); const col = f === "id" ? "id" : `(data->>'${f}')`;
        if (op === "null") { w.push(`${col} is null`); continue; }
        if (op === "in") { if (!v.length) return []; params.push(v.map(String)); w.push(`${col} = any($${params.length}::text[])`); continue; }
        params.push(String(v));
        const p = `$${params.length}`;
        if (op === "eq") w.push(`${col} = ${p}`);
        else if (op === "ne") w.push(`${col} is distinct from ${p}`);
        else if (op === "gte") w.push(`${col} >= ${p}`);
        else if (op === "lte") w.push(`${col} <= ${p}`);
        else throw new Error("bad op " + op);
      }
      const r = await q(`select id, data, created_at from public.trainer_docs where ${w.join(" and ")} order by created_at, id`, params);
      return r.map(out);
    },
    async create(c, data, id) {
      const key = String(id ?? data.id);
      try {
        const r = await q("insert into public.trainer_docs (coll, id, data) values ($1,$2,$3::jsonb) returning id, data, created_at", [c, key, JSON.stringify(strip(data))]);
        return out(r[0]);
      } catch (e) { if (e.code === "23505") { const x = new Error("conflict"); x.status = 409; throw x; } throw e; }
    },
    async update(c, id, data) {
      const r = await q("update public.trainer_docs set data = data || $3::jsonb where coll=$1 and id=$2 returning id, data, created_at", [c, String(id), JSON.stringify(strip(data))]);
      if (!r.length) { const x = new Error("not found"); x.status = 404; throw x; }
      return out(r[0]);
    },
    async remove(c, id) { await q("delete from public.trainer_docs where coll=$1 and id=$2", [c, String(id)]); },
  };
}
