#!/usr/bin/env python3
# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""
Fotos reais de células do sangue para o Microscópio, a partir do acervo PBC (Acevedo et al., 2020): 17.092 células
normais fotografadas pelo analisador digital CellaVision DM96 (Hospital Clínic de Barcelona), rotuladas por
patologistas clínicos. Licença CC BY 4.0, conferida em data.mendeley.com/public-api/datasets/snkd93bnjr.

  python3 -I tools/atlas-content/fotos-pbc.py <pasta PBC_dataset_normal_DIB> <pasta destino> <por-tipo> [excluir.txt]

Sorteio reproduzível (semente fixa) de <por-tipo> fotos por tipo; excluir.txt lista arquivos recusados na conferência
visual (um por linha). Grava WebP (qualidade 80, 360 px, sem metadados) e fotos.json com o crédito.
"""
import json
import os
import random
import sys

from PIL import Image

TIPOS = {
    'neutrophil': 'neutrofilo', 'lymphocyte': 'linfocito', 'monocyte': 'monocito',
    'eosinophil': 'eosinofilo', 'basophil': 'basofilo', 'platelet': 'plaqueta',
}
# Prefixo do nome do arquivo -> subtipo (o acervo separa o neutrófilo em bastonete e segmentado).
SUBTIPO = {'BNE': 'bastonete', 'SNE': 'segmentado'}


def main():
    origem, destino, por_tipo = sys.argv[1], sys.argv[2], int(sys.argv[3])
    excluir = set()
    if len(sys.argv) > 4:
        with open(sys.argv[4], encoding='utf-8') as f:
            excluir = {l.strip() for l in f if l.strip() and not l.startswith('#')}
    os.makedirs(destino, exist_ok=True)
    rnd = random.Random(20261202)
    fotos = []
    escolhidas = []
    for pasta, tipo in TIPOS.items():
        nomes = sorted(n for n in os.listdir(os.path.join(origem, pasta)) if n.lower().endswith('.jpg') and n not in excluir)
        escolha = rnd.sample(nomes, min(por_tipo * 2, len(nomes)))
        n = 0
        for nome in escolha:
            if n >= por_tipo:
                break
            im = Image.open(os.path.join(origem, pasta, nome)).convert('RGB')
            if im.size[0] < 340 or im.size[1] < 340:
                continue
            n += 1
            escolhidas.append((tipo, pasta, nome, im))
    # Nomes neutros e em ordem embaralhada: o endereço da imagem não pode entregar a resposta do jogo.
    rnd.shuffle(escolhidas)
    for i, (tipo, pasta, nome, im) in enumerate(escolhidas, 1):
        arq = 'pbc-%03d.webp' % i
        im.save(os.path.join(destino, arq), 'WEBP', quality=80, method=6)
        item = {'arquivo': arq, 'tipo': tipo, 'original': pasta + '/' + nome}
        sub = SUBTIPO.get(nome.split('_')[0])
        if sub:
            item['subtipo'] = sub
        fotos.append(item)
    saida = {
        'versao': 1,
        'fonte': 'Acevedo A, Merino A, Alférez S, Molina Á, Boldú L, Rodellar J. A dataset of microscopic peripheral blood '
                 'cell images for development of automatic recognition systems. Data in Brief. 2020;30:105474. '
                 'doi:10.1016/j.dib.2020.105474',
        'conjunto': 'https://data.mendeley.com/datasets/snkd93bnjr/1',
        'doi': '10.17632/snkd93bnjr.1',
        'equipamento': 'Analisador CellaVision DM96 (microscópio digital automático), Hospital Clínic de Barcelona',
        'coloracao': 'May Grünwald-Giemsa',
        'licenca': 'CC BY 4.0',
        'licencaUrl': 'https://creativecommons.org/licenses/by/4.0/',
        'alteracoes': 'selecionadas e convertidas para WebP pela LAIFT, sem outras mudanças',
        'fotos': fotos,
    }
    with open(os.path.join(destino, 'fotos.json'), 'w', encoding='utf-8') as f:
        json.dump(saida, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print('%d fotos gravadas' % len(fotos))


if __name__ == '__main__':
    main()
