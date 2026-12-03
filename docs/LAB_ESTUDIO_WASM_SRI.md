# Estúdio 3D: carga do RDKit e lacuna de SRI do `.wasm`

Registro da auditoria do Laboratório (LAB-14 e achado de segurança do WASM). Nenhuma troca de CDN foi feita agora.

## Estado atual (03/12/2026: lacuna fechada)

- `studio/studio-loader.js` injeta `RDKit_minimal.js` do jsDelivr (`@rdkit/rdkit@2026.3.6`) **com SRI** (`integrity` sha384 + `crossorigin`).
- **O `RDKit_minimal.wasm` (7,3 MB) também tem SRI agora (caminho 2 abaixo).**
  - `window.LAIFT_RDKIT_OPCOES()` entrega ao `initRDKitModule` um `instantiateWasm` próprio.
  - Esse `instantiateWasm` busca o `.wasm` com `fetch(url, { integrity: 'sha384-…', mode: 'cors', credentials: 'omit' })`. O navegador confere o hash e recusa bytes diferentes.
  - Só os bytes conferidos chegam a `WebAssembly.instantiate`. O fetch interno do Emscripten, que não aceita `integrity`, deixa de ser usado.
- Hash do `.wasm`: `sha384-UwlT6bbJVkgcEHv3ae7KhxVKgEiIX1m0kSjDyPBzcrFzzgRb9yRRhtVgcTbjgqCl`. Foi calculado do tarball do npm, junto com o do `.js` (que bateu com o hash já fixado).
- Se o hash não bater, ou a rede falhar, o RDKit não é instanciado. O Estúdio mostra o aviso "RDKit offline" e segue sem os descritores, sem estimar nada.
- Testes:
  - `scripts/rdkit-wasm-sri.test.mjs` cobre o contrato, a recusa e o hash, este conferido contra o pacote do npm quando o espelho do e2e está instalado;
  - `scripts/e2e/rdkit.e2e.js` sobe o RDKit real sob a CSP do Estúdio e prova que um `.wasm` adulterado no CDN é recusado.
- **Ao subir a versão do RDKit:** recalcule os dois hashes, do `.js` e do `.wasm`, a partir do tarball:

  ```
  npm pack @rdkit/rdkit@<versão>
  openssl dgst -sha384 -binary <arquivo> | openssl base64 -A
  ```
- A carga continua **sob demanda**. `'unsafe-eval'` continua como risco aceito só no Estúdio (ver `docs/SECURITY.md`).

## Caminhos que foram avaliados (escolhido: 2)

1. **Vendorizar** o `.wasm` em `modulos/laboratorio/vendor/rdkit/` com hash conferido em `scripts/vendor-sri.test.mjs` (mesmo padrão do TEC-01). Custo: 7,3 MB no repositório e no cache do navegador; `locateFile` passa a apontar para `../vendor/rdkit/`.
2. **Conferir o hash no cliente** antes de instanciar: `fetch` do `.wasm`, `crypto.subtle.digest('SHA-384')` e passagem dos bytes por `instantiateWasm`. Mantém o CDN, mas baixa o arquivo inteiro antes de iniciar (sem streaming).
3. Manter como está e aceitar o risco, já mitigado por versão fixa e SRI do `.js`.

## Sem rede ou sem RDKit

Sem o RDKit o Estúdio mostra apenas massa molar e contagem de átomos (calculadas do SMILES ou da fórmula). logP, TPSA, doadores/aceptores, Lipinski, Veber, Ghose, alertas estruturais, similaridade e bioisosterismo ficam indisponíveis, com mensagem; nada é estimado.
