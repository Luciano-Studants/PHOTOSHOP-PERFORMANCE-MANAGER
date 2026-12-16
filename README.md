# Photoshop Performance Manager (PPM) — v0.7.3 (Fase 7)

Plugin não oficial (Adobe UXP) para diagnóstico e otimização do Photoshop.
Esta versão contém apenas a **estrutura**: painel, navegação, tratamento de erros e leitura real da versão do Photoshop/UXP. As demais seções mostram o que será entregue e em qual fase; não exibem dados falsos.

Alvo: Photoshop 24.0 ou superior (testado como alvo: 24.7.1). Windows.

## Como carregar o plugin (modo desenvolvedor)

1. Abra o **UXP Developer Tool (UDT)**. Ele costuma ser instalado/gerenciado pelo aplicativo Creative Cloud (aba Aplicativos > "UXP Developer Tool").
2. Com o Photoshop aberto, o UDT deve listá-lo em "Connected apps". Se pedir, ative o modo desenvolvedor.
3. No UDT: **Add Plugin** → selecione o arquivo `manifest.json` desta pasta.
4. Clique em **Load**. No Photoshop, abra o menu **Plug-ins** (ou Janela > Extensões) e escolha "Photoshop Performance Manager".
5. Use **Debug** no UDT para ver o console (as mensagens começam com `[PPM]`).

## Estrutura

```
manifest.json            manifest v5, painel "ppmPanel", sem permissões extras
index.html               casca do painel
src/main.js              inicialização e lista de seções
src/components/          navegação, painel inicial, painéis em desenvolvimento
src/services/            leitura real do ambiente (versão do PS/UXP)
src/utils/               logger (limitado a 100 eventos), tratamento de erros, validação
src/styles/main.css      estilos leves, sem animações
tests/check.js           verificações estáticas (node tests/check.js)
```

## Verificação rápida fora do Photoshop

`node tests/check.js` valida manifest, comparação de versões, limite do logger e se todos os `require` resolvem. **Isso não substitui o teste no Photoshop real.**

## Teste esperado no Photoshop (checklist da Fase 7)
1. Aba Início: card "Otimização rápida" com botão Analisar.
2. Analisar lista as operações: só "Aplicar perfil" vem marcado; histórico e área de transferência vêm desmarcados com aviso. "Não será feito aqui" lista rascunhos, caches e RAM.
3. Executar sem marcar nada: pede para marcar. Marcar e confirmar: mostra o relatório com "feito / falhou / não executada" e o motivo.
4. Se o perfil já estiver aplicado, ele aparece em "Não será feito" com o motivo.
5. Conferir em Preferências > Desempenho se os valores batem, e que "Restaurar" na aba Otimização desfaz.

## Teste esperado no Photoshop (checklist da Fase 6)
1. Aba Monitor mostra RAM total, em uso, disponível e barra; confira com o Gerenciador de Tarefas do Windows (Desempenho > Memória).
2. "Atualizar agora" muda os valores e a hora de atualização.
3. Intervalos: Manual (padrão), 5, 10, 30, 60 s. Escolha 5 s e veja a hora mudar sozinha; troque de aba: a atualização deve parar (a aba Início, no registro interno, mostra "atualização automática encerrada").
4. Oculte o painel e mostre de novo: com intervalo salvo, a atualização volta só se a aba Monitor estiver aberta.
5. A seção "Não disponível" lista o que o UXP não fornece.

## Teste esperado no Photoshop (checklist da Fase 5)
1. Aba Limpeza abre sem erro; seção 3 (caches) diz que não está disponível.
2. Gere uns 5 estados de histórico, marque "Histórico de edição" e confirme: o resultado deve mostrar "estados: N → 1" e o painel Histórico deve esvaziar. Para a área de transferência: copie algo, limpe e tente colar.
4. "Escolher pasta e analisar": escolha a pasta Temp do Windows (ou o disco de rascunho). Devem aparecer só arquivos "Photoshop Temp<números>", com tamanho e data.
5. Arquivos recentes (<24 h) aparecem sem caixa de seleção. Só exclua arquivos de sessões anteriores, com o Photoshop fechado ou sem documentos grandes abertos.
6. Se algum comando falhar, a mensagem do Photoshop aparece no resultado: anote o texto exato.

## Teste esperado no Photoshop (checklist da Fase 4)

Anote antes os valores em Editar > Preferências > Desempenho/Histórico (RAM %, níveis de cache, estados de histórico).

- [ ] Otimização > escolha um perfil: o plano mostra "atual → novo" e o motivo de cada mudança. Nada muda no Photoshop ainda.
- [ ] "Aplicar perfil" pede confirmação. Cancelar não altera nada.
- [ ] Confirmar: o resultado mostra "aplicado (valor lido agora: …)" para cada item.
- [ ] Abra Editar > Preferências > Desempenho: os valores novos aparecem? (Reiniciar o Photoshop pode ser necessário para valerem.)
- [ ] Aba Config.: o registro mostra a alteração, com os valores anteriores.
- [ ] Otimização > "Restaurar valores anteriores": os valores originais voltam.
- [ ] Config.: salve um perfil personalizado (ex.: 70 / 4 / 20) e aplique-o pela aba Otimização.
- [ ] Valores fora da faixa (ex.: 150% de RAM) são recusados na aba Config.

## Checklist anterior (Fase 3)

Com 1 ou 2 documentos abertos, abra a aba **Diagnóstico**:

- [ ] Computador: RAM total/livre e processador batem com o Gerenciador de Tarefas do Windows.
- [ ] Preferências: RAM máxima, níveis de cache e estados de histórico batem com Editar > Preferências > Desempenho e Histórico.
- [ ] Documentos: nome, dimensões, resolução e número de camadas (nível superior) batem com o Photoshop.
- [ ] "Modo / profundidade" mostra o texto bruto devolvido pelo Photoshop (anote como aparece).
- [ ] Recomendações coerentes com o que você vê.
- [ ] Nada foi alterado no Photoshop (o diagnóstico só lê).

## Checklist anterior (Fase 2)

- [ ] O painel abre sem erros no console.
- [ ] Início mostra Photoshop 24.7.1 e "compatível".
- [ ] As 6 abas alternam sem travar.
- [ ] O painel se adapta ao redimensionar.
- [ ] Nenhuma permissão é solicitada ao usuário.
