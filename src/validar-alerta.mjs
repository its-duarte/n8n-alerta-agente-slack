// Valida o alerta recebido pelo webhook e monta a mensagem do Slack.
// O build copia esta função para o Code node do workflow receptor.
export function validarAlerta(entrada) {
  const MOTIVOS = {
    erro_estorno: 'Erro em estorno',
    falha_integracao: 'Falha em integração',
    cliente_bloqueado: 'Cliente sem conseguir operar',
  };
  const dados = entrada && typeof entrada === 'object' && !Array.isArray(entrada) ? entrada : {};
  const texto = (valor) => (typeof valor === 'string' || typeof valor === 'number' ? String(valor).trim() : '');
  // Sem este escape, um texto como <!channel> notificaria o canal inteiro.
  const escapar = (valor) => valor.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const ticketId = texto(dados.ticketId);
  const conversaId = texto(dados.conversaId);
  const motivo = texto(dados.motivo);
  const resumo = texto(dados.resumo);

  const erros = [];
  if (!/^\d{1,20}$/.test(ticketId)) erros.push('ticketId deve ter só números');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(conversaId)) erros.push('conversaId inválido');
  if (!Object.hasOwn(MOTIVOS, motivo)) erros.push('motivo fora da lista permitida');
  if (resumo.length < 10 || resumo.length > 500) erros.push('resumo deve ter de 10 a 500 caracteres');
  if (erros.length > 0) return { valido: false, erros };

  return {
    valido: true,
    erros: [],
    mensagem: [
      `*${MOTIVOS[motivo]}*`,
      `Ticket: ${ticketId}`,
      `Conversa: ${conversaId}`,
      `Resumo: ${escapar(resumo)}`,
    ].join('\n'),
  };
}
