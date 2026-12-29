"""Fábrica de vídeos LAIFT — um comando para tudo (só biblioteca padrão, leve).

  python fabrica.py lista                 # roteiros e o que falta em cada um
  python fabrica.py validar [slug|todos]  # confere roteiro(s) antes de gerar
  python fabrica.py novo <slug> [--tema laift|vermelho]   # cria um roteiro modelo
  python fabrica.py nome <1-5>            # grava a grafia do nome escolhida (pronúncia)
  python fabrica.py testar                # testes unitários do gerador
  python fabrica.py baixar [pasta]        # baixa o último vídeo pronto do GitHub (artefato dura 7 dias)
  python fabrica.py gerar <slug> [--sim]  # dispara o GitHub Actions (sem --sim só mostra o comando)

A geração pesada (voz + vídeo) roda na nuvem (GitHub Actions); nada pesado roda nesta máquina.
"""

import json
import pathlib
import subprocess
import sys

AQUI = pathlib.Path(__file__).resolve().parent
VIDEOS = AQUI / "videos" if (AQUI / "videos").exists() else AQUI  # funciona na pasta fabrica/ e dentro de videos/
ROTEIROS = VIDEOS / "roteiros"
GER = VIDEOS / "gerador"
sys.path.insert(0, str(GER))
import validar as V  # noqa: E402


def carregar(slug):
    return json.loads((ROTEIROS / f"{slug}.json").read_text(encoding="utf-8"))


def slugs():
    return sorted(p.stem for p in ROTEIROS.glob("*.json"))


def lista():
    atual = (VIDEOS / "roteiro-atual.txt").read_text().strip()
    for s in slugs():
        r = carregar(s)
        erros, _ = V.validar(r, VIDEOS)
        estado = "pronto p/ gerar" if not erros else f"bloqueado ({len(erros)}): {erros[0]}"
        marca = "←atual" if s == atual else ""
        print(f"{s:34} {r.get('status', 'pronto'):9} ~{V.estimar_segundos(r):.0f}s  {estado} {marca}")


def validar(alvo):
    ruim = 0
    for s in (slugs() if alvo in (None, "todos") else [alvo]):
        erros, avisos = V.validar(carregar(s), VIDEOS)
        print(f"== {s}")
        for a in avisos:
            print("  ", a)
        for e in erros:
            print("   ✗", e)
        ruim += bool(erros)
    return 1 if ruim else 0


def novo(slug, tema="laift"):
    alvo = ROTEIROS / f"{slug}.json"
    if alvo.exists():
        sys.exit("já existe")
    modelo = {"slug": slug, "status": "rascunho", "depende_de": ["ok-do-dono"], "tema": tema,
              "voz_do_video": ["kokoro-dora", "voxcpm-feminina"], "selo": "LAIFT",
              "rodape": "Conteúdo educativo", "laco": False,
              "cenas": [{"visual": "marca", "titulo": "Título", "destaques": ["Destaque"],
                         "fala": "Fala da cena. Use {nome} para o nome da Liga.", "legenda": ["Fala da cena."]}],
              "publicacao": "Texto da publicação.\n\nNarração gerada por inteligência artificial."}
    alvo.write_text(json.dumps(modelo, ensure_ascii=False, indent=2), encoding="utf-8")
    print("criado", alvo)


def nome(n):
    arq = VIDEOS / "pronuncias.json"
    d = json.loads(arq.read_text(encoding="utf-8"))
    d["escolhida"] = d["grafias"][int(n) - 1]
    arq.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")
    print("grafia escolhida:", d["escolhida"])


def gerar(slug, sim):
    erros, _ = V.validar(carregar(slug), VIDEOS)
    if erros:
        print("✗ não gera:", *erros, sep="\n   ")
        return 1
    cmd = ["gh", "workflow", "run", "videos.yml", "-R", "Diretoria-DPF/plataforma-membros", "-f", f"roteiro={slug}"]
    if not sim:
        print("simulação. Para disparar de verdade (precisa do workflow na main):\n ", " ".join(cmd), "\n  (acrescente --sim)")
        return 0
    return subprocess.call(cmd)


REPO = "Diretoria-DPF/plataforma-membros"


def baixar(pasta):
    import io, zipfile
    corridas = json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/actions/artifacts?name=video-pronto&per_page=1"]))
    if not corridas["artifacts"]:
        sys.exit("nenhum vídeo pronto disponível (artefatos expiram em 7 dias)")
    a = corridas["artifacts"][0]
    dados = subprocess.check_output(["gh", "api", f"repos/{REPO}/actions/artifacts/{a['id']}/zip"])
    destino = pathlib.Path(pasta or "saida") / a["created_at"][:16].replace(":", "-")
    destino.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(dados)) as z:
        for n in z.namelist():  # só nomes simples, sem caminhos fora da pasta
            if not n.startswith(("/", "..")) and ".." not in n:
                z.extract(n, destino)
    print("baixado em", destino)


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    a = sys.argv[1:] or ["--ajuda"]
    c = a[0]
    if c == "lista": lista()
    elif c == "validar": sys.exit(validar(a[1] if len(a) > 1 else None))
    elif c == "novo": novo(a[1], a[a.index("--tema") + 1] if "--tema" in a else "laift")
    elif c == "nome": nome(a[1])
    elif c == "testar": sys.exit(subprocess.call([sys.executable, "-m", "unittest"], cwd=GER))
    elif c == "baixar": baixar(a[1] if len(a) > 1 else None)
    elif c == "gerar": sys.exit(gerar(a[1], "--sim" in a))
    else: print(__doc__)


if __name__ == "__main__":
    main()
