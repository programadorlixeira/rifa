# Rifa — PS5 ou R$ 5.000 no PIX

App simples de rifa com 100.000 números (00000–99999), R$ 0,30 por número. Frontend em HTML/CSS/JS e backend em Node.js sem dependências externas. Login por telefone com SMS simulado (código gravado em `data/sms_outbox.txt`). Atualização em tempo real via SSE.

## Requisitos
- Node.js 18+ instalado

## Como executar
1. Instale as dependências (não há dependências externas).
2. Inicie o servidor:
   ```bash
   node server.js
   ```
3. Abra `http://localhost:3000` no navegador.

## Funcionalidades
- Cabeçalho azul com botão de login/perfil e atalho Home.
- Banner: “PS5 OU R$ 5.000,00 no PIX”.
- Compra de quantidade pré-definida (1, 5, 10 “Mais vendido”, 20) e input com −/+.
- Números aleatórios únicos entre 00000–99999 sem repetição.
- Atualização em tempo real de números vendidos (SSE).
- Sobre a campanha + FAQ + link para Instagram.
- Perfil com edição de nome e listagem de números comprados.
- Login via telefone e código SMS simulado (ver arquivo `data/sms_outbox.txt`).

## Observações
- Persistência local em `data/db.json`. Reiniciar o servidor mantém vendas e usuários.
- Sessões são mantidas em memória (se reiniciar o servidor, só o login é perdido).
- Integração SMS real (Twilio etc.) pode ser adicionada depois; hoje é simulado.
- A lógica de sorteio segue a prática comum: resultado do próximo sorteio da Caixa após encerrar vendas.

## Estrutura
- `server.js` — servidor HTTP, API e SSE
- `public/` — arquivos estáticos (HTML/CSS/JS)
- `data/` — persistência local (`db.json`, `sms_outbox.txt`)

## Próximos passos (sugestões)
- Pagamento integrado (PIX) e reconciliação.
- Painel admin para ver/estornar compras e encerrar campanha.
- WebSocket ou Redis para escalar além de um processo.
- Máscara de telefone e verificação de formato (BR) no frontend.
