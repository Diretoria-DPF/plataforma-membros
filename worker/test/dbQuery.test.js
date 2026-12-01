/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * dbQuery.test.js — consultas com texto + parâmetros funcionam no driver do Neon 0.10 (sql(texto, params)) e no 1.x
 * (só sql.query(texto, params)); e nenhum serviço volta a chamar sql(texto, params) direto.
 */
import { jest } from '@jest/globals';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { queryText } from '../src/dbQuery.js';

describe('queryText', () => {
  test('usa sql.query quando o driver a oferece (Neon 1.x)', async () => {
    const sql = jest.fn(() => { throw new Error('forma antiga'); });
    sql.query = jest.fn(async () => [{ ok: 1 }]);
    await expect(queryText(sql, 'SELECT $1', [1])).resolves.toEqual([{ ok: 1 }]);
    expect(sql.query).toHaveBeenCalledWith('SELECT $1', [1]);
    expect(sql).not.toHaveBeenCalled();
  });

  test('cai em sql(texto, params) sem query (dublês e driver antigo); params padrão é []', async () => {
    const sql = jest.fn(async () => []);
    await queryText(sql, 'SELECT 1');
    expect(sql).toHaveBeenCalledWith('SELECT 1', []);
  });

  test('nenhum arquivo de src/ chama sql( com texto direto', () => {
    const offenders = [];
    const walk = (dir) => {
      for (const ent of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, ent.name);
        if (ent.isDirectory()) walk(p);
        else if (p.endsWith('.js') && /await sql\(\s*(\n|['"`])/.test(readFileSync(p, 'utf8'))) offenders.push(p);
      }
    };
    walk(new URL('../src', import.meta.url).pathname);
    expect(offenders).toEqual([]);
  });
});
