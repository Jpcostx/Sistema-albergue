const API_BASE = 'api/';

async function chamar(recurso, { metodo = 'GET', params = {}, corpo = null } = {}) {
  const url = new URL(API_BASE + recurso + '.php', window.location.href);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
  }

  const opcoes = { method: metodo, headers: {} };
  if (corpo !== null) {
    opcoes.headers['Content-Type'] = 'application/json';
    opcoes.body = JSON.stringify(corpo);
  }

  const resposta = await fetch(url, opcoes);
  const dados = await resposta.json().catch(() => null);

  if (resposta.status === 401 && !window.location.pathname.endsWith('index.html')) {
    window.location.replace('index.html');
    throw new Error('Sessão expirada.');
  }

  if (!resposta.ok) {
    throw new Error((dados && dados.erro) || 'Erro na requisição.');
  }
  return dados;
}

const api = {
  listar: (recurso, params) => chamar(recurso, { params }),
  criar: (recurso, corpo) => chamar(recurso, { metodo: 'POST', corpo }),
  atualizar: (recurso, id, corpo) => chamar(recurso, { metodo: 'PUT', params: { id }, corpo }),
  excluir: (recurso, id) => chamar(recurso, { metodo: 'DELETE', params: { id } }),
};