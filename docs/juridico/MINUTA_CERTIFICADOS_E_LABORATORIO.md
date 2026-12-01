# Minuta: Política e Termos para certificados e desempenho do Laboratório (2026-12-01)

**Status: rascunho para revisão do advogado. Não publicar sem aprovação.** Os textos abaixo descrevem o que o código faz
hoje (referências no fim de cada item) para que a revisão jurídica parta dos fatos. As flags `certificates_enabled` e
`lab_boletim_conta_enabled` seguem **desligadas** até a versão revisada da Política estar publicada.

## 1. Inclusões propostas na Política de Privacidade

### 1.1 Seção 2 (dados que coletamos), novo item
> **Cursos e certificados.** Quando você faz um curso da plataforma, registramos o andamento (aulas concluídas e datas),
> as tentativas de avaliação (data, nota em porcentagem e se houve aprovação) e, se você for aprovado e pedir, o
> certificado emitido: código, seu nome como estava no cadastro na data da emissão, nome e versão do curso, carga
> horária, nota, data de emissão e validade.
>
> **Desempenho no Laboratório virtual.** Contadores por competência (acertos, erros, dicas usadas, etapas puladas ou fora
> de ordem e acertos sem apoio). Não há nota, posição nem comparação com outras pessoas, e ninguém além de você vê esses
> números. Eles ficam no seu aparelho e, com a sua conta, também no servidor, para o mesmo desempenho aparecer em
> outro aparelho.

Fatos: `sql/056_cursos.sql`, `sql/057_certificados.sql`, `sql/055_lab_boletim.sql`; `worker/src/services/labBoletimService.js`.

### 1.2 Seção 3 (finalidade e base legal), novas linhas
| Dado | Finalidade | Base legal sugerida (a confirmar) |
|---|---|---|
| Andamento e avaliações de curso | Liberar aulas e avaliar a aprovação | Execução de contrato / termos de uso (art. 7º, V) |
| Certificado | Comprovar a conclusão e permitir que terceiros confiram a autenticidade | Execução de contrato; consentimento para a consulta aberta (ver 1.3) |
| Desempenho do Laboratório na conta | Mostrar o mesmo painel em outro aparelho | Execução de contrato; ou consentimento, se o advogado preferir que seja opcional |

### 1.3 Verificação pública do certificado (texto novo)
> Qualquer pessoa com o **código** do certificado pode conferir na página `/certificado/<código>` se ele é autêntico e
> válido. A página mostra: nome do titular, curso e versão, carga horária, data de emissão, validade e situação (válido,
> vencido ou revogado). **A nota não aparece.** Se, ao emitir, você **não** autorizar a consulta aberta, a página só
> confirma o certificado para quem digitar também o seu nome completo exatamente como no certificado.

Fatos: `certificateService.js`, função `verify` (sem `scorePct` na resposta; nome exigido quando `public_consent` é falso;
limite de consultas por IP).

### 1.4 Seção 7 (retenção), novos itens
> - **Certificados:** se você excluir a conta, o vínculo com o seu perfil é desfeito, mas o registro mínimo do
>   certificado (código, nome no certificado, curso, carga horária, datas e situação) é mantido por **[PRAZO A DEFINIR]**
>   para que terceiros que receberam o certificado ainda possam conferi-lo.
> - **Desempenho do Laboratório:** apagado junto com a conta. Você também pode apagá-lo a qualquer momento no botão
>   "Apagar o meu desempenho", que apaga a cópia do aparelho e a da conta.

Fatos: `certificates.profile_id ON DELETE SET NULL` (057, linha 11: "prazo na Política" pendente);
`lab_boletim_competencia ... ON DELETE CASCADE` (055); ação `apiLearnLabBoletimClear`.

### 1.5 Seção 8 (direitos do titular)
> A exportação dos seus dados inclui andamento de cursos, avaliações, certificados e o desempenho do Laboratório.

Fatos: `privacyService.js` (`courseProgress`, `courseAttempts`, `certificates`, `labBoletim`).

## 2. Inclusões propostas nos Termos de Uso
> **Certificados.** Os certificados atestam a conclusão de um curso livre da liga acadêmica, com a carga horária indicada.
> Não são diploma, não têm valor de título acadêmico e não habilitam ao exercício profissional. A coordenação pode revogar
> um certificado emitido por erro ou fraude; a página de verificação passa a mostrar "revogado".

## 3. Pontos para o advogado decidir
1. **Prazo** da linha mínima do certificado após a exclusão da conta (sugestões: validade do certificado + 1 ano, ou 5 anos).
2. Base legal da consulta aberta: o aceite no momento da emissão basta como consentimento?
3. Desempenho do Laboratório na conta: obrigatório (parte do serviço) ou opcional com aceite?
4. Termo "curso livre" e a frase de que não há valor de título: adequados?
5. **Achado à parte:** a seção 6 ainda descreve o token no `localStorage` por 30 minutos, mas desde 17/10/2026 a sessão
   está em **cookie HttpOnly** (`session_cookie_enabled` ligada; ADR 0011). A seção precisa ser reescrita na mesma revisão.
6. Ainda aberto do risco J5: outras chaves do navegador (`laift_lab_boletim_v1`, `laift_resolved_cases`,
   `laift_atlas_history`, `laift_composto_transferido`) não estão descritas.
