const conteudo = document.getElementById('conteudo');
const modalArea = document.getElementById('modal-area');

let visaoAtual = 'agendamentos';
let listaQuartos = [];
let listaCamas = [];
let listaClientes = [];

const moeda = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');
const dataBR = (s) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '—');
const hojeISO = () => new Date().toISOString().slice(0, 10);
const somaDias = (iso, n) => {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + Number(n));
  return d.toISOString().slice(0, 10);
};

function avisar(msg, tipo = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + tipo;
  t.textContent = msg;
  document.getElementById('toasts').append(t);
  setTimeout(() => t.remove(), 4000);
}

function abrirModal(html) {
  modalArea.innerHTML = `<div class="fundo-modal" onclick="if(event.target===this) fecharModal()">${html}</div>`;
}

function fecharModal() {
  modalArea.innerHTML = '';
}

function descreverVaga(c) {
  const itens = [];
  itens.push(c.tipo === 'beliche'
    ? (c.posicao_beliche === 'superior' ? 'Beliche (em cima)' : 'Beliche (em baixo)')
    : 'Cama normal');
  if (Number(c.perto_porta)) itens.push('Perto da porta');
  if (Number(c.perto_janela)) itens.push('Perto da janela');
  itens.push(Number(c.sol_manha) ? 'Sol da manhã' : 'Sem sol da manhã');
  if (c.peculiaridades) itens.push(c.peculiaridades);
  return itens.join(' · ');
}

/*QUARTOS*/

async function carregarQuartos() {
  listaQuartos = await api.listar('quartos');
  conteudo.innerHTML = `
    <div class="cabecalho-secao">
      <h2>Quartos</h2>
      <button class="btn primario" onclick="formQuarto()">+ Novo quarto</button>
    </div>
    <div class="cartao"><div class="tabela-wrap"><table>
      <thead>
        <tr>
          <th>Quarto</th><th>Capacidade</th><th>Banheiro</th><th>Descrição</th><th>Vagas</th><th>Alugadas hoje</th><th></th>
        </tr>
      </thead>
      <tbody>
        ${listaQuartos.map((q) => `
          <tr>
            <td>${q.nome}</td>
            <td>${q.capacidade} vagas</td>
            <td>${Number(q.tem_banheiro) ? '<span class="badge ok">Com banheiro</span>' : '<span class="badge aviso">Sem banheiro</span>'}</td>
            <td>${q.descricao || '—'}</td>
            <td>${q.total_camas} / ${q.capacidade}</td>
            <td>${q.camas_alugadas}</td>
            <td class="acoes">
              <button class="btn pequeno" onclick="formQuarto(${q.id})">Editar</button>
              <button class="btn pequeno perigo" onclick="excluirQuarto(${q.id})">Excluir</button>
            </td>
          </tr>
        `).join('') || '<tr><td colspan="7" class="vazio">Nenhum quarto cadastrado.</td></tr>'}
      </tbody>
    </table></div></div>
  `;
}

function formQuarto(id = null) {
  const q = listaQuartos.find((item) => Number(item.id) === Number(id)) || {};
  abrirModal(`
    <form class="modal" onsubmit="salvarQuarto(event, ${id || 'null'})">
      <header><h3>${id ? 'Editar quarto' : 'Novo quarto'}</h3></header>
      <div class="corpo">
        <p class="dica" style="padding:0 0 10px">Quartos de 4 e 12 vagas têm banheiro; quartos de 8 vagas não têm.</p>
        <div class="campo">
          <label>Nome *</label>
          <input type="text" id="q-nome" value="${q.nome || ''}" required>
        </div>
        <div class="campo">
          <label>Capacidade *</label>
          <select id="q-cap">
            <option value="4" ${Number(q.capacidade) === 4 ? 'selected' : ''}>4 vagas (Com banheiro)</option>
            <option value="8" ${Number(q.capacidade) === 8 ? 'selected' : ''}>8 vagas (Sem banheiro)</option>
            <option value="12" ${Number(q.capacidade) === 12 ? 'selected' : ''}>12 vagas (Com banheiro)</option>
          </select>
        </div>
        <div class="campo">
          <label>Descrição</label>
          <input type="text" id="q-desc" value="${q.descricao || ''}">
        </div>
      </div>
      <footer>
        <button type="button" class="btn" onclick="fecharModal()">Cancelar</button>
        <button type="submit" class="btn primario">Salvar</button>
      </footer>
    </form>
  `);
}

async function salvarQuarto(e, id) {
  e.preventDefault();
  const dados = {
    nome: document.getElementById('q-nome').value,
    capacidade: Number(document.getElementById('q-cap').value),
    descricao: document.getElementById('q-desc').value,
  };
  try {
    if (id) await api.atualizar('quartos', id, dados);
    else await api.criar('quartos', dados);
    fecharModal();
    avisar('Quarto salvo.');
    carregarQuartos();
  } catch (err) {
    avisar(err.message, 'erro');
  }
}

async function excluirQuarto(id) {
  if (!confirm('Excluir este quarto?')) return;
  try {
    await api.excluir('quartos', id);
    avisar('Quarto excluído.');
    carregarQuartos();
  } catch (err) {
    avisar(err.message, 'erro');
  }
}

/*VAGAS (CAMAS) E CONSULTA DE DISPONIBILIDADE*/

let filtroBanheiro = '';
let filtroDe = '';
let filtroAte = '';

async function carregarCamas() {
  const params = { tem_banheiro: filtroBanheiro };
  if (filtroDe && filtroAte && filtroAte > filtroDe) {
    params.livres_de = filtroDe;
    params.livres_ate = filtroAte;
  }

  [listaQuartos, listaCamas] = await Promise.all([
    api.listar('quartos'),
    api.listar('camas', params),
  ]);

  conteudo.innerHTML = `
    <div class="cabecalho-secao">
      <h2>Vagas e Disponibilidade</h2>
      <div class="filtros">
        <select onchange="filtroBanheiro=this.value; carregarCamas()">
          <option value="" ${filtroBanheiro === '' ? 'selected' : ''}>Com ou sem banheiro</option>
          <option value="1" ${filtroBanheiro === '1' ? 'selected' : ''}>Com banheiro (4 ou 12 vagas)</option>
          <option value="0" ${filtroBanheiro === '0' ? 'selected' : ''}>Sem banheiro (8 vagas)</option>
        </select>
        <input type="date" value="${filtroDe}" title="Livres a partir de (12:00)" onchange="filtroDe=this.value; carregarCamas()">
        <input type="date" value="${filtroAte}" title="Livres até (12:00)" onchange="filtroAte=this.value; carregarCamas()">
        ${filtroDe || filtroAte ? '<button class="btn pequeno" onclick="filtroDe=\'\'; filtroAte=\'\'; carregarCamas()">Limpar datas</button>' : ''}
      </div>
      <button class="btn primario" onclick="formCama()">+ Nova vaga</button>
    </div>
    <div class="cartao"><div class="tabela-wrap"><table>
      <thead>
        <tr>
          <th>Quarto</th><th>Banheiro</th><th>Vaga</th><th>Peculiaridades</th><th>Diária (12h→12h)</th><th>Status hoje</th><th></th>
        </tr>
      </thead>
      <tbody>
        ${listaCamas.map((c) => `
          <tr>
            <td>${c.quarto_nome} (${c.quarto_capacidade} vagas)</td>
            <td>${Number(c.tem_banheiro) ? '<span class="badge ok">Com banheiro</span>' : '<span class="badge aviso">Sem banheiro</span>'}</td>
            <td><strong>${c.identificacao}</strong></td>
            <td>${descreverVaga(c)}</td>
            <td>${moeda(c.preco_diaria)}</td>
            <td>${c.status === 'alugada' ? '<span class="badge aviso">Alugada</span>' : '<span class="badge ok">Disponível</span>'}</td>
            <td class="acoes">
              <button class="btn pequeno" onclick="formCama(${c.id})">Editar</button>
              <button class="btn pequeno perigo" onclick="excluirCama(${c.id})">Excluir</button>
            </td>
          </tr>
        `).join('') || '<tr><td colspan="7" class="vazio">Nenhuma vaga encontrada.</td></tr>'}
      </tbody>
    </table></div></div>
  `;
}

function formCama(id = null) {
  if (!listaQuartos.length) {
    avisar('Cadastre um quarto primeiro.', 'aviso');
    return;
  }
  const c = listaCamas.find((item) => Number(item.id) === Number(id)) || {};
  abrirModal(`
    <form class="modal" onsubmit="salvarCama(event, ${id || 'null'})">
      <header><h3>${id ? 'Editar vaga' : 'Nova vaga'}</h3></header>
      <div class="corpo">
        <div class="campo">
          <label>Quarto *</label>
          <select id="c-quarto">
            ${listaQuartos.map((q) => `<option value="${q.id}" ${Number(q.id) === Number(c.id_quarto) ? 'selected' : ''}>${q.nome} (${q.capacidade} vagas)</option>`).join('')}
          </select>
        </div>
        <div class="linha-campos">
          <div class="campo">
            <label>Identificação (ex: A1) *</label>
            <input type="text" id="c-ident" value="${c.identificacao || ''}" required>
          </div>
          <div class="campo">
            <label>Diária (R$) *</label>
            <input type="number" step="0.01" id="c-preco" value="${c.preco_diaria || ''}" required>
          </div>
        </div>
        <div class="linha-campos">
          <div class="campo">
            <label>Tipo</label>
            <select id="c-tipo">
              <option value="normal" ${c.tipo === 'normal' ? 'selected' : ''}>Normal</option>
              <option value="beliche" ${c.tipo === 'beliche' ? 'selected' : ''}>Beliche</option>
            </select>
          </div>
          <div class="campo">
            <label>Posição (se beliche)</label>
            <select id="c-pos">
              <option value="superior" ${c.posicao_beliche === 'superior' ? 'selected' : ''}>Em cima (Superior)</option>
              <option value="inferior" ${c.posicao_beliche === 'inferior' ? 'selected' : ''}>Em baixo (Inferior)</option>
            </select>
          </div>
        </div>
        <div class="linha-campos">
          <div class="campo check"><label><input type="checkbox" id="c-porta" ${Number(c.perto_porta) ? 'checked' : ''}> Perto da porta</label></div>
          <div class="campo check"><label><input type="checkbox" id="c-janela" ${Number(c.perto_janela) ? 'checked' : ''}> Perto da janela</label></div>
        </div>
        <div class="campo check"><label><input type="checkbox" id="c-sol" ${Number(c.sol_manha) ? 'checked' : ''}> Pega sol da manhã</label></div>
        <div class="campo">
          <label>Outras peculiaridades</label>
          <input type="text" id="c-pec" value="${c.peculiaridades || ''}" placeholder="Ex: Não pega sol, perto da tomada">
        </div>
      </div>
      <footer>
        <button type="button" class="btn" onclick="fecharModal()">Cancelar</button>
        <button type="submit" class="btn primario">Salvar</button>
      </footer>
    </form>
  `);
}

async function salvarCama(e, id) {
  e.preventDefault();
  const dados = {
    id_quarto: Number(document.getElementById('c-quarto').value),
    identificacao: document.getElementById('c-ident').value,
    preco_diaria: Number(document.getElementById('c-preco').value),
    tipo: document.getElementById('c-tipo').value,
    posicao_beliche: document.getElementById('c-pos').value,
    perto_porta: document.getElementById('c-porta').checked,
    perto_janela: document.getElementById('c-janela').checked,
    sol_manha: document.getElementById('c-sol').checked,
    peculiaridades: document.getElementById('c-pec').value,
  };
  try {
    if (id) await api.atualizar('camas', id, dados);
    else await api.criar('camas', dados);
    fecharModal();
    avisar('Vaga salva.');
    carregarCamas();
  } catch (err) {
    avisar(err.message, 'erro');
  }
}

async function excluirCama(id) {
  if (!confirm('Excluir esta vaga?')) return;
  try {
    await api.excluir('camas', id);
    avisar('Vaga excluída.');
    carregarCamas();
  } catch (err) {
    avisar(err.message, 'erro');
  }
}

/*CLIENTES */

async function carregarClientes(busca = '') {
  listaClientes = await api.listar('clientes', { busca });
  conteudo.innerHTML = `
    <div class="cabecalho-secao">
      <h2>Clientes</h2>
      <div class="filtros">
        <input type="text" placeholder="Buscar por nome ou documento" value="${busca}" onchange="carregarClientes(this.value)">
      </div>
      <button class="btn primario" onclick="formCliente()">+ Novo cliente</button>
    </div>
    <div class="cartao"><div class="tabela-wrap"><table>
      <thead>
        <tr><th>Nome</th><th>Documento</th><th>Telefone</th><th>E-mail</th><th></th></tr>
      </thead>
      <tbody>
        ${listaClientes.map((c) => `
          <tr>
            <td>${c.nome}</td>
            <td>${c.documento || '—'}</td>
            <td>${c.telefone || '—'}</td>
            <td>${c.email || '—'}</td>
            <td class="acoes">
              <button class="btn pequeno" onclick="formCliente(${c.id})">Editar</button>
              <button class="btn pequeno perigo" onclick="excluirCliente(${c.id})">Excluir</button>
            </td>
          </tr>
        `).join('') || '<tr><td colspan="5" class="vazio">Nenhum cliente cadastrado.</td></tr>'}
      </tbody>
    </table></div></div>
  `;
}

function formCliente(id = null) {
  const c = listaClientes.find((item) => Number(item.id) === Number(id)) || {};
  abrirModal(`
    <form class="modal" onsubmit="salvarCliente(event, ${id || 'null'})">
      <header><h3>${id ? 'Editar cliente' : 'Novo cliente'}</h3></header>
      <div class="corpo">
        <div class="campo"><label>Nome *</label><input type="text" id="cl-nome" value="${c.nome || ''}" required></div>
        <div class="linha-campos">
          <div class="campo"><label>Documento (CPF/Passaporte)</label><input type="text" id="cl-doc" value="${c.documento || ''}"></div>
          <div class="campo"><label>Telefone</label><input type="text" id="cl-tel" value="${c.telefone || ''}"></div>
        </div>
        <div class="campo"><label>E-mail</label><input type="email" id="cl-email" value="${c.email || ''}"></div>
      </div>
      <footer>
        <button type="button" class="btn" onclick="fecharModal()">Cancelar</button>
        <button type="submit" class="btn primario">Salvar</button>
      </footer>
    </form>
  `);
}

async function salvarCliente(e, id) {
  e.preventDefault();
  const dados = {
    nome: document.getElementById('cl-nome').value,
    documento: document.getElementById('cl-doc').value,
    telefone: document.getElementById('cl-tel').value,
    email: document.getElementById('cl-email').value,
  };
  try {
    if (id) await api.atualizar('clientes', id, dados);
    else await api.criar('clientes', dados);
    fecharModal();
    avisar('Cliente salvo.');
    carregarClientes();
  } catch (err) {
    avisar(err.message, 'erro');
  }
}

async function excluirCliente(id) {
  if (!confirm('Excluir este cliente?')) return;
  try {
    await api.excluir('clientes', id);
    avisar('Cliente excluído.');
    carregarClientes();
  } catch (err) {
    avisar(err.message, 'erro');
  }
}

/* AGENDAMENTOS */

async function carregarAgendamentos() {
  const lista = await api.listar('agendamentos');
  conteudo.innerHTML = `
    <div class="cabecalho-secao">
      <h2>Agendamentos</h2>
      <button class="btn primario" onclick="abrirNovoAgendamento()">+ Novo agendamento</button>
    </div>
    <div class="cartao"><div class="tabela-wrap"><table>
      <thead>
        <tr>
          <th>#</th><th>Cliente</th><th>Quarto · Vaga</th><th>Banheiro</th>
          <th>Entrada (12h)</th><th>Saída (12h)</th><th>Dias</th><th>Valor</th><th>Pagamento</th><th>Situação</th><th></th>
        </tr>
      </thead>
      <tbody>
        ${lista.map((a) => `
          <tr>
            <td>${a.id}</td>
            <td>${a.cliente_nome}</td>
            <td>${a.quarto_nome} · ${a.cama_identificacao}</td>
            <td>${Number(a.tem_banheiro) ? '<span class="badge ok">Com banheiro</span>' : '<span class="badge aviso">Sem banheiro</span>'}</td>
            <td>${dataBR(a.data_inicio)}</td>
            <td>${dataBR(a.data_fim)}</td>
            <td>${a.noites}</td>
            <td>${moeda(a.pagamento_valor)}</td>
            <td>${a.pagamento_status === 'pago' ? '<span class="badge ok">Pago (Crédito)</span>' : (a.pagamento_status === 'pendente' ? '<span class="badge aviso">Pendente</span>' : '<span class="badge ruim">Cancelado</span>')}</td>
            <td>${a.status === 'ativo' ? '<span class="badge ok">Ativo</span>' : '<span class="badge ruim">Cancelado</span>'}</td>
            <td class="acoes">
              ${a.status === 'ativo' && a.pagamento_status === 'pendente' ? `<button class="btn pequeno primario" onclick="abrirPagamento([${a.pagamento_id}], ${a.pagamento_valor})">Pagar</button>` : ''}
              ${a.status === 'ativo' ? `<button class="btn pequeno" ${a.pode_cancelar ? '' : 'disabled title="Só é possível cancelar até 3 dias antes do início"'} onclick="cancelarAgendamento(${a.id})">Cancelar</button>` : ''}
              <button class="btn pequeno perigo" onclick="excluirAgendamento(${a.id})">Excluir</button>
            </td>
          </tr>
        `).join('') || '<tr><td colspan="11" class="vazio">Nenhum agendamento encontrado.</td></tr>'}
      </tbody>
    </table></div></div>
  `;
}

async function abrirNovoAgendamento() {
  [listaClientes, listaQuartos] = await Promise.all([api.listar('clientes'), api.listar('quartos')]);
  if (!listaClientes.length) {
    avisar('Cadastre um cliente antes de agendar.', 'aviso');
    return;
  }

  const hoje = hojeISO();
  abrirModal(`
    <form class="modal" onsubmit="salvarAgendamento(event)">
      <header><h3>Novo agendamento</h3></header>
      <div class="corpo">
        <p class="dica" style="padding:0 0 10px">Diárias sempre de 12:00 às 12:00. Cancelamentos permitidos até 3 dias antes da entrada.</p>
        <div class="campo">
          <label>Cliente *</label>
          <select id="ag-cliente" required>
            ${listaClientes.map((c) => `<option value="${c.id}">${c.nome}</option>`).join('')}
          </select>
        </div>
        <div class="linha-campos">
          <div class="campo">
            <label>Tipo de reserva</label>
            <select id="ag-modo" onchange="alternarModoReserva()">
              <option value="vagas">Vagas individuais</option>
              <option value="quarto">Quarto inteiro</option>
            </select>
          </div>
          <div class="campo">
            <label>Banheiro no quarto</label>
            <select id="ag-banheiro" onchange="atualizarVagasDisponiveis()">
              <option value="">Todos</option>
              <option value="1">Com banheiro (4 ou 12 vagas)</option>
              <option value="0">Sem banheiro (8 vagas)</option>
            </select>
          </div>
        </div>
        <div class="linha-campos">
          <div class="campo">
            <label>Data de entrada (12:00) *</label>
            <input type="date" id="ag-inicio" value="${hoje}" min="${hoje}" onchange="atualizarVagasDisponiveis()" required>
          </div>
          <div class="campo">
            <label>Quantidade de dias *</label>
            <input type="number" id="ag-dias" value="1" min="1" max="365" oninput="atualizarVagasDisponiveis()" required>
          </div>
        </div>
        <p class="dica" id="ag-saida-info" style="padding:0 0 10px"></p>

        <div id="bloco-vagas">
          <label>Selecione as vagas disponíveis *</label>
          <div id="ag-lista-vagas" class="lista-camas"></div>
        </div>

        <div id="bloco-quarto" hidden>
          <label>Escolha o quarto inteiro *</label>
          <select id="ag-quarto-inteiro" onchange="calcularTotalAgendamento()">
            ${listaQuartos.map((q) => `<option value="${q.id}">${q.nome} (${q.capacidade} vagas · ${Number(q.tem_banheiro) ? 'Com banheiro' : 'Sem banheiro'})</option>`).join('')}
          </select>
        </div>

        <div class="total-box"><span>Total estimado</span><span id="ag-total">R$ 0,00</span></div>
      </div>
      <footer>
        <button type="button" class="btn" onclick="fecharModal()">Cancelar</button>
        <button type="submit" class="btn primario">Confirmar e ir para pagamento</button>
      </footer>
    </form>
  `);
  atualizarVagasDisponiveis();
}

function alternarModoReserva() {
  const modoQuarto = document.getElementById('ag-modo').value === 'quarto';
  document.getElementById('bloco-vagas').hidden = modoQuarto;
  document.getElementById('bloco-quarto').hidden = !modoQuarto;
  calcularTotalAgendamento();
}

let vagasLivresModal = [];

async function atualizarVagasDisponiveis() {
  const inicio = document.getElementById('ag-inicio').value;
  const dias = Math.max(1, Number(document.getElementById('ag-dias').value) || 1);
  const banheiro = document.getElementById('ag-banheiro').value;
  if (!inicio) return;

  const fim = somaDias(inicio, dias);
  document.getElementById('ag-saida-info').textContent = `Saída prevista: ${dataBR(fim)} às 12:00 (${dias} diária(s))`;

  vagasLivresModal = await api.listar('camas', {
    livres_de: inicio,
    livres_ate: fim,
    tem_banheiro: banheiro,
  });

  const container = document.getElementById('ag-lista-vagas');
  if (!vagasLivresModal.length) {
    container.innerHTML = '<div class="dica">Nenhuma vaga livre neste período.</div>';
    calcularTotalAgendamento();
    return;
  }

  container.innerHTML = vagasLivresModal.map((c) => `
    <label class="cama-opcao">
      <input type="checkbox" name="vaga-escolhida" value="${c.id}" onchange="calcularTotalAgendamento()">
      <span>
        <strong>${c.quarto_nome} · ${c.identificacao}</strong>
        <span class="detalhe"> (${Number(c.tem_banheiro) ? 'Com banheiro' : 'Sem banheiro'} · ${descreverVaga(c)})</span>
      </span>
      <span class="preco">${moeda(c.preco_diaria)}/dia</span>
    </label>
  `).join('');

  calcularTotalAgendamento();
}

function calcularTotalAgendamento() {
  const dias = Math.max(1, Number(document.getElementById('ag-dias').value) || 1);
  const modo = document.getElementById('ag-modo').value;
  let diariaTotal = 0;

  if (modo === 'quarto') {
    const idQ = Number(document.getElementById('ag-quarto-inteiro').value);
    vagasLivresModal.filter((c) => Number(c.id_quarto) === idQ).forEach((c) => diariaTotal += Number(c.preco_diaria));
  } else {
    document.querySelectorAll('input[name="vaga-escolhida"]:checked').forEach((cb) => {
      const vaga = vagasLivresModal.find((c) => Number(c.id) === Number(cb.value));
      if (vaga) diariaTotal += Number(vaga.preco_diaria);
    });
  }

  document.getElementById('ag-total').textContent = moeda(diariaTotal * dias);
}

async function salvarAgendamento(e) {
  e.preventDefault();
  const modo = document.getElementById('ag-modo').value;
  const dados = {
    id_cliente: Number(document.getElementById('ag-cliente').value),
    data_inicio: document.getElementById('ag-inicio').value,
    dias: Number(document.getElementById('ag-dias').value),
  };

  if (modo === 'quarto') {
    dados.id_quarto = Number(document.getElementById('ag-quarto-inteiro').value);
  } else {
    dados.camas = Array.from(document.querySelectorAll('input[name="vaga-escolhida"]:checked')).map((cb) => Number(cb.value));
  }

  try {
    const criados = await api.criar('agendamentos', dados);
    fecharModal();
    avisar('Agendamento criado!');
    carregarAgendamentos();

    const idsPagamentos = criados.map((c) => c.id_pagamento);
    const total = criados.reduce((s, c) => s + Number(c.valor), 0);
    abrirPagamento(idsPagamentos, total);
  } catch (err) {
    avisar(err.message, 'erro');
  }
}

async function cancelarAgendamento(id) {
  if (!confirm('Deseja cancelar este agendamento?')) return;
  try {
    await api.atualizar('agendamentos', id, { status: 'cancelado' });
    avisar('Agendamento cancelado.');
    carregarAgendamentos();
  } catch (err) {
    avisar(err.message, 'erro');
  }
}

async function excluirAgendamento(id) {
  if (!confirm('Excluir este agendamento?')) return;
  try {
    await api.excluir('agendamentos', id);
    avisar('Agendamento excluído.');
    carregarAgendamentos();
  } catch (err) {
    avisar(err.message, 'erro');
  }
}

/*PAGAMENTOS */

function abrirPagamento(idsPagamentos, valorTotal) {
  abrirModal(`
    <form class="modal" onsubmit="confirmarPagamento(event, ${JSON.stringify(idsPagamentos)})">
      <header><h3>Pagamento — Cartão de Crédito</h3></header>
      <div class="corpo">
        <div class="total-box" style="margin-bottom:14px">
          <span>Total a pagar</span><span>${moeda(valorTotal)}</span>
        </div>
        <div class="campo">
          <label>Forma de pagamento</label>
          <select id="pg-metodo">
            <option value="cartao_credito">Cartão de crédito</option>
          </select>
        </div>
        <div class="campo">
          <label>Número do cartão (simulação)</label>
          <input type="text" placeholder="0000 0000 0000 0000" maxlength="19" required>
        </div>
      </div>
      <footer>
        <button type="button" class="btn" onclick="fecharModal()">Pagar depois</button>
        <button type="submit" class="btn primario">Confirmar pagamento</button>
      </footer>
    </form>
  `);
}

async function confirmarPagamento(e, idsPagamentos) {
  e.preventDefault();
  try {
    for (const idPag of idsPagamentos) {
      await api.atualizar('pagamentos', idPag, { metodo: 'cartao_credito' });
    }
    fecharModal();
    avisar('Pagamento no cartão de crédito confirmado!');
    mostrar(visaoAtual);
  } catch (err) {
    avisar(err.message, 'erro');
  }
}

async function carregarPagamentos() {
  const lista = await api.listar('pagamentos');
  conteudo.innerHTML = `
    <div class="cabecalho-secao"><h2>Pagamentos</h2></div>
    <div class="cartao"><div class="tabela-wrap"><table>
      <thead>
        <tr>
          <th>#</th><th>Cliente</th><th>Quarto · Vaga</th><th>Período</th><th>Valor</th><th>Método</th><th>Status</th><th></th>
        </tr>
      </thead>
      <tbody>
        ${lista.map((p) => `
          <tr>
            <td>${p.id}</td>
            <td>${p.cliente_nome}</td>
            <td>${p.quarto_nome} · ${p.cama_identificacao}</td>
            <td>${dataBR(p.data_inicio)} → ${dataBR(p.data_fim)}</td>
            <td>${moeda(p.valor)}</td>
            <td>${p.metodo === 'cartao_credito' ? 'Cartão de crédito' : '—'}</td>
            <td>${p.status === 'pago' ? '<span class="badge ok">Pago</span>' : (p.status === 'pendente' ? '<span class="badge aviso">Pendente</span>' : '<span class="badge ruim">Cancelado</span>')}</td>
            <td class="acoes">
              ${p.status === 'pendente' && p.agendamento_status === 'ativo' ? `<button class="btn pequeno primario" onclick="abrirPagamento([${p.id}], ${p.valor})">Pagar</button>` : ''}
            </td>
          </tr>
        `).join('') || '<tr><td colspan="8" class="vazio">Nenhum pagamento encontrado.</td></tr>'}
      </tbody>
    </table></div></div>
  `;
}

/*NAVEGAÇÃO E INICIALIZAÇÃO*/

const telas = {
  agendamentos: carregarAgendamentos,
  pagamentos: carregarPagamentos,
  camas: carregarCamas,
  quartos: carregarQuartos,
  clientes: () => carregarClientes(),
};

function mostrar(nome) {
  visaoAtual = telas[nome] ? nome : 'agendamentos';
  document.querySelectorAll('.aba').forEach((b) => {
    b.classList.toggle('ativa', b.dataset.visao === visaoAtual);
  });
  telas[visaoAtual]();
}

async function iniciar() {
  try {
    const sessao = await chamar('auth', { params: { acao: 'me' } });
    document.getElementById('nome-usuario').textContent = sessao.usuario.nome;
  } catch {
    return;
  }

  document.getElementById('abas').addEventListener('click', (e) => {
    const aba = e.target.closest('.aba');
    if (aba) mostrar(aba.dataset.visao);
  });

  document.getElementById('sair').addEventListener('click', async () => {
    await chamar('auth', { metodo: 'POST', params: { acao: 'logout' } });
    window.location.replace('index.html');
  });

  mostrar('agendamentos');
}

iniciar();