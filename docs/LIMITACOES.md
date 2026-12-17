# Limitações conhecidas — v1.0.0

## Do UXP (não há como o plugin fazer)
- Ler GPU, espaço em disco, RAM do Photoshop e CPU **diretamente**: isso vem do coletor de scripts do Windows (foto do momento, não tempo real).
- Acessar caches de imagem/arquivo do Photoshop, ou alterar GPU, discos de rascunho e outras preferências fora de RAM máxima, níveis de cache e estados de histórico.
- Liberar RAM. O plugin só limpa histórico e área de transferência e ajusta preferências; não promete liberar memória.
- O comando `purge` por `batchPlay` não funciona no Photoshop 24.7.1 (testado, vários formatos). Por isso a limpeza aciona o **menu** Editar > Descartar.

## Do coletor do Windows
- Executa um `.bat`/PowerShell sob consentimento do Windows/Photoshop; se o PowerShell estiver bloqueado por política da máquina, a coleta falha e o card mostra o motivo.
- A memória de vídeo informada pelo Windows é limitada a 4 GB.
- A carga de CPU é a do instante da coleta.

## Da Limpeza de rascunhos
- Só enxerga a pasta que você escolher no seletor; pastas ocultas podem não abrir.
- Não dá para saber, pelo plugin, se um arquivo está em uso: por isso só libera arquivos com 24 h ou mais sem modificação e pede confirmação. Comportamento ao excluir um arquivo travado não foi verificado.
- Não limpa arquivos de outros nomes, nem recupera nada excluído (não vai para a Lixeira).

## De compatibilidade
- Alvo: Photoshop 24.0+ no Windows. Testado só no 24.7.1 (pt-BR). A limpeza localiza o menu pelo nome (Descartar/Purge e Histórico/Área de transferência); em outro idioma pode não achar o item e informa o que viu.
- Versões novas do Photoshop (26+) não foram testadas.
- Sem macOS.

## Ainda sem validação no Photoshop real
Restaurar valores anteriores; perfil personalizado; exclusão de rascunhos; comparação do Monitor com o Gerenciador de Tarefas; atualização automática e troca de abas; ocultar/reabrir o painel; consumo do plugin; documentos intactos. Os testes automáticos (simulados) passam, mas não substituem esses. Roteiro em `docs/ROTEIRO-DE-TESTES.md`.

## Sobre o Photoshop usado nos testes
O plugin é código independente e não altera nem depende de modificações no Photoshop. O desenvolvimento não deu suporte a obter, ativar ou modificar cópias não licenciadas.
