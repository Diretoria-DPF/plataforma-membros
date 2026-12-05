#!/usr/bin/env bash
# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
#
# Instala o aplicativo do extrator nesta máquina (Linux ou macOS). Rode de dentro do clone do repositório:
#   bash tools/extrator/instalar.sh
# Cria um ambiente Python isolado (tools/extrator/.venv), instala as dependências com versões fixas e o comando
# `laift-extrator` (em ~/.local/bin). No macOS também põe "Extrator LAIFT.command" na Mesa. Nenhuma chave é pedida aqui:
# elas entram pela tela do aplicativo e ficam no cofre do sistema.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
PY="${PYTHON:-python3}"
echo "1/4 Conferindo o Python…"
"$PY" -c 'import sys; assert sys.version_info >= (3, 11), "precisa do Python 3.11 ou mais novo"' \
  || { echo "Instale o Python 3.11+ (https://www.python.org/downloads/) e rode de novo."; exit 1; }
command -v git >/dev/null || echo "Aviso: sem Git, o botão 'Atualizar' do aplicativo não funciona."
echo "2/4 Criando o ambiente isolado…"
"$PY" -m venv "$AQUI/.venv"
echo "3/4 Instalando as dependências (pode levar alguns minutos)…"
"$AQUI/.venv/bin/python" -m pip install -q --upgrade pip
"$AQUI/.venv/bin/python" -m pip install -q -r "$AQUI/requirements.txt" -r "$AQUI/requirements-app.txt"
echo "4/4 Criando o atalho…"
mkdir -p "$HOME/.local/bin"
cat > "$HOME/.local/bin/laift-extrator" <<LAUNCH
#!/usr/bin/env bash
cd "$AQUI" && exec "$AQUI/.venv/bin/python" -m extrator app
LAUNCH
chmod +x "$HOME/.local/bin/laift-extrator"
if [ "$(uname)" = "Darwin" ] && [ -d "$HOME/Desktop" ]; then
  printf '#!/bin/bash\n"%s"\n' "$HOME/.local/bin/laift-extrator" > "$HOME/Desktop/Extrator LAIFT.command"
  chmod +x "$HOME/Desktop/Extrator LAIFT.command"
fi
echo "Pronto. Abra com: laift-extrator   (se o comando não for achado, adicione ~/.local/bin ao PATH)"
