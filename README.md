# MateGestão — Chimarrão & Tereré

Web App PWA mobile-first (`max-width: 440px` centralizado no desktop e tela cheia no celular) em **React + Tailwind CSS + Supabase** para gestão enxuta de compras (`R$ → Gs.`), precificação em Guaranis, estoque, vendas/sorteios (Tapadita em R$ e Gs.) e controle de Caixa.

## Funcionalidades

- **Compras (R$ → Gs.)**:
  - Data do pedido, cotação do Real travada por pedido com botão **Sugerir cotação atual** (`Open ExchangeRate-API` com fallback para `Fawaz Currency API` e `AwesomeAPI`) e frete total em `R$`.
  - Autocadastro de produtos, rateio proporcional do frete, custo médio ponderado e último custo de reposição no estoque, edição de pedidos no histórico e opção de descontar do **Caixa em R$**.
- **Estoque**:
  - Busca rápida, filtros (`Todos`, `Com saldo`, `Zerados`), saldo atual, **Custo Médio Real (Gs.)**, **Último Custo**, **Preço Sugerido** em destaque e **Lucro Unitário**.
- **Vendas, Sorteios e Prestações**:
  - **Filtro de Período do Lucro**: abre automaticamente do início do mês atual até hoje (`sysdate`), com atalhos (`Mês`, `7d`, `30d`, `Tudo`) e datas personalizadas.
  - **Venda Avulsa (`À vista` ou `Prestação / Crédito`)**: no modo à vista recebe em **Gs.**, **R$** ou **Misto (Gs. + R$)**; no modo prestação informa o cliente, a **Entrega / Entrada** opcional e em **quantas parcelas (`Nx`)** vai dividir o restante com alertas de vencimento.
  - **Prestações**: acompanhamento de parcelas em aberto, vencidas ou próximas do vencimento, botão rápido **Receber** com entrada automática no Caixa e cobrança via WhatsApp.
  - **Kit / Sorteio (Tapadita)**: agrupa múltiplos itens do estoque, suporta números vendidos parte em **Gs.** e parte em **R$** (calculando e salvando automaticamente a cotação implícita `Valor Gs. ÷ Valor R$`), ou entrada direta, com baixa individual no estoque e crédito automático no Caixa.
- **Caixa (R$ & Gs.)**:
  - Saldos separados de **Caixa em Real (R$)** e **Caixa Guarani (Gs.)** atualizados por vendas, compras, parcelas recebidas, aportes/retiradas manuais e conversões.
  - **Converter Câmbio** (`Gs. → R$` para pedidos ou `R$ → Gs.`): registra o valor retirado e o valor que entrou, salvando a cotação efetiva no extrato.
- **Orçamento**:
  - Selecione um ou mais produtos do estoque, ajuste o `% de lucro` (Markup ou Margem) usando o **Último Custo** ou o **Custo Médio Real** para simular o preço sugerido em `Gs.` e `R$`, copie para o WhatsApp ou envie direto para a **Venda Avulsa (Prestação)**.
- **Config**:
  - Configuração global de `% de ganho padrão geral`, tipo de cálculo (**Markup sobre custo** ou **Margem sobre venda**) e regra de arredondamento (`Gs. 5.000`, `Gs. 1.000` ou `Exato`).

---

## Configuração Local & Nuvem (Supabase para 2 Usuários)

### 1. Instalar dependências e rodar localmente

```bash
npm install
npm run dev
```

Sem variáveis de ambiente do Supabase, o aplicativo entra automaticamente em **Modo Demonstração Local** (`localStorage`) para testes imediatos.

### 2. Configurar ou atualizar o Supabase (Base Compartilhada na Nuvem)

1. Crie um projeto gratuito no [Supabase](https://supabase.com/).
2. Abra o **SQL Editor** no painel do Supabase, cole e execute o conteúdo completo de [`supabase/schema.sql`](supabase/schema.sql) (seguro para banco novo ou para atualizar um banco já existente com a tabela `cash_movements` e os novos campos em `sales`).
3. Em **Authentication → Providers → Email**, desabilite novos cadastros públicos e crie manualmente os **2 usuários** em **Authentication → Users**.
4. Copie `.env.example` para `.env` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.

### 3. Build PWA & Testes

```bash
npm run typecheck
npm test
npm run test:coverage
npm run build
```
