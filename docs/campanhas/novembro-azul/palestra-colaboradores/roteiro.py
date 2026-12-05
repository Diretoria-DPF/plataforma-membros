# -*- coding: utf-8 -*-
"""Gera roteiro.html (texto de estudo e condução), para imprimir em PDF."""
from pathlib import Path

HTML = """<!doctype html><meta charset="utf-8"><title>Roteiro de estudo</title><style>
@page{size:A4;margin:14mm 13mm}body{font:11.5pt/1.42 'Segoe UI',Arial,sans-serif;color:#10233f;margin:0}
h1{font-size:19pt;margin:0 0 2px;color:#0a2a52}h2{font-size:14pt;color:#0b5cad;border-bottom:2px solid #ffc331;margin:14px 0 6px;break-after:avoid}
h3{font-size:12pt;margin:9px 0 3px;break-after:avoid}p{margin:4px 0}ul{margin:3px 0 5px;padding-left:18px}li{margin:1px 0}
table{width:100%;border-collapse:collapse;margin:5px 0}td,th{border:1px solid #b9cbe3;padding:3px 6px;text-align:left;vertical-align:top}
th{background:#e8f1fc}.box{background:#e8f1fc;border-left:5px solid #0b5cad;padding:6px 10px;margin:7px 0;break-inside:avoid}
.alerta{background:#fdecea;border-color:#b3261e}.q{break-inside:avoid}small{color:#4d5d75}</style>

<h1>Novembro Azul: roteiro de estudo e condução</h1>
<p>Palestra para colaboradores · LAIFT e UNINASSAU · até 1 hora · 11 slides</p>

<div class="box"><b>Se tiver só 10 minutos, decore isto:</b><ol style="margin:3px 0;padding-left:20px">
<li>A próstata fica abaixo da bexiga, em volta do canal da urina, e ajuda a formar o sêmen.</li>
<li>No começo, o câncer pode não dar sinal. Sinais urinários, <b>na maioria das vezes, não são câncer</b>, mas precisam ser investigados.</li>
<li>Com sinal: UBS, sem esperar novembro. <b>Não consegue urinar</b> ou <b>sangue com coágulos</b>: urgência.</li>
<li>Sem sintoma: o Ministério da Saúde e o INCA <b>não recomendam exame de rotina</b>. A pessoa conversa sobre seus riscos.</li>
<li>PSA alterado não é diagnóstico. <b>Quem confirma é a biópsia.</b></li></ol></div>

<h2>1. Plano da hora</h2>
<table><tr><th>Minutos</th><th>Slide</th><th>O que fazer</th></tr>
<tr><td>0–5</td><td>1</td><td>Apresentar a Liga, combinar as regras e fazer a pergunta de abertura.</td></tr>
<tr><td>5–12</td><td>2</td><td>Localizar a próstata no desenho.</td></tr>
<tr><td>12–18</td><td>3</td><td>Comparar os quatro desenhos.</td></tr>
<tr><td>18–22</td><td>4</td><td>Estágios: mostrar a imagem parte por parte.</td></tr>
<tr><td>22–33</td><td>5 e 6</td><td>Jogo “Sinal ou não?” e respostas.</td></tr>
<tr><td>33–38</td><td>7</td><td>Cuidado e riscos, ligando com a rotina de trabalho.</td></tr>
<tr><td>38–44</td><td>8</td><td>Caminho no SUS e tratamentos.</td></tr>
<tr><td>44–52</td><td>9 e 10</td><td>Mito ou verdade.</td></tr>
<tr><td>52–60</td><td>11</td><td>Onde buscar ajuda, roda de conversa e encerramento.</td></tr></table>

<h2>2. Para incluir todo o público</h2>
<ul><li><b>Leitura difícil:</b> leia em voz alta tudo o que o grupo precisa responder.</li>
<li><b>Atenção:</b> uma ideia por vez; aponte a figura antes de falar.</li>
<li><b>Baixa visão:</b> descreva a figura (“um anel amarelo em volta de um cano branco”). Diga a forma e a palavra, não só a cor.</li>
<li><b>Audição:</b> fale de frente, sem cobrir a boca, com microfone se houver. Repita as perguntas da plateia e anote em um quadro.</li>
<li>Responder é sempre opcional. Ninguém precisa contar a própria história.</li></ul>

<h2>3. Texto de estudo</h2>
<h3>A próstata</h3>
<p>É uma glândula presente nos homens. Fica abaixo da bexiga, na frente do reto, e envolve a parte de cima da uretra, o canal por onde passa a urina. Produz um líquido que compõe parte do sêmen e que nutre e protege os espermatozoides. No homem jovem tem o tamanho de uma ameixa e cresce com a idade. Segundo o Ministério da Saúde, ela não é responsável pela ereção nem pelo orgasmo. Como o canal da urina passa por dentro dela, mudanças na próstata podem atrapalhar o xixi.</p>
<h3>Inflamação: prostatite</h3>
<p>É uma inflamação da próstata, geralmente causada por bactérias. Quem descobre a causa e indica o tratamento é o médico. Não indique remédio.</p>
<h3>Aumento benigno: hiperplasia benigna da próstata (HPB)</h3>
<p>É um crescimento que não é câncer. Ocorre naturalmente com a idade e afeta mais da metade dos homens com mais de 50 anos. Pode causar sinais urinários parecidos com os do câncer.</p>
<h3>Tumor e câncer: por que surgem</h3>
<p>As células se multiplicam durante toda a vida para substituir as antigas. Em alguns casos, crescem sem controle e formam um tumor, que pode ser <b>benigno</b> (não é câncer) ou <b>maligno</b> (câncer). O câncer pode invadir outros tecidos; quando se espalha para outros órgãos, é a <b>metástase</b>. Na maioria dos casos, o câncer de próstata cresce devagar. Em outros, cresce rápido, se espalha e pode matar.</p>
<p>Se perguntarem “por que em mim?”: há <b>fatores de risco</b>, que aumentam a chance, mas não explicam sozinhos um caso.</p>
<h3>Estágios</h3>
<p>O estadiamento mostra se o câncer se espalhou e até onde. Considera o tumor (T), os linfonodos ou ínguas (N), outras partes do corpo (M), o PSA e o grau das células na biópsia. Resumo: <b>I</b>, pequeno, dentro da próstata, com PSA e grau baixos; <b>II</b>, ainda dentro dela, com tumor maior ou PSA ou grau mais altos; <b>III</b>, pode ter crescido para fora da próstata, ou ter PSA muito alto ou o grau mais alto; <b>IV</b>, chegou a linfonodos próximos ou a outras partes, como ossos. Quanto menor o número, menos a doença se espalhou. Há subdivisões. (American Cancer Society.)</p>
<div class="box alerta">A imagem do slide 4 é didática: no III e no IV ela só mostra o tumor maior <b>dentro</b> da próstata. Diga isso. Não use o desenho para classificar o caso de ninguém.</div>
<h3>Números</h3>
<ul><li>Brasil: 77.920 casos novos estimados por ano, de 2026 a 2028; 17.826 mortes em 2024.</li>
<li>Em 2026: 6.540 casos novos estimados na Bahia e 1.070 em Salvador.</li>
<li>Sem contar o câncer de pele não melanoma, é o câncer mais frequente entre os homens no Brasil.</li>
<li>“Estimado” é previsão, não contagem.</li></ul>
<h3>Fatores de risco</h3>
<ul><li>Idade: casos e mortes aumentam de forma importante depois dos 60 anos.</li>
<li>Pai ou irmão com a doença antes dos 60 anos.</li>
<li>Excesso de gordura no corpo: aumenta o risco de câncer em fase avançada.</li>
<li>Quem fuma tem maior risco de morrer por este câncer.</li>
<li><b>Bom para conversar sobre trabalho:</b> o INCA informa que alguns tipos de trabalho podem aumentar o risco, como o contato com arsênio, cádmio, certos produtos usados em borracha e tecidos e agrotóxicos, a exposição à radiação e o turno da noite. Destaque a proteção no trabalho.</li>
<li>Nos Estados Unidos, ocorre mais em homens negros que em brancos. Diga que é um dado dos EUA.</li></ul>
<h3>Cuidado com a saúde</h3>
<p>Mexer o corpo (a OMS recomenda ao adulto pelo menos 150 minutos por semana de atividade moderada), cuidar do peso, não fumar (o SUS tem tratamento gratuito) e evitar álcool (para o risco de câncer, a OMS diz que não há nível seguro). Hábitos ajudam, mas <b>não garantem</b> que o câncer não apareça.</p>
<h3>Sinais</h3>
<ul><li>Demora para começar e terminar de urinar; jato fraco; urinar mais vezes de dia ou à noite; sangue na urina.</li>
<li>Em fase avançada: dor nos ossos, sintomas urinários e, em casos graves, infecção generalizada ou falha dos rins.</li>
<li><b>Urgência:</b> não conseguir urinar ou sangue na urina com coágulos. O manual do Ministério da Saúde indica emergência.</li></ul>
<h3>Sem sintoma: o ponto mais delicado</h3>
<p><b>Rastreamento</b> é examinar quem não tem sintoma. <b>Diagnóstico precoce</b> é investigar quem tem sinal. O Ministério da Saúde e o INCA não recomendam o rastreamento de rotina (Nota Técnica 9/2023). Há especialistas a favor. <b>Por que a discussão?</b> O exame pode achar a doença cedo. Mas pode dar alarme falso, causar ansiedade e exames desnecessários, como biópsia, e achar tumores que nunca causariam problema, levando a tratamentos com efeitos.</p>
<ul><li>Quem tem <b>risco elevado</b> deve conversar com a equipe; a Nota Técnica cita diretrizes que recomendam avaliar esses homens com PSA e toque.</li>
<li>Quem quiser o exame decide <b>junto com o profissional</b>, pesando benefícios e riscos.</li></ul>
<div class="box alerta"><b>Não diga:</b> “todo homem deve fazer exame todo ano”, “o exame não serve para nada” nem “não há benefício”.</div>
<h3>Diagnóstico</h3>
<ul><li><b>PSA:</b> exame de sangue que mede uma proteína da próstata. Pode se alterar por câncer ou por doença benigna.</li>
<li><b>Toque retal:</b> o médico avalia a próstata (tamanho, forma e textura). Trate com respeito, sem piada.</li>
<li><b>Biópsia:</b> retirada de pequenos pedaços para análise. É o que confirma o câncer.</li></ul>
<h3>Tratamento e prazos</h3>
<ul><li>Opções: cirurgia, radioterapia e terapia hormonal; em alguns casos de baixo risco, <b>vigilância ativa</b> (acompanhar de perto antes de tratar). Depende de cada caso.</li>
<li>Perda de urina e dificuldade de ereção são efeitos possíveis, não certos.</li>
<li>Quando a principal suspeita é câncer, os exames devem ser feitos em até 30 dias, com pedido médico justificado (Lei 13.896/2019).</li>
<li>O primeiro tratamento deve começar em até 60 dias do laudo que confirma o câncer, ou antes, se o caso exigir (Lei 12.732/2012). A lei considera início a cirurgia ou o começo da radioterapia ou da quimioterapia.</li></ul>

<h2>4. O que fazer e dizer em cada slide</h2>
<div class="q"><h3>1 · Abertura</h3><p>“Hoje é uma conversa, não uma prova.” Pergunte: <i>“O que vocês já ouviram sobre a próstata?”</i> Anote no quadro para retomar no fim. Inclua quem não tem próstata: família e colegas também incentivam o cuidado.</p></div>
<div class="q"><h3>2 · Onde fica</h3><p>Aponte e leia 1, 2 e 3. Peça que alguém aponte a próstata. Frase-chave: “O canal do xixi passa por dentro dela.”</p></div>
<div class="q"><h3>3 · O que pode acontecer</h3><p>Pergunte “o que mudou?” antes de ler. Inflamada: em geral, bactérias. Aumentada: no desenho o canal está apertado; não é câncer. Tumor: mostre as células organizadas e depois amontoadas. São desenhos, sem tamanho real.</p></div>
<div class="q"><h3>4 · Estágios</h3><p>Primeiro as partes, pelos números: 1 rins, 2 ureteres, 3 bexiga, 4 próstata, 5 uretra, 6 tumor. Depois diga: “o estágio mostra até onde a doença chegou”. Passe do I ao IV sem assustar: há tratamento a avaliar em cada caso, definido pela equipe. Leia a faixa vermelha em voz alta.</p></div>
<div class="q"><h3>5 · Jogo “Sinal ou não?”</h3><p>Ensine os gestos: <b>mão levantada</b> = ir à UBS; <b>braços em X</b> = urgência; <b>mão imitando uma boca que fala</b> = só conversar. Leia uma cena, conte até cinco, peça o voto e pergunte o porquê. Não corrija ainda.</p></div>
<div class="q"><h3>6 · Respostas</h3><p>João e Pedro: UBS. Carlos: urgência. Marcos: conversar sobre riscos. Reforce: “sinal não é sentença; é motivo para investigar”. Leia os quatro sinais e o aviso dos coágulos.</p></div>
<div class="q"><h3>7 · Cuidado</h3><p>Pergunte: <i>“Qual desses cabe na sua semana?”</i> Peça ideias de quem já mudou um hábito. Não julgue peso, cigarro ou bebida. Separe o que dá para mudar (hábitos) do que não dá (idade e família).</p></div>
<div class="q"><h3>8 · Descobrir e tratar</h3><p>Percorra com o dedo: UBS, exames, biópsia, tratamento. O caminho é para quem tem sinal. Explique os prazos com as condições do rodapé.</p></div>
<div class="q"><h3>9 e 10 · Mito ou verdade</h3><p>Polegar para cima = verdade; mão aberta = mito. Vote nas quatro e só então avance. Gabarito: <b>1 mito, 2 verdade, 3 mito, 4 mito</b>. Na 4: “pode acontecer, mas não é com todos”.</p></div>
<div class="q"><h3>11 · Ajuda e encerramento</h3><p>Convide a fotografar o slide e leia os três quadros em voz alta. Pergunta final: <i>“Para quem você vai contar uma coisa que aprendeu hoje?”</i> Volte às anotações do começo.</p></div>

<h2>5. Perguntas que podem aparecer</h2>
<div class="q"><p><b>“Com quantos anos faço o exame?”</b> Sem sintoma, o Ministério da Saúde e o INCA não recomendam exame de rotina. Converse na UBS, principalmente se pai ou irmão teve a doença.</p></div>
<div class="q"><p><b>“Mas ouvi que é para fazer todo ano.”</b> Há opiniões diferentes. Explique a posição do Ministério e do INCA, os benefícios e riscos, e que a decisão é com o profissional.</p></div>
<div class="q"><p><b>“Urino muito à noite. É câncer?”</b> Não dá para saber aqui. Há causas benignas. Procure a UBS.</p></div>
<div class="q"><p><b>“Meu PSA deu tanto. É grave?”</b> Não avalie exame de ninguém na palestra. Oriente levar ao profissional.</p></div>
<div class="q"><p><b>“Chá ou suplemento previne ou cura?”</b> A Anvisa diz que suplemento não pode prometer curar, tratar ou prevenir doença. Desconfie, inclusive de vídeos falsos feitos com inteligência artificial.</p></div>
<div class="q"><p><b>“Vasectomia causa câncer de próstata?”</b> Os estudos não concordam, e não está provado que cause.</p></div>
<div class="q"><p><b>“E pênis e testículo?”</b> Não estão nos slides. Caroço duro no testículo ou ferida que não sara no pênis: procurar médico. Higiene diária ajuda a prevenir o câncer de pênis.</p></div>
<div class="q"><p><b>Não sabe a resposta?</b> “Não sei responder com segurança. Vale perguntar na UBS.” Anote a dúvida.</p></div>
<div class="box alerta"><b>Se alguém passar mal ou contar um sofrimento:</b> não exponha e converse em particular. Emergência: SAMU 192. Apoio emocional: CVV 188, gratuito, 24 horas.</div>

<h2>6. Troca de saberes (se sobrar tempo)</h2>
<ul><li>“O que faz um homem adiar a ida ao posto?” (o Ministério cita, entre as barreiras, o horário de trabalho)</li>
<li>“Como colegas podem se apoiar sem expor ninguém?”</li><li>“Que dica caseira vocês já ouviram? Como conferir se é verdade?”</li>
<li>“O que o trabalho pode fazer para facilitar o cuidado?”</li></ul>

<h2>7. Onde buscar ajuda: o que confirmar antes</h2>
<ul><li><b>UBS ou USF:</b> porta de entrada.</li>
<li><b>Urgência:</b> SAMU 192 ou emergência. As quatro UPAs do slide vieram da página da prefeitura que lista atendimento 24 horas para prevenção do HIV. Ela não trata de urgência da próstata: vale confirmar. Na dúvida, oriente o 192.</li>
<li><b>Hospital Municipal do Homem:</b> urologia ambulatorial, marcada pela UBS ou Prefeitura-Bairro conforme vagas. Não atende urgência. Não cite rua: as fontes divergem.</li>
<li><b>Hospitais habilitados em câncer:</b> exemplos de uma lista do Ministério de 2019. Só com encaminhamento.</li>
<li><b>OuvSUS 136:</b> segunda a sexta, 8h às 20h; sábado, 8h às 18h.</li></ul>

<h2>8. Antes de começar</h2>
<ul><li>PDF no computador e em um pendrive; testar em tela cheia.</li><li>Quadro ou papel e caneta; microfone, se houver.</li>
<li>O nome da UNINASSAU está escrito; o logo dela não foi incluído.</li><li>Se possível, um colega para anotar perguntas e apoiar quem precisar.</li></ul>
<p><small>Fontes: Ministério da Saúde (Saúde de A a Z: câncer de próstata; Nota Técnica 9/2023; Manual de diagnóstico precoce em oncologia para a APS, 2025); INCA (câncer de próstata; O que é câncer); OMS; Anvisa; Leis 13.896/2019 e 12.732/2012; Secretaria Municipal da Saúde de Salvador. Material educativo: não substitui avaliação de profissional de saúde.</small></p>
"""

if __name__ == '__main__':
    (Path(__file__).resolve().parent / 'roteiro.html').write_text(HTML, encoding='utf-8')
    print('ok')
