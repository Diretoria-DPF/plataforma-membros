#!/usr/bin/env python3
"""
export_systems.py — roda DENTRO do Blender (headless), nunca com o Python
do sistema:

  blender --background /caminho/Startup.blend \
    --python tools/atlas-pipeline/export_systems.py -- \
    --out-dir tools/atlas-pipeline/work/raw \
    --systems esqueletico,cardiovascular   # opcional; por padrão exporta tudo

O Startup.blend do Z-Anatomy organiza os objetos em coleções de nível
superior (~1944 coleções no total, uma por estrutura, segundo o
levantamento do WP10 — ver SOURCES.md), agrupadas por sistema. Este script:

  1. lê o mapa de sistemas (--systems-map, JSON: nome da coleção Blender ->
     id do sistema da plataforma). Sem esse arquivo, cada coleção de
     primeiro nível é tratada como o próprio "sistema" (nome vira slug);
  2. para cada sistema pedido, isola as coleções desse sistema na view
     layer (exclui as outras — não deleta nada, então o Startup.blend não é
     alterado) e exporta um GLB com bpy.ops.export_scene.gltf;
  3. remove da exportação objetos de texto, rótulo e "empty" sem malha
     (o Z-Anatomy usa esses para legendas 2D dentro do Blender — não
     servem no motor 3D da plataforma);
  4. grava extras (custom properties) em cada objeto: system, layer,
     englishName, side (.l/.r) — build-manifest.mjs lê isso depois para
     montar o sid;
  5. o exportador do Blender já converte Z-up (nativo) para Y-up e para
     metros quando as opções abaixo estão como estão — não precisa de
     transformação manual.

Se o mapa de sistemas ainda não foi confirmado (Fase A, discover.mjs),
rode uma vez com --list-collections para só listar os nomes reais das
coleções de primeiro nível e ajustar --systems-map depois.
"""

import json
import os
import re
import sys
import atexit
import unicodedata

import bpy

# Regras puras da conversão de nervos (testadas fora do Blender). O diretório do
# script não está no sys.path quando o Blender roda --python.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nervos_curvas as nc  # noqa: E402

SYSTEM_LABELS = {
    "esqueletico": "skeletal system",
    "muscular": "muscular system",
    "articular": "articular system",
    "cardiovascular": "cardiovascular system",
    "nervoso": "nervous system",
    "respiratorio": "respiratory system",
    "digestorio": "digestive system",
    "urinario": "urinary system",
    # Hífen, não "_": o esquema do WP02 exige "system" no padrão
    # ^[a-z][a-z0-9]*(-[a-z0-9]+)*$ (sem underscore) — ver manifest.schema.json.
    "reprodutor-m": "male reproductive system",
    "reprodutor-f": "female reproductive system",
    "endocrino": "endocrine system",
    "linfatico": "lymphatic system",
    "tegumentar": "integumentary system",
}


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []

    args = {
        "out_dir": None,
        "systems": None,
        "systems_map": None,
        "list_collections": False,
        "excluir": None,
        "relacoes": None,
        "relatorio_nervos": None,
    }
    i = 0
    while i < len(argv):
        tok = argv[i]
        if tok == "--out-dir":
            args["out_dir"] = argv[i + 1]
            i += 2
        elif tok == "--systems":
            args["systems"] = argv[i + 1].split(",")
            i += 2
        elif tok == "--systems-map":
            args["systems_map"] = argv[i + 1]
            i += 2
        elif tok == "--excluir":
            args["excluir"] = argv[i + 1]
            i += 2
        elif tok == "--relacoes":
            args["relacoes"] = argv[i + 1]
            i += 2
        elif tok == "--relatorio-nervos":
            args["relatorio_nervos"] = argv[i + 1]
            i += 2
        elif tok == "--list-collections":
            args["list_collections"] = True
            i += 1
        else:
            i += 1
    return args


def slugify(name):
    normalized = unicodedata.normalize("NFKD", name)
    ascii_only = normalized.encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "_", ascii_only.lower()).strip("_")


# Exclusões por licença (exclusoes-licenca.json, --excluir): nomes exatos e materiais.
EXCLUIR_NOMES = set()
EXCLUIR_MATERIAIS = set()
EXCLUIDOS = []


def _resumo_exclusoes():
    if EXCLUIDOS:
        print(f"Exclusões por licença: {len(EXCLUIDOS)} objeto(s) fora da exportação (ex.: {', '.join(EXCLUIDOS[:8])})")


atexit.register(_resumo_exclusoes)


def carregar_exclusoes(caminho):
    if not caminho:
        return
    with open(caminho, encoding="utf-8") as f:
        d = json.load(f)
    EXCLUIR_NOMES.update(d.get("nomes", []))
    EXCLUIR_MATERIAIS.update(d.get("materiais", []))


def excluido_por_licenca(obj):
    if obj.name in EXCLUIR_NOMES:
        return True
    for slot in getattr(obj, "material_slots", []):
        if slot.material and slot.material.name in EXCLUIR_MATERIAIS:
            return True
    return False


def is_exportable_object(obj):
    """Objetos de texto/rótulo/empty sem malha não interessam ao motor 3D."""
    if obj.type in {"FONT", "EMPTY", "CAMERA", "LIGHT", "ARMATURE"}:
        return False
    if obj.type != "MESH":
        return False
    if excluido_por_licenca(obj):
        if obj.name not in EXCLUIDOS:
            EXCLUIDOS.append(obj.name)
        return False
    name_lower = obj.name.lower()
    if "label" in name_lower or "text" in name_lower or "pointer" in name_lower:
        return False
    return True


def extract_side(name):
    m = re.search(r"[._]([LlRr])$", name)
    return m.group(1).lower() if m else None


def annotate_extras(obj, system_id, layer):
    obj["system"] = system_id
    obj["layer"] = layer
    obj["englishName"] = re.sub(r"[._][LlRr]$", "", obj.name)
    side = extract_side(obj.name)
    if side:
        obj["side"] = side


def top_level_collections():
    return list(bpy.context.scene.collection.children)


def collection_path(col, root_names, cache={}):
    """Caminho "Pai / Filho / ... / col.name" a partir de uma coleção de
    primeiro nível — só para o relatório de --list-collections ficar
    legível; não é usado pela exportação (ver nota abaixo)."""
    if col.name in cache:
        return cache[col.name]

    def find_path(current, trail):
        if current.name == col.name:
            return trail + [current.name]
        for child in current.children:
            found = find_path(child, trail + [current.name])
            if found:
                return found
        return None

    for root in root_names:
        root_col = bpy.data.collections.get(root) or next(
            (c for c in top_level_collections() if c.name == root), None
        )
        if root_col is None:
            continue
        path = find_path(root_col, [])
        if path:
            cache[col.name] = " / ".join(path)
            return cache[col.name]
    cache[col.name] = col.name
    return col.name


def list_collections_and_exit():
    """Lista TODAS as coleções do arquivo (bpy.data.collections, achatado —
    não só as de primeiro nível), com contagem de malhas e o caminho a
    partir da coleção de primeiro nível. Startup.blend agrupa vários dos
    nossos "sistemas" (respiratório, digestório, urinário, endócrino,
    tegumentar, reprodutor) como sub-coleções dentro de uma coleção de
    primeiro nível só ("Visceral systems") — por isso o mapa de sistemas
    (--systems-map) referencia essas sub-coleções PELO NOME (não pelo
    caminho): bpy.data.collections é um registro achatado, então
    `bpy.data.collections["Respiratory system"].all_objects` funciona
    direto, independente de profundidade de aninhamento."""
    roots = [c.name for c in top_level_collections()]
    print("=== Todas as coleções do Startup.blend (achatado, com caminho) ===")
    for col in sorted(bpy.data.collections, key=lambda c: c.name.lower()):
        mesh_count = sum(1 for obj in col.all_objects if obj.type == "MESH")
        path = collection_path(col, roots)
        print(f"  '{col.name}'  ({mesh_count} malhas)  — caminho: {path}")
    print("=== fim da listagem ===")


def export_system(system_id, collection_names, out_dir, systems_map_layer):
    """Exporta um sistema a partir de uma lista de nomes de coleção do
    Blender. `bpy.data.collections` é um registro achatado (independente
    de aninhamento), então não precisamos navegar a árvore de
    LayerCollection nem alterar visibilidade — só validar que cada nome
    pedido existe e juntar os objetos de malha de todas elas."""
    found = []
    for name in collection_names:
        col = bpy.data.collections.get(name)
        if col is None:
            print(f"AVISO: coleção '{name}' (sistema '{system_id}') não existe em bpy.data.collections — pulando essa coleção.")
            continue
        found.append(col)

    if not found:
        print(f"AVISO: sistema '{system_id}' não bateu com nenhuma coleção — pulando.")
        return None

    layer = systems_map_layer.get(system_id, system_id)
    for col in found:
        for obj in col.all_objects:
            if is_exportable_object(obj):
                annotate_extras(obj, system_id, layer)

    out_path = os.path.join(out_dir, f"{system_id}.glb")
    os.makedirs(out_dir, exist_ok=True)

    # NUNCA usar bpy.ops.object.select_all() aqui: em modo --background (sem
    # janela/área de View3D), esse operator pode devolver 'CANCELLED' em
    # silêncio (poll() falha por falta de contexto de UI) — a seleção do
    # sistema anterior nunca é limpa, e ela vai se ACUMULANDO a cada
    # chamada de export_system() (a ordem de acumulação bate exatamente com
    # a ordem das chaves em systems-map.json: bug real encontrado ao
    # investigar por que "cardiovascular" saiu com ligamentos de tornozelo
    # — na verdade era união de TODOS os sistemas processados antes dele).
    # A API de dados (Object.select_set) não depende de contexto de UI e
    # sempre funciona headless — usamos ela também para desselecionar.
    for obj in bpy.data.objects:
        obj.select_set(False)
    exportable = [o for col in found for o in col.all_objects if is_exportable_object(o)]
    camada = bpy.context.view_layer
    for obj in exportable:
        # Coleções fora da camada de visualização (ex.: "Endocrine glands" na camada 'All') não deixam
        # selecionar objetos que só existem nelas (os órgãos esquemáticos): liga também à coleção da cena.
        if camada.objects.get(obj.name) is None:
            bpy.context.scene.collection.objects.link(obj)
        obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,  # Y para cima — o plano exige isso (§3.2)
        export_extras=True,  # carrega as custom properties (system/layer/englishName/side)
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_materials="EXPORT",
    )
    print(f"Exportado sistema '{system_id}': {len(exportable)} objetos -> {out_path}")
    return out_path


# ---- Órgãos que nenhuma fonte aberta tem (decisão da Diretoria, 05/12/2026: modelagem própria) ----
# Formas esquemáticas posicionadas pela caixa de estruturas vizinhas do próprio Z-Anatomy, com a marca
# obj["esquematico"] = True (a tela mostra que é esquema). Medidas médias do adulto (Gray's Anatomy, 42ª ed.).
from mathutils import Matrix, Vector  # noqa: E402

CURVAS_INCLUIR = {"Oesophagus"}
CURVAS_COLECOES = {"Cardiovascular system": "LAIFT vasos (curvas do Z-Anatomy)"}  # coleção de curvas → coleção nova com as malhas  # curvas do Z-Anatomy que viram malha na exportação (o esôfago é modelado como curva)


def _caixa(nome):
    obj = bpy.data.objects.get(nome)
    if obj is None or obj.type != "MESH":
        return None
    pts = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return mn, mx


def _colecao(nome):
    col = bpy.data.collections.get(nome)
    if col is None:
        col = bpy.data.collections.new(nome)
        bpy.context.scene.collection.children.link(col)
    return col


def _liberar_nome(nome):
    """Objetos vazios ou curvas do Z-Anatomy podem já ter o nome (o novo viraria 'Nome.001')."""
    velho = bpy.data.objects.get(nome)
    if velho is not None:
        velho.name = nome + " (original)"


def _elipsoide(nome, centro, raios, colecao):
    _liberar_nome(nome)
    malha = bpy.data.meshes.new(nome)
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=1.0)
    for v in bm.verts:
        v.co.x *= raios[0]; v.co.y *= raios[1]; v.co.z *= raios[2]
    bm.to_mesh(malha); bm.free()
    obj = bpy.data.objects.new(nome, malha)
    obj.location = centro
    obj["esquematico"] = True
    colecao.objects.link(obj)
    return obj


def curvas_para_malha():
    """Converte em malha as curvas pedidas (o exportador glTF só leva malhas)."""
    grafo = bpy.context.evaluated_depsgraph_get()
    for nome in CURVAS_INCLUIR:
        obj = bpy.data.objects.get(nome)
        if obj is None or obj.type != "CURVE":
            print(f"AVISO: curva '{nome}' não encontrada")
            continue
        malha = bpy.data.meshes.new_from_object(obj.evaluated_get(grafo))
        obj.name = nome + " (curva)"  # libera o nome antes: a malha herda o nome anatômico
        novo = bpy.data.objects.new(nome, malha)
        novo.matrix_world = obj.matrix_world.copy()
        for col in obj.users_collection:
            col.objects.link(novo)
        print(f"Curva convertida em malha: {nome} ({len(malha.vertices)} vértices)")
    # Vasos sanguíneos: no Z-Anatomy são curvas com espessura (bevel) dentro de "Cardiovascular system"
    # (Bonus collection); sem converter, o Atlas fica sem aorta, artérias e veias.
    for origem, destino in CURVAS_COLECOES.items():
        col_o = bpy.data.collections.get(origem)
        if col_o is None:
            print(f"AVISO: coleção de curvas '{origem}' não encontrada")
            continue
        col_d = _colecao(destino)
        feitos, vazios = 0, 0
        for obj in [o for o in col_o.all_objects if o.type == "CURVE"]:
            nome = obj.name
            if nome.endswith(" (curva)"):
                continue
            malha = bpy.data.meshes.new_from_object(obj.evaluated_get(grafo))
            if len(malha.polygons) == 0:  # curva sem espessura (perfil de bevel, guia): nada a mostrar
                bpy.data.meshes.remove(malha)
                vazios += 1
                continue
            obj.name = nome + " (curva)"
            novo = bpy.data.objects.new(nome, malha)
            novo.matrix_world = obj.matrix_world.copy()
            col_d.objects.link(novo)
            feitos += 1
        print(f"Curvas de '{origem}' convertidas em malha: {feitos} (sem espessura: {vazios})")


NERVOS_COLECAO_DESTINO = "LAIFT nervos (curvas do Z-Anatomy)"  # mapeada para o sistema 'nervoso' em systems-map.json


def nervos_para_malha(nomes_relacoes, relatorio_path=None):
    """Converte em malha as curvas de nervo/plexo/gânglio de QUALQUER coleção do arquivo
    (selecionadas pelo nome, ver nervos_curvas.py). Mesma técnica dos vasos, mas as curvas
    sem espessura recebem um bevel fixo e mínimo (raio/resolução em nervos_curvas.py)."""
    objetos = [(o.name, o.type) for o in bpy.data.objects]
    nomes = nc.selecionar_curvas(objetos, nomes_relacoes)
    curvas = [bpy.data.objects[n] for n in nomes]

    def pontos(obj):
        return sum(len(sp.points) + len(sp.bezier_points) for sp in obj.data.splines)

    res_u = nc.escolher_resolucao_u([pontos(o) for o in curvas]) if curvas else max(nc.NERVO_RESOLUCOES_U)
    engrossadas = 0
    for obj in curvas:
        perfil = obj.data.bevel_object
        raio_perfil = max(perfil.dimensions) / 2 if perfil else 0.0
        raios = [p.radius for sp in obj.data.splines for p in list(sp.points) + list(sp.bezier_points)]
        raio_pontos = sum(raios) / len(raios) if raios else 1.0
        cfg = nc.parametros_bevel(obj.data.bevel_depth, perfil is not None, raio_perfil, raio_pontos)
        if cfg:
            engrossadas += 1
            for chave, valor in cfg.items():
                setattr(obj.data, chave, valor)
            obj.data.taper_object = None
            for sp in obj.data.splines:
                for p in list(sp.points) + list(sp.bezier_points):
                    p.radius = 1.0
        obj.data.resolution_u = min(obj.data.resolution_u, res_u) if obj.data.resolution_u else res_u
    bpy.context.view_layer.update()
    grafo = bpy.context.evaluated_depsgraph_get()
    col_d = _colecao(NERVOS_COLECAO_DESTINO)
    convertidos, vazios, triangulos = [], [], 0
    for obj in curvas:
        nome = obj.name
        malha = bpy.data.meshes.new_from_object(obj.evaluated_get(grafo))
        if len(malha.polygons) == 0:
            bpy.data.meshes.remove(malha)
            vazios.append(nome)
            continue
        obj.name = nome + nc.SUFIXO_CURVA
        novo = bpy.data.objects.new(nome, malha)
        novo.matrix_world = obj.matrix_world.copy()
        col_d.objects.link(novo)
        convertidos.append(nome)
        triangulos += sum(len(p.vertices) - 2 for p in malha.polygons)
    estimativa = nc.estimar_bytes(triangulos)
    print(
        f"NERVOS_RESUMO: candidatas={len(curvas)} convertidos={len(convertidos)} sem_espessura={len(vazios)} "
        f"engrossadas={engrossadas} triangulos={triangulos} resolucao_u={res_u} estimativa_bytes_lod0={estimativa} ({estimativa / 1048576:.2f} MiB)"
    )
    if relatorio_path:
        rel = {
            "convertidos": convertidos,
            "sem_espessura": vazios,
            "triangulos": triangulos,
            "resolucao_u": res_u,
            "estimativa_bytes_lod0": estimativa,
            "cobertura_relacoes": nc.cobertura_relacoes(convertidos, nomes_relacoes_nos),
        }
        os.makedirs(os.path.dirname(os.path.abspath(relatorio_path)), exist_ok=True)
        with open(relatorio_path, "w", encoding="utf-8") as f:
            json.dump(rel, f, ensure_ascii=False, indent=1)
        print(f"Relatório de nervos: {relatorio_path}")
    return convertidos


nomes_relacoes_nos = []


def criar_esquematicos():
    criados = []
    # Terceiros molares: cópia do segundo molar deslocada pela distância entre o 1º e o 2º molar.
    for arc in ("Upper", "Lower"):
        for lado in ("l", "r"):
            seg = bpy.data.objects.get(f"{arc} second molar tooth.{lado}")
            pri = _caixa(f"{arc} first molar tooth.{lado}")
            sc = _caixa(f"{arc} second molar tooth.{lado}")
            if seg is None or pri is None or sc is None:
                print(f"AVISO: molares {arc}.{lado} não encontrados")
                continue
            delta = (sc[0] + sc[1]) / 2 - (pri[0] + pri[1]) / 2
            novo = seg.copy()
            _liberar_nome(f"{arc} third molar tooth.{lado}")
            novo.name = f"{arc} third molar tooth.{lado}"
            novo.parent = None
            novo.matrix_world = Matrix.Translation(delta) @ seg.matrix_world
            novo["esquematico"] = True
            for col in seg.users_collection:
                col.objects.link(novo)
            criados.append(novo.name)
    # Eixos do Blender: Z para cima, -Y para a frente (anterior), +X para a esquerda do corpo.
    # Paratireoides: 4 corpos de ~6 x 4 x 2 mm na face posterior dos lobos da tireoide.
    tir = _caixa("Thyroid gland")
    if tir:
        mn, mx = tir
        col = bpy.data.collections.get("Endocrine glands") or bpy.data.objects["Thyroid gland"].users_collection[0]
        cx = (mn.x + mx.x) / 2
        larg = (mx.x - mn.x) / 2
        for pos, fz in (("Superior", 0.72), ("Inferior", 0.25)):
            for lado, sx in (("l", 1), ("r", -1)):
                c = Vector((cx + sx * larg * 0.6, mx.y - 0.0025, mn.z + (mx.z - mn.z) * fz))
                criados.append(_elipsoide(f"{pos} parathyroid gland.{lado}", c, (0.0025, 0.0012, 0.003), col).name)
    # Testículos (~4,5 x 2,5 x 3 cm) e epidídimos na bolsa escrotal, abaixo e à frente da sínfise púbica
    # (o Z-Anatomy não tem genitais externos masculinos).
    sinf = _caixa("Pubic symphysis")
    if sinf:
        mn, mx = sinf
        col = _colecao("LAIFT reprodutor esquemático")
        cx, cy = (mn.x + mx.x) / 2, (mn.y + mx.y) / 2
        for lado, sx in (("l", 1), ("r", -1)):
            c = Vector((cx + sx * 0.022, cy - 0.015, mn.z - 0.065))
            criados.append(_elipsoide(f"Testis.{lado}", c, (0.0125, 0.015, 0.022), col).name)
            ce = Vector((cx + sx * 0.03, cy - 0.002, mn.z - 0.06))
            criados.append(_elipsoide(f"Epididymis.{lado}", ce, (0.005, 0.006, 0.024), col).name)
    print(f"Órgãos esquemáticos criados: {len(criados)} ({', '.join(criados)})")


def main():
    args = parse_args()

    if args["list_collections"]:
        list_collections_and_exit()
        return

    carregar_exclusoes(args["excluir"])
    if args["out_dir"]:
        curvas_para_malha()
        global nomes_relacoes_nos
        if args["relacoes"] and os.path.exists(args["relacoes"]):
            with open(args["relacoes"], encoding="utf-8") as f:
                nomes_relacoes_nos = json.load(f).get("nos", [])
        nervos_para_malha(nc.nomes_en_das_relacoes(nomes_relacoes_nos), args["relatorio_nervos"])
        criar_esquematicos()

    if not args["out_dir"]:
        print("Uso: blender -b Startup.blend --python export_systems.py -- --out-dir <dir> [--systems a,b] [--systems-map map.json]")
        sys.exit(1)

    systems_map = {}
    systems_map_layer = {}
    if args["systems_map"] and os.path.exists(args["systems_map"]):
        with open(args["systems_map"], "r", encoding="utf-8") as fh:
            raw = json.load(fh)
        # Formato esperado: { "<id do sistema>": { "collections": [...], "layer": "..." } }
        # Chaves que começam com "_" são comentários (ex.: "_comentario",
        # "_fase") — valem só como documentação dentro do JSON, não como
        # sistema; ignoradas aqui (senão cfg seria uma string e cfg.get()
        # quebra).
        for system_id, cfg in raw.items():
            if system_id.startswith("_"):
                continue
            systems_map[system_id] = cfg.get("collections", [])
            systems_map_layer[system_id] = cfg.get("layer", system_id)
    else:
        # Sem mapa confirmado ainda (Fase A): cada coleção de topo é seu
        # próprio "sistema", com id = slug do nome da coleção.
        for col in top_level_collections():
            sid = slugify(col.name)
            systems_map[sid] = [col.name]
            systems_map_layer[sid] = sid
        print(
            "AVISO: nenhum --systems-map informado — tratando cada coleção de "
            "primeiro nível como um sistema (use --list-collections para ver "
            "os nomes reais e escrever o mapa depois)."
        )

    wanted = args["systems"] if args["systems"] else list(systems_map.keys())

    results = []
    for system_id in wanted:
        collections = systems_map.get(system_id)
        if not collections:
            print(f"AVISO: sistema '{system_id}' não está no mapa — pulando.")
            continue
        out_path = export_system(system_id, collections, args["out_dir"], systems_map_layer)
        if out_path:
            results.append(out_path)

    print(f"\n{len(results)} sistema(s) exportado(s) em {args['out_dir']}.")


if __name__ == "__main__":
    main()
