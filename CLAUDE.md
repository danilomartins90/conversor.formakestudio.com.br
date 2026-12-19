# Conversor 3MF da Formake Studio: contexto para continuar

Documento de passagem de bastão. Foi escrito no fim da sessão de 2026-12-17 e atualizado em 2026-12-18, para que um agente novo consiga continuar o trabalho sem ter visto a conversa. Leia inteiro antes de mexer em qualquer coisa.

## 1. O que é o projeto

Danilo (Formake Studio, formakestudio.com.br) baixa modelos do MakerWorld. Esses projetos `.3mf` vêm configurados para impressoras Bambu Lab, e ele não tem Bambu Lab. As impressoras dele são:

- Anycubic Kobra X
- Flashforge AD5X
- Flashforge Creator 5

Até agora ele dependia de um amigo, que converte os arquivos numa ferramenta paga (ver seção 9). O objetivo deste projeto é ter um conversor próprio: uma página que roda no navegador, lê o 3MF da Bambu, mantém o que o modelador configurou e gera um 3MF para a impressora escolhida.

O projeto está em `/home/danilo/projetos/danilo/formakestudio/novo_conversor/`. Não é um repositório git.

## 2. Estado atual, em uma frase

O conversor funciona de ponta a ponta no navegador e passa em todas as validações automáticas. Em 2026-12-18 os perfis de destino passaram a vir dos fatiadores oficiais que o Danilo usa (antes vinham do OrcaSlicer), porque o arquivo convertido abria no Anycubic Slicer Next sem destacar as alterações do autor. No mesmo dia ele trouxe as instalações atuais do Windows (pasta `dados_fatiadores_windows/`) e os perfis foram regenerados a partir delas. Depois, uma validação contra 10 arquivos da ferramenta de referência, **fatiando de verdade nos fatiadores oficiais pela linha de comando** (seção 11), mostrou dois defeitos que foram corrigidos: faltava o multiplicador de purga e, na Creator 5, faltavam três sobreposições de filamento. **Falta o Danilo reconverter e abrir de novo nos fatiadores para confirmar que o destaque em laranja aparece.** O agente não consegue conferir o destaque sozinho: é coisa de tela.

## 3. Como o Danilo quer que se trabalhe

As regras gerais dele estão em `~/.claude/CLAUDE.md` e são carregadas sozinhas. As que mais pesaram aqui:

- Responder em português do Brasil. Nunca usar travessão longo (em dash).
- Ser direto. Não concordar só para agradar. Diferenciar fato verificado de inferência.
- Fazer só o que foi pedido. Não instalar dependências sem autorização.
- Não dizer que algo funciona sem ter testado. Dizer o que não deu para testar.
- Nunca fazer commit ou push sem autorização explícita.

Preferências que ele deixou claras nesta sessão:

- **Ele usa o fatiador oficial de cada marca, não o OrcaSlicer.** Kobra X: Anycubic Slicer Next. AD5X e Creator 5: Flash Studio (antigo Orca-Flashforge). O Orca só serviu de fonte de perfis no começo.
- **A base são as versões mais recentes, as do Windows dele** (outra máquina): Anycubic Slicer Next 2.0.0.7, Flash Studio 1.7.24 e Bambu Studio com perfis 02.09.00.89. No Linux desta máquina o Anycubic é o mesmo 2.0.0.7, mas o Flash Studio é o 1.7.9 (AppImage em `~/Programas/`), mais antigo.
- **Ao abrir o convertido, o fatiador tem que destacar em laranja o que o autor mudou**, como acontece com os arquivos da ferramenta de referência. Para isso o nome do perfil de processo tem que ser o de um perfil de sistema daquele fatiador.
- **Só versão oficial.** Eu gerei os perfis a partir da branch `main` do Orca (2.6.0-dev) e ele corrigiu: tem que ser de release oficial (tag `v2.5.4`), porque versão dev pode ter bug. Vale para qualquer fonte: conferir `version.inc` antes de usar um checkout.
- **Uma impressora de destino por vez.** Ele não quer converter para várias ao mesmo tempo.
- **Baixar o projeto inteiro.** Todas as mesas num arquivo só, não mesa por mesa.
- **Layout de tela inteira.** Ele achou ruim o formato "passo 1, 2, 3" numa coluna estreita.
- **Comparação lado a lado.** Ele achou confuso ter o painel do autor em cima e o do destino embaixo, porque precisava rolar para comparar.
- **Colunas e valores centralizados**, com a observação ("✓ levado", "adaptado") sempre à direita da caixa do valor.
- **Visual do site dele**, formakestudio.com.br.

## 4. Estrutura de arquivos

```
novo_conversor/
  index.html            a página (abre com dois cliques, não precisa de servidor)
  style.css             visual do site formakestudio.com.br
  assets/logo-formake.webp   logo copiado do site dele
  assets/fontes/        Baloo 2 e Inter (woff2, latin e latin-ext) e o fontes.css, para funcionar sem internet
  electron/
    main.js             processo principal do app de desktop (janela, links externos, download)
    icon.png            ícone do app (logo sobre o azul-marinho do site, 512×512)
  package.json          Electron e electron-builder (só desenvolvimento) e a configuração do AppImage
  js/
    perfis.js           GERADO. Perfis dos fatiadores oficiais achatados + abas e rótulos do Orca. Não editar à mão.
    zip.js              leitura e escrita de ZIP (o 3MF é um zip)
    conversor.js        toda a lógica de leitura e conversão (sem DOM, roda também no Node)
    app.js              a tela
  tools/
    gerar_perfis.py     gera js/perfis.js a partir dos fatiadores oficiais e do código-fonte do OrcaSlicer
    testes/             scripts de validação (ver seção 11)
  dados_fatiadores_windows/   zips que o Danilo trouxe do Windows (840 MB): as pastas de instalação do
                        Anycubic Slicer Next, do Flash Studio e do Bambu Studio, e o AppData do Flash Studio.
                        São a entrada do gerador. O zip do AppData tem o .conf, a pasta user e logs dele:
                        não abrir esses arquivos, só a pasta system se precisar.
  CLAUDE.md             este arquivo (carregado sozinho pelo Claude Code ao abrir o projeto)
```

Os arquivos de exemplo ficam fora do projeto:

| O quê | Onde está |
|---|---|
| Os 5 originais da Bambu, os convertidos pelo amigo e o `script_conversor.json` | `~/Downloads/Exemplo 3MF/Outros/` |
| Pares para comparar com a ferramenta de referência: "Mini Nossa Senhora Aparecida" e "Cenoura" (`*_original_makerworld.3mf` e `*_referencia.3mf`), mais um "Dummy 13 150%" | `~/Downloads/Exemplo 3MF/` |
| Convertidos que o Danilo gerou com o nosso conversor (`teste-conversao/`) | na lixeira (`~/.local/share/Trash/files/`) |
| Código do OrcaSlicer `main` que ele tinha baixado (`OrcaSlicer-main/`) | na lixeira; não usar, é versão dev |

Não restaure nada da lixeira sem ele pedir. Os testes recebem a pasta dos originais por parâmetro.

**Versão dos arquivos.** O Danilo vai publicar num site estático. Todas as referências locais do `index.html` (CSS, logo e os 5 scripts) levam `?v=1.0` para furar o cache. A cada publicação com mudança, ele sobe a versão (1.1, 1.2...) em todas as referências de uma vez. Arquivo novo referenciado no `index.html` também tem que levar o `?v=`.

Os scripts usam `<script src>` clássico com um objeto global (`PERFIS`, `Zip`, `Conversor`), e não módulos ES, de propósito: assim a página funciona aberta direto do disco (`file://`). `zip.js`, `conversor.js` e `perfis.js` também exportam por `module.exports`, para os testes no Node.

A página não tem dependências externas. O ZIP usa as APIs nativas do navegador (`DecompressionStream` e `CompressionStream` com `deflate-raw`). As fontes (Baloo 2 e Inter, licença OFL) ficam em `assets/fontes/` desde 2026-12-19; antes vinham do Google Fonts. A página não faz nenhuma requisição externa.

### App de desktop (AppImage)

Em 2026-12-19 o Danilo pediu para rodar o conversor como programa no Linux, e não mais no navegador. O app é um Electron que abre o mesmo `index.html`: a lógica e a tela não mudaram, e a página continua abrindo com dois cliques. `electron/main.js` só cuida da janela (abre maximizada), manda links `http(s)` para o navegador do sistema, bloqueia qualquer outra navegação e salva o download direto na pasta Downloads do usuário (sem perguntar; nome repetido ganha " (1)", como no Chrome).

```bash
npm install          # só na primeira vez: Electron 45.8.2 e electron-builder 26.18.0, versões fixas
npm start            # roda o app a partir do código, sem empacotar
npm run appimage     # gera dist/Conversor-3MF-<versão>.AppImage (~126 MB, quase tudo é o Chromium)
```

- A versão do app é o `version` do `package.json` (hoje 2.0.0). O `main.js` a escreve no rodapé (`#versao`, canto inferior direito); no navegador o rodapé fica vazio. O `?v=` do `index.html` não importa no app.
- Só entram no pacote os arquivos listados em `build.files` do `package.json`. Arquivo novo usado pela página tem que entrar ali.
- O fusível `runAsNode` está desligado (`build.electronFuses`). Sem isso o app não abre a partir do terminal do VS Code, que exporta `ELECTRON_RUN_AS_NODE=1`.
- Pelo mesmo motivo, `npm start` dentro do terminal do VS Code precisa de `env -u ELECTRON_RUN_AS_NODE npm start` (o fusível só vale para o pacote gerado).
- Se mudar a página, os perfis ou o conversor, é preciso gerar o AppImage de novo.
- Testado em 2026-12-19: o AppImage abre, carrega as fontes locais, não faz requisição externa, converte e salva em `~/Downloads`; o arquivo salvo é idêntico byte a byte ao que `conversor.js` gera no Node.

## 5. Como um 3MF da Bambu é por dentro

O 3MF é um zip. Os arquivos que importam:

| Arquivo | Conteúdo |
|---|---|
| `Metadata/project_settings.config` | JSON com todas as configurações: impressora, processo e filamentos, tudo junto |
| `3D/3dmodel.model` | XML com a lista de objetos e a posição de cada um (`<item transform="...">`) |
| `Metadata/model_settings.config` | XML com extrusora de cada objeto e peça, ajustes por objeto e a lista de mesas |
| `3D/Objects/*.model` | as malhas, com a pintura multicor por triângulo (`paint_color`) |
| `Metadata/custom_gcode_per_layer.xml` | trocas de filamento por camada (opcional) |

Chaves importantes do `project_settings.config`:

- `different_settings_to_system`: lista de strings. A posição 0 é a lista (separada por `;`) das chaves que o autor mudou em relação ao perfil de processo que escolheu. Depois vem uma posição por filamento e uma para a impressora.
- `inherits_group`: de qual perfil de sistema cada bloco herda.
- `print_settings_id`, `printer_settings_id`, `filament_settings_id`: nomes dos perfis.
- `filament_colour`: uma cor por filamento. O número de filamentos do projeto sai daqui.
- `flush_volumes_matrix`: matriz de purga, N×N por bico.
- `wipe_tower_x`, `wipe_tower_y`: posição da torre de purga, uma por mesa.

As mesas ficam lado a lado numa grade. A distância entre elas é `1.2 × tamanho da mesa` (no Orca: `LOGICAL_PART_PLATE_GAP = 1/5`, em `src/slic3r/GUI/PartPlate.cpp`).

## 6. O que o conversor faz

Tudo está em `js/conversor.js`. Só três arquivos do zip são reescritos (perfil, posição e mapeamento de filamentos). As malhas só são tocadas quando há pintura e os filamentos precisam ser renumerados. Todo o resto é copiado ainda comprimido, e sai idêntico byte a byte.

### 6.1 Leitura (`abrir`)

- Lê o zip, o JSON do perfil e os XML.
- Varre as malhas em fluxo (sem carregar tudo na memória) para descobrir quais filamentos a pintura usa.
- Calcula os filamentos usados por mesa e no projeto: extrusora de objeto e de peça, pintura, trocas por camada e filamento de suporte.
- Guarda os ajustes gravados em cada objeto e peça.

### 6.2 Plano de filamentos (`planejar`)

- Os filamentos usados são renumerados em sequência (usados 1 e 3 viram 1 e 2). Os não usados saem.
- Impressora com trocador (`single_extruder_multi_material = 1`, caso da Kobra X e da AD5X): a paleta tem o número de cores usadas.
- Impressora sem trocador (Creator 5, 4 bicos): a paleta tem sempre 4 entradas, completada com cinza `#898989`. Com mais de 4 cores, a conversão é **bloqueada** com mensagem.
- Avisos: mesa de destino menor que a de origem, material que não é PLA, mesa com mais cores que os 4 slots da AD5X.

### 6.3 Perfil de impressão (`ajustesDoAutor` e `montarConfig`)

O perfil de destino parte do perfil de fábrica da impressora no fatiador oficial dela (máquina + processo + um filamento PLA) e recebe os ajustes do autor em três camadas:

1. **O que o autor mudou à mão**: as chaves de `different_settings_to_system[0]`. Copiadas como estão.
2. **O que vem do perfil que o autor escolheu**: só quando ele usa um perfil diferente do padrão de fábrica da Bambu dele (ex.: "0.16mm High Quality" em vez de "0.20mm Standard"). O original é comparado com o perfil de fábrica da impressora de origem (tabela `origens` do `perfis.js`):
   - `NIVEL_IGUAL` (altura de camada, paredes, camadas de topo e base, preenchimento, ângulo e distâncias do suporte): copiadas se diferem do padrão.
   - `NIVEL_PROPORCIONAL` (velocidades e acelerações): `destino = padrão_destino × valor_autor / fábrica_origem`, sem passar do que o autor pediu (função `proporcional`).
3. **Limites da máquina**: acelerações até `machine_max_acceleration_extruding`, velocidades até a máxima em XY, e velocidade acima do padrão do destino só até onde a vazão do filamento acompanha.

O que **não** é levado, de propósito: o perfil de filamento inteiro (temperaturas, fluxo, pressure advance) e o tipo de mesa. O filamento sai sempre como o PLA padrão da impressora, e a página avisa.

Valores que precisam de cuidado:

- `canonico()`: valores que o Bambu grava com um nome e o Orca converte sozinho ao abrir (`zig-zag` vira `rectilinear`, `enable_arc_fitting` `0/1` vira `disabled/enabled`, `draft_shield` `limited` vira `disabled`). O conversor grava como veio.
- `traduzir()`: valores que o Orca **não** converte. Hoje só um: `support_style` `tree_organic` (Bambu) é `organic` no Orca e nos derivados. O conversor traduz.
- `aceito()`: confere se o valor de uma opção de lista existe no fatiador de destino. Se não existe, o ajuste não é gravado e fica o padrão da impressora.

O que o fatiador de destino conhece (opções de processo, padrão de cada uma e valores de lista) vem de `PERFIS.fatiadores[destino.fatiador]`. Um ajuste do autor só é gravado se a opção existe nessa lista.

O resultado traz uma lista `conferencia`, um item por ajuste, com o estado:

| Estado | Significado |
|---|---|
| `destacado` | levado, e difere do padrão da impressora |
| `padrao` | levado, mas o valor já é o padrão da impressora |
| `invalido` | o valor que o autor escolheu não existe no destino; fica o padrão |
| `ausente` | o ajuste nem existe no fatiador de destino |

`different_settings_to_system[0]` do arquivo convertido recebe as chaves em estado `destacado`.

### 6.4 Posição dos objetos (`recentralizar`)

Cada objeto fica no mesmo lugar em relação ao centro da sua mesa:

`nova_pos = pos - centro_mesa_antiga + centro_mesa_nova`, descobrindo a mesa pelo arredondamento de `(pos - centro) / passo`.

Rotação, escala e Z não mudam. Não há rearranjo: se o modelo não couber numa mesa menor, ele passa da borda, e a página só avisa.

### 6.5 Resto

- **Torre de purga** (`posicoesDaTorre`): a posição do autor é deslocada pela diferença de centros e presa dentro da mesa. Não desvia das peças.
- **Matriz de purga** (`matrizDePurga`): N×N com os valores do autor nos índices antigos, repetida uma vez por bico.
- **Multiplicador de purga**: o `printer_flush_multiplier` do perfil da impressora, se existir (Kobra X, 0.7); senão 1, um por bico (Flashforge). Decisão do Danilo em 2026-12-18.
- **Sobreposições de filamento**: `nil` em cada uma que o perfil não define, uma entrada por filamento.
- **`model_settings.config`** (`reescreverAjustes`): renumera `extruder` e as chaves `*_filament`, traduz valores e atualiza `filament_maps` onde já existia.
- **Pintura** (`percorrerPintura`, `reescreverMalha`): decodifica a árvore de cada triângulo e troca os filamentos. Só roda se houve renumeração e há pintura.
- **Nome de saída**: `<nome original>_<Impressora>.3mf`.

### 6.6 Formato da pintura por triângulo

Cada triângulo pintado guarda uma árvore em dígitos hexadecimais, escrita de trás para frente. Cada dígito é `lados_divididos | (xx << 2)`:

- Folha (`lados = 0`): `xx` é o filamento (0 = sem pintura). `xx = 3` indica que o filamento vem no dígito seguinte (valor + 3) ou, se esse for 15, no próximo (valor + 18).
- Nó dividido: seguem `lados + 1` filhos.

Foi conferido contra `TriangleSelector::serialize()` do Orca.

## 7. O arquivo `js/perfis.js` e o gerador

`perfis.js` é gerado por `tools/gerar_perfis.py`. Tem quatro fontes:

| Fonte | O que sai dela |
|---|---|
| Anycubic Slicer Next 2.0.0.7 (instalação do Windows) | perfis da Kobra X; o que esse fatiador conhece |
| Flash Studio 1.7.24 (instalação do Windows) | perfis da AD5X e da Creator 5; o que esse fatiador conhece |
| Bambu Studio, perfis 02.09.00.89 (instalação do Windows) | perfis de fábrica das Bambu (origem) |
| OrcaSlicer 2.5.4 (código na tag `v2.5.4`) | abas e grupos da tela, rótulos em pt-BR, relação de opções de processo, padrões e valores de lista |

Conteúdo:

| Chave | Conteúdo |
|---|---|
| `orca`, `bambu` | versão do Orca e dos perfis do Bambu Studio usados |
| `fatiadores` | por fatiador (`anycubic`, `flashforge`): `nome`, `versao`, `versao_projeto` (o que ele grava no campo `version` do projeto), `opcoes_processo`, `padroes_processo`, `aceitos` (valores das opções de lista) e `sobreposicoes_filamento` |
| `destinos` | por impressora: máquina, processo e filamento já com a herança resolvida, e o `fatiador` dela |
| `origens` | perfil de fábrica "0.20mm Standard" de 16 impressoras Bambu (só as chaves de nível) |
| `interface` | abas e grupos da tela de processo (de `Tab.cpp`), rótulos e valores em pt-BR (do `.po`) |

Os perfis usam herança (`inherits`); o gerador resolve a cadeia. Os da Flashforge são enxutos (cerca de 130 chaves de processo), por isso existe o `padroes_processo`. Os da Kobra X são completos (286 chaves).

Limites que vale conhecer:

- **Nem a Anycubic nem a Flashforge publicam o código da versão que distribuem.** O repositório `ANYCUBIC-3D/AnycubicSlicerNext` não tem tag da 2.0.0.7; o `FlashForge/Orca-Flashforge` vai até a tag 1.7.15 (e uma 1.7.25-Beta), sem a 1.7.24. O Danilo confirmou que baixou a 1.7.24 do site oficial da Flashforge em 2026-12-17, como versão normal. Os **perfis** saem da pasta de instalação e são exatos. O que cada fatiador **conhece** é uma aproximação tirada da biblioteca do programa (`AnycubicSlicer.dll`, `Orca-Flashforge.dll`):
  - uma opção de processo do Orca 2.5.4 é dada como conhecida se o nome aparece como string na biblioteca (339 de 395 no Anycubic, 357 no Flash Studio). No Anycubic, a biblioteca do Windows e o executável do Linux dão exatamente a mesma lista;
  - o mesmo vale para os valores das opções de lista;
  - o padrão de cada opção é presumido igual ao do Orca 2.5.4. Por isso o conversor não confia nele para montar a lista de alterados (ver `montarConfig`): um ajuste que só bate com um padrão presumido entra na lista assim mesmo.
- **`versao_projeto` do Flash Studio** (`01.10.01.50`) está fixa em `FATIADORES`, porque não há de onde ler; o gerador só confere que a string existe na biblioteca.
- **Nomes do Bambu Studio que os fatiadores convertem sozinhos.** `wall_filament`, `sparse_infill_filament`, `solid_infill_filament` e `top_one_wall_type` não são opções de processo nesses fatiadores (viraram `*_filament_id` e `only_one_wall_top`), mas existe conversão de chave antiga dentro deles (`handle_legacy`). O conversor trata esses ajustes como "não disponível" e não grava. Levar com o nome novo é uma melhoria possível.
- Se o Danilo atualizar um dos fatiadores, é preciso trazer a pasta nova e regenerar.

### Como regenerar

```bash
cd /home/danilo/projetos/danilo/formakestudio/novo_conversor
T=$(mktemp -d) && Z=$PWD/dados_fatiadores_windows

# OrcaSlicer, tag oficial (só o necessário)
git clone --depth 1 --branch v2.5.4 --filter=blob:none --sparse https://github.com/OrcaSlicer/OrcaSlicer.git $T/orca
git -C $T/orca sparse-checkout set --no-cone /version.inc /src/libslic3r/Preset.cpp /src/libslic3r/PrintConfig.cpp \
  /src/slic3r/GUI/Tab.cpp /localization/i18n/pt_BR

# Dos zips, só os perfis, a versão e a biblioteca de cada programa
unzip -q "$Z/AnycubicSlicerNext.zip" 'AnycubicSlicerNext/resources/profiles/*' \
  'AnycubicSlicerNext/resources/build-version.txt' 'AnycubicSlicerNext/AnycubicSlicer.dll' -d $T
unzip -q "$Z/Flashforge.zip" 'Flashforge/Flash Studio Desktop/resources/profiles/Flashforge/*' \
  'Flashforge/Flash Studio Desktop/resources/profiles/Flashforge.json' \
  'Flashforge/Flash Studio Desktop/resources/profiles/OrcaFilamentLibrary*' \
  'Flashforge/Flash Studio Desktop/Orca-Flashforge.dll' -x '*.png' '*.stl' '*.svg' -d $T
unzip -q "$Z/Bambu Studio.zip" 'Bambu Studio/resources/profiles/BBL/*' 'Bambu Studio/resources/profiles/BBL.json' \
  -x '*.png' '*.stl' '*.svg' -d $T

python3 tools/gerar_perfis.py $T/orca $T/AnycubicSlicerNext "$T/Flashforge/Flash Studio Desktop" "$T/Bambu Studio"
```

Os três últimos argumentos são pastas de instalação do Windows (as que têm `resources` dentro). O gerador avisa se a versão do Orca for de desenvolvimento.

### Como incluir outra impressora

Acrescentar uma entrada na lista `DESTINOS` do `gerar_perfis.py`, com o `fatiador` e os nomes (campo `name` do JSON, não o nome do arquivo) dos perfis de máquina, processo e filamento naquele fatiador, e regenerar. Marca nova pede uma entrada em `FATIADORES` (pasta de instalação e nome da biblioteca do programa). Os perfis atuais:

| id | Fatiador | Máquina | Processo | Filamento |
|---|---|---|---|---|
| `any_kx` | Anycubic Slicer Next | Anycubic Kobra X 0.4 nozzle | 0.20mm Standard @Anycubic Kobra X 0.4 nozzle | Anycubic PLA @Anycubic Kobra X 0.4 nozzle |
| `ff_ad5x` | Flash Studio | Flashforge AD5X 0.4 nozzle | 0.20mm Standard @FF AD5X | Generic PLA @System |
| `ff_c5` | Flash Studio | Flashforge Creator 5 0.4 nozzle | 0.20mm Standard @FF C5 | Generic PLA @FF C5 |

O filamento da AD5X é `Generic PLA @System`, o mesmo da ferramenta de referência; o Danilo confirmou em 2026-12-18.

## 8. A tela (`index.html`, `style.css`, `js/app.js`)

- **Sem senha**: a tela de senha (`js/acesso.js`) foi removida em 2026-12-18, a pedido do Danilo, quando o conversor passou a rodar só localmente (sem GitHub Pages).
- **Tela inicial**: título e uma área grande para escolher o arquivo. Dá para soltar o 3MF em qualquer lugar da página.
- **Com arquivo aberto** (enxugado em 2026-12-18, porque o Danilo achou a tela confusa e com informação demais):
  - Faixa no topo: título do modelo, uma linha com autor, impressora e perfil de origem, e as cores (o detalhe de cada filamento fica na dica ao passar o mouse). À direita, o arquivo (nome, tamanho, mesas, "Trocar arquivo").
  - Lateral esquerda fixa, "Converter para": as três impressoras sempre visíveis (clicar em outra troca direto), o botão "Converter e baixar", a paleta do arquivo convertido, os avisos e uma nota curta com o fatiador, o perfil e o filamento de destino.
  - Área principal: a comparação.
- **Comparação**: placar ("39 levados · 1 adaptado · nenhum ficou para trás") e, logo abaixo, "Para conferir": só os ajustes que não vão exatamente como o autor deixou (adaptados e não disponíveis), com a aba e o grupo onde ficam. Se não há nenhum, uma frase diz isso. A lista completa fica recolhida em "Ver todos os N ajustes do autor": tabela `Ajuste | impressora do autor | impressora de destino`, agrupada pelas abas do fatiador, com filtro por aba e as seções extras "Sem aba própria", "Só no Bambu Studio" e "Por objeto".
- Antes de escolher a impressora, só uma frase com o número de ajustes do autor e a lista completa recolhida.
- Saíram da tela nessa revisão: os 12 dados técnicos da faixa do topo (fatiador, bico, camada, paredes, preenchimento, suportes, brim etc.), a lista de filamentos com o nome do perfil e a lista de mesas com as cores de cada uma.
- Os nomes dos ajustes e dos valores aparecem como na tela do fatiador, em português, com o inglês embaixo.
- Abaixo de 1200 px de largura tudo empilha numa coluna. Abaixo de 720 px a tabela vira cartões.

## 9. De onde vieram as regras de conversão

O amigo do Danilo usa a página `conversor-3mf.html` de uma plataforma paga (a ferramenta de referência). O Danilo trouxe uma cópia salva dessa página (`script_conversor.json`, hoje em `~/Downloads/Exemplo 3MF/`; apesar do nome, é HTML com JavaScript) e exemplos de arquivos convertidos por ela (os `*_projeto_*.3mf` da mesma pasta).

A página é ofuscada, só roda nos domínios deles e tem controle de download. Eu decodifiquei a tabela de strings de forma estática, sem executar nada, só para entender as regras. **As regras foram reimplementadas do zero. Não copiar o código dela nem as tabelas de perfis embutidas nela.**

Diferenças conhecidas entre o nosso conversor e aquela ferramenta:

| Ponto | Ferramenta de referência | Nosso conversor |
|---|---|---|
| Perfis das impressoras | embutidos, parecem projetos salvos nos fatiadores dos fabricantes | perfis de sistema dos fatiadores dos fabricantes (seção 7) |
| Multiplicador de purga (`flush_multiplier`) | fixo por impressora: 0.7 na Kobra X, 1 nas Flashforge | igual: o da impressora quando o perfil define (`printer_flush_multiplier`, 0.7 na Kobra X); senão 1 |
| `ironing_flow` do perfil do autor | leva | não leva |
| Velocidade cujo padrão de fábrica da Bambu é 0 (ex.: `overhang_1_4_speed`) | fica o padrão do destino, se ele não for 0 | leva o valor do autor |
| Torre de purga | procura um lugar livre, desviando das peças | só desloca e mantém dentro da mesa |
| Valores padrão acima do limite da máquina | reduz (ex.: `travel_acceleration` 10000 vira 6500 na Kobra X) | deixa como no perfil do Orca |
| `support_style = tree_organic` | grava como veio | traduz para `organic` |
| `filament_maps` em mesa que não tinha | cria | não cria |
| Creator 5 com mais de 4 cores | gera arquivos por mesa e um perfil de "montagem" | bloqueia com mensagem |

## 10. Descobertas que vale saber

- **Como o Orca carrega o perfil de um 3MF** (conferido no código da 2.5.4, `PresetCollection::load_external_preset` e `Preset::load_external_config`). Os fatiadores dos fabricantes derivam do Orca, mas o código deles não foi conferido:
  - Os padrões do fatiador são aplicados primeiro e o perfil do arquivo por cima. Chaves que faltam no arquivo ficam no padrão.
  - Chaves desconhecidas são ignoradas (`PrintConfigDef::handle_legacy` limpa a chave).
  - Se o nome do perfil bate com um perfil de sistema e a lista de diferenças não está vazia (caso do processo), o Orca usa os valores do perfil de sistema para tudo que não está na lista e mostra as diferenças como modificadas.
  - Com a lista vazia (caso do filamento e da máquina), valem os valores do arquivo: se diferem do perfil de sistema, o perfil aparece como modificado.
  - Se o nome não bate, o perfil vira um perfil embutido no projeto e nada é destacado. Foi o que o Danilo viu no Anycubic Slicer Next com o nome de processo do Orca.
- **Multiplicador de purga** (tudo conferido fatiando, 2026-12-18). `flush_multiplier` é opção de projeto. O autor costuma gravar 1 ou 0.8.
  - No Anycubic Slicer Next, o perfil da Kobra X tem `printer_flush_multiplier = 0.7` e o fatiador **impõe** esse valor, qualquer que seja o do arquivo (avisa no log: `printer_flush_multiplier(0.7) != flush_multiplier(1)`). É daí que vem o 0.7 da ferramenta de referência.
  - No Flash Studio, se a chave falta vale o padrão 0.3: o G-code sai com a matriz do autor multiplicada por 0.3 (purga de 283 vira 85). Era o que acontecia com os nossos arquivos antes da correção. Numa impressora de vários bicos a falta ainda faz o fatiamento falhar.
- **Sobreposições de filamento.** As opções `filament_*` que sobrepõem as da extrusora (lista `filament_extruder_override_keys` do Orca) precisam ter uma entrada por filamento no arquivo. O perfil da Flashforge não define três (`filament_retract_lift_above`, `_below`, `_enforce`); sem elas o Flash Studio cai (falha de segmentação) ao fatiar um projeto da Creator 5 pela linha de comando. O conversor grava `nil` (sem sobreposição) nas que faltam.
- **O "Abacate" derruba a linha de comando dos dois fatiadores** mesmo com o arquivo original da Bambu e com o da referência. É do modelo, não da conversão; para ele só vale o teste na tela.
- **O fatiamento não é exatamente repetível**: duas rodadas do mesmo arquivo no Anycubic deram 10h45m39s e 10h45m45s. Diferença desse tamanho entre o nosso e a referência não significa nada.
- **Base dos fatiadores oficiais.** O Flash Studio 1.7.9 era baseado no Orca 2.3.2; o 1.7.24 traz a string `2.4.2` e conhece 357 das 395 opções de processo do Orca 2.5.4. O Anycubic Slicer Next 2.0.0.7 conhece 339.
- **O Anycubic Slicer Next tem tabelas de purga próprias da Kobra X** (`resources/flush/flush_data_kx_PLA.txt`: volume medido por par de cores, por exemplo preto para branco 800). O conversor não usa: leva a matriz do autor. Pode pesar na decisão do multiplicador (pendência 1).
- **Os perfis de fábrica das Bambu no Bambu Studio 02.09.00.89 são iguais aos do Orca 2.5.4** nas chaves de nível, para as 14 impressoras em comum. O Bambu Studio tem duas a mais (H3C e P3C).
- **Erro antigo do gerador, corrigido.** Um perfil da biblioteca de filamentos (`Generic PLA @System`) tinha os pais procurados na pasta da marca, e não na própria biblioteca. O filamento da Creator 5 saía com valores errados (temperatura da primeira camada 205 em vez de 220, por exemplo).
- **Os moldes da ferramenta de referência batem com o Flash Studio novo.** Com os perfis do 1.7.24, o filamento da Creator 5 e o da AD5X saem idênticos aos dos arquivos dela.
- **Os perfis das três impressoras e das 14 Bambu são idênticos entre a `main` (2.6.0-dev) e a 2.5.4.** A dev só tem 29 opções de processo a mais.
- **O nome do perfil de processo da Kobra X diverge.** No Orca o nome interno é `0.20mm Standard @Anycubic Kobra X`. No Anycubic Slicer Next é `0.20mm Standard @Anycubic Kobra X 0.4 nozzle` (a tela mostra abreviado, `@AC KX 0.4 nozzle`). O conversor usa o do Anycubic Slicer Next.
- **Valores do Bambu Studio sem equivalente no Orca 2.5.4** (comparei as listas dos dois códigos, casando pelo nome da constante): os padrões de preenchimento `2dlattice`, `globalmonotonicline` e `ironingarchimedeanspiral`, e os novos valores de `ensure_vertical_shell_thickness` (`disabled`, `partial`, `enabled`). Nenhum arquivo de teste usa esses valores.
- **Exemplos do amigo que enganam**: `Cenoura_projeto_Anycubic_Kobra_X.3mf` não veio do `Cenoura.3mf` (é outro modelo). Os dois `Dummy 13 150%_..._0.4_nozzle.3mf` foram gerados por outro modo ou outra versão da ferramenta.
- **Ajustes por objeto existem e importam.** O Abacate tem 11 (altura de camada por peça, textura difusa na casca). Eles ficam em `model_settings.config` e são mantidos.
- **Tradução por contexto.** O `.po` do Orca tem a mesma palavra com traduções diferentes por `msgctxt` ("Back" é "Voltar" na navegação e "Atrás" na costura). O gerador prefere a entrada sem contexto.
- **Licença.** O OrcaSlicer é AGPL-3.0 e o `perfis.js` deriva dele. O aviso ficava no rodapé da página, que o Danilo pediu para tirar em 2026-12-18; hoje a página não mostra a atribuição. Se o conversor virar produto ou serviço, vale checar as obrigações. O Danilo foi avisado e não decidiu nada sobre isso.

## 11. Como testar

Os scripts estão em `tools/testes/`. Eles leem os `.3mf` originais de uma pasta passada por parâmetro e gravam numa pasta temporária.

```bash
cd /home/danilo/projetos/danilo/formakestudio/novo_conversor
EX="$HOME/Downloads/Exemplo 3MF/Outros"
T=$(mktemp -d) && mkdir -p $T/saida $T/telas

# 1. Converte os 5 originais para as 3 impressoras (15 arquivos) e copia os originais junto
node tools/testes/reconverter.js "$PWD" "$EX" $T/saida

# 2. Validador independente (Python, não usa o código JS). Deve terminar com
#    "TODAS AS VERIFICACOES PASSARAM"
python3 tools/testes/validar_convertidos.py $T/saida

# 3. Confere, pela caixa das malhas, se as peças cabem na mesa e se a torre encosta nelas
python3 tools/testes/conferir_caixas.py $T/saida

# 4. Pintura por triângulo: ida e volta de todas as strings e renumeração
node tools/testes/pintura.js "$PWD" "$EX" $T/saida

# 5. Página real no Chrome headless (precisa do google-chrome instalado)
node tools/testes/navegador.js "$PWD" $T "$EX"
```

O que cada um verifica:

- **`validar_convertidos.py`**: zip íntegro, mesmas entradas do original, só os arquivos esperados mudaram, malhas idênticas, cores e matriz de purga do autor, posição de cada objeto pela fórmula, extrusoras renumeradas e nada mais alterado, ajustes do autor com o mesmo valor. São 270 checagens nos 15 arquivos.
- **`navegador.js`**: abre o `index.html` de verdade, carrega arquivos, escolhe e troca de impressora, baixa, testa arquivo inválido, mede a geometria da tela e tira screenshots em `$T/telas`. Vale olhar os screenshots depois de mexer no visual.

Resultado na última rodada (2026-12-18, com os perfis das instalações do Windows; 7 originais: os 5 de `Outros/` mais o "Mini Nossa Senhora Aparecida" e a "Cenoura" novos): 378 checagens passaram em 21 arquivos, as peças cabem na mesa em todos, a pintura fez ida e volta sem diferença e o navegador não registrou erro no console.

Para comparar um convertido nosso com o da ferramenta de referência não há script no projeto; foi feito à mão, comparando o `project_settings.config` dos dois. Resultado com os perfis atuais, nos quatro pares disponíveis:

- nomes de perfil, cores, matriz de purga e posição da torre iguais (menos na "Cenoura" da Kobra X, que é outro modelo);
- lista de alterados igual, a menos de `ironing_flow` (eles levam) e `overhang_1_4_speed` na Creator 5 (nós levamos);
- base do processo: na Kobra X sobram `wall_direction` e `ironing_angle`, que o fatiador normaliza ao salvar; nas Flashforge, `enable_arc_fitting` e `wipe_tower_extra_rib_length`, que mudaram de versão;
- filamento idêntico nas Flashforge; na Kobra X diferem 3 valores (os deles são os da variante de bico "HS").

### Validação nos fatiadores de verdade (linha de comando)

Os fatiadores oficiais desta máquina fatiam sem abrir a tela. É o teste mais forte que existe aqui: mostra se o arquivo carrega, fatia e com que configuração efetiva.

```bash
# Anycubic Slicer Next 2.0.0.7 (a mesma versão do Windows)
AnycubicSlicerNext --datadir $T/dados --debug 2 --slice 0 --outputdir $T/saida arquivo.3mf
AnycubicSlicerNext --datadir $T/dados --export-settings $T/config.json arquivo.3mf   # configuração efetiva

# Flash Studio 1.7.9 (mais antigo que o 1.7.24 do Windows; serve de aproximação)
~/Programas/Flash.Studio_ubuntu24.04_V1.7.9.AppImage --datadir $T/dados --debug 2 --allow-newer-file --slice 0 --outputdir $T/saida arquivo.3mf
```

- Usar sempre `--datadir` numa pasta temporária, para não mexer na configuração do Danilo. `--allow-newer-file` não leva valor.
- O resultado fica em `result.json` (`error_string`) e nos `plate_N.gcode`. O fim do G-code traz toda a configuração usada.
- `tools/testes/comparar_gcode.py <nosso.gcode> <ref.gcode>` compara estatísticas, configuração e movimentos.
- `tools/testes/comparar_referencia.js <raiz> <pasta>` compara original, nosso e referência par a par (zip, posições, objetos, identidade, purga, ajustes do autor e perfil base). A pasta tem `orig/`, `nosso/` e `ref/`.
- Os arquivos da referência não carregam no Flash Studio 1.7.9 (`wall_filament: 0 not in range`); para compará-los é preciso trocar por 1 as três chaves `*_filament` numa cópia.
- A linha de comando lê a configuração do próprio 3MF, sem casar com perfil de sistema. Por isso **não valida o destaque em laranja**, só o fatiamento.

Resultado em 2026-12-18, com 10 pares (5 modelos; "Mini Nossa Senhora", "Jesus", "Dummy", "Cenoura" e "Abacate") depois das correções:

- Kobra X (Anycubic 2.0.0.7): o nosso e a referência fatiam com as mesmas camadas, as mesmas trocas e o mesmo filamento (diferença máxima de 0,03 g em 168 g). Configuração efetiva diferente só em `travel_acceleration` (10000 do perfil contra 6500 que eles reduzem), `machine_start_gcode` (versão do perfil), `ironing_flow` e, no Dummy, 8 mm na torre.
- AD5X (Flash Studio 1.7.9): mesmas camadas e mesmo filamento. Diferem `enable_arc_fitting` (mudou de versão), `wall_direction` e a torre do Dummy.
- Creator 5 (Flash Studio 1.7.9): fatia. O nosso gasta cerca de 3% a mais no "Jesus" por causa de `wipe_tower_extra_rib_length` (10 no perfil do 1.7.24, 0 no molde deles).
- "Cenoura" da Kobra X da referência é outro modelo; "Abacate" não fatia por linha de comando em nenhum caso.

O que os testes **não** cobrem: o destaque das alterações na tela do fatiador, e o Flash Studio 1.7.24 (só há o 1.7.9 para Linux aqui).

## 12. Pendências e próximos passos

Lista revisada com o Danilo em 2026-12-18. Ele pediu para registrar e continuar depois. Os mais urgentes são o 1 (valida todo o trabalho) e o 4 (precisa antes de publicar).

**Conferências que só ele pode fazer (na máquina Windows dele):**

1. **Destaque em laranja.** Abrir um convertido no Anycubic Slicer Next e outro no Flash Studio, nas versões do Windows. Esperado: o perfil de processo com o nome de sistema e um asterisco, e os ajustes do autor em laranja. Perguntar também se o filamento e a impressora aparecem como modificados. Foi por isso que os perfis de destino passaram a vir dos fatiadores oficiais, e o agente não consegue conferir (é coisa de tela).
2. **Creator 5 na tela do Flash Studio 1.7.24.** Ver se o projeto fatia. Aqui só foi testado no 1.7.9, pela linha de comando.

**Decisões dele:**

3. **Multiplicador de purga: resolvido em 2026-12-18.** O Danilo queria o valor do fatiador de destino. Esse valor fica na configuração do programa, por impressora, e não é aplicado ao abrir um 3MF (sem a chave vale o padrão 0.3), então o conversor precisa gravá-lo. Com autorização dele, li só as entradas `flush_multiplier` do `.conf` do Flash Studio: Creator 5 0.4 = 1 nos 4 bicos; AD5X só tinha o bico 0.25, com 0.3 (o padrão, provavelmente nunca mexido). Ele escolheu 1 fixo nas duas Flashforge, igual à ferramenta de referência. A Kobra X fica com o 0.7 que o Anycubic impõe.
4. **Hospedagem.** O `?v=1.0` foi aprovado por ele. Ele vai publicar num site estático, mas não disse qual. Os assets levam `?v=1.0` (seção 4), o que só funciona se o `index.html` for servido sem cache longo. Saber a hospedagem para confirmar ou configurar isso. Existem as pastas vizinhas `../conversor.formakestudio.com.br` e `../conversor.formakestudio.com.br_old`; não olhei o conteúdo, perguntar antes de supor que são o destino.
5. **Ajustes que hoje não são levados: decidido em 2026-12-18, deixar como está.** Tanto os que são padrão da Bambu e diferem do destino (`ironing_flow`, `brim_type`: fica o padrão da impressora de destino) quanto os de nome antigo (`top_one_wall_type`, `wall_filament` e parecidos: não são levados).
6. **Filamento da AD5X: decidido.** Fica `Generic PLA @System`, igual à referência, como já estava.
7. **Rótulos em português para "Só no Bambu Studio": decidido, não fazer.** Continuam com o nome técnico.

**Menores, quando ele quiser:**

8. **Torre de purga que desvia das peças.** Hoje ela pode cair sobre uma peça quando a mesa de destino é menor. A referência procura um lugar livre.
9. **Creator 5 com mais de 4 cores: decidido em 2026-12-18, continuar bloqueando.**
10. **Mais impressoras**, se ele tiver alguma em vista.
11. **Licença AGPL do OrcaSlicer.** Sem o rodapé, a página não diz de onde vêm as abas e os rótulos. Para uso próprio e local, provavelmente não pesa (inferência, não análise jurídica). Rever se o conversor virar serviço para outras pessoas.

**Pontos técnicos conhecidos, sem decisão pendente:**

- **Ajuste por objeto com valor desconhecido.** Na configuração geral o valor não é gravado e fica o padrão. No ajuste por objeto ele continua no arquivo e só é sinalizado em vermelho.
- **Ajustes por mesa** (tipo de mesa, sequência de impressão por mesa). São mantidos no arquivo, mas a página não mostra.

## 13. Linha do tempo da sessão

1. Comparei os 3MF originais com os convertidos pelo amigo e identifiquei o que a conversão muda.
2. Li a página da ferramenta de referência e fechei as regras, inclusive a de velocidades.
3. Verifiquei que o OrcaSlicer tem os perfis necessários.
4. Criei o conversor (HTML, CSS e JS) e validei contra os arquivos do amigo.
5. Validei os arquivos que o Danilo converteu, com um validador independente.
6. Apliquei o visual do site dele.
7. Troquei os perfis da `main` pela tag oficial `v2.5.4`.
8. Criei a visão dos ajustes em abas, como no fatiador. Isso revelou o caso `tree_organic`.
9. Troquei as abas separadas pela comparação lado a lado.
10. Centralizei as colunas e posicionei as observações à direita da caixa.
11. Refiz o layout para tela inteira.
12. Guardei os scripts de teste em `tools/testes/` e escrevi este documento. O Danilo moveu os exemplos para `~/Downloads/Exemplo 3MF/` e mandou `teste-conversao/` e `OrcaSlicer-main/` para a lixeira.
13. (2026-12-18) O Danilo converteu o "Mini Nossa Senhora Aparecida" nos dois conversores. Comparei: os ajustes do autor batiam, o perfil base não, e achei a falta do `flush_multiplier`.
14. Ele abriu os dois no Anycubic Slicer Next: o nosso não destacava as alterações. Disse que usa o fatiador oficial de cada marca. Troquei a fonte dos perfis de destino para o Anycubic Slicer Next e o Flash Studio, com a lista do que cada um conhece, e corrigi a herança da biblioteca de filamentos no gerador.
15. Ele trouxe do Windows as instalações atuais (`dados_fatiadores_windows/`) e pediu que fossem a base. O gerador passou a ler as três pastas de instalação (Anycubic, Flash Studio e Bambu Studio); o Flash Studio foi de 1.7.9 para 1.7.24 e a origem Bambu passou a vir do Bambu Studio. O repositório `~/projetos/danilo/Orca-Flashforge` que existia antes não está mais na máquina.
16. Ele converteu 5 modelos nos dois conversores e pediu a validação. Comparei os 10 pares e, pela primeira vez, fatiei nos fatiadores de verdade pela linha de comando. Corrigi o multiplicador de purga e as sobreposições de filamento, e guardei dois scripts de comparação em `tools/testes/`.
17. Ele reconverteu os 10 depois da correção (`arquivos_convertidos_nosso_conversor/`, agora com o nome `<modelo>_original_makerworld_<Impressora>.3mf`). Os 10 saíram idênticos byte a byte ao que o conversor gera e aos que eu já tinha fatiado com sucesso. A comparação com a referência não mudou. Continua pendente a conferência do destaque em laranja na tela.
18. Revisei a tela, que ele achou confusa (seção 8): "Para conferir" no topo e a lista completa recolhida. Depois, a pedido dele: tela de senha (`js/acesso.js`), rodapé removido e `?v=1.0` em todos os assets para o site estático. Revisamos juntos as pendências (seção 12) e ele pediu para continuar depois.
19. Decisões dele sobre as pendências: multiplicador 1 fixo nas Flashforge (aplicado em `montarConfig`; os 9 pares com a referência agora batem no multiplicador), filamento da AD5X igual à referência, `?v=1.0` aprovado, sem rótulos em português, ajustes não levados ficam como estão, Creator 5 com mais de 4 cores continua bloqueando.
