# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
#
# Instala o aplicativo do extrator no Windows. Rode de dentro do clone do repositório, no PowerShell:
#   powershell -ExecutionPolicy Bypass -File tools\extrator\instalar.ps1
# Cria tools\extrator\.venv, instala as dependências com versões fixas e põe o atalho "Extrator LAIFT" na Área de Trabalho.
# As chaves entram pela tela do aplicativo e ficam no Gerenciador de Credenciais do Windows.
$ErrorActionPreference = 'Stop'
$Aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host '1/4 Conferindo o Python...'
$py = (Get-Command py -ErrorAction SilentlyContinue)
if ($py) { $Python = 'py'; $Args0 = @('-3') } else { $Python = 'python'; $Args0 = @() }
& $Python @Args0 -c "import sys; assert sys.version_info >= (3, 11)"
if ($LASTEXITCODE -ne 0) { Write-Host 'Instale o Python 3.11+ (https://www.python.org/downloads/, marque "Add to PATH") e rode de novo.'; exit 1 }
Write-Host '2/4 Criando o ambiente isolado...'
& $Python @Args0 -m venv "$Aqui\.venv"
$Venv = "$Aqui\.venv\Scripts\python.exe"
Write-Host '3/4 Instalando as dependencias (pode levar alguns minutos)...'
& $Venv -m pip install -q --upgrade pip
& $Venv -m pip install -q -r "$Aqui\requirements.txt" -r "$Aqui\requirements-app.txt"
Write-Host '4/4 Criando o atalho...'
$Atalho = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Extrator LAIFT.lnk'
$Sh = New-Object -ComObject WScript.Shell
$L = $Sh.CreateShortcut($Atalho)
$L.TargetPath = $Venv
$L.Arguments = '-m extrator app'
$L.WorkingDirectory = $Aqui
$L.Description = 'Aplicativo do extrator da LAIFT'
$L.Save()
Write-Host 'Pronto. Abra pelo atalho "Extrator LAIFT" na Area de Trabalho.'
