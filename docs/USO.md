# Como usar — Photoshop Performance Manager (PPM)

Abra o painel em **Plug-ins > Photoshop Performance Manager**. As seis abas ficam no topo. O painel rola quando o conteúdo é maior que a área visível.

## Início
Versão do Photoshop, do UXP e do plugin, e se são compatíveis. Aqui fica a **Otimização rápida**:
1. Clique em **Analisar**.
2. Marque o que autoriza. Só "Aplicar perfil" vem marcado (é reversível). Limpar histórico e limpar área de transferência vêm desmarcados porque não dá para desfazer.
3. **Executar selecionadas…**, confirme, e leia o **Relatório** (feito / falhou / não executada, com o motivo).

O plugin não afirma quanta RAM foi liberada: quem controla a RAM é o Windows e o Photoshop.

## Diagnóstico
Lê RAM total/livre, processador, preferências de desempenho e os documentos abertos (dimensões, camadas, modo, profundidade) e mostra **recomendações**. Nada é alterado. Itens que o UXP não lê aparecem como "não disponível".

## Otimização
Três perfis (valores para RAM máxima do Photoshop / níveis de cache / estados de histórico):
| Perfil | PC com até 8,5 GB de RAM | PC com mais RAM |
|---|---|---|
| Econômico | 55% / 2 / 10 | 55% / 2 / 10 |
| Equilibrado | 65% / 4 / 20 | 68% / 4 / 20 |
| Desempenho | 72% / 5 / 20 | 75% / 5 / 20 (ajusta o cache conforme os documentos) |

A "RAM máxima" é percentual da **RAM Disponível** que o Photoshop mostra em Preferências > Desempenho. O "Intervalo Ideal" dele fica em torno de 55–72%.
1. Clique no perfil: o plugin mostra "valor atual → novo" de cada item, com o motivo.
2. **Aplicar** e confirme. O plugin guarda um backup **antes** de alterar (se o backup falhar, nada é alterado), grava e **lê de volta** para confirmar.
3. **Restaurar valores anteriores** desfaz a última aplicação.
4. RAM máxima e níveis de cache só valem **depois de reiniciar** o Photoshop.

## Limpeza
1. **Memória do Photoshop** (não apaga arquivos): histórico de edição e área de transferência. Aciona o menu *Editar > Descartar* do próprio Photoshop. O histórico removido **não pode ser recuperado**. O resultado só é "feito" quando o efeito é comprovado (estados de histórico caem para o mínimo; cada documento mantém 2 itens).
2. **Arquivos de rascunho** (`Photoshop Temp…`): escolha a pasta onde o Photoshop grava o rascunho (normalmente `%TEMP%` ou a raiz do disco de rascunho). O plugin só olha arquivos com esse nome e só libera para exclusão os que estão **sem modificação há 24 h ou mais**. Nada vem marcado; a exclusão é permanente e pede confirmação com os tamanhos. Feche o Photoshop antes, se puder.
3. **Caches**: o UXP não dá acesso. Os níveis de cache se ajustam na aba Otimização.

## Monitor
- **Memória do sistema**: total, em uso, disponível, barra e menor RAM livre vista desde que o plugin foi carregado. **Atualizar agora** a qualquer momento.
- **Atualização automática** (desligada por padrão): 5, 10, 30 ou 60 s. Para sozinha ao trocar de aba ou ocultar o painel.
- **Dados do Windows**: **Coletar dados do Windows** executa um script de leitura (pede sua permissão) e mostra RAM e memória privada do Photoshop, carga de CPU, placa de vídeo e espaço livre dos discos. É uma foto do momento. Os scripts ficam em uma pasta que aparece no card, para você ler antes.

## Config.
Salva um **perfil personalizado** (os mesmos três valores), que depois você aplica na aba Otimização com confirmação. Mostra o registro das últimas 20 alterações feitas pelo plugin.
