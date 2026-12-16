"use strict";

// Componente auxiliar do Windows (Fase 8): dois scripts de SOMENTE LEITURA, gerados pelo plugin na pasta de dados
// dele. O .bat so chama o .ps1 irmao; o .ps1 coleta GPU, discos, CPU e memoria do processo Photoshop e grava
// "sistema.json" na propria pasta. Nenhum argumento e recebido, nenhum caminho e embutido, nada e apagado,
// nada acessa a rede. O usuario pode abrir os dois arquivos e ler antes de executar.

const BAT_NAME = "ppm-coletar.bat";
const PS1_NAME = "ppm-coletar.ps1";
const REPORT_NAME = "sistema.json";

const BAT_LINES = [
  "@echo off",
  "rem PPM - coletor de informacoes do Windows (somente leitura). Veja ppm-coletar.ps1.",
  'powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0' + PS1_NAME + '"'
];

const PS1_LINES = [
  "# PPM - coletor de informacoes do Windows (somente leitura).",
  "# Grava sistema.json nesta pasta. Nao altera configuracoes, nao apaga nada, nao usa a rede.",
  "$ErrorActionPreference = 'Stop'",
  "$final = Join-Path $PSScriptRoot '" + REPORT_NAME + "'",
  "$tmp = $final + '.tmp'",
  "$r = [ordered]@{ schema = 1; collectedAt = (Get-Date).ToUniversalTime().ToString('o'); errors = @() }",
  "try {",
  "  $r.gpus = @(Get-CimInstance Win32_VideoController | ForEach-Object {",
  "    [ordered]@{ name = [string]$_.Name; driverVersion = [string]$_.DriverVersion; adapterRamBytes = $_.AdapterRAM } })",
  "} catch { $r.errors += ('gpu: ' + $_.Exception.Message) }",
  "try {",
  "  $r.disks = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object {",
  "    [ordered]@{ drive = [string]$_.DeviceID; sizeBytes = [int64]$_.Size; freeBytes = [int64]$_.FreeSpace } })",
  "} catch { $r.errors += ('disk: ' + $_.Exception.Message) }",
  "try {",
  "  $avg = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average",
  "  $r.cpu = [ordered]@{ loadPercent = $avg }",
  "} catch { $r.errors += ('cpu: ' + $_.Exception.Message) }",
  "try {",
  "  $p = @(Get-Process -Name Photoshop -ErrorAction SilentlyContinue)",
  "  if ($p.Count -gt 0) {",
  "    $ws = ($p | Measure-Object -Property WorkingSet64 -Sum).Sum",
  "    $pv = ($p | Measure-Object -Property PrivateMemorySize64 -Sum).Sum",
  "    $r.photoshop = [ordered]@{ running = $true; workingSetBytes = [int64]$ws; privateBytes = [int64]$pv }",
  "  } else { $r.photoshop = [ordered]@{ running = $false } }",
  "} catch { $r.errors += ('photoshop: ' + $_.Exception.Message) }",
  "$r | ConvertTo-Json -Depth 5 | Set-Content -Path $tmp -Encoding UTF8",
  "Move-Item -Path $tmp -Destination $final -Force"
];

const BAT_TEXT = BAT_LINES.join("\r\n") + "\r\n";
const PS1_TEXT = PS1_LINES.join("\r\n") + "\r\n";

module.exports = { BAT_NAME, PS1_NAME, REPORT_NAME, BAT_TEXT, PS1_TEXT };
