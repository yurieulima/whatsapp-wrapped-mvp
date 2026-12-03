# WhatsApp Wrapped

Retrospectiva anual de grupos do WhatsApp, com estética inspirada em experiências editoriais de música. O arquivo TXT é processado localmente no navegador; nenhuma mensagem é enviada a um servidor.

## Requisitos
- Node.js 20.9+
- npm

## Rodar localmente
```bash
npm install
npm run dev
```
Abra http://localhost:3000.

## Verificações
```bash
npm test
npm run lint
npm run build
```
`npm run lint` executa a verificação de tipos TypeScript. Os testes usam o executor nativo do Node.js e requerem Node 22.6 ou superior.

## Deploy na Vercel
1. Envie este projeto para um repositório GitHub.
2. Importe o repositório na Vercel.
3. Crie uma base Redis no Upstash e configure `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` nas variáveis de ambiente do projeto Vercel.
4. Faça o deploy. Variáveis adicionadas ou alteradas na Vercel passam a valer após um novo deploy.

### Links temporários de retrospectiva
Na visualização da retrospectiva, use **Link · 7 dias**. O link é copiado para a área de transferência e também fica visível para cópia manual. Os dados agregados (nome do grupo, nomes de participantes e estatísticas) são guardados no Redis por sete dias; o TXT e o conteúdo das mensagens nunca são enviados. Sem as variáveis de Redis, a aplicação informa que o compartilhamento não está configurado. O link funciona como acesso público para quem o possuir e expira automaticamente.

## Formato de exportação
No WhatsApp: informações do grupo → Exportar conversa → Sem mídia. Faça upload do `.txt`.

O parser reconhece formatos comuns de Android e iOS, com datas dia/mês/ano e ano-mês-dia, além de horários 24h e AM/PM. Datas numéricas ambíguas são interpretadas como dia/mês, alinhadas ao uso brasileiro. Mensagens de sistema são ignoradas quando não há remetente identificável. Antes de gerar, a prévia mostra mensagens, participantes, período e linhas ignoradas/inválidas.

## Métricas
- Mensagens por participante, mês, dia e hora.
- Dia e mês mais ativos.
- Participante com mais mensagens.
- Maior sequência consecutiva de mensagens por participante.
- Maior streak de dias ativos do grupo.
- Atividade noturna (00h–05h59).
- Intervalo de silêncio mais longo entre mensagens.
- Média de mensagens por dia ativo, distribuição por dia da semana e categorias de presença, emojis, links e pico diário.

## Limitações conhecidas
- O WhatsApp altera o formato de exportação entre plataformas, idiomas e versões. Se o arquivo não for reconhecido, ajuste o padrão em `src/lib/parser.ts`.
- Mensagens apagadas, chamadas, eventos de sistema e mídias exportadas sem texto não são contadas como mensagens comuns.
- A maior sequência consecutiva é calculada em mensagens adjacentes do mesmo participante, sem mensagens de outros participantes entre elas. Ela mede mensagens em sequência, não uma janela temporal de conversa.
- A retrospectiva compartilhada contém nomes de participantes e estatísticas agregadas e fica disponível a qualquer pessoa com o link por até sete dias. O registro expira no Redis automaticamente.
- O compartilhamento de imagem gera PNG do card atualmente exibido. A exportação em lote/ZIP ainda não está disponível; setas, botões e gesto lateral navegam entre os cards.

## Estrutura
```text
src/
  app/             App Router, layout e estilos
  components/      Interface e storytelling
  lib/             Parser e motor de métricas
  types/           Tipos compartilhados
```
