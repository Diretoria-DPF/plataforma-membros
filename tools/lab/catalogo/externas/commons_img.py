# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""Auxiliar de commons.mjs: converte uma imagem baixada em JPEG (largura máx. 240 px, qualidade 78).

Uso: python3 -I commons_img.py <entrada> <saida.jpg>
Imprime "largura altura" em caso de sucesso; sai com código 1 se o arquivo não for uma imagem válida.
O arquivo de entrada é tratado como não confiável: só é decodificado, nunca executado.
"""
import sys

from PIL import Image

MAX_LARGURA = 240
QUALIDADE = 78


def main(entrada, saida):
    Image.MAX_IMAGE_PIXELS = 50_000_000
    with Image.open(entrada) as im:
        im.verify()
    with Image.open(entrada) as im:
        im.load()
        if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
            im = im.convert("RGBA")
            fundo = Image.new("RGB", im.size, (255, 255, 255))
            fundo.paste(im, mask=im.split()[-1])
            im = fundo
        else:
            im = im.convert("RGB")
        if im.width > MAX_LARGURA:
            alt = max(1, round(im.height * MAX_LARGURA / im.width))
            im = im.resize((MAX_LARGURA, alt), Image.LANCZOS)
        im.save(saida, "JPEG", quality=QUALIDADE, optimize=True, progressive=True)
        print(im.width, im.height)


if __name__ == "__main__":
    try:
        main(sys.argv[1], sys.argv[2])
    except Exception as e:  # imagem inválida/HTML
        print("erro:", e, file=sys.stderr)
        sys.exit(1)
