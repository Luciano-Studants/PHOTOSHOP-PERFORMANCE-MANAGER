# Roteiro de testes no Photoshop real — Fase 9/10

Cada item: faça, compare com o esperado e anote OK / FALHOU (com o texto do erro). Versão testada: 1.0.0.

## A. Automáticos (rodar na pasta do projeto com Node: `npm run check`)
Cobrem: manifest, regras de diagnóstico, perfis, backup/restauração, classificação e exclusão de rascunhos, monitor,
otimização rápida, validação do relatório do Windows, auditoria de segurança do código e um teste de fumaça que
clica em todos os botões com um Photoshop simulado. **Não substituem os testes abaixo.**

## B. Manuais (Photoshop 24.7.1)
| # | Teste | Esperado | Já validado |
|---|---|---|---|
| 1 | Instalar copiando a pasta para `Plug-ins` e reiniciar | Painel em Plug-ins > Photoshop Performance Manager | sim |
| 2 | Início: ambiente | Photoshop 24.7.1, UXP 7.1.0, plugin 1.0.0, compatível | sim (0.2.1+) |
| 3 | Diagnóstico | RAM, CPU, preferências e documento batem com o Photoshop | sim |
| 4 | Otimização: perfil + confirmar | Valores gravados e lidos de volta; Preferências do Photoshop mostram o mesmo | sim |
| 5 | Otimização: Restaurar valores anteriores | Volta para os valores guardados | **pendente** |
| 6 | Config.: salvar perfil personalizado e aplicá-lo | Aplica só após confirmação | **pendente** |
| 7 | Limpeza: histórico (≥3 estados) | Estados caem para o mínimo (2 por documento) | sim |
| 8 | Limpeza: área de transferência | Ctrl+V depois não cola | sim |
| 9 | Limpeza: rascunhos (escolher `%TEMP%`) | Lista só `Photoshop Temp…`; <24 h sem caixa; exclusão só com confirmação | **pendente** |
| 10 | Monitor: valores vs Gerenciador de Tarefas | RAM total/livre próximas | **pendente** |
| 11 | Monitor: atualização automática 5 s e trocar de aba | Atualiza sozinho e para ao sair da aba | **pendente** |
| 12 | Monitor: coletar dados do Windows | RAM do Photoshop, CPU, GPU, discos | sim |
| 13 | Otimização rápida | Só o perfil vem marcado; relatório mostra feito/falhou/não executada | sim |
| 14 | Ocultar e reabrir o painel | Sem erro; sem timer ativo | **pendente** |
| 15 | Consumo do plugin | Gerenciador de Tarefas: Photoshop não sobe de forma perceptível com o painel aberto e atualização manual | **pendente** |
| 16 | Documento aberto não é afetado | Nenhuma camada/arquivo alterado pelo plugin | **pendente** |
