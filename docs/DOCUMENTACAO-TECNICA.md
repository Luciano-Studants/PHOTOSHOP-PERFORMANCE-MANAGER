# Documentação técnica — PPM v1.0.0

## Visão geral
Plugin UXP (manifest v5, `host: PS`, `minVersion 24.0.0`) em JavaScript puro, sem dependências e sem build. O painel é montado com `createElement`/`textContent` (sem `innerHTML`). `boot.js` carrega `src/main.js` com `require` e mostra no próprio painel qualquer erro de inicialização (não há console no Photoshop sem as ferramentas da Adobe).

## Camadas
```
index.html, boot.js        casca do painel e carregamento com exibição de erro
src/main.js                lista de seções e hooks show/hide do painel
src/components/            interface (DOM): ui, navegação, dashboard, quick, diagnóstico, otimização, limpeza, monitor, config.
src/core/                  lógica pura, testável em Node: diagnostics, profiles, optimizer, cleanup, quick, monitor,
                           hostinfo, helper-scripts, settings, runtime (liga core aos serviços)
src/services/              únicas camadas que tocam UXP/Photoshop/Windows; devolvem null em vez de inventar valores
src/utils/                 logger (100 eventos), error-handler, format, validation
tests/                     check, diagnostics, optimizer, cleanup, monitor, quick, hostinfo, security, smoke
docs/                      instalação, uso, limitações, roteiro de testes, esta documentação
```
Regra de dependência: `components → core/services`; `core` não importa UXP (usa injeção de dependências `deps`, o que permite testar com mocks).

## APIs usadas e estado de validação (Photoshop 24.7.1, UXP 7.1.0)
| Uso | API | Estado |
|---|---|---|
| Versões | `require("uxp").host/versions` | validado |
| RAM/CPU | módulo `os` (`totalmem`, `freemem`, `cpus`) | validado |
| Preferências | `app.preferences.performance.maxRAMuse/imageCacheLevels`, `.history.numberOfHistoryStates` (leitura e escrita em `executeAsModal`) | validado (grava e lê de volta) |
| Documentos | `app.documents` (nome, dimensões, resolução, modo, profundidade, camadas) | validado |
| Persistência | `storage.localFileSystem.getDataFolder()` → `ppm-settings.json` | validado |
| Limpar histórico/área de transferência | `batchPlay get menuBarInfo` + `core.performMenuCommand` no item Editar > Descartar | validado |
| Coletor do Windows | `shell.openPath` (.bat) + leitura de `sistema.json` | validado |
| Seletor de pasta, `getEntries`, `getMetadata`, `Entry.delete()` | `localFileSystem.getFolder()` etc. | **não validado** (rascunhos) |
| `batchPlay` `purge` | vários formatos | **não funciona** em 24.7.1; descartado |

## Fluxos críticos
**Aplicar perfil** (`core/optimizer.js`): validar limites → salvar backup + registro no `ppm-settings.json` (se falhar, aborta sem alterar nada) → gravar no Photoshop → ler de volta e comparar → atualizar o registro (`applied`, `restored`). Restaurar usa os valores do registro.

**Limpeza de memória** (`core/cleanup.js` + `services/photoshop-service.js`): localizar o item no menu por título (pt-BR/en), verificar se está habilitado (`getMenuCommandState`), acionar, e só reportar sucesso se a contagem de estados de histórico cair (ou já estiver no mínimo de 2 por documento).

**Exclusão de rascunhos** (`core/cleanup.js`): `classifyTempFile` aceita só `^Photoshop Temp\d+$`; "provável órfão" exige ≥24 h sem modificação e tamanho/idade conhecidos; `deleteTempFiles` **reclassifica cada arquivo no momento de excluir** e ignora o que não passar. Nada vem marcado na interface; confirmação obrigatória.

**Coletor do Windows** (`core/helper-scripts.js`, `services/helper-service.js`): o plugin grava `ppm-coletar.ps1` e `ppm-coletar.bat` na pasta de dados (só se o conteúdo diferir), apaga o `sistema.json` antigo, executa o `.bat` e aguarda o novo relatório (até 20 s). O `.ps1` só usa `Get-CimInstance`, `Get-Process`, `Get-Date`, `ConvertTo-Json`, `Set-Content`, `Move-Item`, `Join-Path`, `Measure-Object`, `ForEach-Object` (um teste garante essa lista e a ausência de rede/exclusão). `core/hostinfo.js` valida o JSON; campo inválido vira indisponível.

**Monitor**: um único `setInterval` possível, encerrado por `dispose()` ao trocar de aba e pelo hook `hide` do painel; intervalos permitidos 0/5/10/30/60 s.

## Formatos de dados
`ppm-settings.json` (pasta de dados): `{ schema: 1, custom: {maxRAMuse, imageCacheLevels, numberOfHistoryStates} | null, tempToken: string | null, monitorInterval: 0|5|10|30|60, log: [ {id, time, profileId, restored, changes:[{key, before, after, applied}]} ] }` (log limitado a 20). `normalize()` descarta o que estiver inválido.
`sistema.json`: `{ schema: 1, collectedAt, errors[], gpus[{name, driverVersion, adapterRamBytes}], disks[{drive, sizeBytes, freeBytes}], cpu{loadPercent}, photoshop{running, workingSetBytes, privateBytes} }`.

## Testes
`npm run check` (Node 18+): estáticos (manifest, requires), unitários por módulo, auditoria de segurança do código e teste de fumaça (DOM + Photoshop/UXP simulados; clica em todos os botões e executa os fluxos com confirmação). Testes manuais: `docs/ROTEIRO-DE-TESTES.md`.

## Como estender
- Novo perfil: `core/profiles.js` (limites em `LIMITS`, valores em `computeTargets`) + teste em `tests/optimizer.test.js`.
- Nova seção: componente em `src/components/`, entrada em `src/main.js`; se usar timers, exporte `dispose`.
- Novo dado do Windows: acrescentar ao `.ps1` (somente leitura; atualizar a lista de cmdlets permitidos no teste), validar em `hostinfo.js`, exibir no Monitor.
- Plugin híbrido C++ (não adotado): exigiria SDK da Adobe, manifest v6/`enableAddon` e instalação com administrador.

## Histórico de decisões
1. Instalação por cópia na pasta `Plug-ins` (sem Creative Cloud/UDT).
2. Perfis baseados no "Intervalo Ideal" do Photoshop (55–72% da RAM Disponível); o padrão antigo de 80% ficava acima dele.
3. Limpeza via menu em vez de `batchPlay purge`, após testes reais.
4. Coletor por scripts de leitura em vez de C++ híbrido.
