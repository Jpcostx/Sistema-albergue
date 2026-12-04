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
        $where = 'WHERE p.status = ?';
        $params[] = $_GET['status'];
    }

    $sql = "SELECT p.*, a.data_inicio, a.data_fim, a.status AS agendamento_status,
                   cl.nome AS cliente_nome, c.identificacao AS cama_identificacao, q.nome AS quarto_nome
            FROM pagamentos p
            JOIN agendamentos a ON a.id = p.id_agendamento
            JOIN clientes cl ON cl.id = a.id_cliente
            JOIN camas c ON c.id = a.id_cama
            JOIN quartos q ON q.id = c.id_quarto
            $where
            ORDER BY p.id DESC";

    $st = $pdo->prepare($sql);
    $st->execute($params);
    responder($st->fetchAll());
}

if ($metodo === 'PUT') {
    $d = ler_json();
    $metodoPag = $d['metodo'] ?? '';

    if ($metodoPag !== 'cartao_credito') {
        erro('O pagamento deve ser realizado por cartão de crédito.', 422);
    }

    $pdo->prepare("UPDATE pagamentos SET status = 'pago', metodo = 'cartao_credito', data_pagamento = NOW() WHERE id = ?")
        ->execute([$id]);

    responder(['ok' => true]);
}