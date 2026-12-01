/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Consulta com TEXTO + parâmetros posicionais ($1, $2...), para os poucos pontos que montam a cláusula a partir de uma
 * lista fechada. O driver 0.10 aceitava `sql(texto, params)`; o 1.x só aceita `sql.query(texto, params)` e lança erro na
 * forma antiga. Usa `query` quando existe e cai na forma antiga só para dublês de teste (jest.fn) e adaptadores sem ela.
 */
export function queryText(sql, text, params = []) {
  if (sql && typeof sql.query === 'function') return sql.query(text, params);
  return sql(text, params);
}
