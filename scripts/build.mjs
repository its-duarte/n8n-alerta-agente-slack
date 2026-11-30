// Gera os workflows importáveis a partir do código em src/.
import { readFileSync, writeFileSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const funcao = readFileSync(new URL('src/validar-alerta.mjs', raiz), 'utf8').replace('export function', 'function');

const no = (id, name, type, typeVersion, position, parameters, extra = {}) => ({
  id, name, type, typeVersion, position, parameters, ...extra,
});
const para = (...nomes) => nomes.map((node) => ({ node, type: 'main', index: 0 }));
const campo = (id, name, value, type = 'string') => ({ id, name, value, type });
const responder = (id, name, position, codigo, corpo) =>
  no(id, name, 'n8n-nodes-base.respondToWebhook', 1.1, position, {
    respondWith: 'json', responseBody: corpo, options: { responseCode: codigo },
  });

const contexto = "$('Contexto do atendimento').first().json";
const agente = {
  name: 'demo-agente-alerta',
  nodes: [
    no('a1', 'Executar demo', 'n8n-nodes-base.manualTrigger', 1, [0, 0], {}),
    no('a2', 'Contexto do atendimento', 'n8n-nodes-base.set', 3.4, [220, 0], {
      assignments: { assignments: [
        campo('c1', 'ticketId', '1001'),
        campo('c2', 'conversaId', 'conversa-demo-1'),
        campo('c3', 'mensagem', 'Pedi o estorno do pedido, a tela mostra erro e o valor não voltou para o cliente.'),
      ] },
      options: {},
    }),
    no('a3', 'Agente de suporte', '@n8n/n8n-nodes-langchain.agent', 1.7, [460, 0], {
      promptType: 'define',
      text: '={{ $json.mensagem }}',
      options: {
        systemMessage: [
          'Você atende clientes da Loja Modelo, uma empresa fictícia.',
          'Use enviar_alerta uma única vez quando houver erro em estorno, falha em integração ou cliente sem conseguir operar.',
          'Escreva só o motivo e o resumo. O sistema preenche os IDs; nunca os peça ao cliente.',
          'Não inclua dados pessoais no resumo.',
          'Só diga que o time foi avisado se a ferramenta responder ok: true.',
        ].join('\n'),
        maxIterations: 3,
      },
    }),
    no('a4', 'Modelo de IA', '@n8n/n8n-nodes-langchain.lmChatOpenAi', 1.2, [380, 220], {
      model: { __rl: true, mode: 'id', value: 'gpt-4o-mini' }, options: {},
    }),
    no('a5', 'enviar_alerta', 'n8n-nodes-base.httpRequestTool', 4.2, [580, 220], {
      toolDescription: 'Avisa o time interno sobre um problema que precisa de uma pessoa.',
      method: 'POST',
      url: 'http://localhost:5678/webhook/alerta-atendimento',
      authentication: 'genericCredentialType',
      genericAuthType: 'httpHeaderAuth',
      sendBody: true,
      specifyBody: 'json',
      jsonBody: `={{ JSON.stringify({ ticketId: ${contexto}.ticketId, conversaId: ${contexto}.conversaId, motivo: $fromAI('motivo', 'Um destes valores: erro_estorno, falha_integracao, cliente_bloqueado', 'string'), resumo: $fromAI('resumo', 'Resumo do problema, de 10 a 500 caracteres, sem dados pessoais', 'string') }) }}`,
      options: { timeout: 10000 },
    }),
  ],
  connections: {
    'Executar demo': { main: [para('Contexto do atendimento')] },
    'Contexto do atendimento': { main: [para('Agente de suporte')] },
    'Modelo de IA': { ai_languageModel: [[{ node: 'Agente de suporte', type: 'ai_languageModel', index: 0 }]] },
    enviar_alerta: { ai_tool: [[{ node: 'Agente de suporte', type: 'ai_tool', index: 0 }]] },
  },
  settings: { executionOrder: 'v1', saveDataSuccessExecution: 'none' },
};

const receptor = {
  name: 'demo-receptor-alerta',
  nodes: [
    no('r1', 'Receber alerta', 'n8n-nodes-base.webhook', 2, [0, 0], {
      httpMethod: 'POST', path: 'alerta-atendimento', authentication: 'headerAuth',
      responseMode: 'responseNode', options: {},
    }, { webhookId: 'alerta-atendimento-demo' }),
    no('r2', 'Validar alerta', 'n8n-nodes-base.code', 2, [220, 0], {
      jsCode: `${funcao}\nreturn [{ json: validarAlerta($input.first().json.body) }];`,
    }),
    no('r3', 'Alerta válido?', 'n8n-nodes-base.if', 2.2, [440, 0], {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
        conditions: [{
          id: 'valido', leftValue: '={{ $json.valido }}', rightValue: '',
          operator: { type: 'boolean', operation: 'true', singleValue: true },
        }],
        combinator: 'and',
      },
      options: {},
    }),
    no('r4', 'Avisar no Slack', 'n8n-nodes-base.slack', 2.2, [680, -100], {
      resource: 'message', operation: 'post', select: 'channel',
      channelId: { __rl: true, mode: 'name', value: '#alertas-demo' },
      text: '={{ $json.mensagem }}', otherOptions: {},
    }, { onError: 'continueErrorOutput' }),
    responder('r5', 'Responder sucesso', [920, -180], 200, '={{ JSON.stringify({ ok: true }) }}'),
    responder('r6', 'Responder falha no Slack', [920, 0], 502, "={{ JSON.stringify({ ok: false, erro: 'O Slack não recebeu o alerta' }) }}"),
    responder('r7', 'Responder dados inválidos', [680, 160], 400, '={{ JSON.stringify({ ok: false, erros: $json.erros }) }}'),
  ],
  connections: {
    'Receber alerta': { main: [para('Validar alerta')] },
    'Validar alerta': { main: [para('Alerta válido?')] },
    'Alerta válido?': { main: [para('Avisar no Slack'), para('Responder dados inválidos')] },
    'Avisar no Slack': { main: [para('Responder sucesso'), para('Responder falha no Slack')] },
  },
  settings: { executionOrder: 'v1', saveDataSuccessExecution: 'none' },
};

for (const [arquivo, fluxo] of [['agente.json', agente], ['receptor.json', receptor]]) {
  writeFileSync(new URL(`workflows/${arquivo}`, raiz), `${JSON.stringify(fluxo, null, 2)}\n`);
}
