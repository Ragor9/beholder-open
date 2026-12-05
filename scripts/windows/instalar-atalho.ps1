# Cria os atalhos do Beholder nesta maquina:
#   Area de trabalho:  Beholder              (tela cheia)
#   Menu Iniciar:      Beholder, Beholder (janela) e Parar Beholder
#   Inicializar:       Beholder (servidor) - liga o servidor escondido ao entrar no Windows
#                      (sem abrir janela). Para nao ligar sozinho: -SemInicializacao
# Rodar de novo so recria os atalhos. Para remover, apague os arquivos .lnk.

param([switch]$SemInicializacao)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$abrir = Join-Path $PSScriptRoot 'abrir.ps1'
$icone = (Join-Path $PSScriptRoot 'beholder.ico') + ',0'
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$shell = New-Object -ComObject WScript.Shell

function Novo-Atalho([string]$pasta, [string]$nome, [string]$extra, [string]$descricao) {
  $lnk = $shell.CreateShortcut((Join-Path $pasta "$nome.lnk"))
  $lnk.TargetPath = $powershell
  $lnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$abrir`" $extra".Trim()
  $lnk.WorkingDirectory = $raiz
  $lnk.IconLocation = $icone
  $lnk.WindowStyle = 7 # minimizado: a janela do PowerShell nao pisca na frente
  $lnk.Description = $descricao
  $lnk.Save()
  Write-Output "Atalho criado: $(Join-Path $pasta "$nome.lnk")"
}

$mesa = [Environment]::GetFolderPath('Desktop')
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Beholder'
New-Item -ItemType Directory -Force $menu | Out-Null

# atalhos do tempo em que o programa se chamava Guildboard (mesmo alvo, nome antigo): saem
foreach ($antigo in @(
  (Join-Path $mesa 'Guildboard.lnk'),
  (Join-Path ([Environment]::GetFolderPath('Startup')) 'Guildboard (servidor).lnk'),
  (Join-Path ([Environment]::GetFolderPath('Programs')) 'Guildboard')
)) {
  if (Test-Path $antigo) { Remove-Item $antigo -Recurse -Force; Write-Output "Atalho antigo removido: $antigo" }
}

Novo-Atalho $mesa 'Beholder' '' 'Abre o Beholder em tela cheia'
Novo-Atalho $menu 'Beholder' '' 'Abre o Beholder em tela cheia'
Novo-Atalho $menu 'Beholder (janela)' '-Janela' 'Abre o Beholder numa janela maximizada'
Novo-Atalho $menu 'Parar Beholder' '-Parar' 'Desliga o servidor local do Beholder'

$inicializar = Join-Path ([Environment]::GetFolderPath('Startup')) 'Beholder (servidor).lnk'
if ($SemInicializacao) {
  if (Test-Path $inicializar) { Remove-Item $inicializar; Write-Output "Atalho removido: $inicializar" }
} else {
  Novo-Atalho ([Environment]::GetFolderPath('Startup')) 'Beholder (servidor)' '-SoServidor' 'Liga o servidor local do Beholder ao entrar no Windows'
}
