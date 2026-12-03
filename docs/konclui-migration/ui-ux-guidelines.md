# Diretrizes de Design, UI e UX

Regras curtas para interfaces acessíveis, rápidas, claras e honestas.
**MUST**: obrigatório, bloqueia o PR. **SHOULD**: padrão, quem fugir dele escreve o motivo. **NEVER**: proibido.

## 0. Fundamentos

- Meta: uma pessoa nova consegue usar o sistema sozinha, só clicando e aprendendo. Sem treinamento, sem suporte, sem tutorial obrigatório e sem urgência inventada.
- Quando duas regras brigam, a prioridade é esta: (1) a tarefa funciona e o dado está correto, (2) é acessível, (3) é fácil de entender, (4) é rápido, (5) é bonito. Polir uma tela nunca vem antes de consertar um fluxo quebrado.
- MUST: Separar o que foi visto, o que é interpretação e o que é hipótese. Um screenshot mostra a aparência. Não mostra comportamento, velocidade nem se a tarefa foi concluída.
- NEVER: Inventar métricas, motivos do usuário, estudos, estoque, prazos, descontos, garantias ou porcentagens de conversão.
- MUST: Usar o design system que já existe (ícones, estilos de texto, tokens de cor, raio e elevação, componentes) antes de criar qualquer valor ou variação nova.
- SHOULD: Antes de criar ou refazer um componente, consultar `/Users/erickheslan/Developments/study/reui`. Ver o que eles fazem melhor e o que eles têm que nós ainda não temos. Copiar a estrutura e adaptar aos nossos tokens.

## 1. Interações

### Clique e sinal
- MUST: Todo controle que a pessoa tem motivo para clicar dá uma resposta. Clique sem resultado, sem explicação ou sem saída é defeito, mesmo que o código esteja certo.
- MUST: Se parece clicável, é clicável. Se é clicável, parece clicável: `cursor: pointer` e estados de hover, focus e active.
- MUST: Quando aparecer um caso de "cliquei e nada aconteceu", corrigir o componente no sistema inteiro, não só naquela tela.
- MUST: Hover, focus e active aumentam o contraste. Nunca diminuem.
- SHOULD: Som, ícone que muda de forma e prefetch ao focar ou aproximar só servem de reforço, e só quando medidos e sob controle do usuário.
- NEVER: Som no hover. Som, cor ou movimento como único jeito de passar uma informação.

### Controles bloqueados
- MUST: Seguir esta ordem: **remover** (se o controle nunca faz sentido ali), **explicar** (uma linha), **redirecionar** (link ou foco no campo que falta), **resolver** (deixar resolver ali mesmo).
- MUST: Bloquear com `aria-disabled="true"`, motivo visível e saída. O controle continua focável e anuncia o motivo.
- NEVER: `disabled` nativo sem explicação. Motivo que só aparece em tooltip de hover.

### Dados que abrem ações
- SHOULD: Dados importantes (nome, empresa, e-mail, telefone, etapa, prazo, status, número) abrem um popover com 2 a 5 ações prováveis. A mais provável vem primeiro, e a ordem é a mesma para cada tipo de dado em todas as telas.
- MUST: Abrir o popover ou o detalhe é só leitura, sem nenhum efeito colateral. O que muda algo fica em botões separados.
- SHOULD: Usar um sinal discreto e igual em todo lugar (cursor, hover, focus) em vez de sublinhar tudo como link. Assim a hierarquia da tela continua limpa.

### Teclado e foco
- MUST: Tudo funciona só pelo teclado, seguindo o [WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/patterns/). A ordem do Tab faz sentido.
- MUST: Foco sempre visível com `:focus-visible` (agrupar com `:focus-within`). Elementos sticky ou fixed nunca cobrem o foco (WCAG 2.4.11).
- MUST: Controlar o foco (prender, mover e devolver) em diálogos, drawers e menus. Esc fecha e o foco volta para quem abriu.
- NEVER: `outline: none` sem colocar outro indicador de foco visível no lugar.

### Alvos de clique e entrada
- MUST: Área de clique de pelo menos 24×24 px (WCAG 2.5.8, com as exceções da norma). Em toque, SHOULD 44×44 px. Se o ícone for menor, aumentar a área de clique, não o ícone.
- MUST: Separar ações destrutivas das ações repetidas (por exemplo, "excluir" longe do "+").
- MUST: `<input>` no mobile com fonte de pelo menos 16 px, para o iOS não dar zoom.
- NEVER: Bloquear o zoom do navegador (`user-scalable=no`, `maximum-scale=1`).
- SHOULD: `touch-action: manipulation`. Definir `-webkit-tap-highlight-color` de acordo com o design.
- MUST: Checkbox e radio sem área morta. Label e controle formam um único alvo.

### Formulários
- MUST: Aceitar texto livre e nunca impedir a digitação. Validar o formato sem interromper. Mostrar o erro no blur ou depois de uma pausa, e não a cada tecla no primeiro preenchimento. O erro some assim que for corrigido.
- MUST: Deixar enviar o formulário incompleto para mostrar todos os erros. Erro ao lado do campo. Ao enviar, o foco vai para o primeiro erro.
- MUST: Enquanto envia, o botão mostra um spinner, mantém o texto original, recebe `aria-busy` e bloqueia envio duplicado.
- MUST: Enter envia o campo focado. Em `<textarea>`, ⌘/Ctrl+Enter envia.
- MUST: `autocomplete` com `name` que faça sentido, além do `type` e do `inputmode` corretos. Funciona com gerenciador de senha e 2FA.
- NEVER: Bloquear colar em `<input>` ou `<textarea>`.
- MUST: Tirar espaços sobrando dos valores. Aceitar variações razoáveis de formato e normalizar com segurança.
- MUST: Nunca perder trabalho. Rascunho e estado da tela sobrevivem a fechar modal, navegar e cair a conexão. Avisar antes de sair com alterações não salvas.
- MUST: Não pedir o que o sistema já sabe. Preencher ou deduzir, sempre podendo editar.
- SHOULD: Desligar spellcheck em e-mail, código e usuário. Placeholder termina com `…` e mostra um exemplo.
- SHOULD: Campo que não se explica sozinho ganha uma instrução curta no próprio campo. Tooltip só como último recurso.
- MUST: Inputs seguros na hidratação: não perdem foco nem valor.

### Feedback, Desfazer e confirmação na medida certa
- MUST: Retorno visual em até 100 ms depois do clique ou da digitação, seja o resultado ou um indicador de progresso.
- MUST: O tamanho da proteção depende do risco:

| Tipo de ação | Tratamento |
|---|---|
| Reversível, um registro (etapa, dono, status, arquivar) | Aplica na hora e oferece **Desfazer** |
| Em massa, ou que dispara efeito externo (automação, notificação) | Prévia do que muda, confirmação com verbo específico e Desfazer quando der |
| Irreversível (mensagem para cliente, pagamento, exclusão definitiva) | Prévia exata (o quê, para quem, quanto) e confirmação deliberada. Nada de Desfazer falso |

- MUST: O aviso de Desfazer fica visível tempo suficiente, pausa quando recebe hover ou foco e dá para alcançar pelo teclado. Se o Desfazer falhar, mostrar o motivo real.
- SHOULD: Atualização otimista só em ações reversíveis e idempotentes. MUST: conferir com o servidor e, se falhar, desfazer na tela avisando claramente o que houve.
- NEVER: Atualização otimista em dinheiro, estoque ou envio externo. Repetir sozinho uma requisição não idempotente depois de uma falha de rede ambígua.
- MUST: `aria-live="polite"` em toasts e validação inline. Toast nunca é a única prova de uma falha (ver §2).
- SHOULD: `…` em opções que abrem um próximo passo ("Renomear…") e em carregamentos ("Carregando…").

### Estado, navegação e URL
- MUST: A URL guarda o estado (filtros, abas, paginação, painéis abertos) de forma compacta. Recarregar ou compartilhar o link abre a mesma lista, na mesma ordem, com o mesmo total. Se o filtro ficar grande demais para a URL, sugerir salvar a visualização.
- MUST: Voltar e Avançar recuperam a posição de rolagem.
- MUST: Navegação usa `<a>`/`<Link>`, para funcionar Cmd/Ctrl+clique e clique do meio. NEVER: `<div onClick>` para navegar.
- MUST: Todo fluxo tem uma saída óbvia (Cancelar, Voltar, Fechar) que guarda o que foi preenchido ou avisa antes de descartar.
- MUST: O `<title>` combina com a tela atual.

### Listas, filtros e filas
- MUST: Toda tela de gestão (clientes, vendas, tarefas, agendamentos, chamados) usa o mesmo esqueleto: mesmo painel de filtro, ordenação e agrupamento, na mesma ordem, com os mesmos atalhos.
- MUST: Trocar de visão (Lista, Quadro, Calendário, Gantt) mantém filtro, busca, ordenação, agrupamento, seleção e o registro aberto.
- MUST: Os formatos de visão aparecem sempre. Se a entidade não suporta um formato, o botão fica bloqueado com o motivo.
- MUST: As opções do filtro vêm do cadastro, não dos registros. Uma etapa nova e vazia aparece no filtro.
- MUST: Filtros, relatórios e automações guardam IDs, nunca nomes. Renomear não quebra nada.
- MUST: Busca, filtro, ordenação e agrupamento rodam no servidor, sobre o conjunto inteiro, antes da paginação. NEVER: filtrar só os itens já carregados na tela.
- MUST: Modo fila: a fila fica visível, cada item pede no máximo uma ação além de executar, e o que já foi trabalhado sai e não volta.
- MUST: Evento externo para um registro excluído é guardado (não descartado) e sinalizado conforme a regra de negócio.
- SHOULD: Virtualizar listas longas. Começar a medir a partir de uns 50 itens complexos.

### Toque e arrasto
- MUST: Arrastar, deslizar e pinça têm alternativa por clique simples e por teclado (WCAG 2.5.7).
- MUST: Durante o arrasto, desligar seleção de texto e usar `inert` no elemento arrastado.
- MUST: `overscroll-behavior: contain` em modais e drawers.
- SHOULD: Para tirar o efeito elástico da página, usar `overscroll-behavior: none` no `<html>` dentro de `@media (pointer: fine)` e testar dispositivos híbridos.
- MUST: O primeiro tooltip tem atraso. Os seguintes, entre vizinhos, aparecem na hora.

### Autofocus
- SHOULD: Autofocus no desktop quando há um único campo principal. Raramente no mobile.

## 2. Estado do sistema e transparência

- MUST: Toda tela que carrega dados tem os estados **carregando**, **vazio** (com próxima ação), **erro** (com saída) e **parcial** desenhados. Testar também com pouco e com muito conteúdo.
- MUST: Dado que falhou ou não existe aparece como **"indisponível"**, nunca como `0`.
- MUST: O skeleton tem o formato do conteúdo final, some quando o conteúdo chega (inclusive do cache) e tem estado de falha. NEVER: brilho de carregamento infinito.
- NEVER: Erro silencioso. Uma exceção nunca vira sucesso falso, lista vazia ou gráfico zerado.
- MUST: Estados de operação separados na interface: *Concluído*, *Aguardando*, *Tentando de novo*, *Pulado por regra* (dizendo qual regra), *Sem registro correspondente*, *Entrega desconhecida*, *Falhou*.
- MUST: Erro de integração, webhook ou automação aparece no próprio registro afetado e no painel de operações, sem a pessoa precisar caçar em logs.
- MUST: O histórico guarda a falha anterior mesmo depois que uma nova tentativa der certo.
- MUST: Todo número (incluindo o zero) abre um painel lateral com a origem, os critérios usados e os registros que formam o total.
- MUST: Telas de operação mostram Execuções, Sucessos e Erros. O detalhe da execução mostra o payload, o esperado, o que aconteceu, o JSON autorizado (marcando os campos ocultados por segurança) e um botão "Enviar ao suporte" com o diagnóstico pronto.
- MUST: Toda mudança automática, bloqueio ou cálculo mostra a regra que causou aquilo.
- SHOULD: Notificar só o que a pessoa pode resolver. Densidade e destaque ajustados ao papel de quem opera.

## 3. Conteúdo e microcopy

- MUST: Escrever na língua da operação. NEVER: nome de tabela, coluna ou código técnico de erro na interface.
- MUST: Um nome por conceito no produto inteiro, seguindo o glossário. Se é "Negócio", não aparece como "Oportunidade" nem como "Deal".
- MUST: Botões com voz ativa e verbo específico ("Salvar contato", "Enviar convite"). NEVER: "OK", "Sim" ou "Confirmar" sozinhos. O texto descreve o que o botão realmente faz.
- MUST: Mensagem de erro diz o que aconteceu, qual o impacto e o que fazer agora. Sem culpar o usuário.
- MUST: Estado vazio explica por que está vazio e oferece a próxima ação.
- MUST: Controle bloqueado ganha uma linha com o motivo e o jeito de liberar.
- NEVER: Travessão no texto de interface. Usar frases curtas, ponto, vírgula ou parênteses.
- MUST: Usar o caractere `…`, não `...`. SHOULD: aspas curvas (“ ”).
- MUST: Texto truncado mostra o conteúdo completo na hora, ao receber hover ou foco, sem atraso.
- MUST: Datas, horas, números e moeda no formato do idioma, com `Intl.DateTimeFormat`/`Intl.NumberFormat` (pt-BR: `R$ 1.234,56`).
- MUST: `font-variant-numeric: tabular-nums` em números que serão comparados.
- MUST: Espaço não separável onde precisa: `10&nbsp;MB`, `⌘&nbsp;K`, nomes de marca.
- SHOULD: `translate="no"` em marcas, tokens de código e identificadores. `text-wrap: balance` em títulos e `pretty` em parágrafos.
- MUST: Aguentar conteúdo do usuário curto, médio e muito longo.
- MUST: Títulos dizem a oferta ou o valor concreto. O texto de apoio responde a principal dúvida da decisão e mostra as condições antes do compromisso.

## 4. Acessibilidade (WCAG 2.2 AA)

- MUST: Nada essencial depende só de hover. Funciona por toque e por teclado.
- MUST: Contraste mínimo de **4,5:1** para texto e **3:1** para texto grande (≥24 px, ou ≥18,66 px em negrito), componentes de interface e indicador de foco (1.4.11). Medir contra o fundo real, já somando transparência, gradiente, vidro e camadas.
- SHOULD: Usar APCA como checagem extra (modo escuro, fontes finas). Ele nunca substitui o AA.
- MUST: Cor nunca é o único sinal. Erro tem cor, ícone e texto. Gráficos usam paleta segura para daltonismo e algo além da cor.
- MUST: Semântica nativa antes de ARIA (`button`, `a`, `label`, `table`). Botão só com ícone tem `aria-label` descritivo. Elemento decorativo tem `aria-hidden`.
- MUST: Títulos `<h1>` a `<h6>` em hierarquia, link "Pular para o conteúdo" e `scroll-margin-top` nos títulos.
- MUST: Zoom de 200% e reflow em 320 px de largura sem perder conteúdo nem função (1.4.10). Funciona com a fonte do navegador ou do sistema aumentada (o equivalente web do Dynamic Type).
- MUST: Mídia tem legenda, transcrição ou descrição quando se aplica. Mídia decorativa fica escondida das tecnologias assistivas.
- MUST: Não obrigar a digitar de novo o que já foi informado (3.3.7). Login aceita colar e gerenciador de senha (3.3.8).
- MUST: Mudança de estado relevante é anunciada (`aria-live`) sem encher o leitor de tela de mensagens.
- Um scan automático passando não é certificação. Testar também teclado, leitor de tela e visual na mão.

## 5. Layout e polimento visual

### Layout
- MUST: Alinhamento deliberado à grade, à linha de base e às bordas. Nada colocado por acaso.
- SHOULD: Alinhamento óptico, ajustando ±1 px quando a percepção vale mais que a geometria.
- MUST: Respeitar as safe areas (`env(safe-area-inset-*)`). Sem barra de rolagem indesejada nem overflow.
- MUST: Filhos de flex usam `min-w-0` para poder truncar. Containers de texto lidam com conteúdo longo (`truncate`, `line-clamp-*`, `break-words`).
- SHOULD: Layout com flex ou grid, não com medição via JS.
- MUST: Proximidade mostra relação: o espaço dentro do grupo é menor que o espaço entre grupos. A ordem do DOM e os labels programáticos acompanham a ordem visual.

### Hierarquia
- MUST: Uma ação principal por região da tela. Avisos e dicas ficam discretos e não competem com ela.
- MUST: Valor principal grande, título no meio, detalhes pequenos, sempre com os estilos de texto existentes.
- MUST: Ação principal, título e informação necessária para decidir são o que mais chama atenção no squint test (§11).

### Ícones
- MUST: Um único conjunto de ícones, com tamanho óptico e espessura de traço iguais (não só o mesmo tamanho em pixels) e alinhamento consistente.
- MUST: Ícone desconhecido vem com texto.

### Raio de canto
- MUST: Um raio existente por tipo de elemento (card, input, botão, chip). Pills de propósito continuam pills.
- MUST: Cantos aninhados concêntricos: raio interno = raio externo menos o padding (mínimo 0).

### Sombras e elevação
- MUST: Sombra só onde algo realmente fica por cima de outra coisa (popover, menu, modal, drawer, toast, cabeçalho sticky).
- NEVER: Sombra pesada ou brilho em card que fica no plano da página.
- SHOULD: Quando houver elevação, sombra em camadas (ambiente e direta) vinda dos tokens. Bordas nítidas com borda semitransparente.
- SHOULD: Bordas, sombras e textos puxados para o tom do fundo. Evitar faixas visíveis em gradientes escuros.

### Entrelinha
- MUST: Ajustar o line-height dos parágrafos antes de redimensionar qualquer container. Os containers crescem sozinhos.

## 6. Animação

- MUST: Toda animação tem um motivo: mostrar continuidade, confirmar uma ação, orientar uma mudança de estado ou marcar conclusão. Encanto só quando é proposital.
- MUST: Respeitar `prefers-reduced-motion`. Mudanças de estado importantes continuam claras sem movimento.
- MUST: Animar `transform` e `opacity`. SHOULD: evitar propriedades de layout. Para `height: auto`, usar FLIP ou `grid-template-rows` e medir o custo.
- NEVER: `transition: all`. Listar as propriedades.
- MUST: Animação pode ser interrompida, revertida a partir do estado atual e não bloqueia a próxima ação. O feedback nunca espera uma animação decorativa terminar.
- MUST: `transform-origin` correto. Em SVG, a transformação vai num `<g>` com `transform-box: fill-box`.
- MUST: Movimento automático com mais de 5 s ao lado de outro conteúdo tem controle para pausar, parar ou esconder (2.2.2). Autoplay só para loops sem som e que não são essenciais.
- SHOULD: Preferir CSS, depois Web Animations API, e só então bibliotecas JS. Easing de acordo com o tamanho e a distância da mudança. Ações frequentes têm animação contida.

## 7. Performance

| Orçamento | Meta |
|---|---|
| Retorno visual depois de clique ou digitação | ≤100 ms |
| Operação interativa ou em tempo real | ≤200 ms (acima disso é bug) |
| INP p75 | ≤200 ms |
| LCP p75 | ≤2,5 s |
| CLS p75 | ≤0,1 |
| Mutação confirmada (`POST`/`PATCH`/`DELETE`) | <500 ms |

- MUST: Medir mobile e desktop separadamente. Laboratório não é dado de campo. Lighthouse serve para diagnóstico e não prova conversão.
- MUST: Medir antes e depois nas mesmas condições (rota, viewport, rede, CPU, cache), com CPU e rede limitadas e sem extensões atrapalhando.
- MUST: Acompanhar e reduzir re-renders. Agrupar leituras e escritas de layout.
- MUST: Imagens com dimensões explícitas. Precarregar as que aparecem logo de cara e carregar o resto sob demanda.
- SHOULD: `preconnect` para CDNs. Fontes críticas com `preload` e `font-display: swap`.
- SHOULD: Inputs não controlados, ou controlados baratos a cada tecla.
- SHOULD: Usar `<video autoplay muted loop playsinline>` no lugar de GIF, com imagem parada e variante sem movimento. NEVER: baixar todos os vídeos só para parecerem prontos.
- SHOULD: Testar no Safari do macOS e com o iOS em Modo de Pouca Energia.

## 8. Tema e hidratação

- MUST: `color-scheme: dark` no `<html>` em tema escuro. SHOULD: `<meta name="theme-color">` igual ao fundo.
- MUST: `<select>` nativo com `background-color` e `color` explícitos (correção para Windows).
- MUST: Input com `value` tem `onChange`, ou usa `defaultValue`. SHOULD: proteger datas e horas contra diferença de hidratação.

## 9. Leis de UX: uso correto

| Lei | Use para | NEVER use para |
|---|---|---|
| Jakob | Manter padrões conhecidos de navegação, busca, fechar e voltar | Copiar o concorrente ou proibir novidade que se justifica |
| Hick-Hyman | Agrupar opções, definir a ação principal, filtros úteis | Cortar opções úteis ou esconder preço e variante |
| Fitts | Área de clique, distância, separar o que é destrutivo | Aumentar tudo ou confundir ícone com área de clique |
| Miller | Agrupar, deixar visível o que a pessoa precisa lembrar | Limitar menus a 7 (ou a 4) itens |
| Von Restorff | Destaque único para a próxima ação | Bordas coloridas, pulsar sem parar, esconder alternativas |
| Estética e usabilidade | Acabamento coerente, incluindo estados de erro e carregamento | Desculpar bug com visual bonito |
| Proximidade | Ligar label ao campo, preço ao produto, erro ao campo | Borda em tudo, ordem visual diferente da ordem do DOM |
| Posição serial | Orientação no começo, resumo e próximo passo no final | Enterrar avisos no meio |
| Pico-fim | Evitar picos ruins, fim honesto com comprovante | Confete em checkout quebrado |
| Doherty | Separar retorno imediato da confirmação | Usar 400 ms como meta de carregamento |
| Tesler | O sistema carrega a complexidade que dá para automatizar com segurança | Apagar explicação ou marcar extra pago por padrão |
| Zeigarnik | Mostrar com verdade o que falta, salvar e retomar | Progresso inventado, timer, lembrete coercitivo |

Conceitos que ajudam, escolhidos pelo sintoma: não percebem o que é clicável → sinalização e feedback. Escolhem a categoria errada → information scent. Comparam ou digitam de novo → reconhecer em vez de lembrar, custo total. Tela sobrecarregada → progressive disclosure (sem esconder preço, condição ou consequência). Erro caro → prevenção e recuperação. Repetem a ação → visibilidade do estado e controle. Duvidam da oferta → credibilidade. Meta de benefício real → progresso verdadeiro até o limite.

## 10. Ética

- NEVER: Urgência fabricada, progresso artificial, cancelamento difícil, anúncio disfarçado, taxa escondida, extra pago marcado por padrão, prova social ou estoque inventados, preço de referência enganoso.
- MUST: Manter a fricção que ajuda: consentimento explícito, confirmação de algo consequente, padrão editável, informação financeira e recuperação segura. Menos cliques pode significar mais erros caros.
- MUST: A recompensa calculada mostra a regra real (descontos, exclusões, limite) e continua correta depois de edições.

## 11. Processo

### Antes de mudar
1. Definir a tarefa, a ação principal, o ponto de entrada e quando a tarefa termina.
2. Reproduzir o estado que falha (rota, viewport, estado, tipo de entrada).
3. Escrever o critério de aceite antes de codar. Mexer na causa, dentro da arquitetura existente.

### Squint test
1. Tirar um screenshot e borrar.
2. Listar o que mais chama atenção, do maior para o menor.
3. Listar o que um visitante deveria notar primeiro naquele tipo de página.
4. Se as listas forem diferentes, corrigir só com hierarquia (peso, tamanho, espaço, contraste, posição), sem apagar nada.
5. Borrar de novo e comparar.

### Passada de polimento visual (nesta ordem)
1. Ícones. 2. Contraste (informar as razões medidas). 3. Raio. 4. Sombras. 5. Entrelinha. 6. Hierarquia tipográfica. 7. Alinhamento (títulos numa borda à esquerda, valores numa coluna à direita). 8. Teste com texto longo.
Cada passo muda só o que ele cita. O resto continua igual, a não ser que um passo posterior mude de propósito.

### Teste com conteúdo extremo (real, nunca lorem ipsum)
Nomes longos ("Maria Aparecida dos Santos Oliveira de Albuquerque"), valores grandes (`R$ 1.234.567,89`), status com várias palavras ("Aguardando aprovação do financeiro"), campo vazio, contagem gigante, e-mail sem quebra, emoji, texto não latino.

### Verificação
- Viewports: celular estreito (320 e 390 px), intermediário, desktop e ultrawide (zoom de 50%). Incluir a largura exata onde o problema foi relatado.
- Estados da superfície, teclado, leitor de tela, movimento reduzido, zoom de 200%, fonte grande, rede e CPU lentas.
- Screenshot no começo, no meio e no fim da tarefa. Um diff de código não substitui a checagem visual.
- No máximo 3 rodadas automáticas de refinamento. Parar quando os critérios passarem. Não fazer compras, enviar mensagens nem criar registros reais para testar.

### Achados e prioridade
Formato: `UX-01 · Local/estado · Observado · Consequência · Princípio · Mudança · Aceite · Prioridade (gravidade, confiança, esforço)`.
- P0: dano grave ou tarefa crítica bloqueada. P1: falha ou grande fricção no fluxo principal. P2: correção útil com o caminho atual funcionando. P3: refinamento ou hipótese.
- Nota de 0 a 10 com âncoras, mais *Não verificado* e *N/A*. NEVER: tirar média das notas e chamar de "nota de UX".
- Confiança: alta (reproduzido ou medido), média (evidência visual com alguma inferência), baixa (hipótese).

### Experimentos
"Para [público/tarefa], mudar [mecanismo] deve melhorar [resultado observável], porque [evidência]." Uma métrica principal, métricas de proteção e denominador definido antes. Heurística não prova ganho de receita.

## 12. Gate de PR

- [ ] Os estados carregando, vazio com próxima ação, erro com saída e parcial existem
- [ ] Dado indisponível aparece como "indisponível", não como `0`
- [ ] Uma ação principal por região (squint test aprovado)
- [ ] Tudo que é clicável tem `cursor: pointer`, foco visível e funciona por teclado, sem depender de hover
- [ ] Nenhum `disabled` mudo. Bloqueio explica o motivo e mostra a saída
- [ ] Dados abrem ações e números (inclusive o zero) mostram de onde vêm
- [ ] A mudança tem Desfazer, ou prévia e confirmação na medida do risco
- [ ] Verbos específicos, sem travessão, sem jargão, glossário respeitado
- [ ] Filtro, visão e seleção ficam na URL e sobrevivem a recarregar e trocar de formato
- [ ] Contraste AA medido no fundo real. Cor nunca é o único sinal
- [ ] Alvos ≥24 px (≥44 px no toque). Nada corta com 200% de zoom, fonte grande ou 320 px de largura
- [ ] Conteúdo extremo testado. Nada cortado ou sobreposto
- [ ] `prefers-reduced-motion` respeitado. Sem `transition: all`
- [ ] Orçamentos de performance medidos. Sem CLS
- [ ] Nenhum erro silencioso. Falhas em segundo plano aparecem no registro

## 13. Conflitos resolvidos entre as fontes

| Tema | Conflito | Regra adotada |
|---|---|---|
| Contraste | "Prefira APCA ao WCAG 2" vs. WCAG 2.2 AA obrigatório | AA é a regra. APCA é checagem extra |
| Mudar etapa, dono ou status | "Popover de confirmação e também Desfazer" vs. "confirmar tudo cria fricção e vício de clicar sem ler" | Proteção na medida do risco (§1): reversível só leva Desfazer |
| Botão de envio | "Desabilite durante o envio" vs. "nunca `disabled` mudo" | `aria-disabled` + `aria-busy` + spinner com o texto mantido |
| Validação | "Valide ao digitar" vs. "não bloqueie a digitação" | Validar sem bloquear. Mostrar o erro no blur ou depois de uma pausa |
| Sombras | "Sombras em camadas" vs. "remova sombras" | Sombra só em elemento sobreposto. Quando houver, em camadas |
| Animar altura | "NEVER propriedades de layout" vs. a necessidade de `height: auto` | Evitar. Usar FLIP ou `grid-template-rows` e medir |
| Tempo | Doherty (400 ms) vs. 100, 200 e 500 ms | Vale a tabela da §7. Doherty é só contexto histórico |
| Dados clicáveis | "Todo dado é clicável" vs. poluir a hierarquia | Clicável sim, com sinal discreto e igual em todo lugar |
| Toasts | `aria-live` em toast vs. "toast não basta" | Toast é um canal. A falha também fica gravada no registro |
| Listas | "Virtualize acima de 50" | É ponto de partida para medir, não um limite fixo |
