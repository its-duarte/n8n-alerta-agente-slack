# Alerta de agente de IA no Slack

Um agente de suporte no **n8n** identifica um problema e avisa o time no **Slack**. A IA escreve só o motivo e o resumo: os IDs vêm do contexto do atendimento.

## O problema

Se a IA preencher o ID do ticket, ela pode errar ou inventar um número, e o alerta leva o time para a conversa errada. Aqui, o n8n preenche os IDs.

## Como funciona

```mermaid
flowchart LR
    A[Contexto com os IDs] --> B[Agente de suporte]
    B -->|motivo e resumo| C[Ferramenta enviar_alerta]
    A -->|IDs| C
    C --> D[Webhook autenticado]
    D --> E{Dados válidos?}
    E -- Sim --> F[Slack]
    E -- Não --> G[Erro 400]
    F -- Enviado --> H[Sucesso 200]
    F -- Falhou --> I[Erro 502]
```

## Decisões

| Decisão | Motivo |
| --- | --- |
| IDs lidos do contexto | A IA não consegue trocar o ticket |
| Lista fechada de motivos | O código confere um campo, sem interpretar o texto |
| Caracteres especiais escapados | O resumo não consegue mencionar o canal inteiro |
| Erro quando o Slack falha | O agente só deve confirmar o aviso após `ok: true` |
| Execuções de sucesso não são salvas | Menos dados de conversa no histórico do n8n |

## Como usar

1. No n8n, importe `workflows/receptor.json` e `workflows/agente.json`.
2. Crie uma credencial **Header Auth** e use a mesma em **Receber alerta** e **enviar_alerta**.
3. Selecione as credenciais do Slack e do modelo de IA. Se precisar, troque o modelo e o canal `#alertas-demo`.
4. Em **enviar_alerta**, troque `http://localhost:5678` pelo endereço do seu n8n.
5. Ative o receptor e execute o workflow do agente. O teste envia uma mensagem real ao canal escolhido.

## Testes

Requer Node.js 20 ou mais recente e não tem dependências para instalar.

```bash
npm test
```

O código da validação fica em `src/`. Depois de alterá-lo, rode `npm run build` para atualizar os workflows.

## Limites

- Os testes cobrem a validação, a origem dos IDs e as conexões principais. Eles não chamam a IA nem o Slack.
- Os arquivos passaram no validador de workflows do `n8nac`, mas ainda não foram executados em uma instância do n8n.
- Não há bloqueio de alertas repetidos. Em produção, guarde uma chave por ticket e motivo.

## Origem

Versão de demonstração, recriada do zero com desenvolvimento assistido por IA, de uma técnica que apliquei em um projeto interno. A empresa e os dados são fictícios, e não há código da empresa aqui.
