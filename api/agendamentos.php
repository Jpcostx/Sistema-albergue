<?php
require __DIR__ . '/helpers.php';
exigir_login();

$pdo = conectar();
$metodo = $_SERVER['REQUEST_METHOD'];
$id = (int) ($_GET['id'] ?? 0);

if ($metodo === 'GET') {
    $where = '';
    $params = [];
    if (!empty($_GET['status'])) {
        $where = 'WHERE a.status = ?';
        $params[] = $_GET['status'];
    }

    $sql = "SELECT a.*, cl.nome AS cliente_nome,
                   c.identificacao AS cama_identificacao, q.nome AS quarto_nome, q.tem_banheiro,
                   p.id AS pagamento_id, p.valor AS pagamento_valor, p.status AS pagamento_status
            FROM agendamentos a
            JOIN clientes cl ON cl.id = a.id_cliente
            JOIN camas c ON c.id = a.id_cama
            JOIN quartos q ON q.id = c.id_quarto
            LEFT JOIN pagamentos p ON p.id_agendamento = a.id
            $where
            ORDER BY a.id DESC";

    $st = $pdo->prepare($sql);
    $st->execute($params);
    $lista = $st->fetchAll();

    foreach ($lista as &$item) {
        $item['noites'] = calcular_dias($item['data_inicio'], $item['data_fim']);
        $item['pode_cancelar'] = ($item['status'] === 'ativo') && pode_cancelar($item['data_inicio']);
    }

    responder($lista);
}

if ($metodo === 'POST') {
    $d = ler_json();
    $idCliente = (int) ($d['id_cliente'] ?? 0);
    $inicio = $d['data_inicio'] ?? '';
    $dias = (int) ($d['dias'] ?? 0);
    $idQuarto = (int) ($d['id_quarto'] ?? 0);
    $idsCamas = $d['camas'] ?? [];

    if ($idCliente <= 0 || $inicio === '' || $dias < 1) {
        erro('Selecione o cliente, a data de entrada e a quantidade de dias.', 422);
    }
    if ($inicio < date('Y-m-d')) {
        erro('A data de entrada não pode ser no passado.', 422);
    }

    // Calcula data de saída 
    $fim = (new DateTime($inicio))->modify("+{$dias} days")->format('Y-m-d');

    if ($idQuarto > 0) {
        $st = $pdo->prepare('SELECT id, identificacao, preco_diaria FROM camas WHERE id_quarto = ?');
        $st->execute([$idQuarto]);
        $camasSelecionadas = $st->fetchAll();
        if (empty($camasSelecionadas)) {
            erro('Este quarto não possui vagas cadastradas.', 422);
        }
    } else {
        if (empty($idsCamas)) {
            erro('Selecione pelo menos uma vaga ou um quarto inteiro.', 422);
        }
        $placeholders = implode(',', array_fill(0, count($idsCamas), '?'));
        $st = $pdo->prepare("SELECT id, identificacao, preco_diaria FROM camas WHERE id IN ($placeholders)");
        $st->execute(array_map('intval', $idsCamas));
        $camasSelecionadas = $st->fetchAll();
    }

    foreach ($camasSelecionadas as $cama) {
        if (cama_ocupada($pdo, $cama['id'], $inicio, $fim)) {
            erro("A vaga {$cama['identificacao']} já está reservada nesse período.", 409);
        }
    }

    try {
        $pdo->beginTransaction();
        $criados = [];

        $insAg = $pdo->prepare('INSERT INTO agendamentos (data_inicio, data_fim, id_cama, id_cliente) VALUES (?, ?, ?, ?)');
        $insPag = $pdo->prepare("INSERT INTO pagamentos (id_agendamento, valor, status) VALUES (?, ?, 'pendente')");

        foreach ($camasSelecionadas as $cama) {
            $insAg->execute([$inicio, $fim, $cama['id'], $idCliente]);
            $idAg = (int) $pdo->lastInsertId();
            $valorTotal = $dias * (float) $cama['preco_diaria'];
            $insPag->execute([$idAg, $valorTotal]);

            $criados[] = [
                'id_agendamento' => $idAg,
                'id_pagamento' => (int) $pdo->lastInsertId(),
                'valor' => $valorTotal,
            ];
        }

        $pdo->commit();
        atualizar_status_camas($pdo);
        responder($criados, 201);
    } catch (Exception $e) {
        $pdo->rollBack();
        erro('Erro ao salvar agendamento.', 500);
    }
}

// Cancelar agendamento 
if ($metodo === 'PUT') {
    $st = $pdo->prepare('SELECT * FROM agendamentos WHERE id = ?');
    $st->execute([$id]);
    $ag = $st->fetch();

    if (!$ag) {
        erro('Agendamento não encontrado.', 404);
    }
    if (!pode_cancelar($ag['data_inicio'])) {
        erro('Cancelamentos só podem ser efetuados até 3 dias antes do início da reserva.', 409);
    }

    $pdo->prepare("UPDATE agendamentos SET status = 'cancelado' WHERE id = ?")->execute([$id]);
    $pdo->prepare("UPDATE pagamentos SET status = 'cancelado' WHERE id_agendamento = ? AND status = 'pendente'")->execute([$id]);
    atualizar_status_camas($pdo);

    responder(['ok' => true]);
}

if ($metodo === 'DELETE') {
    $st = $pdo->prepare("SELECT a.*, p.status AS pag_status FROM agendamentos a LEFT JOIN pagamentos p ON p.id_agendamento = a.id WHERE a.id = ?");
    $st->execute([$id]);
    $ag = $st->fetch();

    if (!$ag) {
        erro('Agendamento não encontrado.', 404);
    }
    if ($ag['status'] === 'ativo' && !pode_cancelar($ag['data_inicio'])) {
        erro('Exclusões só podem ser efetuadas até 3 dias antes do início da reserva.', 409);
    }
    if ($ag['pag_status'] === 'pago') {
        erro('Agendamento já pago não pode ser excluído; utilize Cancelar.', 409);
    }

    $pdo->prepare('DELETE FROM agendamentos WHERE id = ?')->execute([$id]);
    atualizar_status_camas($pdo);
    responder(['ok' => true]);
}