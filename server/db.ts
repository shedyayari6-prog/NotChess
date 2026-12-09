export type Query = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>
export interface Db { query: Query; tx<R>(fn: (q: Query) => Promise<R>): Promise<R> }

import pg from 'pg'
export function pgDb(url: string): Db {
  const pool = new pg.Pool({ connectionString: url })
  return {
    query: async (sql, params) => (await pool.query(sql, params as unknown[])).rows,
    async tx(fn) {
      const c = await pool.connect()
      try {
        await c.query('begin')
        const out = await fn(async (sql, params) => (await c.query(sql, params as unknown[])).rows)
        await c.query('commit')
        return out
      } catch (e) { await c.query('rollback'); throw e } finally { c.release() }
    },
  }
}
