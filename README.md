# MateGestão — Chimarrão & Tereré

Web App PWA mobile-first (`max-width: 440px` centralizado no desktop e tela cheia no celular) em **React + Tailwind CSS + Supabase** para gestão enxuta de compras (`R$ → Gs.`), precificação em Guaranis, estoque e vendas/sorteios de kits de chimarrão e tereré.

## Funcionalidades

- **Compras (R$ → Gs.)**:
  - Data do pedido, cotação do Real travada por pedido com botão **Sugerir cotação atual** (consulta automática de câmbio `BRL → PYG`) e frete total em `R$`.
  - Autocadastro de produtos: selecione um produto existente no estoque ou digite um nome novo para cadastrar automaticamente.
  - Rateio proporcional do frete pelo `%` do valor de cada item no pedido, conversão para `Gs.`, entrada no estoque com custo médio ponderado e visualização imediata de **Custo Real Unitário**, **Preço Sugerido** e **Lucro Livre**.
- **Estoque**:
  - Busca rápida, filtro (`Todos`, `Com saldo`, `Zerados`), saldo atual, **Custo Real (Gs.)**, **Preço Sugerido** em destaque e **Lucro Unitário**.
- **Vendas e Sorteios**:
  - KPIs de **Total Vendido** e **Lucro Acumulado**.
  - **Venda Avulsa** e **Kit / Sorteio**: agrupa múltiplos itens do estoque, mostra **Custo Real Somado** e **Referência Vendido Avulso**, aceita **Por Números** (`Qtd. de Números × Valor do Número`) ou **Valor Direto**, dá baixa individual no estoque de cada item e calcula o lucro real (com opção de cancelamento e estorno do estoque).
- **Config**:
  - Configuração global de `% de ganho padrão geral`, tipo de cálculo (**Markup sobre custo** ou **Margem sobre venda**) e regra de arredondamento (**Múltiplos de Gs. 5.000**, **Gs. 1.000** ou **Exato**), recalculando todos os preços sugeridos globalmente.

---

## Configuração Local & Nuvem (Supabase para 2 Usuários)

### 1. Instalar dependências e rodar localmente

```bash
npm install
npm run dev
```

Sem variáveis de ambiente do Supabase, o aplicativo entra automaticamente em **Modo Demonstração Local** (`localStorage`) para testes imediatos.

### 2. Configurar o Supabase (Base Compartilhada na Nuvem)

1. Crie um projeto gratuito no [Supabase](https://supabase.com/).
2. Abra o **SQL Editor** no painel do Supabase, cole e execute o conteúdo completo de [`supabase/schema.sql`](supabase/schema.sql).
3. Em **Authentication → Providers → Email**:
   - Desabilite **Allow new users to sign up** (para evitar cadastros públicos).
   - Em **Authentication → Users**, clique em **Add user** e crie manualmente os **2 usuários** que irão compartilhar a mesma base.
   - *(Opcional)* No final de `supabase/schema.sql` há um bloco comentado caso queira travar as políticas RLS exclusivamente aos dois e-mails.
4. Copie `.env.example` para `.env` e preencha com as credenciais do seu projeto (`Project Settings → API`):

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica
```

### 3. Build PWA & Testes

```bash
npm run typecheck
npm test
npm run test:coverage
npm run build
```

Ao hospedar o conteúdo da pasta `dist/` (Vercel, Netlify, Cloudflare Pages), o app pode ser instalado no celular como **PWA** ("Adicionar à tela inicial").
