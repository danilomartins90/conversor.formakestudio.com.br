# Conversor 3MF da Formake Studio

Contexto para continuar o trabalho sem ter visto as conversas anteriores. Atualizado em 2026-12-29. Leia inteiro antes de mexer em qualquer coisa, e mantenha este arquivo em dia com o que o código faz de fato.

## 1. O que é

Danilo (Formake Studio, formakestudio.com.br) baixa modelos do MakerWorld. Esses projetos `.3mf` vêm configurados para impressoras Bambu Lab, e as impressoras dele são outras:

- Anycubic Kobra X
- Flashforge AD5X
- Flashforge Creator 5

O conversor é uma página web que roda inteira no navegador: lê o 3MF da Bambu, mantém o que o autor configurou e gera um 3MF para a impressora escolhida, pronto para abrir no fatiador oficial da marca. O arquivo não sai do computador de quem usa.

- Repositório: `github.com/danilomartins90/conversor.formakestudio.com.br`, branch única `main`.
- Publicação: GitHub Pages, a partir da raiz da `main`, em https://conversor.formakestudio.com.br.
- Pasta local: `/home/danilo/projetos/danilo/formakestudio/conversor.formakestudio.com.br`.

## 2. Estado atual

- Versão 2.3.0. Converte de ponta a ponta e passa nas validações automáticas (seção 10).
- Os perfis de destino vêm dos fatiadores oficiais das instalações do Windows do Danilo (seção 7).
- Houve um app de desktop (Electron, AppImage e `.exe`) entre 2026-12-19 e 2026-12-23. Foi apagado a pedido do Danilo; o projeto voltou a ser só a página. O app continua no histórico do git (commit `2ba5f2b`).
- Falta o Danilo confirmar, na tela dos fatiadores, que as alterações do autor aparecem destacadas em laranja (seção 11, item 1).

## 3. Como o Danilo quer que se trabalhe

As regras gerais dele estão em `~/.claude/CLAUDE.md` e são carregadas sozinhas (português do Brasil, sem travessão longo, não concordar só para agradar, não dizer que funciona sem testar, nunca commit ou push sem autorização). Específicas deste projeto:

- **Nenhuma outra ferramenta de conversão é citada no projeto**: nem nome, nem arquivos, nem comparações, em código, comentário, teste ou documentação. As regras do conversor são próprias.
- **Fatiador oficial de cada marca, não o OrcaSlicer.** Kobra X: Anycubic Slicer Next. AD5X e Creator 5: Flash Studio. O Orca só fornece abas, rótulos e a relação de opções.
- **Base nas versões mais recentes, as do Windows dele**: Anycubic Slicer Next 2.0.0.7, Flash Studio 1.7.24, Bambu Studio com perfis 02.09.00.89.
- **Só versão oficial.** Nada de branch de desenvolvimento como fonte (no Orca, usar a tag `v2.5.4` e conferir `version.inc`).
- **Ao abrir o convertido, o fatiador tem que destacar em laranja o que o autor mudou.** Para isso o nome do perfil de processo tem que ser o de um perfil de sistema daquele fatiador.
- **Uma impressora de destino por vez**, e **o projeto inteiro num arquivo** (todas as mesas juntas).
- **Tela**: layout de tela inteira, comparação lado a lado, colunas e valores centralizados, observação ("✓ levado", "adaptado") à direita da caixa do valor.
- **Cores: as da tela de senha em todo o conversor** (tema claro da calculadora.formakestudio.com.br), pedido de 2026-12-23 para manter um padrão. Antes a página era azul-marinho escura, com o visual do site formakestudio.com.br. O logo aparece só na tela de senha (pedido de 2026-12-23); o topo do conversor não tem logo.
- **Tela de senha igual à da calculadora** (calculadora.formakestudio.com.br), pedida em 2026-12-23 "só para evitar bots". Sem rodapé de atribuição (pedido de 2026-12-18).

## 4. Arquivos

```
index.html            a página (abre também com dois cliques, direto do disco)
style.css             tema claro, com as cores da tela de senha (variáveis em :root)
assets/logo-formake.webp
assets/fontes/        Baloo 2 e Inter (woff2, latin e latin-ext, licença OFL) e fontes.css
js/
  perfis.js           GERADO por tools/gerar_perfis.py. Não editar à mão.
  zip.js              leitura e escrita de ZIP (o 3MF é um zip)
  conversor.js        leitura e conversão (sem DOM, roda também no Node)
  acesso.js           tela de senha (só o SHA-256 da senha; como trocar está no próprio arquivo)
  app.js              a tela
tools/
  gerar_perfis.py     gera js/perfis.js (seção 7)
  testes/             scripts de validação (seção 10)
CNAME                 domínio do GitHub Pages
.nojekyll             o GitHub Pages serve os arquivos como estão, sem Jekyll
CLAUDE.md             este arquivo
```

Atenção: com `.nojekyll`, tudo que está no repositório fica acessível pelo site, inclusive este arquivo e `tools/`.

- **Sem dependências.** Não há `package.json` nem `node_modules`. O ZIP usa `DecompressionStream` e `CompressionStream` (`deflate-raw`) do navegador. As fontes são locais. A página não faz nenhuma requisição externa.
- **Scripts clássicos**, com objetos globais (`PERFIS`, `Zip`, `Conversor`), não módulos ES, de propósito: assim a página abre via `file://`. `zip.js`, `conversor.js` e `perfis.js` também exportam por `module.exports`, para os testes no Node.

### Versão e cache

Todas as referências locais do `index.html` (CSS das fontes, CSS, o logo da tela de senha e os 5 scripts) levam `?v=2.3.0`, e os dois rodapés (o da tela de senha e o do conversor) mostram `v2.3.0` (para conferir qual versão está no ar). A cada publicação com mudança, subir a versão em todas as referências e nos dois rodapés de uma vez. Arquivo novo referenciado no `index.html` também leva o `?v=`. O GitHub Pages serve o `index.html` com cache curto, então isso basta.

## 5. Como um 3MF da Bambu é por dentro

| Arquivo | Conteúdo |
|---|---|
| `Metadata/project_settings.config` | JSON com impressora, processo e filamentos, tudo junto |
| `3D/3dmodel.model` | XML com os objetos e a posição de cada um (`<item transform="...">`) |
| `Metadata/model_settings.config` | XML com extrusora de cada objeto e peça, ajustes por objeto e as mesas |
| `3D/Objects/*.model` | as malhas, com a pintura multicor por triângulo (`paint_color`) |
| `Metadata/custom_gcode_per_layer.xml` | trocas de filamento por camada (opcional) |

Chaves que importam no `project_settings.config`:

- `different_settings_to_system`: posição 0 é a lista (separada por `;`) das chaves que o autor mudou em relação ao perfil de processo escolhido; depois uma posição por filamento e uma para a impressora.
- `inherits_group`, `print_settings_id`, `printer_settings_id`, `filament_settings_id`, `printer_model`.
- `filament_colour`: uma cor por filamento; o número de filamentos sai daqui.
- `flush_volumes_matrix` (N×N por bico), `wipe_tower_x` e `wipe_tower_y` (uma por mesa), `printable_area`.

As mesas ficam em grade, com passo de `1.2 × tamanho da mesa` (no Orca, `LOGICAL_PART_PLATE_GAP = 1/5`).

## 6. Regras do conversor (`js/conversor.js`)

Só são reescritos o perfil (`project_settings.config`), as posições (`3dmodel.model`), o mapeamento de filamentos (`model_settings.config`) e, se houver renumeração, as trocas por camada e as malhas pintadas. Todo o resto é copiado ainda comprimido e sai idêntico byte a byte.

### 6.1 Leitura (`abrir`)

- Exige `Metadata/project_settings.config`; sem ele, erro com mensagem.
- Varre as malhas em fluxo para saber quais filamentos a pintura usa.
- Filamentos usados, por mesa e no projeto: extrusora de objeto e de peça normal, extrusora de modificador, pintura, ajustes `*_filament` do objeto, trocas por camada e, com suporte ligado, `support_filament` e `support_interface_filament`.
- Se alguma pintura não puder ser lida, todos os filamentos do projeto são mantidos (para não trocar cores) e a página avisa.

### 6.2 Plano de filamentos (`planejar`)

- Os filamentos usados são renumerados em sequência (usados 1 e 3 viram 1 e 2); os não usados saem.
- Impressora com trocador (`single_extruder_multi_material = 1`: Kobra X e AD5X): a paleta tem o número de cores usadas.
- Impressora sem trocador (Creator 5, 4 bicos): com até 4 cores, a paleta tem 4 entradas, completada com cinza `#898989`. Com mais cores que bicos, **todas vão para o arquivo** (a paleta tem o número de cores usadas) e a página só avisa. Decisão do Danilo em 2026-12-23: o objetivo do conversor é levar os ajustes do autor, e as cores ele resolve no fatiador. Antes a conversão era bloqueada.
  - Conferido em 2026-12-23 com o ARA (9 cores, 4 mesas): o Flash Studio 1.7.9 fatia as 4 mesas pela linha de comando. O G-code sai com as ferramentas na numeração global (T0 a T8, inclusive T5 e T7 numa mesa de 4 cores), então é preciso remapear as cores no fatiador antes de imprimir. O conversor não grava `filament_map`; não deu para conferir se o Flash Studio 1.7.24 precisa dele.
- **Objeto com mais de 4 cores: só alerta, não bloqueia** (decisão do Danilo em 2026-12-29, depois de converter o ARA, que tem um objeto de 7 cores, e não conseguir imprimir). `abrir` monta `objetosComCoresDemais` (nome, mesas e filamentos, do que tem mais cores para o que tem menos) e a página abre um pop-up. O limite é `MAX_CORES_POR_OBJETO`, igual para as três impressoras.
  - Conta filamentos distintos por objeto (o objeto inteiro, com todas as peças): extrusora de objeto, peça e modificador, pintura, ajustes `*_filament` do objeto e trocas por camada da mesa dele. Dois filamentos da mesma cor contam como dois. O filamento de suporte do projeto não conta.
  - Projeto ou mesa com mais de 4 cores, mas sem nenhum objeto acima do limite, não abre o pop-up.
- Avisos: mesa de destino menor que a de origem; material que não é PLA; mesa com mais cores que os slots da impressora (AD5X: 4).

### 6.3 Perfil de impressão (`ajustesDoAutor` e `montarConfig`)

Ponto de partida: perfil de máquina + processo da impressora no fatiador oficial, mais o filamento PLA padrão dela repetido para cada cor. Por cima entram os ajustes do autor:

1. **O que o autor mudou à mão**: as chaves de `different_settings_to_system[0]`, menos as de identidade do perfil (`print_settings_id`, `inherits`, `compatible_printers` etc.).
2. **O que vem do perfil que o autor escolheu**, só quando ele não usou o padrão de fábrica da impressora Bambu dele (ex.: "0.16mm High Quality" em vez de "0.20mm Standard"). Compara com o perfil de fábrica da origem (`PERFIS.origens[printer_model]`):
   - `NIVEL_IGUAL` (altura de camada, paredes, camadas e espessuras de topo e base, densidade e padrão de preenchimento, ângulo e distâncias Z do suporte): copiadas se diferem.
   - `NIVEL_PROPORCIONAL` (velocidades e acelerações): `destino = padrão_destino × autor / fábrica_origem`, sem passar do que o autor pediu (`proporcional`). Se a fábrica da origem é 0, fica o valor do autor.
3. **Limites da impressora**, aplicados só aos ajustes levados: aceleração até `machine_max_acceleration_extruding`; velocidade até a máxima em XY; velocidade acima do padrão do destino só até onde a vazão do filamento acompanha (`filament_max_volumetric_speed ÷ (altura × largura de linha)`). Valores do próprio perfil de destino não são mexidos.

Um ajuste só é gravado se a opção existe no fatiador de destino (`PERFIS.fatiadores[...].opcoes_processo`) e, para opções de lista, se o valor existe lá (`aceito`). Ajustes `*_filament` são renumerados pelo plano.

Tratamento de valores:

- `canonico()`: valores que o Bambu grava com um nome e o Orca converte sozinho ao abrir (`zig-zag` → `rectilinear`, `enable_arc_fitting` `0/1` → `disabled/enabled`, `draft_shield` `limited` → `disabled`). Usado só para comparar; o conversor grava como veio.
- `traduzir()`: valores que o Orca não converte. Hoje só `support_style` `tree_organic` → `organic`. Vale também para os ajustes por objeto.

Não é levado, de propósito:

- O perfil de filamento do autor (temperaturas, fluxo, pressure advance). Sai o PLA padrão da impressora, e a página avisa.
- O tipo de mesa: sempre `Textured PEI Plate`.
- Ajustes cujo valor do autor é o padrão da Bambu e não está marcado como alterado (ex.: `ironing_flow`, `brim_type`): fica o padrão do destino (decisão de 2026-12-18).
- Ajustes com nome antigo do Bambu Studio que os fatiadores de destino só convertem internamente (`wall_filament`, `sparse_infill_filament`, `solid_infill_filament`, `top_one_wall_type`): aparecem como "não disponível" (decisão de 2026-12-18).

Resultado: lista `conferencia`, um item por ajuste:

| Estado | Significado |
|---|---|
| `destacado` | levado, e difere do padrão da impressora |
| `padrao` | levado, mas o valor já é o padrão da impressora |
| `invalido` | o valor do autor não existe no destino; fica o padrão |
| `ausente` | a opção nem existe no fatiador de destino |

Campos gravados no perfil:

- `print_settings_id`, `printer_settings_id`, `filament_settings_id`, `filament_ids`: nomes de sistema do fatiador de destino (é isso que permite o destaque em laranja).
- `version`: a versão de projeto do fatiador de destino.
- `different_settings_to_system[0]`: os ajustes `destacado` e também os `padrao` cujo padrão é só presumido (a opção não está no perfil da impressora; ver seção 7). As demais posições ficam vazias, e `inherits_group` também.
- `flush_volumes_matrix`: N×N com os valores do autor nos índices antigos (par sem valor: 280; diagonal: 0), repetida uma vez por bico. `flush_volumes_vector`: 140.
- `flush_multiplier`: o `printer_flush_multiplier` da impressora quando o perfil define (Kobra X: 0.7, que o Anycubic Slicer Next impõe de qualquer jeito); senão `1`, um por bico (Flashforge, decisão do Danilo). Sem a chave o Flash Studio aplica 0.3 e purga bem menos.
- Sobreposições de filamento que o perfil não define (`PERFIS.fatiadores[...].sobreposicoes_filamento`): `nil`, uma por filamento. Sem isso o Flash Studio cai ao fatiar a Creator 5.
- `wipe_tower_x/y` (`posicoesDaTorre`): posição do autor deslocada pela diferença de centros e presa dentro da mesa (margem de 6 mm, lado mínimo de 35 mm). Não desvia das peças.

### 6.4 Posição dos objetos (`recentralizar`)

Cada objeto fica no mesmo lugar em relação ao centro da sua mesa. A mesa é descoberta por `round((pos - centro) / passo)` e a nova posição é `pos - centro_antigo - col × passo_antigo + centro_novo + col × passo_novo`. Rotação, escala e Z não mudam. Não há rearranjo: se não couber numa mesa menor, passa da borda e a página só avisa.

### 6.5 Demais arquivos

- `model_settings.config` (`reescreverAjustes`): renumera `extruder` e as chaves `*_filament`, traduz valores e regrava `filament_maps` (todos `1`) onde ele já existe. Não cria `filament_maps` onde não havia.
- `custom_gcode_per_layer.xml` (`reescreverCamadas`): renumera as trocas de filamento (`type="2"`).
- Malhas (`reescreverMalha`): só quando houve renumeração e há pintura.
- Nome de saída: `<nome original>_<Impressora>.3mf` (ex.: `ABACATE_Flashforge_AD5X.3mf`).

### 6.6 Formato da pintura por triângulo

Cada triângulo pintado guarda uma árvore em dígitos hexadecimais, escrita de trás para frente. Cada dígito é `lados_divididos | (xx << 2)`:

- Folha (`lados = 0`): `xx` é o filamento (0 = sem pintura). `xx = 3` indica que o filamento vem no dígito seguinte (valor + 3) ou, se esse for 15, no próximo (valor + 18).
- Nó dividido: seguem `lados + 1` filhos.

Conferido contra `TriangleSelector::serialize()` do Orca.

## 7. `js/perfis.js` e o gerador

`perfis.js` é gerado por `tools/gerar_perfis.py` a partir de quatro fontes:

| Fonte | O que sai dela |
|---|---|
| Anycubic Slicer Next 2.0.0.7 (instalação do Windows) | perfis da Kobra X; o que esse fatiador conhece |
| Flash Studio 1.7.24 (instalação do Windows) | perfis da AD5X e da Creator 5; o que esse fatiador conhece |
| Bambu Studio, perfis 02.09.00.89 (instalação do Windows) | perfil de fábrica "0.20mm Standard" de 16 impressoras Bambu (origem) |
| OrcaSlicer 2.5.4 (tag `v2.5.4`) | abas e grupos da tela, rótulos em pt-BR, relação de opções de processo, padrões e valores de lista |

| Chave | Conteúdo |
|---|---|
| `orca`, `bambu` | versões usadas |
| `fatiadores` | por fatiador (`anycubic`, `flashforge`): `nome`, `versao`, `versao_projeto`, `opcoes_processo`, `padroes_processo`, `aceitos`, `sobreposicoes_filamento` |
| `destinos` | por impressora: `maquina`, `processo` e `filamento` com a herança resolvida, nomes dos perfis, `fatiador` e `slots` |
| `origens` | por modelo Bambu: `processo` (nome do perfil de fábrica) e `valores` (só as chaves de nível) |
| `interface` | `abas` (de `Tab.cpp`) e `opcoes` (rótulos e valores em pt-BR, do `.po`) |

Impressoras de destino (lista `DESTINOS` do gerador):

| id | Fatiador | Máquina | Processo | Filamento |
|---|---|---|---|---|
| `any_kx` | Anycubic Slicer Next | Anycubic Kobra X 0.4 nozzle | 0.20mm Standard @Anycubic Kobra X 0.4 nozzle | Anycubic PLA @Anycubic Kobra X 0.4 nozzle |
| `ff_ad5x` | Flash Studio | Flashforge AD5X 0.4 nozzle | 0.20mm Standard @FF AD5X | Generic PLA @System |
| `ff_c5` | Flash Studio | Flashforge Creator 5 0.4 nozzle | 0.20mm Standard @FF C5 | Generic PLA @FF C5 |

Limites conhecidos:

- **A Anycubic e a Flashforge não publicam o código das versões que distribuem.** Os perfis saem da pasta de instalação e são exatos. O que cada fatiador conhece é aproximado pelas strings da biblioteca do programa (`AnycubicSlicer.dll`, `Orca-Flashforge.dll`): uma opção do Orca 2.5.4 conta como conhecida se o nome aparece lá (339 de 395 no Anycubic, 357 no Flash Studio); o mesmo para os valores de lista. O padrão de cada opção é presumido igual ao do Orca 2.5.4.
- **`versao_projeto` do Flash Studio** (`01.10.01.50`) está fixa em `FATIADORES`; o gerador só confere que a string existe na biblioteca.
- Se o Danilo atualizar um fatiador, é preciso trazer a pasta de instalação nova e regenerar.

### Como regenerar

As instalações do Windows (zips `AnycubicSlicerNext.zip`, `Flashforge.zip` e `Bambu Studio.zip`) **não estão nesta máquina** hoje; pedir ao Danilo. O zip do AppData do Flash Studio, se vier junto, tem configuração pessoal e logs dele: não abrir, só a pasta `system` se precisar.

```bash
T=$(mktemp -d) && Z=<pasta com os zips>

git clone --depth 1 --branch v2.5.4 --filter=blob:none --sparse https://github.com/OrcaSlicer/OrcaSlicer.git $T/orca
git -C $T/orca sparse-checkout set --no-cone /version.inc /src/libslic3r/Preset.cpp /src/libslic3r/PrintConfig.cpp \
  /src/slic3r/GUI/Tab.cpp /localization/i18n/pt_BR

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

O gerador avisa se a versão do Orca for de desenvolvimento.

### Como incluir outra impressora

Acrescentar uma entrada em `DESTINOS` com o `fatiador` e os nomes (campo `name` do JSON, não o nome do arquivo) dos perfis de máquina, processo e filamento, e regenerar. Marca nova pede uma entrada em `FATIADORES` (pasta de instalação e biblioteca do programa).

## 8. A tela (`index.html`, `style.css`, `js/app.js`)

- **Senha** (`js/acesso.js`): a página abre numa tela de senha com o mesmo visual e comportamento da calculadora (cartão claro com o logo, "ACESSO RESTRITO", botão "Mostrar/Ocultar", erro "Senha incorreta."). O arquivo guarda só o SHA-256 de `formake-conversor:` + senha; a senha atual é a mesma da calculadora. A liberação fica no `sessionStorage` até fechar a aba, e o botão "Bloquear" no topo volta para a tela de senha. Enquanto bloqueado, o conteúdo fica invisível e soltar arquivo não faz nada. É barreira leve: quem lê o JavaScript pula a tela, e uma senha fraca sai do hash por dicionário. O `crypto.subtle` só existe em https, localhost e `file://`; em http aparece uma mensagem pedindo https.
- **Início**: título e uma área grande para escolher o arquivo; dá para soltar o 3MF em qualquer lugar da página.
- **Com arquivo aberto**:
  - Faixa no topo: título do modelo, autor, impressora e perfil de origem, as cores (detalhe de cada filamento na dica) e uma caixa por mesa com as cores que ela usa (pedido de 2026-12-23). À direita, nome, tamanho, mesas e "Trocar arquivo".
  - Pop-up (`<dialog>`, `alertarCores`) quando há objeto com mais de 4 cores: abre ao carregar o arquivo, antes de escolher a impressora, com nome, mesa e cores de cada objeto. Fecha no OK (ou Esc) e a conversão segue liberada.
  - Lateral fixa "Converter para": as três impressoras (clicar troca direto), "Converter e baixar", a paleta do convertido, os avisos e uma nota com fatiador, perfil e filamento de destino.
  - Área principal: placar ("39 levados · 1 adaptado · nenhum ficou para trás"), "Para conferir" (só os ajustes que não vão exatamente como o autor deixou, com aba e grupo) e a lista completa recolhida em "Ver todos os N ajustes do autor": tabela `Ajuste | impressora do autor | impressora de destino`, agrupada pelas abas do fatiador, com filtro por aba e as seções "Sem aba própria", "Só no Bambu Studio" e "Por objeto".
- Antes de escolher a impressora, só o número de ajustes do autor e a lista completa recolhida.
- Nomes de ajustes e valores em português, como na tela do fatiador, com o inglês embaixo. Os de "Só no Bambu Studio" ficam com o nome técnico (decisão do Danilo).
- **Trocar de arquivo começa do zero**, como recarregar a página (pedido de 2026-12-23): desmarca a impressora, fecha a lista completa, limpa o filtro de aba e o status do download e volta a rolagem para o topo.
- Se a leitura de um arquivo novo falhar, o projeto aberto continua na tela.
- Abaixo de 1200 px tudo empilha numa coluna; abaixo de 720 px a tabela vira cartões.

## 9. Descobertas que vale saber

- **Como o Orca carrega o perfil de um 3MF** (código da 2.5.4, `PresetCollection::load_external_preset`; os fatiadores das marcas derivam dele, mas o código deles não foi conferido):
  - padrões do fatiador primeiro, perfil do arquivo por cima; chaves desconhecidas são ignoradas;
  - se o nome do perfil bate com um de sistema e a lista de diferenças não está vazia (processo), vale o perfil de sistema para o que não está na lista e as diferenças aparecem como modificadas;
  - com a lista vazia (filamento e máquina), valem os valores do arquivo;
  - se o nome não bate, o perfil vira embutido no projeto e nada é destacado.
- **Multiplicador de purga** (conferido fatiando, 2026-12-18): o Anycubic Slicer Next impõe o `printer_flush_multiplier` da Kobra X (0.7) qualquer que seja o do arquivo; o Flash Studio usa 0.3 se a chave falta, e numa impressora de vários bicos a falta faz o fatiamento falhar.
- **Sobreposições de filamento**: as opções `filament_*` que sobrepõem as da extrusora precisam de uma entrada por filamento. O perfil da Flashforge não define três (`filament_retract_lift_above`, `_below`, `_enforce`).
- **O modelo "ABACATE" derruba a linha de comando dos dois fatiadores** mesmo com o arquivo original da Bambu. É do modelo, não da conversão.
- **O fatiamento não é exatamente repetível**: duas rodadas do mesmo arquivo no Anycubic deram 10h45m39s e 10h45m45s.
- **O Anycubic Slicer Next tem tabelas de purga próprias da Kobra X** (`resources/flush/flush_data_kx_PLA.txt`). O conversor não usa: leva a matriz do autor.
- **Os perfis de fábrica das Bambu no Bambu Studio 02.09.00.89 são iguais aos do Orca 2.5.4** nas chaves de nível, para as 14 impressoras em comum.
- **O nome do processo da Kobra X diverge**: no Orca é `0.20mm Standard @Anycubic Kobra X`; no Anycubic Slicer Next é `0.20mm Standard @Anycubic Kobra X 0.4 nozzle` (a tela abrevia para `@AC KX 0.4 nozzle`). O conversor usa o do Anycubic.
- **Valores do Bambu Studio sem equivalente no Orca 2.5.4**: padrões `2dlattice`, `globalmonotonicline`, `ironingarchimedeanspiral` e os valores novos de `ensure_vertical_shell_thickness`. Nenhum arquivo de teste usa.
- **Ajustes por objeto** (altura de camada por peça, textura difusa etc.) ficam em `model_settings.config` e são mantidos. Valor desconhecido num ajuste por objeto continua no arquivo e só é sinalizado em vermelho na tela.
- **Ajustes por mesa** (tipo de mesa, sequência de impressão) são mantidos no arquivo, mas a página não mostra.
- **Tradução por contexto**: o `.po` do Orca tem traduções diferentes por `msgctxt`; o gerador prefere a entrada sem contexto.
- **Licença**: o OrcaSlicer é AGPL-3.0 e o `perfis.js` deriva dele (o cabeçalho do arquivo diz isso). A página não mostra atribuição desde 2026-12-18. Com o conversor publicado no GitHub Pages, vale o Danilo rever as obrigações; ele foi avisado e não decidiu nada (inferência, não análise jurídica).

## 10. Como testar

Os scripts ficam em `tools/testes/` e recebem as pastas por parâmetro. Os originais da Bambu usados nos testes ficam em `~/Downloads/Exemplo 3MF/Outros/` (fora do projeto; não mover nem apagar nada lá sem pedir).

```bash
cd /home/danilo/projetos/danilo/formakestudio/conversor.formakestudio.com.br
EX="$HOME/Downloads/Exemplo 3MF/Outros"
T=$(mktemp -d) && mkdir -p $T/saida $T/telas

node tools/testes/reconverter.js "$PWD" "$EX" $T/saida      # converte cada original para as 3 impressoras
python3 tools/testes/validar_convertidos.py $T/saida         # deve terminar com "TODAS AS VERIFICACOES PASSARAM"
python3 tools/testes/conferir_caixas.py $T/saida             # peças dentro da mesa e torre longe delas
node tools/testes/pintura.js "$PWD" "$EX" $T/saida           # ida e volta da pintura e renumeração
node tools/testes/cores_por_objeto.js "$PWD"                 # alerta de objeto com mais de 4 cores
node tools/testes/navegador.js "$PWD" $T "$EX"               # página real no Chrome headless, screenshots em $T/telas
```

- `validar_convertidos.py`: validador independente em Python (não usa o código JS). Confere zip íntegro, mesmas entradas, só os arquivos esperados mudaram, malhas idênticas, cores e matriz de purga, posição de cada objeto pela fórmula, extrusoras renumeradas e ajustes do autor com o mesmo valor.
- `navegador.js`: abre o `index.html`, testa a senha (errada, certa e liberação depois de recarregar), confere que trocar de arquivo zera a tela, carrega arquivos, escolhe e troca de impressora, baixa, testa arquivo inválido, mede a geometria e tira screenshots. Precisa do `google-chrome`. Se uma rodada anterior deixar um Chrome headless aberto na mesma porta, a seguinte se conecta a ele e o teste de senha falha: encerrar o processo antes.
- `comparar_gcode.py <a.gcode> <b.gcode>`: compara estatísticas, configuração e movimentos de dois G-codes.

Rodada de 2026-12-29 (versão 2.3.0): `cores_por_objeto.js` passou, também com o ARA e o OVNI Magnético (ambos com alerta); validador, pintura e `navegador.js` passaram com os mesmos originais de antes (nenhum gera alerta); o validador passou também com o OVNI Magnético. No ARA ele acusa posição errada, mas é limite do próprio validador: supõe mesa de origem quadrada, e a H2C tem 330×320 (com a altura certa, as posições batem).

Rodada anterior (2026-12-23, versão 2.1.0, já sem a trava da Creator 5; o `navegador.js` rodou de novo na 2.2.0, com o tema claro e o teste de troca de arquivo): 27 arquivos (9 originais × 3 impressoras); o validador passou em todos, a pintura fez ida e volta sem diferença, e o `navegador.js` passou (inclusive a senha) sem rolagem horizontal. O `conferir_caixas.py` mostra peças passando da borda num dos modelos grandes, o que é esperado (não há rearranjo; a página avisa).

### Fatiar de verdade, pela linha de comando

É o teste mais forte disponível: mostra se o arquivo carrega, fatia e com que configuração efetiva.

```bash
# Anycubic Slicer Next 2.0.0.7 (mesma versão do Windows)
AnycubicSlicerNext --datadir $T/dados --debug 2 --slice 0 --outputdir $T/saida arquivo.3mf
AnycubicSlicerNext --datadir $T/dados --export-settings $T/config.json arquivo.3mf

# Flash Studio 1.7.9 (mais antigo que o 1.7.24 do Windows; serve de aproximação)
~/Programas/Flash.Studio_ubuntu24.04_V1.7.9.AppImage --datadir $T/dados --debug 2 --allow-newer-file --slice 0 --outputdir $T/saida arquivo.3mf
```

- Usar sempre `--datadir` numa pasta temporária, para não mexer na configuração do Danilo. `--allow-newer-file` não leva valor.
- O resultado fica em `result.json` (`error_string`) e nos `plate_N.gcode`; o fim do G-code traz a configuração usada.
- A linha de comando lê a configuração do próprio 3MF, sem casar com perfil de sistema: **não valida o destaque em laranja**.
- Em 2026-12-18 os convertidos para as três impressoras fatiaram (menos o ABACATE, que não fatia por linha de comando nem com o original).

O que os testes não cobrem: o destaque na tela do fatiador e o Flash Studio 1.7.24.

## 11. Pendências

**Conferências que só o Danilo pode fazer (no Windows):**

1. **Destaque em laranja.** Abrir um convertido no Anycubic Slicer Next e outro no Flash Studio. Esperado: perfil de processo com o nome de sistema e um asterisco, e os ajustes do autor em laranja. Perguntar também se filamento e impressora aparecem como modificados.
2. **Creator 5 na tela do Flash Studio 1.7.24.** Ver se o projeto fatia (aqui só foi testado no 1.7.9, pela linha de comando).

**Melhorias possíveis, quando ele quiser:**

3. Torre de purga que desvia das peças (hoje pode cair sobre uma peça numa mesa menor).
4. Levar os ajustes de nome antigo com o nome novo (`*_filament_id`, `only_one_wall_top`). Hoje a decisão é não levar.
5. Mais impressoras, se ele tiver alguma em vista.

**Decisões já tomadas (não reabrir sem ele pedir):** multiplicador de purga 1 nas Flashforge e 0.7 na Kobra X; filamento da AD5X `Generic PLA @System`; objeto com mais de 4 cores só abre um pop-up de alerta, sem travar a conversão; Creator 5 com mais de 4 cores converte e só avisa; ajustes padrão da Bambu e de nome antigo não são levados; sem rótulos em português para "Só no Bambu Studio"; hospedagem no GitHub Pages com `?v=` nos assets.
