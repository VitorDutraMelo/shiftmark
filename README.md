# ShiftMark
**Clock in. Track time. Get paid.** Controle de ponto, agenda, ganhos e invoices em PDF.

App: https://vitordutramelo.github.io/shiftmark/

## Instalar no celular
- **iPhone (Safari):** Compartilhar → Adicionar à Tela de Início.
- **Android (Chrome):** menu ⋮ → Instalar app.

No iPhone, o app instalado e o Safari têm armazenamentos **separados**. Instale primeiro e crie o perfil dentro do app instalado.

## Como usar
1. Crie seu perfil. O primeiro perfil do dispositivo é administrador.
2. Em **Profile**, preencha endereço, dados bancários, UTR/CSCS e valor padrão.
3. Em **Calendar → New service**, informe empresa, local, dias, horário e pagamento.
4. Em **Home**, use Check in, Start break, End break e Check out.
5. Esqueceu de registrar? Calendar → serviço → **Fix times**. O dia fica marcado como manual.
6. Ao sair no último dia, um rascunho de invoice é aberto para revisão. Depois de emitido, ele recebe número permanente e não muda mais.

### Regras de pagamento
Novos serviços contam o tempo real e não pagam intervalo. Para a regra do protótipo original, escolha **Only inside the scheduled hours** e marque **Breaks are paid**. Nenhum desconto é aplicado sem configuração.

## Backup e restauração
**Os dados existem somente neste navegador, neste dispositivo e neste endereço.** Nada é enviado a servidores.
- Profile → Backup & Restore → **Export Full Backup (encrypted)**. Guarde o arquivo fora do celular e não perca a senha: não há recuperação.
- Para restaurar: **Import Backup** (também na tela de login). O arquivo é validado antes; o estado atual é salvo e pode ser recuperado com **Undo last restore**.
- O app lembra você a cada 7 dias.

## Limitações
- Sem sincronização entre dispositivos. Equipes em vários celulares exigem um backend futuro.
- A senha do perfil é apenas um bloqueio local. Os dados no navegador não são criptografados; somente o backup é.
- O GPS é verificado no próprio aparelho, sem validação antifraude de servidor.
- Limpar os dados do site apaga tudo. Outros sites em `vitordutramelo.github.io` compartilham a mesma origem.
- Mudar o endereço do app exige exportar e importar um backup.
- O app não envia e-mails. "Sent" é uma confirmação manual.

## Desenvolvimento
```
npm ci
npm run dev
npm test
npm run build
npm run icons
```
React, TypeScript, Vite, Dexie (IndexedDB), jsPDF. Um push em `main` testa e publica pelo GitHub Actions.

Ao mudar o banco: adicione `.version(n+1)` em `src/db.ts` com `.upgrade()`. Nunca edite uma versão já publicada.

Marca em SVG: `public/logo.svg`, `src/art.tsx`, `public/icons/`. Ícones: Lucide. Fonte: Inter.

Versão anterior ao redesign: tag `v1.0.0`. O rollback do código não substitui o backup dos dados.
