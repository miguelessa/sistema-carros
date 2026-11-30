function normalizeWhitespace(value) {
  return String(value || '').replace(/\s+/g, " ").trim();
}

function cleanDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function extractWithRegex(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return normalizeWhitespace(match[1] || match[0]);
  }
  return null;
}

export function parseNfeText(text) {
  const normalized = String(text || '');
  const numero = extractWithRegex(normalized, [
    /\bn(?:[º°o]|\.)?\s*[:#]?\s*(\d{3,})/i,
    /n[úu]mero(?:\s+da\s+nfe)?\s*[:#]?\s*(\d{3,})/i,
  ]);

  const chaveAcesso = extractWithRegex(normalized, [
    /chave\s+de\s+acesso\s*[:#]?\s*([0-9]{44})/i,
    /chave\s*[:#]?\s*([0-9]{44})/i,
  ]);

  const dataEmissao = extractWithRegex(normalized, [
    /data\s+de\s+emiss[^\s]*\s*[:#]?\s*(\d{2}\/\d{2}\/\d{4})/i,
    /(\d{4}-\d{2}-\d{2})/,
  ]);

  const valorTotal = extractWithRegex(normalized, [
    /valor\s+total\s*[:#]?\s*(r\$?\s*\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?)/i,
    /total\s*[:#]?\s*(r\$?\s*\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?)/i,
  ]);

  const cliente = extractWithRegex(normalized, [
    /cliente\s*[:#]?\s*([^\n]{2,80})/i,
    /destinat(?:\w+)?\s*[:#]?\s*([^\n]{2,80})/i,
  ]);

  const cnpj = extractWithRegex(normalized, [
    /cnpj\s*[:#]?\s*(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/i,
    /cnpj\s*[:#]?\s*(\d{14})/i,
  ]);

  let parsedValor = null;
  if (valorTotal) {
    const match = valorTotal.match(/([0-9.,]+)/);
    if (match) {
      const normalizedValue = match[1].replace(/\./g, '').replace(/,/g, '.');
      parsedValor = normalizedValue;
    }
  }

  let parsedDate = null;
  if (dataEmissao && /\d{2}\/\d{2}\/\d{4}/.test(dataEmissao)) {
    const [day, month, year] = dataEmissao.split('/');
    parsedDate = `${year}-${month}-${day}`;
  } else if (dataEmissao) {
    parsedDate = dataEmissao;
  }

  let parsedCnpj = null;
  if (cnpj) {
    parsedCnpj = cleanDigits(cnpj);
  }

  return {
    numero: numero || null,
    chaveAcesso: chaveAcesso || null,
    dataEmissao: parsedDate || null,
    valorTotal: parsedValor || null,
    cliente: cliente || null,
    cnpj: parsedCnpj || null,
  };
}
