# Instalação — Photoshop Performance Manager (PPM)

## Requisitos
- Windows 10 ou 11 (64 bits).
- Adobe Photoshop 24.0 ou superior (testado no 24.7.1, Photoshop 2023, em português).
- Permissão de administrador para copiar arquivos em `Program Files`.
- **Não precisa** de Creative Cloud, UXP Developer Tool, UPIA nem de internet.

## Instalar
1. Feche o Photoshop.
2. Copie a pasta `photoshop-performance-manager` (a que contém `manifest.json`) para:
   `C:\Program Files\Adobe\Adobe Photoshop 2023\Plug-ins\`
   (em outra versão do Photoshop, use a pasta `Plug-ins` dela). O resultado deve ser
   `...\Plug-ins\photoshop-performance-manager\manifest.json`, sem uma pasta dentro da outra.
3. Abra o Photoshop. O painel aparece em **Plug-ins > Photoshop Performance Manager**.

## Atualizar
Feche o Photoshop, substitua a pasta pela nova e reabra. Suas configurações e backups ficam guardados em outra pasta e são mantidos.

## Desinstalar
1. Feche o Photoshop e apague a pasta do plugin em `Plug-ins`.
2. Opcional: apague os dados do plugin em
   `%APPDATA%\Adobe\UXP\PluginsStorage\PHSP\24\External\com.ppm.photoshopperformancemanager\PluginData`
   (contém `ppm-settings.json`, os scripts `ppm-coletar.*` e `sistema.json`).

## Permissões que o plugin usa
| Permissão | Para quê |
|---|---|
| `localFileSystem: request` | Abrir o seletor de pasta da Limpeza de rascunhos. Só a pasta que você escolher. |
| `launchProcess` (`.bat`) | Executar o coletor de dados do Windows (somente leitura), sob sua confirmação. |

O plugin não usa a internet.

## Se algo der errado
- **Painel vazio ou mensagem de erro no painel:** a mensagem diz qual arquivo falhou. Confirme a estrutura de pastas do passo 2.
- **Plugin não aparece no menu:** reinicie o Photoshop; confirme a versão (24.0+).
- **Não tem permissão para copiar:** abra o Explorador como administrador.
