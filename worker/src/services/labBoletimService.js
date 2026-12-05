/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * labBoletimService.js — desempenho por competência do Laboratório guardado na conta (migração 055; decisão D-6 do dono).
 * O aparelho continua sendo a fonte do dia a dia (frontend/modulos/laboratorio/js/lab-boletim.js); a conta guarda uma
 * cópia para o mesmo desempenho aparecer em outro aparelho. Só a própria pessoa lê e grava; nada agrega entre pessoas.
 *
 * Mescla por MÁXIMO em cada contador: os contadores só crescem, então o maior valor visto é o mais recente. Isso torna
 * o envio idempotente (reenviar o mesmo boletim não soma de novo) e nunca rebaixa o que outro aparelho já enviou.
 * Atrás da flag lab_boletim_conta_enabled: desligada, as duas ações respondem { enabled: false } e nada é lido ou gravado.
 */
import * as E from '../errors.js';
import { isEnabled } from './featureFlagService.js';

export const FLAG_KEY = 'lab_boletim_conta_enabled';
const COLUNAS = Object.freeze(['acertos', 'erros', 'dicas', 'pulos', 'fora_de_ordem', 'sem_apoio']);
const ID = /^[a-z_]{1,20}$/;
const TETO = 100000;
const MAX_LINHAS = 30;

function contador(v) {
  return Number.isInteger(v) && v > 0 ? Math.min(v, TETO) : 0;
}

/** Valida e normaliza a lista enviada pelo aparelho (formato de LabBoletim.paraConta). Lança ValidationError. */
export function normalizarEntrada(input) {
  const lista = input && Array.isArray(input.competencias) ? input.competencias : null;
  if (!lista) throw E.ValidationError('Envie a lista de competências.');
  if (lista.length > MAX_LINHAS) throw E.ValidationError('Competências demais em um envio.');
  const vistas = new Set();
  const out = [];
  for (const item of lista) {
    const id = item && typeof item.competencia === 'string' ? item.competencia : '';
    if (!ID.test(id)) throw E.ValidationError('Competência inválida.');
    if (vistas.has(id)) continue;
    vistas.add(id);
    const linha = { competencia: id };
    for (const c of COLUNAS) linha[c] = contador(item[c]);
    // Mesma regra do CHECK da tabela: acerto sem apoio é um tipo de acerto.
    linha.sem_apoio = Math.min(linha.sem_apoio, linha.acertos);
    out.push(linha);
  }
  return out;
}

function paraCliente(r) {
  return {
    competencia: r.competencia,
    acertos: Number(r.acertos), erros: Number(r.erros), dicas: Number(r.dicas), pulos: Number(r.pulos),
    fora_de_ordem: Number(r.fora_de_ordem), sem_apoio: Number(r.sem_apoio),
  };
}

async function lerDaConta(sql, profileId) {
  const rows = await sql`
    SELECT competencia, acertos, erros, dicas, pulos, fora_de_ordem, sem_apoio
    FROM lab_boletim_competencia WHERE profile_id = ${profileId}::uuid ORDER BY competencia
  `;
  return rows.map(paraCliente);
}

export async function getMine(sql, identity) {
  if (!(await isEnabled(sql, FLAG_KEY, identity))) return { success: true, enabled: false, competencias: [] };
  return { success: true, enabled: true, competencias: await lerDaConta(sql, identity.profileId) };
}

export async function sync(sql, identity, input) {
  if (!(await isEnabled(sql, FLAG_KEY, identity))) return { success: true, enabled: false, competencias: [] };
  const linhas = normalizarEntrada(input);
  for (const l of linhas) {
    await sql`
      INSERT INTO lab_boletim_competencia AS b (profile_id, competencia, acertos, erros, dicas, pulos, fora_de_ordem, sem_apoio)
      VALUES (${identity.profileId}::uuid, ${l.competencia}, ${l.acertos}, ${l.erros}, ${l.dicas}, ${l.pulos}, ${l.fora_de_ordem}, ${l.sem_apoio})
      ON CONFLICT (profile_id, competencia) DO UPDATE SET
        acertos = GREATEST(b.acertos, EXCLUDED.acertos),
        erros = GREATEST(b.erros, EXCLUDED.erros),
        dicas = GREATEST(b.dicas, EXCLUDED.dicas),
        pulos = GREATEST(b.pulos, EXCLUDED.pulos),
        fora_de_ordem = GREATEST(b.fora_de_ordem, EXCLUDED.fora_de_ordem),
        sem_apoio = GREATEST(b.sem_apoio, EXCLUDED.sem_apoio),
        updated_at = now()
    `;
  }
  return { success: true, enabled: true, competencias: await lerDaConta(sql, identity.profileId) };
}

/** Apaga a cópia da conta (o botão "Apagar" da tela de desempenho, com a conta ligada, apaga aparelho e conta). */
export async function clear(sql, identity) {
  if (!(await isEnabled(sql, FLAG_KEY, identity))) return { success: true, enabled: false };
  await sql`DELETE FROM lab_boletim_competencia WHERE profile_id = ${identity.profileId}::uuid`;
  return { success: true, enabled: true };
}
