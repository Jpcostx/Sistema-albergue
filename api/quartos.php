<?php
require __DIR__ . '/helpers.php';
exigir_login();

$pdo = conectar();
$metodo = $_SERVER['REQUEST_METHOD'];
$id = (int) ($_GET['id'] ?? 0);

if ($metodo === 'GET') {
    atualizar_status_camas($pdo);
    $sql = "SELECT q.*,
                (SELECT COUNT(*) FROM camas c WHERE c.id_quarto = q.id) AS total_camas,
                (SELECT COUNT(*) FROM camas c WHERE c.id_quarto = q.id AND c.status = 'alugada') AS camas_alugadas
            FROM quartos q
            ORDER BY q.nome";
    responder($pdo->query($sql)->fetchAll());
}

if ($metodo === 'POST' || $metodo === 'PUT') {
    $d = ler_json();
    $nome = trim($d['nome'] ?? '');
    $descricao = trim($d['descricao'] ?? '');
    $capacidade = (int) ($d['capacidade'] ?? 0);

    if ($nome === '' || !in_array($capacidade, [4, 8, 12], true)) {
        erro('Informe o nome e uma capacidade válida (4, 8 ou 12 vagas).', 422);
    }

    // Quartos de 4 e 12 vagas têm banheiro, os de 8 não
    $temBanheiro = ($capacidade === 4 || $capacidade === 12) ? 1 : 0;

    try {
        if ($metodo === 'POST') {
            $st = $pdo->prepare('INSERT INTO quartos (nome, descricao, capacidade, tem_banheiro) VALUES (?, ?, ?, ?)');
            $st->execute([$nome, $descricao, $capacidade, $temBanheiro]);
            responder(['ok' => true], 201);
        } else {
            $st = $pdo->prepare('UPDATE quartos SET nome = ?, descricao = ?, capacidade = ?, tem_banheiro = ? WHERE id = ?');
            $st->execute([$nome, $descricao, $capacidade, $temBanheiro, $id]);
            responder(['ok' => true]);
        }
    } catch (PDOException $e) {
        erro('Já existe um quarto com esse nome.', 409);
    }
}

if ($metodo === 'DELETE') {
    try {
        $pdo->prepare('DELETE FROM quartos WHERE id = ?')->execute([$id]);
        responder(['ok' => true]);
    } catch (PDOException $e) {
        erro('Não é possível excluir: o quarto possui vagas cadastradas.', 409);
    }
}