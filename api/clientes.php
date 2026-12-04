<?php
require __DIR__ . '/helpers.php';
exigir_login();

$pdo = conectar();
$metodo = $_SERVER['REQUEST_METHOD'];
$id = (int) ($_GET['id'] ?? 0);

if ($metodo === 'GET') {
    $busca = trim($_GET['busca'] ?? '');
    if ($busca !== '') {
        $st = $pdo->prepare('SELECT * FROM clientes WHERE nome LIKE ? OR documento LIKE ? ORDER BY nome');
        $st->execute(["%$busca%", "%$busca%"]);
        responder($st->fetchAll());
    }
    responder($pdo->query('SELECT * FROM clientes ORDER BY nome')->fetchAll());
}

if ($metodo === 'POST' || $metodo === 'PUT') {
    $d = ler_json();
    $nome = trim($d['nome'] ?? '');
    $documento = trim($d['documento'] ?? '') ?: null;
    $telefone = trim($d['telefone'] ?? '') ?: null;
    $email = trim($d['email'] ?? '') ?: null;

    if ($nome === '') {
        erro('O nome do cliente é obrigatório.', 422);
    }

    try {
        if ($metodo === 'POST') {
            $pdo->prepare('INSERT INTO clientes (nome, documento, telefone, email) VALUES (?, ?, ?, ?)')
                ->execute([$nome, $documento, $telefone, $email]);
            responder(['ok' => true], 201);
        } else {
            $pdo->prepare('UPDATE clientes SET nome = ?, documento = ?, telefone = ?, email = ? WHERE id = ?')
                ->execute([$nome, $documento, $telefone, $email, $id]);
            responder(['ok' => true]);
        }
    } catch (PDOException $e) {
        erro('Já existe um cliente cadastrado com esse documento.', 409);
    }
}

if ($metodo === 'DELETE') {
    try {
        $pdo->prepare('DELETE FROM clientes WHERE id = ?')->execute([$id]);
        responder(['ok' => true]);
    } catch (PDOException $e) {
        erro('Não é possível excluir: o cliente possui agendamentos.', 409);
    }
}