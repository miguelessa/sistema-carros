import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNfeText } from '../src/services/nfeParser.js';

test('extrai dados comuns de uma NF-e em texto simples', () => {
  const text = `
  Documento Fiscal Eletrônico
  Nº 12345
  Chave de acesso: 35240112345678000145550010000012345678901234
  Data de emissão: 03/08/2026
  Valor total: R$ 1.234,56
  Cliente: BYD Motors
  CNPJ: 12.345.678/0001-99
  `;

  const result = parseNfeText(text);

  assert.equal(result.numero, '12345');
  assert.equal(result.chaveAcesso, '35240112345678000145550010000012345678901234');
  assert.equal(result.dataEmissao, '2026-08-03');
  assert.equal(result.valorTotal, '1234.56');
  assert.equal(result.cliente, 'BYD Motors');
  assert.equal(result.cnpj, '12345678000199');
});

test('retorna dados vazios quando não encontra padrões', () => {
  const result = parseNfeText('arquivo sem estrutura conhecida');
  assert.equal(result.numero, null);
  assert.equal(result.chaveAcesso, null);
  assert.equal(result.valorTotal, null);
});
