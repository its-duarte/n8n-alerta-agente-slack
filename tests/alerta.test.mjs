import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validarAlerta } from '../src/validar-alerta.mjs';

const ler = (nome) => JSON.parse(readFileSync(new URL(`../workflows/${nome}`, import.meta.url), 'utf8'));
const no = (fluxo, nome) => fluxo.nodes.find((n) => n.name === nome);
const base = { ticketId: '1001', conversaId: 'conversa-demo-1', motivo: 'erro_estorno', resumo: 'O estorno falhou na tela do pedido.' };

test('aceita um alerta completo', () => {
  const r = validarAlerta(base);
  assert.equal(r.valido, true);
  assert.match(r.mensagem, /Ticket: 1001/);
});

test('recusa dados ausentes, inválidos ou fora da lista', () => {
  for (const entrada of [null, [], 'texto', {}, { ...base, ticketId: '10a' }, { ...base, conversaId: '' },
    { ...base, motivo: 'outro' }, { ...base, motivo: 'toString' }, { ...base, resumo: 'curto' },
    { ...base, resumo: 'x'.repeat(501) }]) {
    assert.equal(validarAlerta(entrada).valido, false, JSON.stringify(entrada));
  }
});

test('o resumo não consegue mencionar o canal no Slack', () => {
  const r = validarAlerta({ ...base, resumo: 'Erro no estorno <!channel> & falha' });
  assert.ok(!r.mensagem.includes('<!channel>'));
  assert.ok(r.mensagem.includes('&lt;!channel&gt; &amp; falha'));
});

test('a ferramenta usa os IDs do contexto, não os da IA', () => {
  const corpo = no(ler('agente.json'), 'enviar_alerta').parameters.jsonBody;
  const pedidosIA = [];
  const $fromAI = (chave) => { pedidosIA.push(chave); return base[chave]; };
  const $ = () => ({ first: () => ({ json: { ticketId: '777', conversaId: 'real' } }) });
  const saida = JSON.parse(new Function('$', '$fromAI', `return ${corpo.slice(3, -2)}`)($, $fromAI));
  assert.deepEqual(pedidosIA, ['motivo', 'resumo']);
  assert.equal(saida.ticketId, '777');
  assert.equal(validarAlerta(saida).valido, true);
});

test('o Code node roda a mesma validação de src/', () => {
  const codigo = no(ler('receptor.json'), 'Validar alerta').parameters.jsCode;
  const rodar = (body) => new Function('$input', codigo)({ first: () => ({ json: { body } }) })[0].json;
  assert.deepEqual(rodar(base), validarAlerta(base));
  assert.deepEqual(rodar({}), validarAlerta({}));
});

test('o webhook exige autenticação e a falha do Slack não vira sucesso', () => {
  const fluxo = ler('receptor.json');
  assert.equal(no(fluxo, 'Receber alerta').parameters.authentication, 'headerAuth');
  const [sucesso, falha] = fluxo.connections['Avisar no Slack'].main;
  assert.equal(sucesso[0].node, 'Responder sucesso');
  assert.equal(falha[0].node, 'Responder falha no Slack');
});
