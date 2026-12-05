# Abre o Beholder como programa: sobe o servidor local escondido (se ainda nao estiver
# no ar) e abre o painel numa janela propria do navegador, sem barra de endereco.
#
#   abrir.ps1           tela cheia (F11 alterna; Alt+F4 fecha)
#   abrir.ps1 -Janela   janela maximizada, com os botoes de fechar/minimizar
#   abrir.ps1 -Parar    derruba o servidor local
#   abrir.ps1 -SoServidor  so sobe o servidor, sem abrir janela
#   abrir.ps1 -Navegador chrome|edge|firefox   forca um navegador (padrao: o do Windows)
#
# Usa o navegador padrao do Windows. Chrome e Edge abrem em modo aplicativo (--app, sem barra
# de endereco); o Firefox abre em janela propria (tela cheia = modo quiosque; Alt+F4 fecha).
# Outro navegador padrao: abre o endereco normalmente. A janela usa um perfil proprio
# (%LOCALAPPDATA%\Beholder\navegador-<nome>): as opcoes de tela cheia sempre valem e o painel
# fica separado das abas do dia a dia.
# Nenhuma credencial passa por aqui: o servidor le o web\.env.local sozinho.

param(
  [switch]$Parar, [switch]$Janela, [switch]$SoServidor,
  [ValidateSet('padrao', 'chrome', 'edge', 'firefox')] [string]$Navegador = 'padrao'
)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$web = Join-Path $raiz 'web'
$porta = 3100
$portaProxy = 3101   # proxy local do GLPI : deixa o GLPI abrir dentro de um quadro
$url = "http://localhost:$porta/trabalho"
$dados = Join-Path $web 'data'

function Test-Ouvindo {
  $cliente = New-Object Net.Sockets.TcpClient
  try { $cliente.Connect('127.0.0.1', $porta); return $true } catch { return $false } finally { $cliente.Close() }
}

function Test-ProxyOuvindo {
  $c = New-Object Net.Sockets.TcpClient
  try { $c.Connect('127.0.0.1', $portaProxy); return $true } catch { return $false } finally { $c.Close() }
}

if ($Parar) {
  foreach ($p in @($porta, $portaProxy)) {
    Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue |
      ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
  }
  return
}

if (-not (Test-Ouvindo)) {
  New-Item -ItemType Directory -Force $dados | Out-Null
  $node = (Get-Command node -ErrorAction Stop).Source
  $next = Join-Path $web 'node_modules\next\dist\bin\next'
  Start-Process -FilePath $node -ArgumentList "`"$next`"", 'dev', '-p', "$porta" `
    -WorkingDirectory $web -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $dados 'servidor.log') `
    -RedirectStandardError (Join-Path $dados 'servidor-erros.log')
  $limite = (Get-Date).AddSeconds(90)
  while (-not (Test-Ouvindo) -and (Get-Date) -lt $limite) { Start-Sleep -Milliseconds 500 }
  # primeira visita compila a pagina; fazer isso antes de abrir evita a tela em branco
  try { Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 90 | Out-Null } catch { }
}

# proxy do GLPI: sobe junto; le so a chave GLPI_URL do web\.env.local, nenhuma credencial
if (-not (Test-ProxyOuvindo)) {
  New-Item -ItemType Directory -Force $dados | Out-Null
  $nodeProxy = (Get-Command node -ErrorAction Stop).Source
  $scriptProxy = Join-Path $web 'scripts\proxy-glpi.mjs'
  Start-Process -FilePath $nodeProxy -ArgumentList "`"$scriptProxy`"" `
    -WorkingDirectory $web -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $dados 'proxy-glpi.log') `
    -RedirectStandardError (Join-Path $dados 'proxy-glpi-erros.log')
}

if ($SoServidor) { return }

# --- navegador ---------------------------------------------------------------------------

$conhecidos = @{
  chrome  = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
              "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
              "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe")
  edge    = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
              "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe")
  firefox = @("$env:ProgramFiles\Mozilla Firefox\firefox.exe",
              "${env:ProgramFiles(x86)}\Mozilla Firefox\firefox.exe")
}

# Navegador padrao do Windows para http: (tipo, executavel). Tipo 'outro' = abre so o endereco.
function Get-NavegadorPadrao {
  $chave = 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice'
  $progId = (Get-ItemProperty -Path $chave -ErrorAction SilentlyContinue).ProgId
  if (-not $progId) { return @('outro', $null) }
  $tipo = switch -Wildcard ($progId) {
    'ChromeHTML*' { 'chrome' }
    'MSEdgeHTM*'  { 'edge' }
    'FirefoxURL*' { 'firefox' }
    default       { 'outro' }
  }
  $exe = $null
  $comando = (Get-ItemProperty -Path "Registry::HKEY_CLASSES_ROOT\$progId\shell\open\command" -ErrorAction SilentlyContinue).'(default)'
  if ($comando -match '^\s*"([^"]+\.exe)"' -or $comando -match '^\s*(\S+\.exe)') { $exe = $Matches[1] }
  return @($tipo, $exe)
}

if ($Navegador -eq 'padrao') { $tipo, $exe = Get-NavegadorPadrao } else { $tipo = $Navegador; $exe = $null }
if ($tipo -ne 'outro' -and -not ($exe -and (Test-Path $exe))) {
  $exe = $conhecidos[$tipo] | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if ($tipo -eq 'outro' -or -not $exe) { Start-Process $url; return }

$perfil = Join-Path $env:LOCALAPPDATA "Beholder\navegador-$tipo"
New-Item -ItemType Directory -Force $perfil | Out-Null

if ($tipo -eq 'firefox') {
  # Firefox nao tem modo aplicativo; perfil proprio + janela nova (ou quiosque em tela cheia)
  $opcoes = @('-no-remote', '-profile', "`"$perfil`"")
  if (-not $Janela) { $opcoes += '--kiosk' }
  $opcoes += @('-new-window', $url)
} else {
  $opcoes = @("--app=$url", "--user-data-dir=`"$perfil`"", '--no-first-run', '--no-default-browser-check')
  if ($Janela) { $opcoes += '--start-maximized' } else { $opcoes += '--start-fullscreen' }
}
Start-Process -FilePath $exe -ArgumentList $opcoes
