# Photoshop Performance Manager (PPM) — v1.0.0

Plugin **não oficial** (Adobe UXP) que diagnostica e otimiza o Adobe Photoshop em computadores com hardware limitado. Interface em português (Brasil). Windows, Photoshop 24.0+ (testado no 24.7.1).

**O que faz:** diagnóstico do computador e dos documentos abertos · três perfis de desempenho com backup e restauração · limpeza de histórico, área de transferência e rascunhos antigos (sempre com confirmação) · monitor de memória · dados do Windows (GPU, discos, CPU, RAM do Photoshop) por coletor de leitura · otimização rápida com relatório.

**Princípios:** só mostra dados reais (o que não consegue ler aparece como "não disponível"), nenhuma ação destrutiva sem confirmação, nada de internet, sem dependências, leve.

## Documentação
- [Instalação](docs/INSTALACAO.md) — copiar a pasta para `Plug-ins` (sem Creative Cloud)
- [Como usar](docs/USO.md)
- [Limitações conhecidas](docs/LIMITACOES.md)
- [Documentação técnica](docs/DOCUMENTACAO-TECNICA.md)
- [Roteiro de testes no Photoshop](docs/ROTEIRO-DE-TESTES.md)
- [Histórico de versões](CHANGELOG.md)

## Desenvolvimento
`npm run check` (Node 18+) roda todos os testes automáticos. Eles usam um Photoshop simulado e **não substituem** o teste no Photoshop real.
